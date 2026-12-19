import { resposta, servir, uuid } from "../_shared/pdv.ts";

const api = "https://world.openfoodfacts.org";

function eanValido(ean: unknown): ean is string {
  if (typeof ean !== "string" || !/^\d{13}$/.test(ean) || /^0+$/.test(ean)) return false;
  const soma = [...ean].reduce((total, digito, indice) =>
    total + Number(digito) * (indice % 2 ? 3 : 1), 0);
  return soma % 10 === 0;
}

function texto(valor: unknown, limite = 160) {
  return typeof valor === "string"
    ? valor.replace(/[<>]/g, "").trim().replace(/\s+/g, " ").slice(0, limite)
    : "";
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

  // A consulta externa envia apenas o código do produto.
  try {
    const url = new URL(`/api/v3.6/product/${ean}.json`, api);
    url.searchParams.set("fields", "code,product_name,product_name_pt,brands,quantity");
    const retorno = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        Accept: "application/json",
        "User-Agent": "CRV-PDV/1.0 (https://crvsolucoesti.com)",
      },
    });
    if (retorno.status === 404) return resposta({ codigo: "nao_encontrado_off" });
    if (retorno.status === 429) return resposta({ codigo: "limite_off" });
    if (!retorno.ok) return resposta({ codigo: "indisponivel_off" });

    const dados = await retorno.json();
    if (dados?.status === "product_not_found" || dados?.status === 0) {
      return resposta({ codigo: "nao_encontrado_off" });
    }

    const item = dados?.product;
    const gtin = String(item?.code ?? dados?.code ?? "");
    if (!/^\d{8,14}$/.test(gtin) || gtin.padStart(14, "0") !== ean.padStart(14, "0")) {
      return resposta({ codigo: "gtin_divergente_off" });
    }

    const nome = texto(item?.product_name_pt) || texto(item?.product_name);
    if (!nome) return resposta({ codigo: "sem_descricao_off" });
    return resposta({
      codigo: "encontrado",
      produto: {
        nome,
        marca: texto(item.brands, 100),
        conteudo: texto(item.quantity, 80),
        fonte: "Open Food Facts",
      },
    });
  } catch {
    return resposta({ codigo: "indisponivel_off" });
  }
});
