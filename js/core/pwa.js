// ======================================================
// CRV PDV — APLICATIVO INSTALÁVEL
// Botão "Instalar aplicativo", abertura pelo ícone e cor
// da barra do sistema conforme o tema.
// ======================================================

(function () {
  const pagina = location.pathname.split("/").pop() || "index.html";
  const abertoPeloIcone = new URLSearchParams(location.search).has("app");

  function instalado() {
    return navigator.standalone === true ||
      ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"]
        .some(modo => matchMedia(`(display-mode: ${modo})`).matches);
  }

  // "Iniciar no Caixa neste dispositivo" também vale ao abrir pelo ícone.
  if (abertoPeloIcone && pagina === "dashboard.html") {
    let iniciarNoCaixa = false;

    try {
      iniciarNoCaixa = Object.keys(localStorage).some(chave =>
        /^crv-caixa:.+:iniciar$/.test(chave) && localStorage.getItem(chave) === "1"
      );
    } catch (_) { /* Sem armazenamento, segue para o Dashboard. */ }

    if (iniciarNoCaixa) {
      location.replace("caixa.html");
      return;
    }
  }

  if (instalado()) document.documentElement.classList.add("crv-app-instalado");

  // ===== COR DA BARRA DO SISTEMA =====
  function atualizarCorDaBarra() {
    const claro = document.documentElement.getAttribute("data-theme") === "light";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = claro ? "#FFFFFF" : "#080808";
  }

  atualizarCorDaBarra();
  new MutationObserver(atualizarCorDaBarra).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"]
  });

  // ===== INSTALAÇÃO =====
  const CHAVE_INSTALADO = "crv-app-instalado";
  let convite = null;

  function lembrarInstalado(valor) {
    try {
      if (valor) localStorage.setItem(CHAVE_INSTALADO, "1");
      else localStorage.removeItem(CHAVE_INSTALADO);
    } catch (_) { /* Apenas uma preferência visual. */ }
  }

  function jaInstalado() {
    try { return localStorage.getItem(CHAVE_INSTALADO) === "1"; }
    catch (_) { return false; }
  }

  function atualizarBotoes() {
    const ocultar = instalado() || (jaInstalado() && !convite);
    document.querySelectorAll("[data-crv-instalar]").forEach(botao => {
      botao.hidden = ocultar;
    });
  }

  window.addEventListener("beforeinstallprompt", evento => {
    evento.preventDefault();
    convite = evento;
    lembrarInstalado(false);
    atualizarBotoes();
  });

  window.addEventListener("appinstalled", () => {
    convite = null;
    lembrarInstalado(true);
    atualizarBotoes();
  });

  function passosDeInstalacao() {
    const agente = navigator.userAgent;
    const iPad = /Macintosh/.test(agente) && navigator.maxTouchPoints > 1;

    if (/iPhone|iPad|iPod/.test(agente) || iPad) {
      return [
        "Toque no botão Compartilhar do navegador (o quadrado com uma seta para cima).",
        "Escolha “Adicionar à Tela de Início”.",
        "Toque em “Adicionar”. O ícone do CRV PDV aparece junto dos seus aplicativos."
      ];
    }

    if (/Android/.test(agente)) {
      return [
        "Abra o menu do navegador (os três pontinhos).",
        "Toque em “Instalar aplicativo” ou “Adicionar à tela inicial”.",
        "Confirme em “Instalar”."
      ];
    }

    if (/Macintosh/.test(agente) && /Safari/.test(agente) && !/Chrome|Chromium|Edg/.test(agente)) {
      return [
        "No menu do Safari, abra “Arquivo”.",
        "Escolha “Adicionar ao Dock”.",
        "Confirme em “Adicionar”."
      ];
    }

    return [
      "Abra o CRV PDV no Google Chrome ou no Microsoft Edge.",
      "Clique no ícone de instalar, no lado direito da barra de endereço.",
      "Confirme em “Instalar”. O CRV PDV passa a abrir em janela própria."
    ];
  }

  function mostrarPassos() {
    const dialogo = document.createElement("dialog");
    dialogo.className = "crv-instalar-dialogo";
    dialogo.setAttribute("aria-labelledby", "crvInstalarTitulo");
    dialogo.innerHTML = `
      <img src="assets/app/icone-192.png" alt="" width="64" height="64">
      <h2 id="crvInstalarTitulo">Instalar o CRV PDV</h2>
      <ol></ol>
      <button type="button" class="btn-secondary"><span>Entendi</span></button>`;

    const lista = dialogo.querySelector("ol");
    passosDeInstalacao().forEach(passo => {
      const item = document.createElement("li");
      item.textContent = passo;
      lista.append(item);
    });

    dialogo.querySelector("button").addEventListener("click", () => dialogo.close());
    dialogo.addEventListener("click", evento => {
      if (evento.target === dialogo) dialogo.close();
    });
    dialogo.addEventListener("close", () => dialogo.remove());
    document.body.append(dialogo);
    dialogo.showModal();
  }

  async function instalar() {
    if (!convite) {
      mostrarPassos();
      return;
    }

    const atual = convite;
    convite = null;
    await atual.prompt();
    const escolha = await atual.userChoice;
    if (escolha?.outcome === "accepted") lembrarInstalado(true);
    atualizarBotoes();
  }

  function criarBotao() {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "crv-instalar";
    botao.dataset.crvInstalar = "";
    botao.title = "Instalar aplicativo";
    botao.innerHTML = `
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
        stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 3v11m0 0 4-4m-4 4-4-4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>
      </svg>
      <span>Instalar aplicativo</span>`;
    botao.addEventListener("click", instalar);
    return botao;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const rodapeMenu = document.querySelector(".sidebar-footer");
    const formularioLogin = document.getElementById("loginForm");

    if (rodapeMenu) rodapeMenu.before(criarBotao());
    else if (formularioLogin) formularioLogin.after(criarBotao());

    atualizarBotoes();

    // No aplicativo instalado, sem sessão, vai direto ao acesso em vez da vitrine.
    if (pagina === "index.html" && instalado()) {
      document.querySelector("[data-prelogin-open]")?.click();
    }
  });
})();
