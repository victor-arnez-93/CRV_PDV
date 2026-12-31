// ======================================================
// CRV PDV — INICIALIZAÇÃO VISUAL IMEDIATA
// Executado no <head>, antes da renderização da página.
// ======================================================

(function () {
  const root = document.documentElement;

  const temaSalvo = localStorage.getItem("crv-theme");
  const temaInicial = temaSalvo === "light" ? "light" : "dark";

  root.setAttribute("data-theme", temaInicial);
  window.CRV_THEME = temaInicial;

  const fundos = {
    classico: {
      claro: "assets/imgfundo.png",
      escuro: "assets/imgfundo1.png"
    },
    grafico: {
      claro: "assets/fundo1.png",
      escuro: "assets/fundo2.png"
    },
    sapphire: {
      claro: "assets/fundo_sapphire_claro.png",
      escuro: "assets/fundo_sapphire_escuro.png"
    },
    imperial: {
      claro: "assets/fundo_imperial_claro.png",
      escuro: "assets/fundo_imperial_escuro.png"
    },
    copper: {
      claro: "assets/fundo_copper_claro.png",
      escuro: "assets/fundo_copper_escuro.png"
    }
  };

  const fundoSalvo =
    localStorage.getItem("crv-background-preset") || "classico";

  const codigoFundo = fundos[fundoSalvo]
    ? fundoSalvo
    : "classico";

  const fundo = fundos[codigoFundo];

  // Endereço absoluto: dentro de css/main.css, "assets/..." apontaria para css/assets/.
  root.style.setProperty(
    "--app-bg-light",
    `url("${new URL(fundo.claro, document.baseURI).href}")`
  );

  root.style.setProperty(
    "--app-bg-dark",
    `url("${new URL(fundo.escuro, document.baseURI).href}")`
  );

  root.dataset.backgroundPreset = codigoFundo;
})();

// ======================================================
// CRV PDV — OPERADOR ATIVO NESTE DISPOSITIVO
// O sessionStorage vale só para uma aba. Sem este registro comum, uma aba
// nova (ou o navegador reaberto) voltava sozinha para a conta principal.
// { id: null } significa conta principal confirmada; ausência, nunca definido.
// ======================================================
window.crvOperadorDispositivo = (() => {
  const CHAVE = "CRV_OPERADOR_ATIVO";
  const CAMPOS = {
    id: "CRV_OPERADOR_ID",
    nome: "CRV_OPERADOR_NOME",
    perfil: "CRV_OPERADOR_PERFIL"
  };

  function ler() {
    try {
      const registro = JSON.parse(localStorage.getItem(CHAVE) || "null");
      return registro && typeof registro === "object" ? registro : null;
    } catch (_) {
      return null;
    }
  }

  function daAba() {
    const id = sessionStorage.getItem(CAMPOS.id);
    return id ? {
      id,
      nome: sessionStorage.getItem(CAMPOS.nome) || "",
      perfil: sessionStorage.getItem(CAMPOS.perfil) || ""
    } : null;
  }

  function espelharNaAba(registro) {
    Object.entries(CAMPOS).forEach(([campo, chave]) => {
      if (registro?.id) sessionStorage.setItem(chave, registro[campo] || "");
      else sessionStorage.removeItem(chave);
    });
  }

  function salvar(operador, conta = window.USER?.id || null) {
    const registro = operador?.id
      ? { id: operador.id, nome: operador.nome || "", perfil: operador.perfil || "", conta }
      : { id: null, conta };
    localStorage.setItem(CHAVE, JSON.stringify(registro));
    espelharNaAba(registro);
  }

  function sincronizar() {
    const registro = ler();
    if (registro) espelharNaAba(registro);
    else if (daAba()) salvar(daAba());
  }

  sincronizar();
  return { CHAVE, ler, salvar, sincronizar };
})();
