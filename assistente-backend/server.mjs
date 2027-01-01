import { createServer } from "node:http";
import { planejarResposta } from "./respostas-pdv.mjs";

const providers = {
  xai: { url: "https://api.x.ai/v1/chat/completions", key: "XAI_API_KEY", model: "grok-4.3" },
  groq: { url: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY", model: "openai/gpt-oss-20b" }
};
const providerName = process.env.PDV_AI_PROVIDER || "xai";
const provider = Object.hasOwn(providers, providerName) ? providers[providerName] : null;
const apiKey = provider && process.env[provider.key]?.trim();
const model = process.env.PDV_AI_MODEL?.trim() || provider?.model;
const supabase = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
const supabaseKey = process.env.SUPABASE_PUBLIC_KEY?.trim();
const origins = new Set((process.env.PDV_ALLOWED_ORIGINS || "").split(",").map(value => value.trim().replace(/\/$/, "")).filter(Boolean));

if (!apiKey || !model || !supabase || !supabaseKey || !origins.size) {
  throw new Error("Configure o provedor de IA, o Supabase e as origens do CRV PDV.");
}
if (new URL(supabase).protocol !== "https:") throw new Error("SUPABASE_URL deve usar HTTPS.");

const telas = new Set(["dashboard", "caixa", "comandas", "agenda", "produtos", "fornecedores", "clientes", "compras", "vendas", "relatorios", "configuracoes"]);
const modos = new Set(["balcao", "venda", "comanda", "jogos"]);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const maxBodyBytes = 70_000;
const quotas = new Map();
const activeUsers = new Set();

setInterval(() => {
  for (const [key, quota] of quotas) if (quota.expires <= Date.now()) quotas.delete(key);
}, 60_000).unref();

function reply(res, status, data, cors = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
    ...cors
  });
  res.end(data === null ? undefined : JSON.stringify(data));
}

async function readBody(req) {
  if (Number(req.headers["content-length"]) > maxBodyBytes) {
    req.resume();
    return undefined;
  }

  let bytes = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > maxBodyBytes) {
      req.resume();
      return undefined;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

async function authorize(authorization, companyId) {
  const headers = { apikey: supabaseKey, Authorization: authorization };
  const auth = await fetch(supabase + "/auth/v1/user", { headers, signal: AbortSignal.timeout(8000) });
  if ([400, 401, 403].includes(auth.status)) return { status: 401, code: "sessao" };
  if (!auth.ok) return { status: 503, code: "indisponivel" };
  const user = await auth.json();
  if (!uuid.test(user?.id)) return { status: 401, code: "sessao" };

  const url = new URL(supabase + "/rest/v1/usuarios");
  url.search = new URLSearchParams({ select: "id", id: "eq." + user.id, ativo: "eq.true", empresa_id: "eq." + companyId, limit: "1" });
  const membership = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!membership.ok) return { status: 503, code: "indisponivel" };
  const records = await membership.json();
  return records.some(row => row.id === user.id) ? { userId: user.id } : { status: 403, code: "acesso" };
}

function takeQuota(userId, companyId) {
  const now = Date.now();
  const limits = [[userId, 8], ["empresa:" + companyId, 24]];
  const buckets = limits.map(([key, limit]) => {
    const previous = quotas.get(key);
    const bucket = previous && previous.expires > now ? previous : { count: 0, expires: now + 60_000 };
    return { key, limit, bucket };
  });
  if (buckets.some(({ bucket, limit }) => bucket.count >= limit)) return false;
  for (const { key, bucket } of buckets) {
    bucket.count += 1;
    quotas.set(key, bucket);
  }
  return true;
}

function obterContexto(body, pergunta) {
  const anteriores = Array.isArray(body.historico) ? body.historico.slice(-6) : [];
  const anterior = anteriores.findLast(item => item?.role === "user" && typeof item.content === "string");
  const ultimaResposta = anteriores.findLast(item => item?.role === "assistant" && typeof item.content === "string");
  return {
    pergunta,
    ultimaResposta: ultimaResposta?.content.slice(0, 1500) || "",
    conversa: anteriores.filter(item => ["user", "assistant"].includes(item?.role) && typeof item.content === "string")
      .map(item => ({ role: item.role, content: item.content.slice(0, 400) })),
    anterior: anterior?.content.slice(0, 500) || "",
    tela: telas.has(body.tela) ? body.tela : "",
    modo: body.tela === "caixa" && modos.has(body.modo) ? body.modo : ""
  };
}

async function chamarModelo(messages, signal, limite = 32_000) {
  const effort = {
    "grok-4.3": "none",
    "openai/gpt-oss-20b": "low"
  }[model];
  const options = effort ? { reasoning_effort: effort } : {};
  const response = await fetch(provider.url, {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, max_completion_tokens: 512, ...options }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(limite)])
  });
  if (!response.ok) {
    console.warn("[Assistente] Provedor HTTP", response.status);
    return { status: response.status };
  }
  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content;
  return { texto: typeof text === "string" ? text.trim() : "" };
}

const server = createServer({ requestTimeout: 20_000, headersTimeout: 10_000 }, async (req, res) => {
  const origin = req.headers.origin;

  if (req.method === "GET" && req.url === "/ping") {
    const health = origin ? { status: "ok", origemPermitida: origins.has(origin) } : { status: "ok" };
    return reply(res, 200, health, { "Access-Control-Allow-Origin": "*" });
  }

  if (origin && !origins.has(origin)) return reply(res, 403, { codigo: "origem" });
  const cors = origin ? {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600"
  } : {};

  if (req.method === "OPTIONS") return reply(res, 204, null, cors);
  if (req.url !== "/api/chat") return reply(res, 404, { codigo: "rota" }, cors);
  if (req.method !== "POST") return reply(res, 405, { codigo: "metodo" }, cors);
  const authorization = req.headers.authorization;
  if (!/^Bearer \S+$/i.test(authorization || "")) return reply(res, 401, { codigo: "sessao" }, cors);

  try {
    const body = await readBody(req);
    if (body === undefined) return reply(res, 413, { codigo: "dados" }, cors);
    const question = typeof body?.mensagem === "string" ? body.mensagem.trim() : "";
    if (!question || question.length > 1500 || typeof body?.empresaId !== "string" || !uuid.test(body.empresaId)) {
      return reply(res, 400, { codigo: "dados" }, cors);
    }

    const access = await authorize(authorization, body.empresaId);
    if (!access.userId) return reply(res, access.status, { codigo: access.code }, cors);
    if (res.destroyed) return;
    if (activeUsers.has(access.userId) || !takeQuota(access.userId, body.empresaId)) {
      return reply(res, 429, { codigo: "limite" }, cors);
    }

    const plano = planejarResposta(question, obterContexto(body, question));
    if (plano.pronta) return reply(res, 200, plano.pronta, cors);

    const controller = new AbortController();
    const abort = () => controller.abort();
    activeUsers.add(access.userId);
    res.once("close", abort);
    try {
      const consultar = (mensagens, limite) => chamarModelo(mensagens, controller.signal, limite).catch(error => {
        if (!controller.signal.aborted) console.warn("[Assistente] Provedor sem resposta", error.name);
        return { status: 502 };
      });
      const result = await consultar(plano.mensagens);
      if (res.destroyed) return;
      let resposta = result.status ? plano.semModelo() : plano.concluir(result.texto);
      if (resposta.papo) {
        const { papo } = resposta;
        // Se a barreira recusar a frase, tenta mais uma vez antes da resposta pronta.
        resposta = null;
        for (const limite of [10_000, 8_000]) {
          const conversa = await consultar(papo.mensagens, limite);
          if (res.destroyed) return;
          if (conversa.status) break;
          resposta = papo.concluir(conversa.texto);
          if (resposta) break;
        }
        resposta ||= papo.semModelo();
      }
      return reply(res, 200, resposta, cors);
    } finally {
      res.off("close", abort);
      activeUsers.delete(access.userId);
    }
  } catch (error) {
    if (res.destroyed) return;
    console.warn("[Assistente] Requisição encerrada", error.name);
    return reply(res, 503, { codigo: "indisponivel" }, cors);
  }
});

server.listen(Number(process.env.PORT || 3000), "0.0.0.0");
