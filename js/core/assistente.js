(() => {
  "use strict";

  // Preencha com a URL HTTPS do Web Service criado para o Assistente CRV PDV.
  const webService = "https://assistente-crv-pdv.onrender.com";
  const version = "5";
  const awakeImage = "assets/pdv_assistente.png";
  const restingImage = "assets/pdv_assistente_repouso.png";
  const supportUrl = "https://wa.me/5515997021387";
  const pages = {
    dashboard: "Dashboard", caixa: "Caixa / PDV", agenda: "Agenda", comandas: "Comandas",
    produtos: "Produtos", fornecedores: "Fornecedores", clientes: "Clientes", compras: "Compras", vendas: "Vendas",
    relatorios: "Relatórios", configuracoes: "Configurações"
  };

  // Perguntas prontas de cada tela. São as mesmas de "iniciais" em assistente-backend/conhecimento.mjs.
  const starters = {
    dashboard: ["Por onde começo a usar o sistema?", "Como o lucro bruto é calculado?", "Como tiro um relatório?"],
    caixa: ["Como faço uma venda?", "Como divido o pagamento em duas formas?", "Como fecho o caixa?"],
    comandas: ["Como cadastro comandas?", "Como abro uma comanda para um cliente?", "Como libero uma comanda para usar de novo?"],
    agenda: ["Como marco um horário na quadra?", "Como cadastro um mensalista?", "Como recebo o pagamento de um jogo?"],
    produtos: ["Como cadastro um produto?", "Já tenho o produto na geladeira, como cadastro sem lançar compra?", "Chegou mercadoria de um produto que já existe, como lanço?"],
    fornecedores: ["Como cadastro um fornecedor?", "Chegou mercadoria de um produto que já existe, como lanço?", "Onde vejo o que comprei e quanto custou?"],
    clientes: ["Como cadastro um cliente?", "Como mando uma promoção pelo WhatsApp?", "Como edito ou removo um cliente?"],
    compras: ["Chegou mercadoria de um produto que já existe, como lanço?", "Onde vejo o que comprei e quanto custou?", "A compra desconta do caixa?"],
    vendas: ["Onde vejo as vendas de outro dia?", "Como estorno ou cancelo uma venda?", "Por que os números das telas não batem?"],
    relatorios: ["Como tiro um relatório?", "Como vejo os produtos mais vendidos?", "Onde vejo os caixas já fechados?"],
    configuracoes: ["Como cadastro um funcionário?", "Qual a diferença entre os perfis?", "Como coloco minha logo?"]
  };

  const page = location.pathname.split("/").pop().replace(/\.html$/i, "");
  if (!Object.hasOwn(pages, page) || document.getElementById("crvAssistente")) return;
  const baseUrl = /^https:\/\/[^/]+\/?$/.test(webService) ? webService.replace(/\/$/, "") : "";
  const configured = Boolean(baseUrl);
  const online = () => navigator.onLine !== false;

  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = "css/assistente.css?v=" + version;
  stylesheet.addEventListener("load", mount, { once: true });
  // Fonte externa bloqueada também dispara "error", mesmo com o CSS do assistente carregado.
  stylesheet.addEventListener("error", () => { if (stylesheet.sheet) mount(); }, { once: true });
  document.head.append(stylesheet);

  function mount() {
    if (!window.APP_EMPRESA_ID) return;

    const root = document.createElement("div");
    root.id = "crvAssistente";
    root.innerHTML = [
      '<button type="button" class="crv-assistente-launcher" aria-label="Abrir Assistente CRV PDV" aria-haspopup="dialog" aria-controls="crvAssistenteDialog" aria-expanded="false">',
      '<img class="crv-assistente-rest" src="' + restingImage + '" alt="" width="52" height="52">',
      '<img class="crv-assistente-awake" src="' + awakeImage + '" alt="" width="52" height="52">',
      '<span class="crv-assistente-chevron" aria-hidden="true"></span>',
      '<span class="crv-assistente-tooltip" aria-hidden="true">Assistente CRV PDV</span>',
      '</button>',
      '<dialog id="crvAssistenteDialog" class="crv-assistente-dialog" aria-labelledby="crvAssistenteTitle">',
      '<header class="crv-assistente-header">',
      '<img src="' + awakeImage + '" alt="" width="48" height="48">',
      '<h2 id="crvAssistenteTitle">Assistente CRV PDV</h2>',
      '<div class="crv-assistente-toolbar" role="group" aria-label="Controles da conversa">',
      '<span class="crv-tooltip-alvo"><button type="button" data-search-toggle aria-label="Buscar na conversa" aria-controls="crvAssistenteBusca" aria-expanded="false"><span class="crv-assistente-search-icon" aria-hidden="true"></span></button><span class="crv-tooltip-texto" aria-hidden="true">Buscar na conversa</span></span>',
      '<span class="crv-tooltip-alvo"><button type="button" data-clear-toggle aria-label="Limpar conversa" aria-controls="crvAssistenteLimpar" aria-expanded="false"><span aria-hidden="true">↺</span></button><span class="crv-tooltip-texto" aria-hidden="true">Limpar conversa</span></span>',
      '<span class="crv-tooltip-alvo"><button type="button" class="crv-assistente-close" aria-label="Minimizar assistente" autofocus><span class="crv-assistente-chevron" aria-hidden="true"></span></button><span class="crv-tooltip-texto" aria-hidden="true">Minimizar assistente</span></span>',
      '</div></header>',
      '<div id="crvAssistenteBusca" class="crv-assistente-search" role="search" aria-label="Buscar na conversa" hidden>',
      '<input type="search" aria-label="Texto para buscar" placeholder="Buscar na conversa…" maxlength="100" autocomplete="off">',
      '<span data-search-status role="status"></span>',
      '<button type="button" data-search-prev aria-label="Correspondência anterior">‹</button>',
      '<button type="button" data-search-next aria-label="Próxima correspondência">›</button>',
      '</div>',
      '<div id="crvAssistenteLimpar" class="crv-assistente-clear" role="group" aria-labelledby="crvAssistenteLimparTitulo" hidden>',
      '<p id="crvAssistenteLimparTitulo">Limpar esta conversa?</p>',
      '<div><button type="button" data-clear-back>Voltar</button><button type="button" data-clear-confirm>Limpar conversa</button></div>',
      '</div>',
      '<div class="crv-assistente-messages" role="log" aria-live="polite" aria-label="Conversa"><div class="crv-assistente-sugestoes" role="group" aria-label="Perguntas sugeridas" hidden></div></div>',
      '<section class="crv-assistente-review" aria-labelledby="crvAssistenteSupportLabel" hidden>',
      '<label id="crvAssistenteSupportLabel" for="crvAssistenteResumo" tabindex="-1">Revise a mensagem para o suporte</label>',
      '<p class="crv-assistente-review-hint" id="crvAssistenteSupportHint">A tela já foi preenchida. Se precisar, altere o nome e troque os exemplos entre colchetes pelo que aconteceu no seu caso.</p>',
      '<textarea id="crvAssistenteResumo" rows="8" maxlength="1800" autocapitalize="sentences" spellcheck="true" aria-describedby="crvAssistenteSupportHint"></textarea>',
      '<div class="crv-assistente-review-actions">',
      '<button type="button" data-back>Voltar à conversa</button>',
      '<a href="' + supportUrl + '" target="_blank" rel="noopener noreferrer" data-whatsapp>Abrir WhatsApp</a>',
      '</div></section>',
      '<div class="crv-assistente-status" role="status" hidden></div>',
      '<div class="crv-assistente-actions">',
      '<button type="button" data-retry hidden>Tentar de novo</button>',
      '<button type="button" data-support>Falar com suporte CRV</button>',
      '</div>',
      '<form class="crv-assistente-form">',
      '<label class="crv-assistente-visually-hidden" for="crvAssistentePergunta">Pergunta</label>',
      '<textarea id="crvAssistentePergunta" rows="2" maxlength="1500" autocapitalize="sentences" spellcheck="true" placeholder="Digite sua pergunta…" aria-describedby="crvAssistentePrivacy" required></textarea>',
      '<button type="submit">Enviar</button>',
      '</form>',
      '<p class="crv-assistente-privacy" id="crvAssistentePrivacy">Descreva a dúvida sem senhas ou dados de clientes.</p>',
      '</dialog>'
    ].join("");

    const launcher = root.querySelector(".crv-assistente-launcher");
    const dialog = root.querySelector("dialog");
    const log = root.querySelector(".crv-assistente-messages");
    const suggestionBox = root.querySelector(".crv-assistente-sugestoes");
    const searchToggle = root.querySelector("[data-search-toggle]");
    const searchPanel = root.querySelector(".crv-assistente-search");
    const searchInput = searchPanel.querySelector("input");
    const searchStatus = searchPanel.querySelector("[data-search-status]");
    const previousMatch = searchPanel.querySelector("[data-search-prev]");
    const nextMatch = searchPanel.querySelector("[data-search-next]");
    const clearToggle = root.querySelector("[data-clear-toggle]");
    const clearPanel = root.querySelector(".crv-assistente-clear");
    const status = root.querySelector(".crv-assistente-status");
    const review = root.querySelector(".crv-assistente-review");
    const reviewText = review.querySelector("textarea");
    const whatsapp = review.querySelector("[data-whatsapp]");
    const actions = root.querySelector(".crv-assistente-actions");
    const form = root.querySelector("form");
    const input = form.querySelector("textarea");
    const send = form.querySelector("button");
    const retry = root.querySelector("[data-retry]");
    const support = root.querySelector("[data-support]");
    // No cabeçalho o robô não cobre botões das telas.
    const headerActions = document.querySelector(".topbar-actions");
    const existingModal = () => document.querySelector("dialog[open]");

    document.body.append(root);
    if (headerActions) {
      launcher.classList.add("crv-assistente-launcher-inline");
      headerActions.insertBefore(launcher, headerActions.querySelector(".topbar-avatar"));
    }

    let history = [];
    let transcript = [];
    let suggestions = [];
    let matches = [];
    let matchIndex = -1;
    let storageKey = "";
    let pending = null;
    let failed = null;
    let lastQuestion = "";
    let lastNotice = "";
    let previousFocus = null;
    let warmth = null;
    let readyUntil = 0;
    let closeTimer = 0;
    let outsidePointerDown = false;

    // Varia a frase sem repetir a última que apareceu na conversa.
    const pick = phrases => {
      const said = transcript.findLast(item => item.role === "assistant")?.content || "";
      const fresh = phrases.filter(phrase => !said.includes(phrase));
      return fresh[Math.floor(Math.random() * fresh.length)] || phrases[0];
    };

    const courtesyReplies = [
      [/^(bom dia|boa tarde|boa noite)(?: (?:robo|assistente|amigo|amigao))?(?: tudo (?:bem|certo|joia))?$/, phrase => {
        const greeting = phrase.match(/^(bom dia|boa tarde|boa noite)/)[0];
        return greeting[0].toUpperCase() + greeting.slice(1) + "! " + pick([
          "Que bom te ver por aqui. No que posso ajudar?",
          "Como estão as coisas por aí? Me conta no que te ajudo.",
          "Pronto para mais uma. O que você precisa?"
        ]);
      }],
      [/^(?:feliz (?:ano novo|natal|ano)|boas festas|bom (?:feriado|descanso|fim de semana|final de semana))(?: (?:robo|assistente|pra voce|para voce))*$/, () => pick([
        "Obrigado! Tudo de bom para você e para toda a equipe aí.",
        "Valeu pelo carinho! Que seja ótimo para vocês também."
      ])],
      [/^(?:k{2,}|(?:ha|he|rs){2,}|rs)$/, () => pick(["Haha, bom humor ajuda qualquer dia!", "Rir faz bem! Precisando de algo, estou aqui."])],
      [/^(?:(?:voce|vc|tu) (?:e|eh) (?:(?:muito|mto|bem) )?(?:top|bom|boa|legal|fera|demais|gente boa|incrivel|inteligente|esperto|show)|(?:gostei|adorei)(?: (?:muito )?(?:de voce|de vc))?|parabens)(?: (?:demais|mesmo))?$/, () => pick([
        "Opa, valeu! Isso me anima. Conta comigo sempre que precisar.",
        "Que legal ouvir isso! Estou aqui para facilitar o seu dia."
      ])],
      [/^(?:(?:o+i+|ola+|opa|e ai|fala)(?: (?:robo|assistente|crv pdv))?(?: tudo (?:bem|certo))?|tudo (?:bem|certo))(?: por ai)?$/, () => pick([
        "Oi! Tudo certo por aqui, e por aí? Me conta no que posso te ajudar.",
        "Oi! Que bom te ver. O que vamos resolver hoje?",
        "Opa, tudo ótimo! E você? Pode mandar sua dúvida do jeito que quiser."
      ])],
      [/^(?:(?:muito |muitissimo )?obrigad[oa]|valeu(?: mesmo)?|agradeco|brigad[oa])(?: pela ajuda| assistente| robo)?$/, () => pick([
        "De nada! Precisando, é só chamar.",
        "Imagina, foi um prazer! Bom trabalho aí.",
        "Por nada! Estou aqui sempre que precisar."
      ])],
      [/^(?:tchau|ate (?:logo|mais|amanha|depois))(?: assistente| robo)?$/, () => pick([
        "Até mais! Se precisar, estou por aqui.",
        "Até logo! Boas vendas por aí."
      ])],
      [/^(?:quem (?:e|eh) (?:voce|vc)|(?:o )?que (?:voce|vc) (?:faz|pode fazer)|(?:como|em que) (?:voce|vc) pode me ajudar)$/, () => "Sou o assistente virtual do CRV PDV, não uma pessoa. Conheço as telas do sistema e te mostro o caminho de cada tarefa. Não vejo os dados da sua empresa e não faço lançamentos por você. Se eu não souber algo, te passo para o suporte da CRV, que é gente de verdade."]
    ];

    function replyToCourtesy(text) {
      const phrase = text.toLocaleLowerCase("pt-BR").normalize("NFD")
        .replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}\s]/gu, " ").trim().replace(/\s+/g, " ");
      const reply = courtesyReplies.find(([pattern]) => pattern.test(phrase));
      return reply?.[1](phrase);
    }

    function capitalizeSentence(event) {
      if (event.isComposing || event.inputType !== "insertText" || !/^\p{Ll}$/u.test(event.data || "")) return;
      const end = input.selectionStart;
      if (end !== input.selectionEnd) return;
      const start = end - event.data.length;
      if (start < 0 || input.value.slice(start, end) !== event.data) return;
      const before = input.value.slice(0, start);
      const sentenceStart = /^\s*$/.test(before) || /[.!?…]\s+$/.test(before) || /\n[\t ]*$/.test(before);
      const abbreviation = /(?:^|\s)(?:sr|sra|dr|dra|ex|aprox|etc|av|p\.?ex)\.\s+$/i.test(before);
      if (sentenceStart && !abbreviation) input.setRangeText(event.data.toLocaleUpperCase("pt-BR"), start, end, "end");
    }

    function closeWithAnimation() {
      if (!dialog.open || closeTimer) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        dialog.close();
        return;
      }
      dialog.classList.add("is-closing");
      closeTimer = window.setTimeout(() => {
        closeTimer = 0;
        dialog.close();
      }, 145);
    }

    function clickedBackdrop(event) {
      if (event.target !== dialog) return false;
      const bounds = dialog.getBoundingClientRect();
      return event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom;
    }

    function plainAnswer(text) {
      const entities = { amp: "&", nbsp: " ", quot: '"', apos: "'", lt: "<", gt: ">" };
      return text.replace(/&(?:amp;)?(#(?:x[0-9a-f]{1,6}|[0-9]{1,7})|amp|nbsp|quot|apos|lt|gt);/gi, (entity, code) => {
        const value = code.toLowerCase();
        if (Object.hasOwn(entities, value)) return entities[value];
        const point = value.startsWith("#x") ? Number.parseInt(value.slice(2), 16) : Number(value.slice(1));
        return point >= 32 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
          ? String.fromCodePoint(point)
          : entity;
      }).replace(/[ \t]+$/gm, "").trim();
    }

    function scopePrefix() {
      const userId = window.USER?.id || window.APP_USER?.id;
      return userId && window.APP_EMPRESA_ID ? "crv-assistente:" + window.APP_EMPRESA_ID + ":" + userId + ":" : "";
    }

    function currentStorageKey() {
      const prefix = scopePrefix();
      if (!prefix) return "";
      try {
        return prefix + (sessionStorage.getItem("CRV_OPERADOR_ID") || "principal");
      } catch {
        return "";
      }
    }

    function storeConversation() {
      if (!storageKey) return;
      try {
        sessionStorage.setItem(storageKey, JSON.stringify({
          transcript, history, suggestions, lastQuestion, lastNotice,
          unfinished: pending ? lastQuestion : failed
        }));
      } catch {
        // A conversa continua em memória se o navegador bloquear o armazenamento.
      }
    }

    function removeSavedConversations() {
      if (!storageKey) return;
      const prefix = storageKey.slice(0, storageKey.lastIndexOf(":") + 1);
      try {
        for (let index = sessionStorage.length - 1; index >= 0; index--) {
          const key = sessionStorage.key(index);
          if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
        }
      } catch {
        // A limpeza em memória já foi aplicada.
      }
    }

    function getSavedConversation() {
      if (!storageKey) return null;
      try {
        return JSON.parse(sessionStorage.getItem(storageKey));
      } catch {
        return null;
      }
    }

    function appendMessage(kind, text) {
      const item = document.createElement("p");
      item.className = "crv-assistente-message";
      item.dataset.role = kind;
      for (const part of text.split(/(\*\*[^*\n]+\*\*)/)) {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          const strong = document.createElement("strong");
          strong.textContent = part.slice(2, -2);
          item.append(strong);
        } else {
          item.append(document.createTextNode(part));
        }
      }
      log.insertBefore(item, suggestionBox);
      return item;
    }

    function addMessage(kind, text) {
      const content = text.slice(0, 4000);
      transcript.push({ role: kind, content });
      const item = appendMessage(kind, content);
      if (transcript.length > 100) {
        transcript.shift();
        log.firstElementChild?.remove();
      }
      if (!searchPanel.hidden && searchInput.value.trim()) renderSearch();
      else showFromStart(item);
    }

    // Resposta longa começa a ser lida pelo início, com a pergunta logo acima.
    function showFromStart(item) {
      const previous = item.previousElementSibling;
      const first = item.dataset.role === "assistant" && previous?.dataset.role === "user" ? previous : item;
      log.scrollTop = item.dataset.role === "user" ? log.scrollHeight
        : log.scrollTop + first.getBoundingClientRect().top - log.getBoundingClientRect().top - 8;
    }

    function showSuggestions(items) {
      suggestions = (Array.isArray(items) ? items : [])
        .filter(item => typeof item === "string" && item.trim()).slice(0, 3).map(item => item.slice(0, 140));
      suggestionBox.replaceChildren(...suggestions.map(text => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = text;
        return button;
      }));
      suggestionBox.hidden = !suggestions.length;
    }

    function normalizeSearch(text) {
      return text.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu, "");
    }

    function highlightMatch(scroll) {
      for (const [index, item] of matches.entries()) item.classList.toggle("is-current", index === matchIndex);
      const current = matches[matchIndex];
      if (scroll && current) current.scrollIntoView({ block: "nearest" });
      searchStatus.textContent = current ? (matchIndex + 1) + " de " + matches.length
        : searchInput.value.trim() ? "Sem resultados" : "";
      previousMatch.disabled = matches.length < 2;
      nextMatch.disabled = matches.length < 2;
    }

    function renderSearch(scroll = false) {
      const query = normalizeSearch(searchInput.value.trim());
      const current = matches[matchIndex];
      matches = Array.from(log.querySelectorAll(".crv-assistente-message")).filter(item => {
        const match = Boolean(query) && normalizeSearch(item.textContent).includes(query);
        item.classList.toggle("is-match", match);
        item.classList.remove("is-current");
        return match;
      });
      const previous = matches.indexOf(current);
      matchIndex = previous < 0 ? matches.length - 1 : previous;
      highlightMatch(scroll);
    }

    function moveSearch(step) {
      if (!matches.length) return;
      matchIndex = (matchIndex + step + matches.length) % matches.length;
      highlightMatch(true);
    }

    function showSearch(open) {
      searchPanel.hidden = !open;
      searchToggle.setAttribute("aria-expanded", String(open));
      if (open) {
        showClear(false);
        renderSearch(true);
        searchInput.focus();
      } else {
        searchInput.value = "";
        renderSearch();
      }
    }

    function showClear(open) {
      clearPanel.hidden = !open;
      clearToggle.setAttribute("aria-expanded", String(open));
      if (open) {
        showSearch(false);
        clearPanel.querySelector("[data-clear-back]").focus();
      }
    }

    function updateStatus(text = "", busy = false) {
      status.hidden = !text;
      status.classList.toggle("is-busy", busy);
      status.textContent = text;
    }

    function setBusy(busy) {
      input.disabled = busy;
      send.disabled = busy;
      retry.disabled = busy;
      support.disabled = busy;
      for (const button of suggestionBox.children) button.disabled = busy;
    }

    function describeMode() {
      if (page !== "caixa") return "";
      if (document.body.classList.contains("caixa-modo-balcao")) return "balcao";
      return document.querySelector(".pdv-mode-switch .active")?.dataset.mode || "";
    }

    function prepareService() {
      if (Date.now() < readyUntil) return Promise.resolve();
      if (warmth) return warmth.promise;

      const controller = new AbortController();
      const task = { controller };
      warmth = task;
      task.promise = (async () => {
        const deadline = Date.now() + 75_000;
        let pause = 1500;
        while (online()) {
          controller.signal.throwIfAborted();
          const remaining = deadline - Date.now();
          if (remaining <= 0) break;

          let data;
          try {
            const response = await fetch(baseUrl + "/ping", {
              cache: "no-store",
              signal: AbortSignal.any([controller.signal, AbortSignal.timeout(Math.min(9000, remaining))])
            });
            if (response.ok) data = await response.json();
          } catch {
            controller.signal.throwIfAborted();
          }

          if (data?.origemPermitida === false) throw new Error("origem");
          if (data?.status === "ok") {
            readyUntil = Date.now() + 120_000;
            return;
          }

          const wait = Math.min(pause, deadline - Date.now());
          if (wait <= 0) break;
          await new Promise(resolve => setTimeout(resolve, wait));
          pause = Math.min(pause * 2, 8000);
        }
        throw new Error(online() ? "inicializacao" : "offline");
      })().finally(() => {
        if (warmth === task) warmth = null;
      });
      return task.promise;
    }

    function failureText(code) {
      const messages = {
        offline: "Conecte-se à internet para enviar sua pergunta.",
        configuracao: "O serviço do assistente ainda está em configuração.",
        inicializacao: "O serviço do assistente demorou para responder. Sua pergunta ficou aqui para tentar de novo.",
        origem: "Este endereço do PDV ainda precisa ser autorizado no assistente. Fale com o suporte CRV.",
        sessao: "Sua sessão precisa ser renovada. Entre novamente no PDV para enviar a pergunta.",
        acesso: "A sessão atual não tem acesso ao assistente nesta empresa. Fale com o suporte CRV.",
        limite: "O assistente recebeu muitas perguntas. Aguarde um minuto e tente de novo.",
        limite_provedor: "O assistente atingiu o limite de uso do provedor. Tente novamente em instantes.",
        dados: "Revise a pergunta e mantenha o texto em até 1.500 caracteres.",
        indisponivel: "O assistente está temporariamente indisponível. Você pode tentar de novo ou falar com o suporte."
      };
      return Object.hasOwn(messages, code) ? messages[code] : messages.indisponivel;
    }

    async function ask(question, reuse = false) {
      if (pending || !question) return;
      const courtesy = !reuse && replyToCourtesy(question);
      if (courtesy) {
        addMessage("user", question);
        addMessage("assistant", courtesy);
        showSuggestions(suggestions.length ? suggestions : starters[page]);
        input.value = "";
        storeConversation();
        return;
      }

      const controller = new AbortController();
      pending = controller;
      failed = null;
      retry.hidden = true;
      lastQuestion = question;
      lastNotice = "";
      if (!reuse) addMessage("user", question);
      showSuggestions([]);
      input.value = "";
      storeConversation();
      setBusy(true);
      updateStatus("Já estou vendo isso para você…", true);
      let slowShown = false;
      let consulting = false;
      const slow = setTimeout(() => {
        slowShown = true;
        if (pending === controller) updateStatus(consulting
          ? "Quase lá, só mais um instante. Sua pergunta continua aqui."
          : "Isso pode levar alguns instantes. Sua pergunta continua aqui.", true);
      }, 12_000);
      const mode = describeMode();

      try {
        if (!configured) throw new Error("configuracao");
        if (!online()) throw new Error("offline");
        await prepareService();
        controller.signal.throwIfAborted();

        const { data, error } = await window.sb.auth.getSession();
        controller.signal.throwIfAborted();
        const token = data?.session?.access_token;
        const empresaId = window.APP_EMPRESA_ID;
        if (error || !token || !empresaId) throw new Error("sessao");
        consulting = true;
        updateStatus(slowShown
          ? "Procurando a melhor resposta… Sua pergunta continua aqui."
          : "Procurando a melhor resposta…", true);
        const response = await fetch(baseUrl + "/api/chat", {
          method: "POST",
          cache: "no-store",
          redirect: "error",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ mensagem: question, empresaId, tela: page, modo: mode, historico: history }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(55_000)])
        });
        const dataReply = await response.json().catch(() => null);
        if (!response.ok || typeof dataReply?.resposta !== "string" || !dataReply.resposta.trim()) {
          throw new Error(dataReply?.codigo || "indisponivel");
        }
        controller.signal.throwIfAborted();
        const answer = plainAnswer(dataReply.resposta);
        if (!answer) throw new Error("indisponivel");
        addMessage("assistant", answer);
        history = [...history, { role: "user", content: question }, { role: "assistant", content: answer.slice(0, 1500) }].slice(-6);
        showSuggestions(dataReply.sugestoes);
        support.classList.toggle("is-recommended", dataReply.suporte === true);
        updateStatus();
      } catch (error) {
        if (controller.signal.aborted) return;
        const code = online() ? error.message : "offline";
        if (code === "indisponivel" || code === "inicializacao" || !online()) readyUntil = 0;
        failed = question;
        lastNotice = failureText(code);
        retry.hidden = ["configuracao", "origem", "acesso", "sessao"].includes(code);
        support.classList.add("is-recommended");
        updateStatus(lastNotice);
      } finally {
        clearTimeout(slow);
        if (pending === controller) {
          pending = null;
          storeConversation();
          setBusy(false);
        }
      }
    }

    function showReview(show) {
      if (show) {
        showSearch(false);
        showClear(false);
      }
      searchToggle.disabled = show;
      clearToggle.disabled = show;
      review.hidden = !show;
      form.hidden = show;
      actions.hidden = show;
      log.hidden = show;
      root.querySelector(".crv-assistente-privacy").hidden = show;
    }

    function resetConversation({ restore = false, save = false } = {}) {
      pending?.abort();
      pending = null;
      history = [];
      transcript = [];
      failed = null;
      lastQuestion = "";
      lastNotice = "";
      input.value = "";
      reviewText.value = "";
      showSearch(false);
      showClear(false);
      showReview(false);
      log.replaceChildren(suggestionBox);
      showSuggestions([]);

      const saved = restore ? getSavedConversation() : null;
      if (saved) {
        const validMessages = (items, limit, maxLength) => Array.isArray(items) ? items.filter(item =>
          ["user", "assistant"].includes(item?.role) && typeof item.content === "string"
        ).slice(-limit).map(item => ({ role: item.role, content: item.content.slice(0, maxLength) })) : [];
        history = validMessages(saved.history, 6, 1500);
        transcript = validMessages(saved.transcript, 100, 4000);
        const savedText = (value, limit) => typeof value === "string" ? value.slice(0, limit) : "";
        lastQuestion = savedText(saved.lastQuestion, 1500);
        lastNotice = savedText(saved.lastNotice, 700);
        failed = savedText(saved.unfinished, 1500) || null;
        showSuggestions(saved.suggestions);
        for (const item of transcript) appendMessage(item.role, item.content);
        log.scrollTop = log.scrollHeight;
      }
      if (!transcript.length) {
        const openings = {
          dashboard: "Oi! Sou o assistente do CRV PDV. Está começando agora ou quer entender algum número?",
          caixa: "Oi! Como posso ajudar no caixa? Pode perguntar do seu jeito ou me contar em que etapa ficou.",
          comandas: "Oi! Quer criar comandas, lançar consumo ou liberar uma para usar de novo?",
          agenda: "Oi! Posso te ajudar a marcar horário, cuidar dos mensalistas ou receber um jogo.",
          produtos: "Oi! Vai cadastrar algo novo, colocar o que já tem na prateleira ou lançar mercadoria que chegou?",
          fornecedores: "Oi! Quer cadastrar um fornecedor ou conferir o que já comprou dele?",
          clientes: "Oi! Quer cadastrar um cliente ou preparar uma campanha?",
          compras: "Oi! Quer ver quanto comprou num período ou lançar uma reposição?",
          vendas: "Oi! Procurando uma venda ou precisa estornar alguma?",
          relatorios: "Oi! Qual informação você precisa? Eu te mostro onde ela fica.",
          configuracoes: "Oi! Posso ajudar com operadores, permissões, dados da empresa ou aparência."
        };
        addMessage("assistant", openings[page]);
        showSuggestions(starters[page]);
      }
      retry.hidden = !failed;
      updateStatus(failed ? lastNotice || "Uma pergunta ficou sem resposta. Você pode tentar de novo." : "");
      setBusy(false);
      support.classList.toggle("is-recommended", Boolean(failed));
      if (save) storeConversation();
    }

    storageKey = currentStorageKey();
    resetConversation({ restore: true });

    launcher.addEventListener("pointerdown", () => {
      previousFocus = document.activeElement;
    });
    launcher.addEventListener("click", () => {
      if (existingModal()) return;
      previousFocus ||= document.activeElement;
      dialog.showModal();
      log.scrollTop = log.scrollHeight;
      launcher.setAttribute("aria-expanded", "true");
      if (configured && online()) prepareService().catch(() => {});
      if (!configured && !pending) updateStatus(failureText("configuracao"));
    });
    dialog.addEventListener("close", () => {
      window.clearTimeout(closeTimer);
      closeTimer = 0;
      dialog.classList.remove("is-closing");
      launcher.setAttribute("aria-expanded", "false");
      if (review.hidden === false) showReview(false);
      showSearch(false);
      showClear(false);
      if (!pending && warmth) {
        const task = warmth;
        warmth = null;
        task.controller.abort();
      }
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
      previousFocus = null;
    });
    dialog.addEventListener("keydown", event => {
      event.stopPropagation();
      if (/^F([2-9]|10)$/.test(event.key)) event.preventDefault();
    });
    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      if (!review.hidden) {
        showReview(false);
        support.focus();
      } else if (!clearPanel.hidden) {
        showClear(false);
        clearToggle.focus();
      } else if (!searchPanel.hidden) {
        showSearch(false);
        searchToggle.focus();
      } else {
        closeWithAnimation();
      }
    });
    dialog.addEventListener("pointerdown", event => {
      outsidePointerDown = clickedBackdrop(event);
    });
    dialog.addEventListener("click", event => {
      if (outsidePointerDown && clickedBackdrop(event)) closeWithAnimation();
      outsidePointerDown = false;
    });
    root.querySelector(".crv-assistente-close").addEventListener("click", closeWithAnimation);
    searchToggle.addEventListener("click", () => showSearch(searchPanel.hidden));
    searchInput.addEventListener("input", () => renderSearch(true));
    searchInput.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        moveSearch(event.shiftKey ? -1 : 1);
      }
    });
    previousMatch.addEventListener("click", () => moveSearch(-1));
    nextMatch.addEventListener("click", () => moveSearch(1));
    clearToggle.addEventListener("click", () => showClear(clearPanel.hidden));
    clearPanel.querySelector("[data-clear-back]").addEventListener("click", () => {
      showClear(false);
      clearToggle.focus();
    });
    clearPanel.querySelector("[data-clear-confirm]").addEventListener("click", () => {
      resetConversation({ save: true });
      input.focus();
    });
    input.addEventListener("input", capitalizeSentence);
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      const question = input.value.trim();
      ask(question, question === failed);
    });
    suggestionBox.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;
      const keyboard = event.detail === 0;
      ask(button.textContent).finally(() => {
        if (keyboard && dialog.open) input.focus();
      });
    });
    retry.addEventListener("click", () => ask(failed, true));
    support.addEventListener("click", () => {
      const mode = { balcao: "Modo Balcão", comanda: "Comandas", venda: "Venda rápida", jogos: "Jogos" }[describeMode()];
      const examples = {
        caixa: ["Abri Venda rápida e tentei ler o código do produto", "Ver o produto na lista da venda"],
        comandas: ["Abri a comanda e selecionei Pagamento parcial", "Registrar o valor sem encerrar a comanda"],
        compras: ["Abri Compras e filtrei pelo fornecedor", "Conferir o custo de uma reposição"],
        fornecedores: ["Abri Novo fornecedor e preenchi o nome", "Salvar o cadastro do fornecedor"],
        clientes: ["Abri Campanhas WhatsApp e revisei a campanha", "Encontrar a opção Envio em massa"],
        relatorios: ["Selecionei Mensal e cliquei em Exportar PDF", "Baixar o PDF do período"]
      };
      const [attempt, expected] = examples[page] || ["Abri a função e cliquei no botão que preciso usar", "Concluir a ação que eu estava tentando"];
      reviewText.value = [
        "Olá, suporte CRV! Preciso de ajuda com o PDV.",
        "Tela: " + pages[page] + (mode ? " / " + mode : ""),
        "Minha dúvida: " + (lastQuestion || input.value.trim() || "[Qual função você quer usar?]").slice(0, 400),
        "O que tentei: [Ex.: " + attempt + ".]",
        "O que aconteceu: " + (lastNotice || "[Descreva o resultado ou copie o aviso exibido.]"),
        "O que eu esperava: [Ex.: " + expected + ".]"
      ].join("\n");
      showReview(true);
      if (window.matchMedia("(pointer: coarse)").matches) review.querySelector("label").focus();
      else reviewText.focus();
    });
    review.querySelector("[data-back]").addEventListener("click", () => {
      showReview(false);
      support.focus();
    });
    whatsapp.addEventListener("click", () => {
      whatsapp.href = supportUrl + "?text=" + encodeURIComponent(reviewText.value.trim());
    });

    document.addEventListener("crv:operador-alterado", () => {
      const nextKey = currentStorageKey();
      if (nextKey === storageKey) return;
      if (dialog.open) dialog.close();
      storageKey = nextKey;
      resetConversation({ restore: true });
    });
    window.sb.auth.onAuthStateChange(event => {
      if (event !== "SIGNED_OUT") return;
      if (dialog.open) dialog.close();
      removeSavedConversations();
      storageKey = "";
      resetConversation();
      launcher.hidden = true;
    });
  }
})();
