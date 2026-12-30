// ==========================================
// 🔌 SUPABASE CORE - CRV PDV
// ==========================================

(function () {

  // ==========================================
  // ⚙️ CONFIG
  // ==========================================
  const SUPABASE_URL = "https://qpytwbiiqixkitnpksna.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_9Bc3KFSsNOQ3Qc9Q9DEfCQ_GBD-_K-F";


  // ==========================================
  // 🔗 CLIENTE GLOBAL
  // ==========================================
  // Internet "conectada" que não responde: sem limite de tempo a tela ficaria
  // esperando para sempre em vez de passar para o modo sem internet.
  let confirmandoQueda = false;

  async function fetchComLimite(entrada, opcoes = {}) {
    const url = String(entrada?.url || entrada || "");
    const metodo = String(opcoes.method || "GET").toUpperCase();
    const limite = /\/(storage|functions)\/v1\//.test(url)
      ? 120000
      : metodo === "GET" || metodo === "HEAD" ? 12000 : 25000;
    const controle = new AbortController();
    const cancelar = () => controle.abort();
    const relogio = setTimeout(cancelar, limite);

    if (opcoes.signal?.aborted) cancelar();
    opcoes.signal?.addEventListener("abort", cancelar, { once: true });

    try {
      return await fetch(entrada, { ...opcoes, signal: controle.signal });
    } catch (err) {
      if (!opcoes.signal?.aborted && !confirmandoQueda && window.APP_STATUS?.supabase_ok) {
        confirmandoQueda = true;
        setTimeout(async () => {
          await testarSupabase({ silencioso: true });
          confirmandoQueda = false;
        }, 0);
      }
      throw err;
    } finally {
      clearTimeout(relogio);
      opcoes.signal?.removeEventListener("abort", cancelar);
    }
  }

  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { fetch: fetchComLimite }
  });

  window.sb = sb;

  // A biblioteca repete consultas que falham, e sem internet isso segura a tela
  // por vários segundos. Quando o aparelho já tem a cópia local (só o Caixa a
  // usa), falhar logo é melhor: a tela abre com a cópia.
  window.crvSemRepetir = consulta => {
    const temCopia = window.crvOfflineContext?.obterEscopo?.();
    return temCopia && typeof consulta.retry === "function" ? consulta.retry(false) : consulta;
  };


  // ==========================================
  // 🌐 ESTADO GLOBAL
  // ==========================================
  window.APP_STATUS = {
    online: navigator.onLine,
    supabase_ok: false,
    supabase_testado: false
  };


  // ==========================================
  // 📡 LOG PADRÃO
  // ==========================================
  function logSistema(modulo, mensagem, tipo = "info") {
    const estilos = {
      info: "color: #00bcd4",
      success: "color: #4caf50",
      error: "color: #f44336",
      warn: "color: #ff9800"
    };

    console.log(
      `%c[CRV PDV][${modulo}] ${mensagem}`,
      estilos[tipo] || estilos.info
    );
  }

  window.logSistema = logSistema;


  // ==========================================
  // 🔍 TESTE SUPABASE
  // ==========================================
  async function confirmarAcesso() {
    // Se há usuário na tela, a sessão também precisa valer. Sem isso o banco
    // responderia vazio e pareceria que o caixa e os produtos sumiram.
    if (window.USER?.id) {
      const { data, error } = await sb.auth.getSession();
      if (error) throw error;
      if (!data?.session) {
        document.dispatchEvent(new Event("crv:sessao-encerrada"));
        throw new Error("Sessão encerrada.");
      }

      // Uma pergunta só: responde se o banco está no ar e se a empresa segue liberada.
      const situacao = await sb.rpc("crv_situacao_acesso");

      if (!situacao.error) {
        if (["aguardando", "bloqueado"].includes(situacao.data)) {
          document.dispatchEvent(new CustomEvent("crv:acesso-negado", { detail: situacao.data }));
        }
        window.CRV_SESSAO_LOCAL = false;
        return;
      }

      if (!["PGRST202", "42883"].includes(situacao.error.code)) throw situacao.error;
    }

    const { error } = await sb.from("produtos").select("id").limit(1);
    if (error) throw error;
    window.CRV_SESSAO_LOCAL = false;
  }

  // Um teste por vez: uma resposta atrasada não pode desfazer um teste mais novo.
  let testeAtual = null;

  function testarSupabase(opcoes = {}) {
    testeAtual ||= executarTeste(opcoes).finally(() => { testeAtual = null; });
    return testeAtual;
  }

  async function executarTeste(opcoes) {
    const silencioso = opcoes.silencioso === true;

    try {
      if (!silencioso) {
        logSistema("SUPABASE", "Testando conexão...");
      }

      if (navigator.onLine === false) throw new Error("Sem internet.");

      let relogio;
      const limite = new Promise((_, rejeitar) => {
        relogio = setTimeout(() => rejeitar(new Error("A internet não respondeu.")), 6000);
      });

      try {
        await Promise.race([confirmarAcesso(), limite]);
      } finally {
        clearTimeout(relogio);
      }

      APP_STATUS.supabase_ok = true;
      APP_STATUS.online = navigator.onLine;
      APP_STATUS.supabase_testado = true;

      if (!silencioso) {
        logSistema("SUPABASE", "Conectado com sucesso", "success");
      }

      document.dispatchEvent(new CustomEvent("crv:supabase-status", {
        detail: { disponivel: true }
      }));

      return true;

    } catch (err) {
      APP_STATUS.supabase_ok = false;
      APP_STATUS.online = navigator.onLine;
      APP_STATUS.supabase_testado = true;

      if (!silencioso) {
        logSistema("SUPABASE", "Erro: " + err.message, "error");
      }

      document.dispatchEvent(new CustomEvent("crv:supabase-status", {
        detail: {
          disponivel: false,
          erro: err.message
        }
      }));

      return false;
    }
  }

  window.testarSupabase = testarSupabase;


  // ==========================================
  // 🌐 ONLINE / OFFLINE
  // ==========================================
  window.addEventListener("online", async () => {
    APP_STATUS.online = true;
    logSistema("REDE", "Conexão restaurada", "success");
    await testarSupabase({ silencioso: true });
    document.dispatchEvent(new Event("app:online"));
  });

  window.addEventListener("offline", () => {
    APP_STATUS.online = false;
    APP_STATUS.supabase_ok = false;
    logSistema("REDE", "Modo OFFLINE", "warn");
    document.dispatchEvent(new CustomEvent("crv:supabase-status", {
      detail: { disponivel: false }
    }));
    document.dispatchEvent(new Event("app:offline"));
  });


  // ==========================================
  // 🛟 FALLBACK (LOCAL)
  // ==========================================
  function salvarLocal(chave, dados) {
    localStorage.setItem(chave, JSON.stringify(dados));
  }

  function obterLocal(chave) {
    const data = localStorage.getItem(chave);
    return data ? JSON.parse(data) : [];
  }

  window.localDB = {
    salvar: salvarLocal,
    obter: obterLocal
  };


  // ==========================================
  // 🚀 INIT
  // ==========================================
  document.addEventListener("DOMContentLoaded", async () => {
    logSistema("APP", "Inicializando Supabase...");
    await testarSupabase();

    // Fora do ar, tenta de novo a cada 10 segundos; no ar, a cada 30.
    let voltas = 0;
    window.setInterval(() => {
      voltas++;
      if (navigator.onLine && (!APP_STATUS.supabase_ok || voltas % 3 === 0)) {
        testarSupabase({ silencioso: true });
      }
    }, 10000);
  });

})();
