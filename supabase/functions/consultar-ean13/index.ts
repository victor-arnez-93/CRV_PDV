import { resposta, servir, uuid } from "../_shared/pdv.ts";

const catalogos = [
  {
    nome: "Open Food Facts",
    api: "https://world.openfoodfacts.org",
  },
  {
    nome: "Open Beauty Facts",
    api: "https://world.openbeautyfacts.org",
  },
  {
    nome: "Open Pet Food Facts",
    api: "https://world.openpetfoodfacts.org",
  },
  {
    nome: "Open Products Facts",
    api: "https://world.openproductsfacts.org",
  },
];

function gtinValido(ean: unknown): ean is string {
  if (typeof ean !== "string" || !/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(ean) || /^0+$/.test(ean)) return false;
  const gtin14 = ean.padStart(14, "0");
  let soma = 0;
  let peso = 3;
  for (let indice = 12; indice >= 0; indice--) {
    soma += Number(gtin14[indice]) * peso;
    peso = peso === 3 ? 1 : 3;
  }
  const digito = (10 - (soma % 10)) % 10;
  return digito === Number(gtin14[13]);
}

function texto(valor: unknown, limite = 160) {
  return typeof valor === "string"
    ? valor.replace(/[<>]/g, "").trim().replace(/\s+/g, " ").slice(0, limite)
    : "";
}

servir(async ({ sb, empresa, body }) => {
  const ean = body.ean;
  if (!gtinValido(ean)) return resposta({ codigo: "ean_invalido" }, 400);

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

  // Os catálogos Open Facts compartilham o formato da API, mas cobrem categorias diferentes.
  const consultas = catalogos.map(async catalogo => {
    try {
      const url = new URL(`/api/v2/product/${ean}.json`, catalogo.api);
      url.searchParams.set(
        "fields",
        "code,product_name,product_name_pt,generic_name,generic_name_pt,brands,quantity,size,model_name",
      );
      const retorno = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(5000),
        headers: {
          Accept: "application/json",
          "User-Agent": "CRV-PDV/1.0 (https://crvsolucoesti.com)",
        },
      });
      if (retorno.status === 429) return { catalogo, status: "limite" };
      if (!retorno.ok && retorno.status !== 404) return { catalogo, status: "indisponivel" };

      let dados = retorno.ok ? await retorno.json() : null;
      let item = dados?.product;

      if (!item || dados?.status === "product_not_found" || dados?.status === 0) {
        const busca = new URL(`/api/v2/search`, catalogo.api);
        busca.searchParams.set("code", ean);
        busca.searchParams.set(
          "fields",
          "code,product_name,product_name_pt,generic_name,generic_name_pt,brands,quantity,size,model_name",
        );
        busca.searchParams.set("page_size", "5");
        const retornoBusca = await fetch(busca, {
          redirect: "error",
          signal: AbortSignal.timeout(5000),
          headers: {
            Accept: "application/json",
            "User-Agent": "CRV-PDV/1.0 (https://crvsolucoesti.com)",
          },
        });
        if (retornoBusca.ok) {
          const dadosBusca = await retornoBusca.json();
          item = Array.isArray(dadosBusca?.products)
            ? dadosBusca.products.find((produto: { code?: unknown }) =>
              String(produto.code ?? "").padStart(14, "0") === ean.padStart(14, "0"))
            : null;
        } else if (retornoBusca.status === 429) {
          return { catalogo, status: "limite" };
        }
      }

      if (dados?.status === "product_not_found" || dados?.status === 0) {
        dados = item ? { status: 1 } : dados;
      }
      if (!item) {
        return { catalogo, status: "vazio" };
      }

      const gtin = String(item?.code ?? dados?.code ?? "");
      if (!/^\d{8,14}$/.test(gtin) || gtin.padStart(14, "0") !== ean.padStart(14, "0")) {
        return { catalogo, status: "divergente" };
      }

      const nome = texto(item?.product_name_pt)
        || texto(item?.product_name)
        || texto(item?.generic_name_pt)
        || texto(item?.generic_name)
        || texto(item?.model_name);
      if (!nome) return { catalogo, status: "sem_descricao" };

      return {
        catalogo,
        status: "encontrado",
        produto: {
          nome,
          marca: texto(item.brands, 100),
          conteudo: texto(item.quantity, 80) || texto(item.size, 80),
          fonte: catalogo.nome,
          link: `${catalogo.api}/product/${ean}`,
        },
      };
    } catch {
      return { catalogo, status: "indisponivel" };
    }
  });

  const resultados = await Promise.all(consultas);
  const encontrado = resultados.find(resultado => resultado.status === "encontrado");
  if (encontrado?.produto) {
    return resposta({ codigo: "encontrado", produto: encontrado.produto });
  }

  try {
    const retorno = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${ean}`, {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    if (retorno.ok) {
      const dados = await retorno.json();
      const item = Array.isArray(dados?.items)
        ? dados.items.find((produto: { ean?: string; upc?: string }) =>
          String(produto.ean ?? produto.upc ?? "").padStart(14, "0") === ean.padStart(14, "0"))
        : null;
      const nome = texto(item?.title);
      if (item && nome) {
        return resposta({
          codigo: "encontrado",
          produto: {
            nome,
            marca: texto(item.brand, 100),
            conteudo: texto(item.size, 80),
            fonte: "UPCitemdb",
            link: `https://www.upcitemdb.com/upc/${ean}`,
          },
        });
      }
    }
  } catch {
    // A consulta continua pelas bases anteriores e pelo cadastro manual.
  }

  if (resultados.some(resultado => resultado.status === "divergente")) {
    return resposta({ codigo: "gtin_divergente_catalogos" });
  }
  if (resultados.some(resultado => resultado.status === "sem_descricao")) {
    return resposta({ codigo: "sem_descricao_catalogos" });
  }
  if (resultados.every(resultado => resultado.status === "limite")) {
    return resposta({ codigo: "limite_catalogos" });
  }
  if (resultados.every(resultado => ["indisponivel", "limite"].includes(resultado.status))) {
    return resposta({ codigo: "indisponivel_catalogos" });
  }
  return resposta({ codigo: "nao_encontrado_catalogos" });
});
