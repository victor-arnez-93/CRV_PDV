// Sobe o servidor de verdade com Supabase e provedor de IA simulados.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { artigos } from "../conhecimento.mjs";

const usuario = "11111111-1111-4111-8111-111111111111";
const empresaId = "22222222-2222-4222-8222-222222222222";
const falso = "data:text/javascript," + encodeURIComponent(`
  globalThis.fetch = async (url, opcoes) => {
    url = String(url);
    if (url.includes("/auth/v1/user")) return Response.json({ id: "${usuario}" });
    if (url.includes("/rest/v1/usuarios")) return Response.json([{ id: "${usuario}" }]);
    if (process.env.IA === "fora") return new Response("", { status: 500 });
    if (process.env.IA === "queda") throw new TypeError("fetch failed");
    const pedido = JSON.parse(opcoes.body).messages[0].content;
    const conversa = pedido.startsWith("Você é o assistente");
    if (process.env.IA === "papo") return Response.json({ choices: [{ message: { content: conversa ? "Dia longo cansa mesmo, força aí!" : "papo" } }] });
    if (process.env.IA === "inventa") return Response.json({ choices: [{ message: { content: conversa ? "Boa notícia: o sistema já emite nota fiscal!" : "papo" } }] });
    return Response.json({ choices: [{ message: { content: "novo_produto" } }] });
  };`);

async function perguntar(ia, mensagem) {
  const porta = 20000 + Math.floor(Math.random() * 20000);
  const processo = spawn(process.execPath, ["--import", falso, fileURLToPath(new URL("../server.mjs", import.meta.url))], {
    env: { PATH: process.env.PATH, IA: ia, PORT: String(porta), XAI_API_KEY: "teste", SUPABASE_URL: "https://exemplo.invalid", SUPABASE_PUBLIC_KEY: "teste", PDV_ALLOWED_ORIGINS: "https://pdv.exemplo" },
    stdio: "ignore"
  });
  try {
    for (let tentativa = 0; tentativa < 60; tentativa++) {
      if (await fetch(`http://127.0.0.1:${porta}/ping`).then(resposta => resposta.ok, () => false)) break;
      await new Promise(resolver => setTimeout(resolver, 50));
    }
    const resposta = await fetch(`http://127.0.0.1:${porta}/api/chat`, {
      method: "POST",
      headers: { Authorization: "Bearer teste", "Content-Type": "application/json", Origin: "https://pdv.exemplo" },
      body: JSON.stringify({ mensagem, empresaId, tela: "produtos", historico: [] })
    });
    return { status: resposta.status, ...await resposta.json() };
  } finally {
    processo.kill();
    await once(processo, "exit");
  }
}

test("entrega resposta, suporte e sugestões", async () => {
  const resposta = await perguntar("ok", "como cadastro uma long neck");
  assert.equal(resposta.status, 200);
  assert.ok(resposta.resposta.endsWith(artigos.find(item => item.id === "novo_produto").texto));
  assert.ok(resposta.sugestoes.length);
});

test("com a IA fora do ar, responde o que sabe ou admite que não sabe", async () => {
  for (const ia of ["fora", "queda"]) {
    const resposta = await perguntar(ia, "como cadastro uma long neck");
    assert.equal(resposta.status, 200);
    assert.match(resposta.resposta, /não sei te responder com certeza/);
    assert.equal(resposta.suporte, true);
  }
});

test("papo leve passa pela barreira antes de chegar ao operador", async () => {
  assert.equal((await perguntar("papo", "to cansado demais hoje")).resposta, "Dia longo cansa mesmo, força aí!");
  assert.doesNotMatch((await perguntar("inventa", "to cansado demais hoje")).resposta, /nota|emite/);
});
