(() => {
  "use strict";

  // Preencha com a URL HTTPS do Web Service criado para o Assistente CRV PDV.
  const webService = "https://assistente-crv-pdv.onrender.com";
  const version = "1";
  const awakeImage = "assets/pdv_assistente.png";
  const restingImage = "assets/pdv_assistente_repouso.png";
  const supportUrl = "https://wa.me/5515997021387";
  const pages = {
    dashboard: "Dashboard", caixa: "Caixa / PDV", agenda: "Agenda", comandas: "Comandas",
    produtos: "Produtos", clientes: "Clientes", vendas: "Vendas",
    relatorios: "Relatórios", configuracoes: "Configurações"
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
  document.head.append(stylesheet);

  function mount() {
    if (!window.APP_EMPRESA_ID) return;

    const root = document.createElement("div");
    root.id = "crvAssistente";
    root.innerHTML = [
      '<button type="button" class="crv-assistente-launcher" aria-label="Abrir Assistente CRV PDV" title="Assistente CRV PDV" aria-haspopup="dialog" aria-controls="crvAssistenteDialog" aria-expanded="false">',
      '<img class="crv-assistente-rest" src="' + restingImage + '" alt="" width="52" height="52">',
      '<img class="crv-assistente-awake" src="' + awakeImage + '" alt="" width="52" height="52">',
      '</button>',
      '<dialog id="crvAssistenteDialog" class="crv-assistente-dialog" aria-labelledby="crvAssistenteTitle">',
      '<header class="crv-assistente-header">',
      '<img src="' + awakeImage + '" alt="" width="48" height="48">',
      '<h2 id="crvAssistenteTitle">Assistente CRV PDV</h2>',
      '<button type="button" class="crv-assistente-close" aria-label="Fechar assistente" autofocus>×</button>',
      '</header>',
      '<div class="crv-assistente-messages" role="log" aria-live="polite" aria-label="Conversa"></div>',
      '<section class="crv-assistente-review" aria-labelledby="crvAssistenteSupportLabel" hidden>',
      '<label id="crvAssistenteSupportLabel" for="crvAssistenteResumo">Revise o resumo para o suporte</label>',
      '<textarea id="crvAssistenteResumo" rows="6" maxlength="1800"></textarea>',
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
      '<textarea id="crvAssistentePergunta" rows="2" maxlength="1500" placeholder="Digite sua pergunta…" aria-describedby="crvAssistentePrivacy" required></textarea>',
      '<button type="submit">Enviar</button>',
      '</form>',
      '<p class="crv-assistente-privacy" id="crvAssistentePrivacy">Descreva a dúvida sem senhas ou dados de clientes.</p>',
      '</dialog>'
    ].join("");

    const launcher = root.querySelector(".crv-assistente-launcher");
    const dialog = root.querySelector("dialog");
    const log = root.querySelector(".crv-assistente-messages");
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
    const headerActions = page === "caixa" ? document.querySelector(".topbar-actions") : null;
    const existingModal = () => document.querySelector("dialog[open]");

    document.body.append(root);
    if (headerActions) {
      launcher.classList.add("crv-assistente-launcher-inline");
      headerActions.insertBefore(launcher, headerActions.querySelector(".topbar-avatar"));
    }

    let history = [];
    let pending = null;
    let failed = null;
    let lastQuestion = "";
    let lastDetail = "";
    let previousFocus = null;
    let warmth = null;
    let readyUntil = 0;

    function addMessage(kind, text) {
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
      log.append(item);
      log.scrollTop = log.scrollHeight;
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
    }

    function describeMode() {
      if (page !== "caixa") return "";
      if (document.body.classList.contains("caixa-modo-balcao")) return "balcao";
      return document.querySelector(".pdv-mode-switch .active")?.dataset.mode || "";
    }

    function visibleControls() {
      const controls = {
        balcaoCliente: "Vincular cliente", balcaoEspera: "Em espera", balcaoUltimaVenda: "Última venda",
        balcaoAtalhos: "Atalhos", balcaoDividir: "Dividir pagamento"
      };
      if (page === "clientes") controls.btnCampanhasWhatsApp = "Campanhas WhatsApp";
      return Object.entries(controls).filter(([id]) => {
        const element = document.getElementById(id);
        return element?.getClientRects().length && getComputedStyle(element).visibility === "visible";
      }).map(([, label]) => label);
    }

    function prepareService() {
      if (Date.now() < readyUntil) return Promise.resolve();
      if (warmth) return warmth.promise;

      const controller = new AbortController();
      const task = { controller };
      warmth = task;
      task.promise = (async () => {
        const deadline = Date.now() + 75_000;
        while (Date.now() < deadline && online()) {
          controller.signal.throwIfAborted();
          try {
            const remaining = deadline - Date.now();
            if (remaining <= 0) break;
            const response = await fetch(baseUrl + "/ping", {
              cache: "no-store",
              signal: AbortSignal.any([controller.signal, AbortSignal.timeout(Math.min(9000, remaining))])
            });
            const data = response.ok ? await response.json().catch(() => null) : null;
            if (data?.status === "ok") {
              readyUntil = Date.now() + 120_000;
              return;
            }
          } catch {
            controller.signal.throwIfAborted();
          }
          await new Promise(resolve => setTimeout(resolve, 2500));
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
        inicializacao: "O assistente ainda está iniciando. Você pode tentar de novo com a mesma pergunta.",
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
      const controller = new AbortController();
      pending = controller;
      failed = null;
      retry.hidden = true;
      lastQuestion = question;
      lastDetail = "";
      if (!reuse) addMessage("user", question);
      input.value = "";
      setBusy(true);
      updateStatus("Preparando o assistente…", true);
      let slowShown = false;
      const slow = setTimeout(() => {
        slowShown = true;
        if (pending === controller) updateStatus("Isso pode levar alguns instantes. Sua pergunta continua aqui.", true);
      }, 12_000);
      const mode = describeMode();
      const controls = visibleControls();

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
        updateStatus(slowShown
          ? "Consultando a base do CRV PDV… Isso pode levar alguns instantes. Sua pergunta continua aqui."
          : "Consultando a base do CRV PDV…", true);
        const response = await fetch(baseUrl + "/api/chat", {
          method: "POST",
          cache: "no-store",
          redirect: "error",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ mensagem: question, empresaId, tela: page, modo: mode, controles: controls, historico: history }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(55_000)])
        });
        const dataReply = await response.json().catch(() => null);
        if (!response.ok || typeof dataReply?.resposta !== "string" || !dataReply.resposta.trim()) {
          throw new Error(dataReply?.codigo || "indisponivel");
        }
        controller.signal.throwIfAborted();
        lastDetail = dataReply.resposta;
        addMessage("assistant", lastDetail);
        history = [...history, { role: "user", content: question }, { role: "assistant", content: lastDetail.slice(0, 1500) }].slice(-6);
        support.classList.toggle("is-recommended", dataReply.suporte === true);
        updateStatus();
      } catch (error) {
        if (controller.signal.aborted) return;
        const code = online() ? error.message : "offline";
        if (code === "indisponivel" || code === "inicializacao" || !online()) readyUntil = 0;
        failed = question;
        lastDetail = failureText(code);
        retry.hidden = ["configuracao", "acesso", "sessao"].includes(code);
        support.classList.add("is-recommended");
        updateStatus(lastDetail);
      } finally {
        clearTimeout(slow);
        if (pending === controller) {
          pending = null;
          setBusy(false);
        }
      }
    }

    function showReview(show) {
      review.hidden = !show;
      form.hidden = show;
      actions.hidden = show;
      log.hidden = show;
      root.querySelector(".crv-assistente-privacy").hidden = show;
    }

    function resetConversation() {
      pending?.abort();
      pending = null;
      history = [];
      failed = null;
      retry.hidden = true;
      lastQuestion = "";
      lastDetail = "";
      input.value = "";
      reviewText.value = "";
      log.replaceChildren();
      addMessage("assistant", "Olá! Como posso ajudar você a usar o CRV PDV?");
      updateStatus();
      setBusy(false);
      support.classList.remove("is-recommended");
      showReview(false);
    }

    resetConversation();

    launcher.addEventListener("pointerdown", () => {
      previousFocus = document.activeElement;
    });
    launcher.addEventListener("click", () => {
      if (existingModal()) return;
      previousFocus ||= document.activeElement;
      dialog.showModal();
      launcher.setAttribute("aria-expanded", "true");
      if (configured && online()) prepareService().catch(() => {});
      if (!configured && !pending) updateStatus(failureText("configuracao"));
    });
    dialog.addEventListener("close", () => {
      launcher.setAttribute("aria-expanded", "false");
      if (review.hidden === false) showReview(false);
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
    root.querySelector(".crv-assistente-close").addEventListener("click", () => dialog.close());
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
    retry.addEventListener("click", () => ask(failed, true));
    support.addEventListener("click", () => {
      const mode = { balcao: "Modo Balcão", comanda: "Comandas", venda: "Venda rápida", jogos: "Jogos" }[describeMode()];
      reviewText.value = [
        "Olá, suporte CRV! Preciso de ajuda com o CRV PDV.",
        "Tela: " + pages[page] + (mode ? " / " + mode : ""),
        "Dúvida ou ação tentada: " + (lastQuestion || input.value.trim() || "[descreva o que tentou]").slice(0, 850),
        "Aviso ou orientação recebida: " + (lastDetail || "[informe o aviso, se houver]").slice(0, 700)
      ].join("\n");
      showReview(true);
      reviewText.focus();
    });
    review.querySelector("[data-back]").addEventListener("click", () => {
      showReview(false);
      support.focus();
    });
    whatsapp.addEventListener("click", () => {
      whatsapp.href = supportUrl + "?text=" + encodeURIComponent(reviewText.value.trim());
    });

    document.addEventListener("crv:operador-alterado", () => {
      if (dialog.open) dialog.close();
      resetConversation();
    });
    window.sb.auth.onAuthStateChange(event => {
      if (event !== "SIGNED_OUT") return;
      if (dialog.open) dialog.close();
      resetConversation();
      launcher.hidden = true;
    });
  }
})();
