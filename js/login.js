// ======================================================
// CRV PDV — ACESSO
// Um login só. Conta nova espera a liberação da CRV, e quem
// garante isso é o banco (crv_situacao_acesso e get_empresa_id).
// ======================================================
(function () {
  const WHATSAPP = "5515997021387";
  const el = id => document.getElementById(id);
  const telas = ["loginForm", "cadastroForm", "recuperarForm", "painelLiberacao", "carregando"];
  const aviso = el("aviso");

  // Lido agora, porque o Supabase limpa o endereço depois de usar o link do e-mail.
  const retorno = new URLSearchParams(
    `${location.search.replace("?", "")}&${location.hash.replace("#", "")}`
  );
  const veioDoEmail = retorno.has("access_token") || retorno.get("type") === "signup";
  const erroDoEmail = retorno.get("error_code") || retorno.get("error");

  let ocupado = false;

  function mostrar(tela) {
    telas.forEach(id => { el(id).hidden = id !== tela; });
  }

  function avisar(texto, tipo = "erro") {
    aviso.textContent = texto || "";
    aviso.dataset.tipo = tipo;
    aviso.hidden = !texto;
  }

  function trocarTela(tela) {
    avisar("");
    mostrar(tela);
    el(tela).querySelector("input")?.focus();
  }

  async function comBotao(botao, texto, tarefa) {
    if (ocupado) return;
    ocupado = true;
    const original = botao.textContent;
    botao.disabled = true;
    botao.textContent = texto;

    try {
      await tarefa();
    } catch (err) {
      console.error("[CRV PDV][ACESSO]", err);
      avisar("Não foi possível concluir agora. Confira a internet e tente de novo.");
    } finally {
      ocupado = false;
      botao.disabled = false;
      botao.textContent = original;
    }
  }

  // ===== ENTRADA NO SISTEMA =====
  function abrirSistema() {
    if (window.APP_EMPRESA?.configuracao_inicial_concluida === false) {
      sessionStorage.setItem("crv_primeira_configuracao", "1");
      location.href = "configuracoes.html";
      return;
    }

    location.href = window.crvPreferenciasCaixa?.destinoLogin() || "dashboard.html";
  }

  function acessoNegado() {
    return ["aguardando", "bloqueado"].includes(window.CRV_SITUACAO);
  }

  function mostrarLiberacao() {
    const bloqueado = window.CRV_SITUACAO === "bloqueado";
    const email = window.USER?.email || "";

    el("liberacaoTitulo").textContent = bloqueado
      ? "Acesso pausado"
      : "Conta criada. Falta a liberação.";
    el("liberacaoTexto").textContent = bloqueado
      ? "Seus dados continuam guardados. Fale com a CRV para voltar a usar o sistema."
      : "A CRV libera cada conta pessoalmente. Mande uma mensagem para combinar o início do uso.";
    el("liberacaoEmail").textContent = email;
    el("liberacaoWhatsapp").href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
      bloqueado
        ? `Olá! Meu acesso ao CRV PDV está pausado e quero reativar. Minha conta: ${email}`
        : `Olá! Criei minha conta no CRV PDV e quero liberar o acesso. Minha conta: ${email}`
    )}`;
    mostrar("painelLiberacao");
    el("liberacaoTitulo").focus({ preventScroll: true });
  }

  // Quem já está conectado entra direto. O intervalo evita vaivém entre as telas
  // quando a internet falha logo depois de abrir o sistema.
  function podeEntrarSozinho() {
    const ultima = Number(sessionStorage.getItem("crv-entrada-automatica") || 0);
    if (Date.now() - ultima < 20000) return false;
    sessionStorage.setItem("crv-entrada-automatica", String(Date.now()));
    return true;
  }

  document.addEventListener("crv:sessao-verificada", () => {
    if (ocupado) return;

    if (veioDoEmail || erroDoEmail) history.replaceState(null, "", "login.html");

    if (window.USER && acessoNegado()) {
      if (veioDoEmail) avisar("E-mail confirmado.", "ok");
      mostrarLiberacao();
      return;
    }

    if (window.USER && window.APP_EMPRESA_ID && podeEntrarSozinho()) {
      mostrar("carregando");
      abrirSistema();
      return;
    }

    if (erroDoEmail) {
      avisar("Este link venceu ou já foi usado. Entre com seu e-mail e senha ou peça um link novo.");
    } else if (veioDoEmail) {
      avisar("E-mail confirmado. Agora é só entrar.", "ok");
    }
  });

  // ===== LOGIN =====
  el("loginForm").addEventListener("submit", evento => {
    evento.preventDefault();
    avisar("");

    const email = el("email").value.trim();
    const senha = el("password").value;

    if (!email || !senha) {
      avisar("Preencha o e-mail e a senha.");
      return;
    }

    comBotao(el("btnLogin"), "Entrando…", async () => {
      if (!await window.auth.login(email, senha)) {
        avisar(window.auth.erroLogin());
        return;
      }

      await window.auth.verificarSessao();

      if (acessoNegado()) mostrarLiberacao();
      else abrirSistema();
    });
  });

  // ===== CADASTRO =====
  el("cadastroForm").addEventListener("submit", evento => {
    evento.preventDefault();
    avisar("");

    const nome = el("cadNome").value.trim();
    const email = el("cadEmail").value.trim();
    const senha = el("cadSenha").value;
    const dominio = email.split("@")[1]?.toLowerCase();

    if (!nome || !email || !senha) {
      avisar("Preencha nome, e-mail e senha.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ||
        ["teste.com", "test.com", "email.com", "exemplo.com", "example.com"].includes(dominio)) {
      avisar("Digite um e-mail que você consiga abrir. O link de confirmação vai para ele.");
      return;
    }

    if (senha.length < 6) {
      avisar("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }

    comBotao(el("btnCadastro"), "Criando…", async () => {
      const resposta = await window.auth.cadastrarConta(nome, email, senha);

      if (!resposta.ok) {
        avisar(resposta.mensagem);
        return;
      }

      el("cadastroForm").reset();

      if (resposta.entrou) {
        await window.auth.verificarSessao();
        if (acessoNegado()) mostrarLiberacao();
        else abrirSistema();
        return;
      }

      el("email").value = email;
      mostrar("loginForm");
      avisar(resposta.mensagem, "ok");
    });
  });

  // ===== RECUPERAR SENHA =====
  el("recuperarForm").addEventListener("submit", evento => {
    evento.preventDefault();
    avisar("");

    const email = el("recEmail").value.trim();
    if (!email) {
      avisar("Informe seu e-mail.");
      return;
    }

    comBotao(el("btnEnviarRecuperacao"), "Enviando…", async () => {
      const resposta = await window.auth.enviarRecuperacaoSenha(email);
      avisar(
        resposta.ok
          ? "Se este e-mail tiver conta, o link chega em alguns minutos. Olhe também o spam."
          : resposta.mensagem,
        resposta.ok ? "ok" : "erro"
      );
    });
  });

  // ===== LIBERAÇÃO =====
  async function verificarLiberacao(silencioso) {
    await window.auth.verificarSessao();

    if (window.USER && window.APP_EMPRESA_ID && !acessoNegado()) {
      abrirSistema();
      return;
    }

    if (!window.USER) {
      mostrar("loginForm");
      avisar("Sua sessão terminou. Entre de novo.");
      return;
    }

    if (!silencioso) avisar("Ainda não foi liberado. Se já combinou com a CRV, aguarde um pouco.");
  }

  el("btnVerificarLiberacao").addEventListener("click", evento => {
    avisar("");
    comBotao(evento.currentTarget, "Verificando…", () => verificarLiberacao(false));
  });

  // Voltou do WhatsApp para cá: confere sozinho.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || el("painelLiberacao").hidden || ocupado) return;
    verificarLiberacao(true).catch(() => {});
  });

  el("btnOutraConta").addEventListener("click", evento => {
    comBotao(evento.currentTarget, "Saindo…", async () => {
      await window.sb.auth.signOut({ scope: "local" });
      window.USER = null;
      window.CRV_SITUACAO = null;
      trocarTela("loginForm");
    });
  });

  // ===== TROCAS DE TELA =====
  el("btnMostrarCadastro").addEventListener("click", () => trocarTela("cadastroForm"));
  el("btnEsqueciSenha").addEventListener("click", () => {
    el("recEmail").value = el("email").value.trim();
    trocarTela("recuperarForm");
  });
  document.querySelectorAll("[data-voltar-login]").forEach(botao =>
    botao.addEventListener("click", () => trocarTela("loginForm")));

  document.querySelectorAll("[data-ver-senha]").forEach(botao => {
    const campo = el(botao.dataset.verSenha);
    botao.addEventListener("click", () => {
      const ver = campo.type === "password";
      campo.type = ver ? "text" : "password";
      botao.textContent = ver ? "Ocultar" : "Mostrar";
      botao.setAttribute("aria-pressed", String(ver));
    });
  });

  if (new URLSearchParams(location.search).has("cadastro")) mostrar("cadastroForm");
})();
