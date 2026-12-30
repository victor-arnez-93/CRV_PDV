(function () {
  let avisoFilaLegadaExibido = false;

  const RPC_POR_TIPO = {
    caixa_abertura: "crv_sincronizar_abertura_caixa_offline",
    venda: "crv_registrar_venda_offline",
    caixa_fechamento: "crv_sincronizar_fechamento_caixa_offline"
  };

  function emitirStatus(estado, detalhes = {}) {
    document.dispatchEvent(new CustomEvent("crv:sync-status", {
      detail: {
        estado,
        ...detalhes
      }
    }));
  }

  function logSync(mensagem, tipo = "info") {
    if (typeof window.crvLog === "function") {
      window.crvLog("SYNC", mensagem, tipo);
      return;
    }

    console[tipo === "error" ? "error" : "log"](`[CRV PDV][SYNC] ${mensagem}`);
  }

  function obterEscopoAtual() {
    return window.crvOfflineContext?.obterEscopo?.() || null;
  }

  async function supabaseDisponivel() {
    if (!navigator.onLine || !window.sb) {
      return false;
    }

    if (typeof window.testarSupabase === "function") {
      return await window.testarSupabase({ silencioso: true });
    }

    return window.APP_STATUS?.supabase_ok === true;
  }

  // ---------------------------------------------------------
  // VERSÃO DO BANCO
  // Com o SQL "offline_caixa.sql" instalado, todas as operações do Caixa
  // funcionam sem internet. Sem ele, só abertura, venda rápida e fechamento.
  // ---------------------------------------------------------
  const chaveVersao = () => window.crvOfflineContext?.chaveEscopo?.("offline-versao-banco");

  function completo() {
    try {
      return Number(localStorage.getItem(chaveVersao()) || 0) >= 1;
    } catch (err) {
      return false;
    }
  }

  let versaoConferida = false;

  async function conferirVersaoBanco() {
    if (versaoConferida || !chaveVersao()) return;
    const { data, error } = await sb.rpc("crv_offline_versao");
    // Só um "função não existe" desliga o recurso; falha de rede mantém o que já se sabia.
    if (error && error.code !== "PGRST202" && error.code !== "42883") return;
    localStorage.setItem(chaveVersao(), String(error ? 0 : Number(data || 0)));
    versaoConferida = true;
  }

  // ---------------------------------------------------------
  // PENDÊNCIAS
  // "aguardando" segura o Caixa no modo local até a fila ir embora, para que
  // nada seja enviado fora de ordem. "recusadas" ficam guardadas e são
  // tentadas de novo, sem travar as outras.
  // ---------------------------------------------------------
  let aguardando = 0;
  let recusadas = 0;

  async function lerFila() {
    const escopo = obterEscopoAtual();
    if (!escopo || !window.crvOfflineDB) return [];
    const fila = await crvOfflineDB.obterOperacoesPendentes(escopo);
    recusadas = fila.filter(item => item.status === "erro").length;
    aguardando = fila.length - recusadas;
    return fila;
  }

  const erroDeRede = err => {
    const codigo = String(err?.code || "");
    // Erro com código do banco é resposta: a transação foi desfeita inteira.
    if (/^(08|40|53|55|57|58)/.test(codigo)) return true;
    if (/^PGRST(00|30)/.test(codigo)) return true;
    return !codigo;
  };

  async function sincronizarOperacao(item) {
    const usarCompleto = completo();
    const rpc = RPC_POR_TIPO[item.tipo];

    if (!usarCompleto && !rpc) {
      const falta = new Error("Falta rodar o SQL do Caixa sem internet no banco.");
      falta.code = "CRV01";
      throw falta;
    }

    await crvOfflineDB.atualizarOperacaoOffline(item.operacao_id, {
      status: item.status === "erro" ? "erro" : "sincronizando",
      tentativas: Number(item.tentativas || 0) + 1
    });

    const { data, error } = usarCompleto
      ? await sb.rpc("crv_sincronizar_operacao_caixa", {
          p_operacao_id: item.operacao_id,
          p_empresa_id: item.empresa_id,
          p_tipo: item.tipo,
          p_payload: {
            ...item.payload,
            ocorrido_em: item.payload?.ocorrido_em || item.payload?.venda?.data || item.criado_em,
            operador_id: item.operador_id,
            caixa_id: item.payload?.caixa_id || item.payload?.venda?.caixa_id || null
          }
        })
      : await sb.rpc(rpc, {
          p_operacao_id: item.operacao_id,
          p_empresa_id: item.empresa_id,
          p_payload: item.payload
        });

    if (error) throw error;

    await crvOfflineDB.atualizarOperacaoOffline(item.operacao_id, {
      status: "sincronizada",
      sincronizado_em: new Date().toISOString(),
      ultimo_erro: null,
      resultado: data || null
    });

    return data;
  }

  async function avisarFilaLegada(escopo) {
    if (avisoFilaLegadaExibido) {
      return;
    }

    const filaLegada = await crvOfflineDB.obterFilaOffline();
    const quantidade = filaLegada.filter(item => {
      return (
        !item.sincronizado &&
        String(item.empresa_id || "") === String(escopo.empresa_id)
      );
    }).length;

    if (!quantidade) {
      return;
    }

    avisoFilaLegadaExibido = true;
    logSync(
      `${quantidade} pendência(s) da fila antiga foram preservadas para revisão.`,
      "warn"
    );

    if (typeof window.crvToast === "function") {
      window.crvToast({
        titulo: "Pendências antigas preservadas",
        mensagem: "Operações da versão offline anterior não foram reenviadas automaticamente para evitar duplicidade.",
        tipo: "warn",
        tempo: 8000
      });
    }
  }

  async function avisarConferencia(avisos) {
    if (!avisos.length) return;
    const lista = avisos.map(texto => `<li>${String(texto)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</li>`).join("");

    if (typeof window.alertaCaixa === "function") {
      // Espera o operador terminar a confirmação que estiver aberta na tela.
      const aberta = () => ["modalConfirmCaixa", "modalSucesso"].some(id => (
        ["flex", "block"].includes(document.getElementById(id)?.style.display)
      ));
      while (aberta()) await new Promise(resolve => setTimeout(resolve, 400));
      await window.alertaCaixa(
        "Confira estes pontos",
        `Tudo foi enviado e nenhum valor foi perdido. Alguns casos precisam da sua conferência:<ul>${lista}</ul>`
      );
    }
  }

  let envioAtual = null;
  let houveQueda = navigator.onLine === false;

  function sincronizarPendencias(opcoes = {}) {
    if (envioAtual) return envioAtual;
    const silencioso = opcoes?.silencioso === true;
    // Duas abas abertas não enviam a mesma fila ao mesmo tempo.
    const executar = () => enviarFila(silencioso);
    envioAtual = (navigator.locks
      ? navigator.locks.request("crv-sync", executar)
      : executar()
    ).finally(() => { envioAtual = null; });
    return envioAtual;
  }

  async function enviarFila(silencioso) {
    const escopo = obterEscopoAtual();

    if (!escopo) return;

    let fila = await lerFila();

    if (!silencioso && !(await supabaseDisponivel())) return;

    const avisos = [];
    let sincronizadas = 0;
    let falhaRede = false;

    try {
      await conferirVersaoBanco();
      await avisarFilaLegada(escopo);

      const mostrar = !silencioso && fila.some(item => item.status !== "erro");
      const tentadas = new Set();

      if (mostrar) {
        emitirStatus("sincronizando", { pendentes: fila.length, total: fila.length });
        window.crvToast?.({
          titulo: "Sincronização iniciada",
          mensagem: `${fila.length} operação(ões) pendente(s).`,
          tipo: "info"
        });
      }

      // Relê a fila a cada volta: vendas feitas durante o envio entram também.
      for (;;) {
        const item = fila.find(op => !tentadas.has(op.operacao_id));
        if (!item) break;
        tentadas.add(item.operacao_id);

        const caixaId = item.payload?.caixa_id;
        const recusadaAntes = item.tipo === "caixa_fechamento" && !completo() && fila.some(op => (
          op.status === "erro" && op.payload?.venda?.caixa_id === caixaId
        ));

        try {
          if (recusadaAntes) {
            const espera = new Error("O fechamento espera as vendas recusadas deste caixa.");
            espera.code = "CRV02";
            throw espera;
          }
          const resultado = await sincronizarOperacao(item);
          sincronizadas++;
          avisos.push(...(resultado?.avisos || []));
        } catch (err) {
          const rede = erroDeRede(err);
          await crvOfflineDB.atualizarOperacaoOffline(item.operacao_id, {
            status: rede ? (item.status === "erro" ? "erro" : "pendente") : "erro",
            ultimo_erro: err.message || "Falha de sincronização"
          });
          logSync(err.message || "Falha de sincronização", "error");

          if (rede) {
            falhaRede = true;
            if (window.APP_STATUS?.supabase_ok) window.testarSupabase?.({ silencioso: true });
            break;
          }

          if (!silencioso && item.status !== "erro") {
            window.crvToast?.({
              titulo: "Uma operação foi recusada",
              mensagem: `${err.message || "O servidor não aceitou."} Ela continua guardada neste aparelho.`,
              tipo: "error",
              tempo: 9000
            });
          }
        }

        fila = await lerFila();
        if (mostrar && fila.length) {
          emitirStatus("sincronizando", { pendentes: fila.length, sincronizadas });
        }
      }
    } catch (err) {
      logSync(err.message || "Erro ao sincronizar", "error");
      falhaRede = true;
    }

    fila = await lerFila();
    emitirStatus(recusadas ? "erro" : aguardando ? "pendente" : "sincronizado", {
      pendentes: fila.length,
      sincronizadas
    });

    if (silencioso) {
      avisarConferencia(avisos);
      return;
    }

    if (!falhaRede && !aguardando && (sincronizadas || houveQueda)) {
      houveQueda = false;
      document.dispatchEvent(new CustomEvent("crv:sync-concluido", {
        detail: { sincronizadas }
      }));
      if (sincronizadas) {
        window.crvToast?.({
          titulo: "Sincronização concluída",
          mensagem: `${sincronizadas} operação(ões) enviada(s) com segurança.`,
          tipo: "success"
        });
      }
    }

    avisarConferencia(avisos);
  }

  document.addEventListener("crv:offline", () => { houveQueda = true; });

  document.addEventListener("crv:online", () => {
    setTimeout(sincronizarPendencias, 800);
  });

  document.addEventListener("crv:contexto-offline-pronto", () => {
    lerFila();
    setTimeout(sincronizarPendencias, 500);
  });

  document.addEventListener("crv:pendencias-alteradas", lerFila);

  document.addEventListener("DOMContentLoaded", () => {
    if (!navigator.onLine || window.CRV_SESSAO_LOCAL) houveQueda = true;
    // Pede ao navegador para não apagar as vendas guardadas quando faltar espaço.
    navigator.storage?.persist?.().catch(() => {});
    setTimeout(sincronizarPendencias, 2500);
    // Fila parada: tenta a cada 10 segundos; recusadas, a cada 30.
    let voltas = 0;
    setInterval(() => {
      voltas++;
      if (aguardando || houveQueda || (recusadas && voltas % 3 === 0)) sincronizarPendencias();
    }, 10000);
  });

  window.addEventListener("crv:forcar-sync", () => sincronizarPendencias());

  window.crvSync = {
    sincronizarPendencias,
    completo,
    lerFila,
    marcarQueda: () => { houveQueda = true; },
    aguardando: () => aguardando,
    recusadas: () => recusadas
  };
})();
