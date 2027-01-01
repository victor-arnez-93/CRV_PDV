// ======================================================
// CRV PDV - CAIXA SEM INTERNET: NÃO SAIR DA TELA
// Só o Caixa funciona sem internet. Enquanto ela não volta, quem está aqui não
// vai para outra tela, para não perder a venda em andamento. Antes de bloquear,
// a conexão é conferida na hora: com internet boa, ninguém fica preso.
// ======================================================
window.crvTravaCaixa = (() => {
  const CHAVE_CHEGADA = "crv-tela-sem-internet";
  let dialogo = null;
  let verificando = false;
  let guarda = history.state?.crvTrava === true;

  function semInternet() {
    return navigator.onLine === false || Boolean(
      window.APP_STATUS?.supabase_testado && !window.crvNetwork.crvSistemaOnline()
    );
  }

  function fechar() {
    dialogo?.close();
  }

  // tentar: o que fazer quando a pessoa pede para conferir de novo e a internet voltou.
  function avisar(mensagem, tentar) {
    fechar();

    const atual = document.createElement("dialog");
    dialogo = atual;
    atual.className = "crv-confirmacao crv-trava";
    atual.setAttribute("aria-labelledby", "crvTravaTitulo");
    atual.setAttribute("aria-describedby", "crvTravaMensagem");
    atual.innerHTML = `
      <div class="crv-trava-icone">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20h.01M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-2-1.5M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-11.3-3.7M2 2l20 20"/>
        </svg>
      </div>
      <h2 id="crvTravaTitulo">Você está sem internet</h2>
      <p id="crvTravaMensagem"></p>
      <p class="crv-trava-situacao" role="status"></p>
      <div class="crv-confirmacao-acoes">
        <button type="button" class="btn-ghost" data-tentar>Tentar de novo</button>
        <button type="button" class="btn-secondary" data-ficar autofocus>Continuar no Caixa</button>
      </div>`;
    atual.querySelector("#crvTravaMensagem").textContent = mensagem;

    const situacao = atual.querySelector(".crv-trava-situacao");
    const botao = atual.querySelector("[data-tentar]");
    atual.querySelector("[data-ficar]").addEventListener("click", () => atual.close());
    botao.addEventListener("click", async () => {
      if (botao.getAttribute("aria-disabled") === "true") return;
      botao.setAttribute("aria-disabled", "true");
      situacao.textContent = "Conferindo a conexão…";
      const voltou = await window.crvNetwork.verificarInternet(10000);
      if (!atual.open) return;
      botao.removeAttribute("aria-disabled");
      if (!voltou) {
        situacao.textContent = "Ainda sem internet. Suas vendas continuam salvas neste aparelho.";
        return;
      }
      window.testarSupabase?.({ silencioso: true });
      atual.close();
      tentar?.();
    });
    atual.addEventListener("close", () => {
      atual.remove();
      if (dialogo === atual) dialogo = null;
    });

    document.body.append(atual);
    atual.showModal();
  }

  function mensagemPara(tela) {
    if (tela === "sair") {
      return "Para sair da conta é preciso ter conexão. Continue vendendo no Caixa: tudo fica salvo neste aparelho e é enviado quando a internet voltar.";
    }
    return `${tela ? `A tela ${tela}` : "Esta página"} precisa de conexão. Continue vendendo no Caixa: tudo fica salvo neste aparelho e as outras telas são liberadas quando a internet voltar.`;
  }

  // Responde se pode sair do Caixa agora. Se não puder, já mostra o aviso.
  async function liberar(tela, tentar) {
    if (verificando) return false;
    verificando = true;

    // Se a resposta demorar, a pessoa sabe que o clique foi recebido.
    const demora = setTimeout(() => window.crvToast?.({
      titulo: "Conferindo a conexão…",
      mensagem: "Só um instante.",
      tipo: "info",
      tempo: 4000
    }), 900);

    try {
      if (await window.crvNetwork.verificarInternet()) return true;
    } finally {
      clearTimeout(demora);
      verificando = false;
    }

    // O selo do topo ainda pode estar "online": atualiza na mesma hora.
    if (!semInternet()) window.testarSupabase?.({ silencioso: true });
    avisar(mensagemPara(tela), tentar);
    return false;
  }

  function nomeDaTela(link) {
    return link.classList.contains("nav-item") ? link.textContent.trim().replace(/\s+/g, " ") : "";
  }

  async function aoClicar(evento) {
    const link = evento.target.closest?.("a[href]");
    if (!link || evento.defaultPrevented || evento.button > 1) return;

    const destino = new URL(link.href, location.href);
    if (!/^https?:$/.test(destino.protocol) || link.hasAttribute("download")) return;
    if (destino.origin === location.origin && destino.pathname === location.pathname) {
      // Já está no Caixa: recarregar sem internet só faria perder o carrinho.
      if (semInternet()) evento.preventDefault();
      return;
    }

    const outraAba = link.target === "_blank" || evento.button === 1 ||
      evento.ctrlKey || evento.metaKey || evento.shiftKey;
    // Com internet, abrir em outra aba não tira ninguém do Caixa.
    if (outraAba && !semInternet()) return;

    evento.preventDefault();
    const abrir = () => outraAba
      ? window.open(destino.href, "_blank", "noopener")
      : location.assign(destino.href);
    if (await liberar(nomeDaTela(link), abrir)) abrir();
  }

  // ===== BOTÃO VOLTAR =====
  // Um passo extra no histórico segura o "voltar" do navegador e do celular.
  function prenderVoltar() {
    if (guarda) return;
    history.pushState({ crvTrava: true }, "");
    guarda = true;
  }

  window.addEventListener("popstate", async evento => {
    if (!guarda || evento.state?.crvTrava) return;
    guarda = false;

    if (!semInternet()) {
      history.back();
      return;
    }

    // O selo pode estar atrasado: só trava depois de conferir a conexão.
    prenderVoltar();
    if (await liberar("", null)) {
      guarda = false;
      history.go(-2);
    }
  });

  function atualizar() {
    const travado = semInternet();
    document.body.classList.toggle("crv-caixa-travado", travado);
    if (travado) prenderVoltar();
  }

  // ===== CHEGADA =====
  // A tela de sem internet traz para cá quem tentou abrir outra tela.
  function receberChegada() {
    let chegada = null;
    try {
      chegada = JSON.parse(sessionStorage.getItem(CHAVE_CHEGADA) || "null");
      sessionStorage.removeItem(CHAVE_CHEGADA);
    } catch (_) { /* Sem o registro, o Caixa abre normalmente. */ }

    if (!chegada?.nome || !/^[a-z-]+\.html$/.test(chegada.arquivo)) return;
    avisar(
      `A tela ${chegada.nome} precisa de conexão, por isso abrimos o Caixa. Você pode continuar vendendo: tudo fica salvo neste aparelho e é enviado quando a internet voltar.`,
      () => location.assign(chegada.arquivo)
    );
  }

  window.addEventListener("click", aoClicar);
  window.addEventListener("auxclick", aoClicar);
  ["crv:supabase-status", "crv:online", "crv:offline"].forEach(tipo =>
    document.addEventListener(tipo, atualizar));
  document.addEventListener("crv:online", fechar);
  document.addEventListener("DOMContentLoaded", () => {
    atualizar();
    receberChegada();
  });

  return { liberar };
})();
