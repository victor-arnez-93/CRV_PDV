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

  // ===== CAIXA DA ABERTURA =====
  // Vende sozinho até a pessoa tocar; depois, quem vende é ela.
  const pdv = document.getElementById("pdv");
  const produtos = {
    cafe: ["Café expresso", 7, 120], pao: ["Pão de queijo", 8, 64], suco: ["Suco de laranja", 12, 36],
    bolo: ["Bolo de cenoura", 13, 9], misto: ["Misto quente", 16, 25], agua: ["Água mineral", 4, 48]
  };
  const pagamentos = { dinheiro: 230, cartao: 473, pix: 491 };
  const itens = document.getElementById("pdvItens");
  const aviso = document.getElementById("pdvAviso");
  const reais = valor => `R$ ${valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
  const hoje = () => pagamentos.dinheiro + pagamentos.cartao + pagamentos.pix;
  let carrinho = new Map();
  let forma = "";
  let vendasHoje = 35;
  let limparAviso = 0;

  const totalCarrinho = () => [...carrinho].reduce((soma, [codigo, qtd]) => soma + produtos[codigo][1] * qtd, 0);

  function avisar(texto, falta = false) {
    clearTimeout(limparAviso);
    aviso.textContent = texto;
    aviso.classList.toggle("falta", falta);
    aviso.classList.add("mostra");
    limparAviso = setTimeout(() => aviso.classList.remove("mostra"), 1900);
  }

  function mostrarCarrinho(novo) {
    itens.replaceChildren(...[...carrinho].map(([codigo, qtd]) => {
      const item = document.createElement("li");
      item.innerHTML = "<i></i><span></span><b></b>";
      item.children[0].textContent = `${qtd}x`;
      item.children[1].textContent = produtos[codigo][0];
      item.children[2].textContent = reais(produtos[codigo][1] * qtd);
      if (codigo === novo) item.classList.add("novo");
      return item;
    }));
    document.getElementById("pdvTotal").textContent = reais(totalCarrinho());
  }

  function escolherForma(nova) {
    forma = nova;
    pdv.querySelectorAll("[data-forma]").forEach(botao =>
      botao.setAttribute("aria-pressed", String(botao.dataset.forma === nova)));
  }

  function colocar(codigo) {
    const qtd = (carrinho.get(codigo) || 0) + 1;
    if (qtd > produtos[codigo][2]) return avisar("Acabou no estoque", true);
    if (!carrinho.has(codigo) && carrinho.size === 3) return avisar("Finalize esta venda primeiro", true);
    carrinho.set(codigo, qtd);
    mostrarCarrinho(codigo);
  }

  function mostrarBarras() {
    const maior = Math.max(...Object.values(pagamentos));
    Object.entries(pagamentos).forEach(([nome, valor]) =>
      pdv.querySelector(`[data-barra="${nome}"] i`).style.setProperty("--parte", `${Math.round(valor / maior * 100)}%`));
  }

  function contar(elemento, de, ate) {
    if (semMovimento.matches) { elemento.textContent = reais(ate); return; }
    const inicio = performance.now();
    (function quadro(agora) {
      const parte = Math.min(1, Math.max(0, (agora - inicio) / 700));
      elemento.textContent = reais(parte === 1 ? ate : Math.round(de + (ate - de) * parte));
      if (parte < 1) requestAnimationFrame(quadro);
    })(inicio);
  }

  function finalizar() {
    if (!carrinho.size) return avisar("Coloque um produto primeiro", true);
    if (!forma) return avisar("Escolha a forma de pagamento", true);
    const antes = hoje();
    const vendidos = carrinho;
    pagamentos[forma] += totalCarrinho();
    vendidos.forEach((qtd, codigo) => { produtos[codigo][2] -= qtd; });
    const depois = hoje();
    const quantidade = ++vendasHoje;
    carrinho = new Map();
    mostrarCarrinho();
    escolherForma("");
    avisar("Venda registrada");
    pdv.classList.remove("vendeu");
    void pdv.offsetWidth;
    pdv.classList.add("vendeu");

    // Os quadros mudam quando o sinal chega neles.
    setTimeout(() => {
      // O que acabou de sair aparece no quadro de estoque.
      const linhas = [...pdv.querySelectorAll("[data-estoque]")];
      const fora = [...vendidos.keys()].filter(codigo => !linhas.some(linha => linha.dataset.estoque === codigo));
      linhas.forEach(linha => {
        if (!vendidos.has(linha.dataset.estoque) && fora.length) linha.dataset.estoque = fora.shift();
        const codigo = linha.dataset.estoque;
        linha.firstElementChild.textContent = produtos[codigo][0];
        linha.lastElementChild.textContent = produtos[codigo][2];
        linha.classList.toggle("mudou", vendidos.has(codigo));
      });
      contar(document.getElementById("pdvHoje"), antes, depois);
      document.getElementById("pdvQtd").textContent = quantidade;
      mostrarBarras();
    }, semMovimento.matches ? 0 : 700);
  }

  mostrarBarras();

  // Demonstração automática.
  const roteiros = [["cafe", "pao", "cafe", "pix"], ["misto", "suco", "cartao"], ["bolo", "cafe", "agua", "dinheiro"], ["pao", "pao", "suco", "pix"]];
  let automatico = !semMovimento.matches;
  let naTela = false;
  let relogio = 0;
  let roteiro = 0;
  let passo = 0;

  function tocar(botao) {
    botao.classList.add("tocado");
    setTimeout(() => botao.classList.remove("tocado"), 220);
  }

  function proximoPasso() {
    clearTimeout(relogio);
    if (!automatico || !naTela || document.hidden) return;
    const acao = roteiros[roteiro][passo++];
    let espera = 850;
    if (!acao) {
      tocar(document.getElementById("pdvFinalizar"));
      finalizar();
      passo = 0;
      roteiro = (roteiro + 1) % roteiros.length;
      espera = 3400;
    } else if (produtos[acao]) {
      if (produtos[acao][2] < 3) produtos[acao][2] += 24;
      tocar(pdv.querySelector(`[data-produto="${acao}"]`));
      colocar(acao);
    } else {
      escolherForma(acao);
      espera = 1100;
    }
    relogio = setTimeout(proximoPasso, espera);
  }

  function assumir() {
    if (!automatico) return;
    automatico = false;
    clearTimeout(relogio);
    aviso.setAttribute("role", "status");
  }

  // O leitor de tela só ouve as vendas da própria pessoa.
  if (automatico) aviso.removeAttribute("role");
  else ["cafe", "pao", "cafe"].forEach(colocar);

  pdv.addEventListener("click", evento => {
    const botao = evento.target.closest("button");
    if (!botao) return;
    assumir();
    if (botao.dataset.produto) colocar(botao.dataset.produto);
    else if (botao.dataset.forma) escolherForma(botao.dataset.forma);
    else finalizar();
  });
  new IntersectionObserver(([entrada]) => {
    naTela = entrada.isIntersecting;
    clearTimeout(relogio);
    if (naTela) relogio = setTimeout(proximoPasso, 900);
  }, { threshold: .25 }).observe(pdv);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) proximoPasso(); });

  // ===== ENTRADAS =====
  raiz.classList.add("js");
  document.querySelectorAll("h1, main h2:not(.pdv h2)").forEach(titulo => {
    let i = 0;
    const partir = no => {
      if (no.nodeType === 1) { [...no.childNodes].forEach(partir); return; }
      no.replaceWith(...no.textContent.split(/(\s+)/).filter(Boolean).map(texto => {
        if (!texto.trim()) return " ";
        const palavra = document.createElement("span");
        const dentro = document.createElement("span");
        palavra.className = "palavra";
        palavra.style.setProperty("--i", i++);
        dentro.textContent = texto;
        palavra.append(dentro);
        return palavra;
      }));
    };
    titulo.classList.add("letras");
    [...titulo.childNodes].forEach(partir);
  });
  document.querySelectorAll(".abertura-texto > p, .abertura .acoes, .pdv, .centro p, .titulo p, .queda p, .simulador, .negocios-grade p, .tipos, .ajuste, .peca, .crv-foto, .crv-logo, .crv-texto p, .passos li, .condicoes, .duvidas-lado p, .duvidas-lado .botao, .duvidas details, .final .acoes, .rodape-grade > *")
    .forEach(peca => { if (!peca.closest(".ajuste") || peca.matches(".ajuste")) peca.classList.add("surge"); });
  document.querySelectorAll(".mosaico, .passos, .rodape-grade").forEach(grupo =>
    [...grupo.children].forEach((peca, i) => peca.style.setProperty("--i", i % 4)));
  const olho = new IntersectionObserver(entradas => entradas.forEach(entrada => {
    if (!entrada.isIntersecting) return;
    entrada.target.classList.add("visto");
    olho.unobserve(entrada.target);
  }), { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".letras, .surge").forEach(peca => olho.observe(peca));

  // ===== O DIA: a tela ao lado acompanha a etapa =====
  const vitrine = document.getElementById("vitrine");
  const etapas = [...document.querySelectorAll(".etapa")];
  const telas = etapas.map(etapa => vitrine.appendChild(etapa.querySelector(".janela").cloneNode(true)));

  function abrirEtapa(indice) {
    etapas.forEach((etapa, i) => etapa.classList.toggle("ativa", i === indice));
    telas.forEach((tela, i) => {
      tela.classList.toggle("ativa", i === indice);
      tela.classList.toggle("passou", i < indice);
    });
  }

  abrirEtapa(0);
  const meio = new IntersectionObserver(entradas => entradas.forEach(entrada => {
    if (entrada.isIntersecting) abrirEtapa(etapas.indexOf(entrada.target));
  }), { rootMargin: "-50% 0px -50% 0px" });
  etapas.forEach(etapa => meio.observe(etapa));

  // ===== TIPO DE NEGÓCIO (mesmas categorias do cadastro de produtos) =====
  const icones = {
    loja: "M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9a2.700 2.700 0 0 0 5.300 0 2.700 2.700 0 0 0 5.400 0A2.700 2.700 0 0 0 20 9M9.500 20v-6h5v6",
    mercado: "M3 4h2.500l2 11h10.500l2-8H6.300M9 20a1 1 0 1 0 0-.1M17 20a1 1 0 1 0 0-.1",
    padaria: "M4 11a4 4 0 0 1 3-6h10a4 4 0 0 1 3 6l-1 1v7H5v-7zM9 9v3M12.500 9v3M16 9v3",
    cafeteria: "M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.500a2.500 2.500 0 0 1 0 5H17M8 3v3M12.500 3v3",
    bar: "M10 3h4M10.500 3v5L8 12v9h8v-9l-2.500-4V3M8 15h8",
    servicos: "M14.500 6.500a4 4 0 0 0-5.300 5L3.500 17.200l3.300 3.300 5.700-5.700a4 4 0 0 0 5-5.300l-2.700 2.700-2.500-.5-.5-2.500z",
    arena: "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M9 14h6"
  };
  const negocios = {
    loja: ["uma loja", "Caixa|Produtos e estoque|Clientes|Compras|Relatórios", "Produtos|Bebidas|Alimentos|Serviços|Combos"],
    mercado: ["um mercado", "Caixa|Código de barras|Produtos e estoque|Compras|Relatórios", "Mercearia|Bebidas|Higiene|Limpeza|Congelados|Laticínios"],
    padaria: ["uma padaria", "Caixa|Comandas|Produtos e estoque|Compras|Relatórios", "Pães|Salgados|Doces|Bolos|Frios|Laticínios"],
    cafeteria: ["uma lanchonete", "Caixa|Comandas|Produtos e estoque|Compras|Relatórios", "Cafés|Lanches|Salgados|Doces|Bolos|Porções"],
    bar: ["um bar", "Caixa|Comandas|Produtos e estoque|Compras|Relatórios", "Bebidas alcoólicas|Refrigerantes|Petiscos|Alimentos|Combos"],
    servicos: ["uma prestadora de serviços", "Caixa|Clientes|Produtos e serviços|Vendas|Relatórios", "Serviços|Pacotes|Produtos|Outros"],
    arena: ["uma arena", "Caixa|Comandas|Agenda de horários|Produtos e estoque|Relatórios", "Bebidas|Alimentos|Lanches|Salgados|Combos"]
  };
  const botaoAjuste = document.getElementById("ajusteBotao");

  function preencher(id, texto, atraso) {
    document.getElementById(id).replaceChildren(...texto.split("|").map((nome, i) => {
      const item = document.createElement("li");
      item.textContent = nome;
      item.style.setProperty("--i", i + atraso);
      return item;
    }));
  }

  document.querySelectorAll("[data-tipo]").forEach((botao, _, todos) => botao.addEventListener("click", () => {
    const [nome, telasDoTipo, categorias] = negocios[botao.dataset.tipo];
    todos.forEach(item => item.setAttribute("aria-pressed", String(item === botao)));
    document.getElementById("ajusteNome").textContent = botao.textContent;
    document.getElementById("ajusteIcone").setAttribute("d", icones[botao.dataset.tipo]);
    preencher("ajusteTelas", telasDoTipo, 0);
    preencher("ajusteCategorias", categorias, 4);
    botaoAjuste.href = `https://wa.me/5515997021387?text=${encodeURIComponent(`Olá! Vim pelo site. Tenho ${nome} e quero ver o CRV PDV funcionando.`)}`;
  }));

  // ===== PLACA EM 3D: o arquivo só é baixado quando a seção se aproxima =====
  const placa = document.getElementById("placa");
  const poupar = navigator.connection?.saveData === true;
  if (!semMovimento.matches && !poupar) {
    const perto = new IntersectionObserver(([entrada]) => {
      if (!entrada.isIntersecting) return;
      perto.disconnect();
      const arquivo = document.createElement("script");
      arquivo.src = "js/landing-placa.js?v=1";
      document.body.append(arquivo);
    }, { rootMargin: "250px 0px" });
    perto.observe(placa);
  }

  // ===== DETALHES =====
  document.querySelector(".mosaico").addEventListener("pointermove", evento => {
    const bloco = evento.target.closest(".peca");
    if (!bloco) return;
    const caixa = bloco.getBoundingClientRect();
    bloco.style.setProperty("--x", `${evento.clientX - caixa.left}px`);
    bloco.style.setProperty("--y", `${evento.clientY - caixa.top}px`);
  });

  // Cena final: só se mexe enquanto está na tela.
  const cenaFinal = document.querySelector(".final");
  if (!semMovimento.matches) new IntersectionObserver(([entrada]) =>
    cenaFinal.classList.toggle("viva", entrada.isIntersecting), { threshold: .2 }).observe(cenaFinal);

  // O botão flutuante sai quando já há outro do WhatsApp na tela, nem cobre a simulação.
  const flutuante = document.getElementById("flutuante");
  const comBotao = new Set();
  const beiras = new IntersectionObserver(entradas => {
    entradas.forEach(({ target, isIntersecting }) => comBotao[isIntersecting ? "add" : "delete"](target));
    flutuante.classList.toggle("visivel", comBotao.size === 0);
  });
  document.querySelectorAll(".abertura, .ajuste, .simulador, .condicoes, .duvidas-lado, .final, .rodape").forEach(parte => beiras.observe(parte));

  // ===== SIMULAÇÃO DO CAIXA SEM INTERNET =====
  const simulador = document.getElementById("simulador");
  const lista = document.getElementById("simLista");
  const status = document.getElementById("simStatus");
  const internet = document.getElementById("simInternet");
  const exemplos = [
    ["2 cafés expressos", "R$ 14,00"], ["1 misto quente", "R$ 16,00"],
    ["3 pães de queijo", "R$ 24,00"], ["1 suco de laranja", "R$ 12,00"], ["2 águas", "R$ 8,00"]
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
    item.className = "novo";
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
