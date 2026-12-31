// ======================================================
// CRV PDV - CONFIG GLOBAL / SAAS MULTI-SEGMENTO
// ======================================================

window.CRV_CONFIG = {
  empresa: null,
  segmento: null,
  modulos: {},
  modulosLista: [],
  features: {},
  featuresLista: []
};

window.CRV_SEGMENTO = null;
window.CRV_MODULOS = {};
window.CRV_FEATURES = {};

const CRV_FUNDOS_PRESET = Object.freeze({
  classico: {
    nome: "Classico CRV",
    claro: "assets/imgfundo.png",
    escuro: "assets/imgfundo1.png",
    blur: "0px",
    escala: "1"
  },
  grafico: {
    nome: "Gestao",
    claro: "assets/fundo1.png",
    escuro: "assets/fundo2.png",
    blur: "1.2px",
    escala: "1.012"
  },
  sapphire: {
    nome: "Sapphire",
    claro: "assets/fundo_sapphire_claro.png",
    escuro: "assets/fundo_sapphire_escuro.png",
    blur: "0px",
    escala: "1"
  },
  imperial: {
    nome: "Imperial",
    claro: "assets/fundo_imperial_claro.png",
    escuro: "assets/fundo_imperial_escuro.png",
    blur: "0px",
    escala: "1"
  },
  copper: {
    nome: "Copper",
    claro: "assets/fundo_copper_claro.png",
    escuro: "assets/fundo_copper_escuro.png",
    blur: "0px",
    escala: "1"
  }
});

// ======================================================
// CARREGAR CONFIG EMPRESA
// ======================================================

// Última configuração confirmada, para a tela abrir igual sem internet.
function crvRestaurarConfiguracaoSalva() {
  const chave = window.crvOfflineContext?.chaveEscopo?.("configuracao-empresa");
  let salva = null;

  try {
    salva = chave ? JSON.parse(localStorage.getItem(chave) || "null") : null;
  } catch (err) {
    console.warn("[CRV CONFIG GLOBAL] Cópia local inválida.", err);
  }

  if (!salva?.empresa) return null;

  Object.assign(window.CRV_CONFIG, salva);
  window.CRV_SEGMENTO = salva.segmento;
  window.CRV_MODULOS = salva.modulos;
  window.CRV_FEATURES = salva.features;
  aplicarConfiguracoesSistema(salva.empresa);
  document.dispatchEvent(new CustomEvent("crv:config-pronta", {
    detail: {
      empresa: salva.empresa,
      segmento: salva.segmento,
      modulos: salva.modulos,
      features: salva.features
    }
  }));
  return salva.empresa;
}

async function crvCarregarConfiguracoesEmpresa() {
  let falhou = false;
  const marcarFalha = () => { falhou = true; };

  try {
    if (!window.APP_EMPRESA_ID) {
      return null;
    }

    if (navigator.onLine === false || window.CRV_SESSAO_LOCAL) {
      const empresaSalva = crvRestaurarConfiguracaoSalva();
      if (empresaSalva) return empresaSalva;
    }

    const { data: empresa, error: empresaError } = await crvSemRepetir(sb
      .from("empresas")
      .select("*")
      .eq("id", window.APP_EMPRESA_ID)
      .single());

    if (empresaError) throw empresaError;

    window.CRV_CONFIG.empresa = empresa;
    window.CRV_CONFIG.segmento = empresa.tipo_negocio || "comercio_geral";
    window.CRV_SEGMENTO = window.CRV_CONFIG.segmento;

    const fundoConfirmado = crvAplicarFundoPreset(
      empresa.fundo_preset || "classico"
    );

    localStorage.setItem(
      "crv-background-preset",
      fundoConfirmado
    );

    await crvCarregarModulosSegmento(window.CRV_SEGMENTO, marcarFalha);
    await crvCarregarFeaturesEmpresa(marcarFalha);

    if (falhou && crvRestaurarConfiguracaoSalva()) return window.CRV_CONFIG.empresa;

    if (!falhou) {
      const chave = window.crvOfflineContext?.chaveEscopo?.("configuracao-empresa");
      try {
        if (chave) localStorage.setItem(chave, JSON.stringify(window.CRV_CONFIG));
      } catch (err) {
        console.warn("[CRV CONFIG GLOBAL] Cópia local não salva.", err);
      }
    }

    aplicarConfiguracoesSistema(empresa);

    document.dispatchEvent(new CustomEvent("crv:config-pronta", {
      detail: {
        empresa,
        segmento: window.CRV_SEGMENTO,
        modulos: window.CRV_MODULOS,
        features: window.CRV_FEATURES
      }
    }));

    return empresa;

  } catch (err) {
    console.error("[CRV CONFIG GLOBAL]", err);
    return crvRestaurarConfiguracaoSalva();
  }
}

// ======================================================
// CARREGAR FEATURES EFETIVAS DA EMPRESA
// Padrao do tipo de negocio + excecoes manuais.
// ======================================================

async function crvCarregarFeaturesEmpresa(aoFalhar) {
  try {
    const { data, error } = await sb.rpc("get_features_empresa");

    if (error) throw error;

    const lista = Array.isArray(data)
      ? data.filter(feature => feature && feature.ativo !== false)
      : [];

    const mapa = {};

    lista.forEach(feature => {
      mapa[feature.codigo] = true;
    });

    window.CRV_CONFIG.featuresLista = lista;
    window.CRV_CONFIG.features = mapa;
    window.CRV_FEATURES = mapa;

    return mapa;
  } catch (err) {
    console.error("[CRV FEATURES]", err);
    aoFalhar?.();

    window.CRV_CONFIG.featuresLista = [];
    window.CRV_CONFIG.features = {};
    window.CRV_FEATURES = {};

    return window.CRV_FEATURES;
  }
}

// ======================================================
// CARREGAR MÓDULOS DO SEGMENTO
// ======================================================

async function crvCarregarModulosSegmento(tipoNegocio, aoFalhar) {
  try {
    const tipo = String(tipoNegocio || "comercio_geral").trim();

    const { data, error } = await sb
      .from("tipos_negocio_modulos")
      .select(`
        modulo_codigo,
        ativo,
        modulos_sistema:modulo_codigo (
          codigo,
          nome,
          rota,
          icone,
          ordem,
          ativo
        )
      `)
      .eq("tipo_negocio", tipo)
      .eq("ativo", true);

    if (error) throw error;

    const lista = Array.isArray(data)
      ? data
          .map(item => item.modulos_sistema)
          .filter(modulo => modulo && modulo.ativo !== false)
          .sort((a, b) => Number(a.ordem || 0) - Number(b.ordem || 0))
      : [];

    const mapa = {};

    lista.forEach(modulo => {
      mapa[modulo.codigo] = true;
    });

    window.CRV_CONFIG.modulosLista = lista;
    window.CRV_CONFIG.modulos = mapa;
    window.CRV_MODULOS = mapa;

    return mapa;

  } catch (err) {
    console.error("[CRV MÓDULOS]", err);
    aoFalhar?.();

    window.CRV_MODULOS = {
      dashboard: true,
      caixa: true,
      vendas: true,
      produtos: true,
      clientes: true,
      relatorios: true,
      configuracoes: true
    };

    window.CRV_CONFIG.modulos = window.CRV_MODULOS;
    window.CRV_CONFIG.modulosLista = [];

    return window.CRV_MODULOS;
  }
}

// ======================================================
// HELPERS DE MÓDULOS
// ======================================================

function crvModuloAtivo(codigo) {
  return window.CRV_MODULOS?.[codigo] === true;
}

function crvFeatureAtiva(codigo) {
  return window.CRV_FEATURES?.[codigo] === true;
}

function crvSegmentoUsaAgenda() {
  return crvModuloAtivo("agenda");
}

function crvSegmentoAtual() {
  return window.CRV_SEGMENTO || window.CRV_CONFIG?.empresa?.tipo_negocio || "";
}

function crvSegmentoArena() {
  const tipo = String(crvSegmentoAtual() || "").toLowerCase().trim();

  return [
    "arena_quadras",
    "arena",
    "society",
    "arena_society",
    "arena_esportiva",
    "arena_beach",
    "beach_sports",
    "beach_tennis",
    "futvolei",
    "futevolei",
    "volei_areia",
    "quadra",
    "quadras",
    "quadras_esportivas",
    "esportes"
  ].includes(tipo);
}

function crvAplicarFundoPreset(codigoPreset = "classico") {
  const codigo = CRV_FUNDOS_PRESET[codigoPreset]
    ? codigoPreset
    : "classico";

  const preset = CRV_FUNDOS_PRESET[codigo];
  const root = document.documentElement;
  const fundoClaro = new URL(preset.claro, document.baseURI).href;
  const fundoEscuro = new URL(preset.escuro, document.baseURI).href;

  root.style.setProperty("--app-bg-light", `url("${fundoClaro}")`);
  root.style.setProperty("--app-bg-dark", `url("${fundoEscuro}")`);
  root.style.setProperty("--app-bg-blur", preset.blur || "0px");
  root.style.setProperty("--app-bg-scale", preset.escala || "1");
  root.dataset.backgroundPreset = codigo;

  return codigo;
}

// ======================================================
// APLICAR CONFIGURAÇÕES
// ======================================================

function aplicarConfiguracoesSistema(cfg) {
  if (!cfg) return;

  crvAplicarFundoPreset(cfg.fundo_preset || "classico");

  const logosSistema = document.querySelectorAll(".sidebar-logo-img");

  logosSistema.forEach(img => {
    img.src = "assets/logo1.png";
    img.alt = "CRV PDV";
  });

  if (window.crvAplicarLogoEmpresaTopbar) {
    window.crvAplicarLogoEmpresaTopbar(cfg.logo_url || "");
  }

  const subs = document.querySelectorAll(".sidebar-logo-sub");

  subs.forEach(el => {
    el.textContent =
      cfg.nome_fantasia ||
      cfg.nome ||
      "CRV PDV";

    el.classList.add("ready");
  });
  window.crvAtualizarNomeEmpresaTopo?.();

  aplicarModulosNaSidebar();
}

// ======================================================
// SIDEBAR DINÂMICA
// ======================================================

function aplicarModulosNaSidebar() {
  const mapaRotas = {
    "dashboard.html": "dashboard",
    "caixa.html": "caixa",
    "comandas.html": "comandas",
    "agenda.html": "agenda",
    "vendas.html": "vendas",
    "produtos.html": "produtos",
    "fornecedores.html": "produtos",
    "compras.html": "produtos",
    "clientes.html": "clientes",
    "relatorios.html": "relatorios",
    "configuracoes.html": "configuracoes"
  };

  document.querySelectorAll(".nav-item").forEach(item => {
    const href = item.getAttribute("href") || "";
    const rota = href.split("/").pop();
    const modulo = mapaRotas[rota];

    if (!modulo) return;

    item.style.display = crvModuloAtivo(modulo) ? "" : "none";
  });

  limparSecoesVaziasSidebar();
}

// ======================================================
// ESCONDER TÍTULOS VAZIOS DA SIDEBAR
// ======================================================

function limparSecoesVaziasSidebar() {
  const labels = document.querySelectorAll(".nav-section-label");

  labels.forEach(label => {
    let atual = label.nextElementSibling;
    let temItemVisivel = false;

    while (atual && !atual.classList.contains("nav-section-label")) {
      if (
        atual.classList.contains("nav-item") &&
        atual.style.display !== "none"
      ) {
        temItemVisivel = true;
        break;
      }

      atual = atual.nextElementSibling;
    }

    label.style.display = temItemVisivel ? "" : "none";
  });
}

// ======================================================
// BLOQUEAR PÁGINA SEM MÓDULO
// ======================================================

function crvBloquearPaginaSemModulo(codigoModulo) {
  if (!codigoModulo) return false;

  if (!crvModuloAtivo(codigoModulo)) {
    window.location.href = "dashboard.html";
    return true;
  }

  return false;
}

// ======================================================
// INIT
// ======================================================

window.crvCarregarConfiguracoesEmpresa = crvCarregarConfiguracoesEmpresa;
window.crvCarregarModulosSegmento = crvCarregarModulosSegmento;
window.crvCarregarFeaturesEmpresa = crvCarregarFeaturesEmpresa;
window.crvModuloAtivo = crvModuloAtivo;
window.crvFeatureAtiva = crvFeatureAtiva;
window.crvSegmentoUsaAgenda = crvSegmentoUsaAgenda;
window.crvSegmentoAtual = crvSegmentoAtual;
window.crvSegmentoArena = crvSegmentoArena;
window.crvAplicarFundoPreset = crvAplicarFundoPreset;
window.CRV_FUNDOS_PRESET = CRV_FUNDOS_PRESET;
window.crvBloquearPaginaSemModulo = crvBloquearPaginaSemModulo;
