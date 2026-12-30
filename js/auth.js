// ==========================================
// 🔐 AUTH - CRV PDV
// ==========================================

(function () {

  // ==========================================
  // 🧠 ESTADO GLOBAL
  // ==========================================
  window.USER = null;
  window.APP_USER = null;
  window.APP_EMPRESA_ID = null;


  // ==========================================
  // 📡 LOG
  // ==========================================
  function log(msg, tipo = "info") {
    if (window.logSistema) {
      logSistema("AUTH", msg, tipo);
    } else {
      console.log("[AUTH]", msg);
    }
  }

async function aguardarEmpresaCRV(timeoutMs = 10000) {
  const inicio = Date.now();

  while (Date.now() - inicio < timeoutMs) {
    if (window.APP_EMPRESA_ID && window.APP_USER) {
      return true;
    }

    await new Promise(resolve => setTimeout(resolve, 150));
  }

  return false;
}

  // ==========================================
  // 🔍 VERIFICAR SESSÃO
  // ==========================================
// Usuário da sessão guardada neste navegador, mesmo com o token vencido.
// Serve só para continuar operando sem internet; o servidor valida tudo depois.
function usuarioSessaoSalva() {
  try {
    const chave = sb.auth.storageKey ||
      Object.keys(localStorage).find(item => /^sb-.+-auth-token$/.test(item));
    const sessao = JSON.parse(localStorage.getItem(chave) || "null");
    return sessao?.user?.id && sessao.refresh_token ? sessao.user : null;
  } catch (err) {
    return null;
  }
}

function continuarSemInternet() {
  const usuario = usuarioSessaoSalva();
  if (!usuario) return false;

  USER = usuario;
  window.USER = usuario;

  if (!window.crvOfflineContext?.restaurarContexto(usuario.id)) {
    USER = null;
    window.USER = null;
    return false;
  }

  window.CRV_SESSAO_LOCAL = true;
  log("Sem internet: acesso mantido pela sessão deste aparelho.", "warn");
  return true;
}

async function obterSessao() {
  // Com o token vencido, o Supabase insiste por até 30 segundos sem internet.
  let relogio;
  const limite = new Promise((_, rejeitar) => {
    relogio = setTimeout(() => rejeitar(new Error("A internet não respondeu.")), 5000);
  });

  try {
    return await Promise.race([sb.auth.getSession(), limite]);
  } finally {
    clearTimeout(relogio);
  }
}

async function verificarSessao() {
  if (navigator.onLine === false && !paginaPublica() && continuarSemInternet()) return;

  try {
    const { data, error } = await obterSessao();

    if (error) throw error;

    if (data?.session) {
      USER = data.session.user;
      window.USER = USER;

      try {
        await sb.rpc("garantir_empresa_usuario", {
          p_nome: USER.user_metadata?.nome || USER.email,
          p_email: USER.email
        });

        const { data: usuarioSistema, error: userError } = await sb
          .from("usuarios")
          .select(`
            *,
            empresas:empresa_id (
              id,
              nome,
              nome_fantasia,
              tipo_negocio,
              configuracao_inicial_concluida,
              configuracao_obrigatoria,
              logo_url
            )
          `)
          .eq("id", USER.id)
          .single();

        if (userError) throw userError;

        window.APP_USER = usuarioSistema;
        window.APP_EMPRESA_ID = usuarioSistema.empresa_id;
        window.APP_EMPRESA = usuarioSistema.empresas || null;

        window.crvOfflineContext?.salvarContexto({
          user: USER,
          usuario: usuarioSistema,
          empresa: usuarioSistema.empresas || null
        });

        log("Empresa carregada: " + APP_EMPRESA_ID, "success");
      } catch (contextError) {
        const contexto = window.crvOfflineContext?.restaurarContexto(USER.id);

        if (!contexto) {
          throw contextError;
        }

        log(
          "Contexto da empresa restaurado com segurança do cache local.",
          "warn"
        );
      }
    } else {
      USER = null;
      window.APP_USER = null;
      window.APP_EMPRESA_ID = null;
      window.APP_EMPRESA = null;

      log("Nenhuma sessão encontrada", "warn");
    }
  } catch (err) {
    // Chega aqui só por falha de rede ou de leitura; sessão recusada vem sem erro.
    if (!paginaPublica() && usuarioSessaoSalva() && continuarSemInternet()) return;
    log("Erro ao verificar sessão: " + err.message, "error");
  }
}

  // ==========================================
  // 🔑 LOGIN
  // ==========================================
  async function login(email, senha) {
    try {
      log("Tentando login...");

      const { data, error } = await sb.auth.signInWithPassword({
        email,
        password: senha
      });

      if (error) throw error;

      USER = data.user;

      // E-mail e senha corretos identificam a conta principal.
      window.crvLimparOperadorAtual?.();

      log("Login realizado com sucesso", "success");

      return true;

    } catch (err) {
      log("Erro no login: " + err.message, "error");
      return false;
    }
  }


async function cadastrarConta(nome, email, senha) {
  try {
    log("Verificando e-mail antes do cadastro...");

    const emailNormalizado = String(email || "").trim().toLowerCase();

    const { data: usuarioExistente, error: erroUsuarioExistente } = await sb
      .from("usuarios")
      .select("id, email")
      .ilike("email", emailNormalizado)
      .maybeSingle();

    if (erroUsuarioExistente) {
      throw erroUsuarioExistente;
    }

    if (usuarioExistente) {
      return {
        ok: false,
        mensagem: "Este e-mail já está cadastrado. Faça login ou recupere sua senha."
      };
    }

    log("Criando conta...");

    const redirectTo =
      `${window.location.origin}/login.html`;

    const { data, error } = await sb.auth.signUp({
      email: emailNormalizado,
      password: senha,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          nome
        }
      }
    });

    if (error) throw error;

    return {
      ok: true,
      user: data.user,
      mensagem:
        "Conta criada. Confirme seu e-mail antes de entrar."
    };

  } catch (err) {
    log(
      "Erro no cadastro: " + err.message,
      "error"
    );

    return {
      ok: false,
      mensagem:
        err.message || "Erro ao criar conta."
    };
  }
}

async function enviarRecuperacaoSenha(email) {
  try {
    if (!email) {
      return {
        ok: false,
        mensagem: "Informe seu e-mail para recuperar a senha."
      };
    }

    const redirectTo =
      `${window.location.origin}/nova-senha.html`;

    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo
    });

    if (error) throw error;

    return {
      ok: true,
      mensagem: "Enviamos um link de redefinição para seu e-mail."
    };

  } catch (err) {
    return {
      ok: false,
      mensagem: err.message || "Erro ao enviar link de recuperação."
    };
  }
}

  // ==========================================
  // 🚪 LOGOUT
  // ==========================================
  async function logout() {
    try {
      await sb.auth.signOut({ scope: "local" });
      window.crvLimparOperadorAtual?.();

      USER = null;

      log("Logout realizado", "success");

      // redirecionamento opcional
      window.location.href = "login.html";

    } catch (err) {
      log("Erro no logout: " + err.message, "error");
    }
  }


  // ==========================================
  // 🔒 PROTEGER PÁGINA
  // ==========================================
  async function protegerPagina() {
    await verificarSessao();

    if (!USER) {
      log("Acesso bloqueado - redirecionando", "warn");
      window.location.href = "login.html";
    }
  }


  // ==========================================
  // 🌍 EXPOR GLOBAL
  // ==========================================
window.auth = {
  login,
  cadastrarConta,
  enviarRecuperacaoSenha,
  logout,
  verificarSessao,
  protegerPagina,
  aguardarEmpresaCRV
};

window.aguardarEmpresaCRV = aguardarEmpresaCRV;

  // ==========================================
  // 🔒 PROTEÇÃO AUTOMÁTICA DE ROTAS
  // ==========================================
  function paginaPublica() {
    const paginasPublicas = [
      "",
      "index.html",
      "login.html",
      "cadastro.html",
      "nova-senha.html",
      "recuperar-senha.html",
      "esqueci-senha.html"
    ];

    const paginaAtual =
      window.location.pathname.split("/").pop() || "login.html";

    return paginasPublicas.includes(paginaAtual);
  }


  // ==========================================
  // 🚀 INIT
  // ==========================================
  document.addEventListener("crv:sessao-encerrada", () => {
    if (paginaPublica() || usuarioSessaoSalva()) return;
    log("Sessão encerrada pelo servidor", "warn");
    window.location.href = "login.html";
  });

  document.addEventListener("DOMContentLoaded", async () => {
    log("Inicializando módulo de autenticação...");

    await verificarSessao();

    if (!paginaPublica() && !USER) {
      log("Acesso direto bloqueado - redirecionando", "warn");
      window.location.href = "login.html";
      return;
    }
  });
})();

