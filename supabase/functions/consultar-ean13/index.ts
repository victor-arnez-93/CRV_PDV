import { resposta, servir, uuid } from "../_shared/pdv.ts";

const api = "https://api.gs1br.org";
let tokenEmCache: { valor: string; expiraEm: number } | null = null;
let autenticacao: Promise<string> | null = null;

function eanValido(ean: unknown): ean is string {
  if (typeof ean !== "string" || !/^\d{13}$/.test(ean) || /^0+$/.test(ean)) return false;
  const soma = [...ean].reduce((total, digito, indice) => total + Number(digito) * (indice % 2 ? 3 : 1), 0);
  return soma % 10 === 0;
}

async function tokenGs1() {
  if (tokenEmCache && tokenEmCache.expiraEm > Date.now()) return tokenEmCache.valor;
  if (autenticacao) return autenticacao;
  autenticacao = (async () => {
    const id = Deno.env.get("GS1_CLIENT_ID")!;
    const segredo = Deno.env.get("GS1_CLIENT_SECRET")!;
    const retorno = await fetch(`${api}/oauth/access-token`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
      headers: {
        Authorization: `Basic ${btoa(`${id}:${segredo}`)}`,
        client_id: id,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        grant_type: "password",
        username: Deno.env.get("GS1_USERNAME"),
        password: Deno.env.get("GS1_PASSWORD"),
      }),
    });
    if ([400, 401, 403].includes(retorno.status)) throw new Error("credenciais_gs1");
    if (retorno.status === 429) throw new Error("limite_gs1");
    if (!retorno.ok) throw new Error("indisponivel");
    const dados = await retorno.json();
    if (typeof dados.access_token !== "string" || !dados.access_token) throw new Error("Token GS1");
    tokenEmCache = {
      valor: dados.access_token,
      expiraEm: Date.now() + Math.max(0, (Number(dados.expires_in) || 0) - 60) * 1000,
    };
    return tokenEmCache.valor;
  })();
  try {
    return await autenticacao;
  } finally {
    autenticacao = null;
  }
}

function texto(valor: unknown, limite = 160) {
  return typeof valor === "string" ? valor.replace(/[<>]/g, "").trim().replace(/\s+/g, " ").slice(0, limite) : "";
}

type TextoLocalizado = { languageCode?: string; language?: string; default?: boolean };

function localizado<T extends TextoLocalizado>(opcoes: T[] | undefined, valor: (item: T) => unknown) {
  if (!Array.isArray(opcoes)) return "";
  const validas = opcoes.filter(item => item && texto(valor(item)));
  const portugues = validas.find(item => /^pt(?:[-_]|$)/i.test(item.languageCode || item.language || ""));
  const escolhida = portugues || validas.find(item => item.default) || validas[0];
  return escolhida ? texto(valor(escolhida)) : "";
}

servir(async ({ sb, empresa, body }) => {
  const ean = body.ean;
  if (!eanValido(ean)) return resposta({ codigo: "ean_invalido" }, 400);

  if (body.operadorId != null) {
    if (!uuid(body.operadorId)) return resposta({ codigo: "dados" }, 400);
    const { data: operador, error } = await sb.from("operadores_internos")
      .select("perfil, ativo").eq("id", body.operadorId).eq("empresa_id", empresa).maybeSingle();
    if (error || !operador?.ativo) return resposta({ codigo: "acesso" }, 403);
    if (operador.perfil !== "admin") {
      const { data } = await sb.from("operador_permissoes")
        .select("pode_criar").eq("empresa_id", empresa).eq("operador_id", body.operadorId)
        .eq("modulo_codigo", "produtos").maybeSingle();
      if (data?.pode_criar !== true) return resposta({ codigo: "acesso" }, 403);
    }
  }

  const { data: existentes, error } = await sb.from("produtos").select("id,nome")
    .eq("empresa_id", empresa).or(`codigo.eq.${ean},codigo_barras.eq.${ean}`).limit(1);
  if (error) return resposta({ codigo: "indisponivel" }, 503);
  if (existentes?.length) return resposta({ codigo: "duplicado", produto: existentes[0] });

  const empresasHabilitadas = (Deno.env.get("GS1_EMPRESAS_AUTORIZADAS") || "").split(",").map(id => id.trim());
  const credenciais = ["GS1_CLIENT_ID", "GS1_CLIENT_SECRET", "GS1_USERNAME", "GS1_PASSWORD"];
  if (!empresasHabilitadas.includes(empresa) || !credenciais.every(nome => Deno.env.get(nome))) {
    return resposta({ codigo: "nao_configurado" });
  }

  let token: string;
  try {
    token = await tokenGs1();
  } catch (error) {
    const codigo = error instanceof Error && ["credenciais_gs1", "limite_gs1"].includes(error.message)
      ? error.message : "indisponivel";
    return resposta({ codigo });
  }
  const retorno = await fetch(`${api}/provider/v2/verified?gtin=${ean}`, {
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { client_id: Deno.env.get("GS1_CLIENT_ID")!, access_token: token },
  });
  if (retorno.status === 404) return resposta({ codigo: "nao_encontrado" });
  if (retorno.status === 429) return resposta({ codigo: "limite_gs1" });
  if (!retorno.ok) {
    if ([401, 403].includes(retorno.status)) {
      if (tokenEmCache?.valor === token) tokenEmCache = null;
      return resposta({ codigo: "credenciais_gs1" });
    }
    return resposta({ codigo: "indisponivel" }, 502);
  }

  const dados = await retorno.json();
  if (!Array.isArray(dados)) return resposta({ codigo: "indisponivel" }, 502);
  const registro = dados.find(item => String(item?.gtin || "").padStart(14, "0") === ean.padStart(14, "0"));
  if (!registro) return resposta({ codigo: "nao_encontrado" });

  const cnp = registro.dadosNacionais?.product;
  const global = registro.dadosInternacionais;
  const nomeCnp = localizado(cnp?.tradeItemDescriptionInformationLang,
    (item: TextoLocalizado & { tradeItemDescription?: string }) => item.tradeItemDescription);
  const nome = nomeCnp || localizado(global?.productDescription,
    (item: TextoLocalizado & { value?: string }) => item.value);
  if (!nome) return resposta({ codigo: "dados_nao_compartilhados" });

  const marca = localizado(cnp?.brandNameInformationLang,
    (item: TextoLocalizado & { brandName?: string }) => item.brandName)
    || localizado(global?.brandName, (item: TextoLocalizado & { value?: string }) => item.value);
  const conteudoCnp = cnp?.tradeItemMeasurements?.netContent;
  const conteudoGlobal = global?.netContent?.[0];
  const quantidade = Number(conteudoCnp?.value ?? conteudoGlobal?.value);
  const unidade = ({
    ML: "mL", MLT: "mL", LT: "L", LTR: "L", GR: "g", GRM: "g", KG: "kg", KGM: "kg", EA: "un",
  } as Record<string, string>)[conteudoCnp?.measurementUnitCode ?? conteudoGlobal?.unitCode];
  const conteudo = quantidade > 0 && Number.isFinite(quantidade) && unidade
    ? `${quantidade.toLocaleString("pt-BR")} ${unidade}`
    : "";
  return resposta({
    codigo: "encontrado",
    produto: { nome, marca, conteudo, fonte: nomeCnp ? "CNP / GS1 Brasil" : "Verified by GS1" },
  });
});
