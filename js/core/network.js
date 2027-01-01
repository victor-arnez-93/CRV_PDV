(function () {
  let estadoOperacional = null;
  let primeiraCarga = true;
  let estadoSync = "sincronizado";
  let pendencias = 0;
  let ocultarBadgeTimer = null;
  const telaLarga = window.matchMedia("(min-width: 1101px)");

  function garantirStatusRedeVisual() {
    let badge = document.getElementById("crvNetworkBadge");

    if (badge) return badge;

    badge = document.createElement("div");
    badge.id = "crvNetworkBadge";
    badge.className = "crv-network-badge";
    badge.setAttribute("role", "status");
    badge.setAttribute("aria-live", "polite");
    posicionarBadge(badge);
    telaLarga.addEventListener("change", () => posicionarBadge(badge));

    return badge;
  }

  // O selo ocupa um lugar no layout para nunca cobrir valores ou botões:
  // no cabeçalho em telas largas e acima do conteúdo nas menores.
  function posicionarBadge(badge) {
    const topo = document.querySelector(".topbar-actions");
    const conteudo = document.querySelector(".main-content");
    const noTopo = Boolean(topo && telaLarga.matches);
    const noFluxo = Boolean(!noTopo && conteudo);

    badge.classList.toggle("no-topo", noTopo);
    badge.classList.toggle("no-fluxo", noFluxo);
    (noTopo ? topo : noFluxo ? conteudo : document.body).prepend(badge);
  }

  function estiloBadge(badge, cor, fundo, borda, sombra) {
    badge.style.color = cor;
    badge.style.background = fundo;
    badge.style.border = borda;
    badge.style.boxShadow = sombra;
  }

  function mostrarBadge(badge) {
    clearTimeout(ocultarBadgeTimer);
    badge.classList.remove("is-dismissed");
  }

  function ocultarBadgeSincronizadoDepois(badge) {
    clearTimeout(ocultarBadgeTimer);
    ocultarBadgeTimer = setTimeout(() => {
      if (
        estadoSync === "sincronizado" &&
        pendencias === 0 &&
        crvSistemaOnline()
      ) {
        badge.classList.add("is-dismissed");
      }
    }, 4200);
  }

  function atualizarBadgeRede() {
    const badge = garantirStatusRedeVisual();
    const online = crvSistemaOnline();

    mostrarBadge(badge);

    if (estadoSync === "sincronizando") {
      badge.textContent = `SINCRONIZANDO • ${pendencias} PENDENTE(S)`;
      estiloBadge(
        badge,
        "#61C8FF",
        "rgba(0,56,135,.18)",
        "1px solid rgba(97,200,255,.55)",
        "0 0 20px rgba(97,200,255,.24)"
      );
      return;
    }

    if (estadoSync === "erro") {
      badge.textContent = `FALHA DE SYNC • ${pendencias} PENDENTE(S)`;
      estiloBadge(
        badge,
        "#FF7070",
        "rgba(255,70,70,.11)",
        "1px solid rgba(255,112,112,.5)",
        "0 0 20px rgba(255,112,112,.22)"
      );
      return;
    }

    if (online) {
      badge.textContent = pendencias > 0
        ? `ONLINE • ${pendencias} PENDENTE(S)`
        : "ONLINE • SINCRONIZADO";

      estiloBadge(
        badge,
        "#54CD16",
        "rgba(84,205,22,.10)",
        "1px solid rgba(84,205,22,.55)",
        "0 0 18px rgba(84,205,22,.25)"
      );

      if (pendencias === 0) {
        // Em tela pequena, tudo certo não precisa de aviso: evita empurrar o conteúdo.
        if (badge.classList.contains("no-fluxo")) badge.classList.add("is-dismissed");
        else ocultarBadgeSincronizadoDepois(badge);
      }

      return;
    }

    if (navigator.onLine && window.APP_STATUS?.supabase_testado !== true) {
      badge.textContent = "CONECTANDO";
    } else {
      badge.textContent = pendencias > 0
        ? `OFFLINE • ${pendencias} PENDENTE(S)`
        : "OFFLINE • SALVAMENTO LOCAL";
    }

    estiloBadge(
      badge,
      "#FFC857",
      "rgba(255,200,87,.1)",
      "1px solid rgba(255,200,87,.5)",
      "0 0 22px rgba(255,200,87,.22)"
    );
  }

  function atualizarStatusBarLogin() {
    const statusBar = document.querySelector(".status-bar span:first-child");

    if (!statusBar) return;

    statusBar.innerHTML = crvSistemaOnline()
      ? `<span class="status-dot"></span>SISTEMA ONLINE`
      : `<span class="status-dot"></span>MODO OFFLINE`;
  }

  function crvSistemaOnline() {
    return Boolean(
      navigator.onLine &&
      window.APP_STATUS?.online !== false &&
      window.APP_STATUS?.supabase_ok === true
    );
  }

  // Uma pergunta só, com limite de tempo. HEAD não passa pela cópia guardada
  // no aparelho, então só responde quando a conexão existe de verdade.
  async function sondar(endereco, opcoes, limite) {
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), limite);

    try {
      const resposta = await fetch(endereco, { ...opcoes, cache: "no-store", signal: controle.signal });
      if (resposta.type !== "opaque" && resposta.status >= 500) throw new Error("Sem resposta válida.");
      return true;
    } finally {
      clearTimeout(relogio);
    }
  }

  // Há internet se o site OU o banco responder. Uma falha isolada não basta para
  // dizer que caiu: uma conexão parada há minutos costuma falhar na primeira vez.
  async function verificarInternet(limite = 5000) {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      if (navigator.onLine === false) return false;
      if (tentativa) await new Promise(continuar => setTimeout(continuar, 600));

      const banco = window.sb?.supabaseUrl;
      const perguntas = [sondar(`manifest.json?conexao=${Date.now()}`, { method: "HEAD" }, limite)];
      if (banco) {
        perguntas.push(sondar(`${banco}/auth/v1/health?conexao=${Date.now()}`, { mode: "no-cors" }, limite));
      }

      try {
        return await Promise.any(perguntas);
      } catch (_) { /* Nenhum dos dois respondeu: tenta mais uma vez. */ }
    }
    return false;
  }

  async function atualizarPendencias() {
    const escopo = window.crvOfflineContext?.obterEscopo?.();

    if (!escopo || !window.crvOfflineDB) {
      pendencias = 0;
      atualizarBadgeRede();
      return;
    }

    pendencias = await window.crvOfflineDB.contarOperacoesPendentes({
      empresa_id: escopo.empresa_id,
      usuario_id: escopo.usuario_id
    });

    atualizarBadgeRede();
  }

  function atualizarEstadoOperacional() {
    const online = crvSistemaOnline();

    window.APP_STATUS = window.APP_STATUS || {};
    window.APP_STATUS.offline_ready = true;

    atualizarBadgeRede();
    atualizarStatusBarLogin();

    if (
      primeiraCarga &&
      navigator.onLine &&
      APP_STATUS.supabase_testado !== true
    ) {
      return;
    }

    if (estadoOperacional === online) return;

    estadoOperacional = online;

    if (online) {
      if (typeof window.crvLog === "function") {
        window.crvLog("REDE", "Supabase disponível", "success");
      }

      if (!primeiraCarga && typeof window.crvToast === "function") {
        window.crvToast({
          titulo: "Conexão restaurada",
          mensagem: "Internet confirmada. Verificando operações pendentes...",
          tipo: "success"
        });
      }

      document.dispatchEvent(new Event("crv:online"));
    } else if (!primeiraCarga || navigator.onLine === false) {
      if (typeof window.crvLog === "function") {
        window.crvLog("REDE", "Modo offline ativado", "warn");
      }

      if (typeof window.crvToast === "function") {
        window.crvToast({
          titulo: "Modo offline",
          mensagem: window.crvSync?.completo?.()
            ? "O Caixa continua funcionando. Tudo fica guardado neste aparelho e é enviado quando a internet voltar."
            : "Vendas comuns continuarão sendo salvas neste dispositivo.",
          tipo: "warn",
          tempo: 6000
        });
      }

      document.dispatchEvent(new Event("crv:offline"));
    }

    primeiraCarga = false;
  }

  window.addEventListener("online", async () => {
    window.APP_STATUS = window.APP_STATUS || {};
    APP_STATUS.online = true;
    atualizarBadgeRede();

    if (typeof window.testarSupabase === "function") {
      await window.testarSupabase({ silencioso: true });
    }

    atualizarEstadoOperacional();
  });

  window.addEventListener("offline", () => {
    window.APP_STATUS = window.APP_STATUS || {};
    APP_STATUS.online = false;
    APP_STATUS.supabase_ok = false;
    atualizarEstadoOperacional();
  });

  document.addEventListener("crv:supabase-status", event => {
    window.APP_STATUS = window.APP_STATUS || {};
    APP_STATUS.supabase_ok = event.detail?.disponivel === true;
    atualizarEstadoOperacional();
  });

  document.addEventListener("crv:sync-status", event => {
    estadoSync = event.detail?.estado || "sincronizado";
    pendencias = Number(event.detail?.pendentes || 0);
    atualizarBadgeRede();
  });

  document.addEventListener("crv:pendencias-alteradas", atualizarPendencias);
  document.addEventListener("crv:contexto-offline-pronto", atualizarPendencias);

  document.addEventListener("DOMContentLoaded", async () => {
    atualizarEstadoOperacional();
    await atualizarPendencias();
  });

  window.crvNetwork = {
    atualizarEstadoRede: atualizarEstadoOperacional,
    atualizarPendencias,
    verificarInternet,
    crvSistemaOnline
  };
})();
