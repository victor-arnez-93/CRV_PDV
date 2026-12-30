(() => {
  "use strict";

  const raiz = document.documentElement;
  const semMovimento = matchMedia("(prefers-reduced-motion: reduce)");

  // ===== TEMA =====
  const botaoTema = document.getElementById("themeToggle");

  function aplicarTema(tema) {
    raiz.setAttribute("data-theme", tema);
    botaoTema.setAttribute("aria-checked", String(tema === "dark"));
    try { localStorage.setItem("crv-landing-theme", tema); } catch (_) { /* Só uma preferência. */ }
  }

  aplicarTema(raiz.getAttribute("data-theme") === "light" ? "light" : "dark");
  botaoTema.addEventListener("click", () =>
    aplicarTema(raiz.getAttribute("data-theme") === "dark" ? "light" : "dark"));

  // ===== WHATSAPP COM MENSAGEM PRONTA =====
  document.querySelectorAll("[data-whatsapp]").forEach(link => {
    link.href = `https://wa.me/5515997021387?text=${encodeURIComponent(link.dataset.whatsapp)}`;
    link.target = "_blank";
    link.rel = "noopener";
  });

  // ===== TELA DA ABERTURA: endireita conforme a página desce =====
  const palco = document.getElementById("palco");
  let agendado = false;

  function endireitar() {
    agendado = false;
    const topo = palco.getBoundingClientRect().top;
    const inicio = innerHeight * .62;
    const avanco = Math.min(1, Math.max(0, (inicio - topo) / (innerHeight * .5)));
    palco.style.setProperty("--avanco", semMovimento.matches ? "1" : avanco.toFixed(3));
  }

  function pedirQuadro() {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(endireitar);
  }

  endireitar();
  addEventListener("scroll", pedirQuadro, { passive: true });
  addEventListener("resize", pedirQuadro);

  // ===== ABAS =====
  const abas = [...document.querySelectorAll('[role="tab"]')];

  function abrirAba(aba, focar) {
    abas.forEach(item => {
      const ativa = item === aba;
      item.setAttribute("aria-selected", String(ativa));
      item.tabIndex = ativa ? 0 : -1;
      document.getElementById(item.getAttribute("aria-controls")).hidden = !ativa;
    });
    if (focar) aba.focus();
  }

  abas.forEach((aba, indice) => {
    aba.addEventListener("click", () => abrirAba(aba));
    aba.addEventListener("keydown", evento => {
      const passo = { ArrowRight: 1, ArrowLeft: -1 }[evento.key];
      if (!passo) return;
      evento.preventDefault();
      abrirAba(abas[(indice + passo + abas.length) % abas.length], true);
    });
  });

  // ===== SIMULAÇÃO DO CAIXA SEM INTERNET =====
  const simulador = document.getElementById("simulador");
  const lista = document.getElementById("simLista");
  const status = document.getElementById("simStatus");
  const internet = document.getElementById("simInternet");
  const exemplos = [
    ["2 cervejas lata", "R$ 14,00"], ["1 porção de batata", "R$ 38,00"],
    ["3 espetinhos", "R$ 36,00"], ["1 isotônico", "R$ 10,00"], ["2 águas", "R$ 6,00"]
  ];
  let proxima = 0;

  const conectado = () => internet.getAttribute("aria-checked") === "true";
  const guardadas = () => [...lista.querySelectorAll('[data-guardada="1"]')];

  function marcar(item, guardada) {
    item.dataset.guardada = guardada ? "1" : "0";
    item.querySelector("em").textContent = guardada ? "Guardada no aparelho" : "Enviada";
  }

  function atualizarStatus() {
    const total = guardadas().length;
    simulador.dataset.estado = conectado() ? "online" : "offline";
    status.textContent = conectado()
      ? "Conectado"
      : total === 0 ? "Sem internet, vendendo"
        : `Sem internet, ${total} ${total === 1 ? "venda guardada" : "vendas guardadas"}`;
  }

  function vender() {
    const [nome, valor] = exemplos[proxima++ % exemplos.length];
    const item = document.createElement("li");
    item.innerHTML = "<span></span><b></b><em></em>";
    item.querySelector("span").textContent = nome;
    item.querySelector("b").textContent = valor;
    marcar(item, !conectado());
    lista.prepend(item);
    while (lista.children.length > 4) lista.lastElementChild.remove();
    atualizarStatus();
  }

  internet.addEventListener("click", () => {
    internet.setAttribute("aria-checked", String(!conectado()));
    if (conectado()) guardadas().reverse().forEach((item, i) =>
      setTimeout(() => { if (conectado()) marcar(item, false); }, semMovimento.matches ? 0 : 350 * (i + 1)));
    atualizarStatus();
  });

  document.getElementById("simVender").addEventListener("click", vender);
  vender();
  vender();
})();
