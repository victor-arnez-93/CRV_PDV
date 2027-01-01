// ===== THEME =====
(function () {

  const savedTheme =
    localStorage.getItem("crv-theme") || "dark";

  document.documentElement.setAttribute(
    "data-theme",
    savedTheme
  );

  window.CRV_THEME = savedTheme;

  document.documentElement.classList.add("crv-permissoes-carregando");

})();

let crvAppCaixaAberto = false;
let crvAppUsuarioNome = "";

function crvFmtHora(data) {
  if (!data) return "";

  const d = new Date(data);

  if (Number.isNaN(d.getTime())) return "";

  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function crvFmtDataHora(data) {
  if (!data) return "";

  const d = new Date(data);

  if (Number.isNaN(d.getTime())) return "";

  return d.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  });
}

// O nome aparece exatamente como foi digitado ("TI" não pode virar "Ti").
function crvNomeDigitado(nome) {
  return String(nome || "").trim();
}

let crvToastGlobalTimer = null;

function crvAvisoGlobal(mensagem, tipo = "alerta") {
  if (!mensagem) return;

  let toast = document.getElementById("crvToastGlobal");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "crvToastGlobal";
    toast.className = "toast-config";

    toast.innerHTML = `
      <i class="fa-solid fa-circle-info" id="crvToastGlobalIcon"></i>
      <span id="crvToastGlobalTexto"></span>
    `;

    document.body.appendChild(toast);
  }

  const texto = document.getElementById("crvToastGlobalTexto");
  const icon = document.getElementById("crvToastGlobalIcon");

  if (!texto) return;

  texto.textContent = mensagem;

  toast.classList.remove("sucesso", "erro", "alerta", "active");

  if (tipo === "erro") {
    toast.classList.add("erro");
    if (icon) icon.className = "fa-solid fa-circle-xmark";
  } else if (tipo === "sucesso") {
    toast.classList.add("sucesso");
    if (icon) icon.className = "fa-solid fa-circle-check";
  } else {
    toast.classList.add("alerta");
    if (icon) icon.className = "fa-solid fa-circle-info";
  }

  toast.classList.add("active");

  clearTimeout(crvToastGlobalTimer);

  crvToastGlobalTimer = setTimeout(() => {
    toast.classList.remove("active");
  }, 3200);
}

window.crvAvisoGlobal = crvAvisoGlobal;

function crvObterEmpresaIdGlobal() {
  if (window.APP_EMPRESA_ID) return window.APP_EMPRESA_ID;

  if (typeof APP_EMPRESA_ID !== "undefined" && APP_EMPRESA_ID) {
    return APP_EMPRESA_ID;
  }

  return null;
}

function crvChaveOfflineGlobal(sufixo) {
  return window.crvOfflineContext?.chaveEscopo?.(sufixo) || null;
}

function crvLerJSONLocal(chave) {
  if (!chave) return null;

  try {
    const bruto = localStorage.getItem(chave);
    return bruto ? JSON.parse(bruto) : null;
  } catch (err) {
    console.warn("[CRV OFFLINE] Cache local inválido.", err);
    return null;
  }
}

function crvSemConexaoGlobal() {
  return navigator.onLine === false || Boolean(
    window.CRV_SESSAO_LOCAL ||
    (window.APP_STATUS?.supabase_testado && !window.APP_STATUS.supabase_ok)
  );
}

function crvObterOperadorAtual() {
  const operadorSessao = {
    id: sessionStorage.getItem("CRV_OPERADOR_ID") || null,
    nome: sessionStorage.getItem("CRV_OPERADOR_NOME") || null,
    perfil: sessionStorage.getItem("CRV_OPERADOR_PERFIL") || null
  };

  if (operadorSessao.id || !crvSemConexaoGlobal()) {
    return operadorSessao;
  }

  const operadorOffline = crvLerJSONLocal(
    crvChaveOfflineGlobal("operador-atual")
  );

  if (!operadorOffline?.id) {
    return operadorSessao;
  }

  sessionStorage.setItem("CRV_OPERADOR_ID", operadorOffline.id);
  sessionStorage.setItem("CRV_OPERADOR_NOME", operadorOffline.nome || "");
  sessionStorage.setItem("CRV_OPERADOR_PERFIL", operadorOffline.perfil || "");

  return operadorOffline;
}

function crvLimparOperadorAtual() {
  if (window.crvOperadorDispositivo) {
    window.crvOperadorDispositivo.salvar(null);
  } else {
    // A tela de login não carrega o boot.js.
    localStorage.setItem("CRV_OPERADOR_ATIVO", JSON.stringify({ id: null }));
  }
  ["CRV_OPERADOR_ID", "CRV_OPERADOR_NOME", "CRV_OPERADOR_PERFIL"].forEach(chave => {
    sessionStorage.removeItem(chave);
  });

  const chave = crvChaveOfflineGlobal("operador-atual");
  if (chave) localStorage.removeItem(chave);
}

function crvSalvarOperadorAtual(operador) {
  sessionStorage.setItem("CRV_OPERADOR_ID", operador.id);
  sessionStorage.setItem("CRV_OPERADOR_NOME", operador.nome || "");
  sessionStorage.setItem("CRV_OPERADOR_PERFIL", operador.perfil || "");
  window.crvOperadorDispositivo?.salvar(operador);

  const chave = crvChaveOfflineGlobal("operador-atual");

  if (chave) {
    localStorage.setItem(chave, JSON.stringify({
      id: operador.id,
      nome: operador.nome || "",
      perfil: operador.perfil || ""
    }));
  }
}

window.crvLimparOperadorAtual = crvLimparOperadorAtual;
window.crvObterOperadorAtual = crvObterOperadorAtual;

// Nomes para mostrar quem fez cada ação, inclusive operadores inativos.
let crvNomesOperadoresCache = null;

async function crvCarregarNomesOperadores() {
  const empresaId = crvObterEmpresaIdGlobal();
  if (!empresaId || !window.sb || navigator.onLine === false) {
    return crvNomesOperadoresCache;
  }

  const { data, error } = await sb
    .from("operadores_internos")
    .select("id, nome")
    .eq("empresa_id", empresaId);

  if (error) {
    console.warn("[CRV OPERADORES]", error);
  } else {
    crvNomesOperadoresCache = new Map((data || []).map(item => [String(item.id), item.nome]));
  }

  return crvNomesOperadoresCache;
}

function crvNomeOperador(id) {
  if (!id) return "Conta principal";
  return crvNomesOperadoresCache?.get(String(id)) || "Operador não identificado";
}

window.crvCarregarNomesOperadores = crvCarregarNomesOperadores;
window.crvNomeOperador = crvNomeOperador;

// Registro de "quem fez o quê". Nunca impede a operação já concluída.
async function crvRegistrarAuditoria({
  modulo,
  acao,
  tabela = null,
  registroId = null,
  descricao = null,
  dadosAntes = null,
  dadosDepois = null
}) {
  if (!window.sb || navigator.onLine === false) return false;

  try {
    const { error } = await sb.rpc("registrar_auditoria", {
      p_operador_id: crvObterOperadorAtual().id,
      p_modulo: modulo,
      p_acao: acao,
      p_tabela: tabela,
      p_registro_id: registroId,
      p_descricao: descricao,
      p_dados_antes: dadosAntes,
      p_dados_depois: dadosDepois
    });

    if (error) throw error;
    return true;
  } catch (err) {
    console.warn("[CRV AUDITORIA]", err);
    return false;
  }
}

window.crvRegistrarAuditoria = crvRegistrarAuditoria;

function crvNotificarTrocaOperador(operador = null) {
  document.dispatchEvent(new CustomEvent("crv:operador-alterado", {
    detail: {
      operador: operador || crvObterOperadorAtual()
    }
  }));
}

window.CRV_PERMISSOES_OPERADOR = {
  modulos: {},
  especiais: {},
  modulosNegocio: {}
};

function crvPermissoesVazias() {
  return { modulos: {}, especiais: {}, modulosNegocio: {} };
}

function crvRestaurarPermissoesOffline() {
  const permissoes = crvLerJSONLocal(
    crvChaveOfflineGlobal("permissoes-operador")
  );

  // O cache de um operador nunca pode servir para outro.
  if (!permissoes || (permissoes.operadorId || null) !== crvObterOperadorAtual().id) {
    return null;
  }

  window.CRV_PERMISSOES_OPERADOR = permissoes;
  return permissoes;
}

function crvSalvarPermissoesOffline() {
  const chave = crvChaveOfflineGlobal("permissoes-operador");

  if (chave) {
    localStorage.setItem(
      chave,
      JSON.stringify(window.CRV_PERMISSOES_OPERADOR)
    );
  }
}

let crvCargaPermissoes = 0;

async function crvCarregarPermissoesOperadorAtual() {
  const carga = ++crvCargaPermissoes;
  const novas = crvPermissoesVazias();
  window.CRV_PERMISSOES_OPERADOR = crvPermissoesVazias();
  window.CRV_OPERADOR_INDISPONIVEL = false;

  const usarCache = () =>
    crvRestaurarPermissoesOffline() || window.CRV_PERMISSOES_OPERADOR;

  // Registro deixado por outra conta neste navegador não vale para esta.
  const registro = window.crvOperadorDispositivo?.ler();
  const conta = crvObterUserGlobal()?.id;
  if (registro?.id && registro.conta && conta && registro.conta !== conta) {
    crvLimparOperadorAtual();
  }

  const empresaId = crvObterEmpresaIdGlobal();

  if (!empresaId || !window.sb || crvSemConexaoGlobal()) {
    return usarCache();
  }

  const operador = crvObterOperadorAtual();

  const { data: empresa, error: erroEmpresa } = await crvSemRepetir(sb
    .from("empresas")
    .select("tipo_negocio")
    .eq("id", empresaId)
    .maybeSingle());

  if (erroEmpresa) {
    console.warn("[CRV PERMISSÕES][EMPRESA]", erroEmpresa);
    const permissoesSalvas = crvRestaurarPermissoesOffline();
    if (permissoesSalvas) return permissoesSalvas;
  }

  const tipoNegocio = empresa?.tipo_negocio || null;

  if (tipoNegocio) {
    const { data: modulosNegocio, error: erroModulosNegocio } = await sb
      .from("tipos_negocio_modulos")
      .select("modulo_codigo, ativo")
      .eq("tipo_negocio", tipoNegocio)
      .eq("ativo", true);

    if (erroModulosNegocio) {
      console.warn("[CRV PERMISSÕES][TIPO NEGÓCIO]", erroModulosNegocio);
    }

    (modulosNegocio || []).forEach(item => {
      novas.modulosNegocio[item.modulo_codigo] = true;
    });
  }

  // Outra carga (troca de operador) começou no meio: esta não vale mais.
  const superada = () => carga !== crvCargaPermissoes;

  if (operador.id) {
    const [cadastro, modulos, especiais] = await Promise.all([
      sb.from("operadores_internos")
        .select("id, nome, perfil, ativo")
        .eq("id", operador.id)
        .eq("empresa_id", empresaId)
        .maybeSingle(),
      sb.from("operador_permissoes")
        .select("*")
        .eq("empresa_id", empresaId)
        .eq("operador_id", operador.id),
      sb.from("operador_permissoes_especiais")
        .select("*")
        .eq("empresa_id", empresaId)
        .eq("operador_id", operador.id)
    ]);

    if (superada()) return window.CRV_PERMISSOES_OPERADOR;

    const erro = cadastro.error || modulos.error || especiais.error;
    if (erro) {
      console.warn("[CRV PERMISSÕES][OPERADOR]", erro);
      return usarCache();
    }

    if (!cadastro.data || cadastro.data.ativo === false) {
      // Desativado ou excluído: perde o acesso e nunca volta sozinho ao principal.
      crvSalvarOperadorAtual({ ...operador, perfil: "inativo" });
      window.CRV_OPERADOR_INDISPONIVEL = true;
    } else {
      crvSalvarOperadorAtual(cadastro.data);

      (modulos.data || []).forEach(item => {
        novas.modulos[item.modulo_codigo] = {
          visualizar: item.pode_visualizar === true,
          criar: item.pode_criar === true,
          editar: item.pode_editar === true,
          excluir: item.pode_excluir === true
        };
      });

      (especiais.data || []).forEach(item => {
        novas.especiais[item.permissao] = item.permitido === true;
      });
    }
  }

  if (superada()) return window.CRV_PERMISSOES_OPERADOR;

  novas.operadorId = operador.id;
  window.CRV_PERMISSOES_OPERADOR = novas;
  crvSalvarPermissoesOffline();
  return novas;
}

function crvModuloPorHref(href) {
  const texto = String(href || "").toLowerCase();

  if (texto.includes("dashboard")) return "dashboard";
  if (texto.includes("caixa")) return "caixa";
  if (texto.includes("comandas")) return "comandas";
  if (texto.includes("agenda")) return "agenda";
  if (texto.includes("vendas")) return "vendas";
  if (texto.includes("produtos") || texto.includes("fornecedores") || texto.includes("compras")) return "produtos";
  if (texto.includes("clientes")) return "clientes";
  if (texto.includes("relatorios")) return "relatorios";
  if (texto.includes("configuracoes")) return "configuracoes";

  return null;
}

function crvModuloLiberadoNoNegocio(modulo) {
  if (!modulo) return true;

  const modulosNegocio =
    window.CRV_PERMISSOES_OPERADOR?.modulosNegocio || {};

  if (!Object.keys(modulosNegocio).length) return true;

  return modulosNegocio[modulo] === true;
}

function crvOperadorPodeModulo(modulo, acao = "visualizar") {
  const operador = crvObterOperadorAtual();

  if (!crvModuloLiberadoNoNegocio(modulo)) {
    return false;
  }

  if (!operador.id) return true;
  if (operador.perfil === "admin") return true;

  const permissao =
    window.CRV_PERMISSOES_OPERADOR?.modulos?.[modulo];

  if (!permissao) return false;

  return permissao[acao] === true;
}

function crvOperadorPodeEspecial(permissao) {
  const operador = crvObterOperadorAtual();

  if (!operador.id) return true;
  if (operador.perfil === "admin") return true;

  return window.CRV_PERMISSOES_OPERADOR?.especiais?.[permissao] === true;
}

function crvBloquearElemento(el, mensagem) {
  if (!el) return;

  el.classList.add("crv-permissao-oculto");
  el.hidden = true;
  el.setAttribute("data-crv-bloqueado", "1");
  el.setAttribute("data-crv-msg-bloqueio", mensagem || "Sem permissão para esta ação.");
}

function crvLiberarElemento(el) {
  if (!el) return;

  el.classList.remove("crv-permissao-oculto");
  el.classList.remove("crv-permissao-bloqueado");
  el.hidden = false;
  el.removeAttribute("data-crv-bloqueado");
  el.removeAttribute("data-crv-msg-bloqueio");
}

function crvAplicarPermissoesInterface() {
  const linksMenu =
    document.querySelectorAll(".sidebar-nav .nav-item");

  linksMenu.forEach(link => {
    const modulo = crvModuloPorHref(link.getAttribute("href"));

    if (!modulo) return;

    if (!crvOperadorPodeModulo(modulo, "visualizar")) {
      crvBloquearElemento(
        link,
        "Operador sem permissão para acessar este módulo."
      );
    } else {
      crvLiberarElemento(link);
    }
  });

  document.querySelectorAll("[data-crv-modulo]").forEach(el => {
    const modulo = el.dataset.crvModulo;
    const acao = el.dataset.crvAcao || "visualizar";

    if (!crvOperadorPodeModulo(modulo, acao)) {
      crvBloquearElemento(
        el,
        "Operador sem permissão para esta ação."
      );
    } else {
      crvLiberarElemento(el);
    }
  });

  document.querySelectorAll("[data-crv-especial]").forEach(el => {
    const permissao = el.dataset.crvEspecial;

    if (!crvOperadorPodeEspecial(permissao)) {
      crvBloquearElemento(
        el,
        "Operador sem permissão especial para esta ação."
      );
    } else {
      crvLiberarElemento(el);
    }
  });

  document.querySelectorAll(".nav-section-label").forEach(label => {
    let proximo = label.nextElementSibling;
    let temItemVisivel = false;

    while (proximo && !proximo.classList.contains("nav-section-label")) {
      if (
        proximo.classList.contains("nav-item") &&
        !proximo.classList.contains("crv-permissao-oculto")
      ) {
        temItemVisivel = true;
        break;
      }

      proximo = proximo.nextElementSibling;
    }

    if (!temItemVisivel) {
      crvBloquearElemento(label, "");
    } else {
      crvLiberarElemento(label);
    }
  });

  document.documentElement.classList.remove("crv-permissoes-carregando");
}

function crvPrimeiraTelaPermitida() {
  const ordem = [
    "dashboard",
    "caixa",
    "comandas",
    "agenda",
    "vendas",
    "produtos",
    "clientes",
    "relatorios",
    "configuracoes"
  ];

  const rotas = {
    dashboard: "dashboard.html",
    caixa: "caixa.html",
    comandas: "comandas.html",
    agenda: "agenda.html",
    vendas: "vendas.html",
    produtos: "produtos.html",
    clientes: "clientes.html",
    relatorios: "relatorios.html",
    configuracoes: "configuracoes.html"
  };

  const modulo = ordem.find(item =>
    crvOperadorPodeModulo(item, "visualizar")
  );

  return rotas[modulo] || null;
}

function crvValidarPermissaoPaginaAtual() {
  const pagina = window.location.pathname.split("/").pop() || "dashboard.html";
  const modulo = crvModuloPorHref(pagina);

  if (!modulo) return;

  if (crvOperadorPodeModulo(modulo, "visualizar")) {
    document.documentElement.classList.remove("crv-acesso-negado");
    if (modulo === "caixa") sessionStorage.removeItem("crv-caixa-negado");
    return;
  }

  document.documentElement.classList.add("crv-acesso-negado");
  // A tela de sem internet usa isto para não mandar de volta ao Caixa.
  if (modulo === "caixa") sessionStorage.setItem("crv-caixa-negado", "1");

  const destino = crvPrimeiraTelaPermitida();

  if (!destino) {
    // Sem nenhuma tela liberada, redirecionar recarregaria a página sem parar.
    const operador = crvObterOperadorAtual();
    crvAbrirModalTrocarOperadorGlobal({
      motivo: window.CRV_OPERADOR_INDISPONIVEL
        ? `O acesso de ${operador.nome || "este operador"} foi desativado. Entre com outro operador ou com a conta principal.`
        : operador.id
          ? `${operador.nome || "Este operador"} não tem nenhuma tela liberada. Entre com outro operador ou com a conta principal.`
          : "Nenhuma tela está liberada para este tipo de negócio."
    });
    return;
  }

  crvAvisoGlobal("Operador sem permissão para acessar este módulo.", "erro");

  setTimeout(() => {
    window.location.href = destino;
  }, 700);
}

function crvInterceptarCliqueBloqueado() {
  document.addEventListener("click", event => {
    const bloqueado = event.target.closest("[data-crv-bloqueado='1']");

    if (!bloqueado) return;

    event.preventDefault();
    event.stopPropagation();

    crvAvisoGlobal(
      bloqueado.getAttribute("data-crv-msg-bloqueio") ||
      "Operador sem permissão para esta ação.",
      "erro"
    );
  }, true);
}

let crvPermissoesObserver = null;

function crvObservarMudancasInterface() {
  if (crvPermissoesObserver) {
    crvPermissoesObserver.disconnect();
  }

  crvPermissoesObserver = new MutationObserver(() => {
    clearTimeout(window.__crvPermissoesTimer);

    window.__crvPermissoesTimer = setTimeout(() => {
      crvAplicarPermissoesInterface();
    }, 80);
  });

  crvPermissoesObserver.observe(document.body, {
    childList: true,
    subtree: true
  });
}

// Troca de operador concluída nesta aba ou recebida de outra aba.
async function crvAplicarTrocaOperador() {
  await crvCarregarPermissoesOperadorAtual();
  crvAplicarPermissoesInterface();
  crvValidarPermissaoPaginaAtual();
  await crvAtualizarSaudacao();
  crvNotificarTrocaOperador();
}

window.addEventListener("storage", async event => {
  const dispositivo = window.crvOperadorDispositivo;
  if (!dispositivo || event.key !== dispositivo.CHAVE) return;

  const anterior = sessionStorage.getItem("CRV_OPERADOR_ID") || null;
  dispositivo.sincronizar();
  if ((sessionStorage.getItem("CRV_OPERADOR_ID") || null) === anterior) return;
  if (!crvObterEmpresaIdGlobal()) return;

  document.getElementById("modalTrocarOperador")?.remove();
  await crvAplicarTrocaOperador();
  crvAvisoGlobal(
    `Operador alterado em outra aba: ${crvObterOperadorAtual().nome || "conta principal"}`
  );
});

async function crvInicializarPermissoesSistema() {
  document.documentElement.classList.add("crv-permissoes-carregando");

  await crvCarregarPermissoesOperadorAtual();

  crvAplicarPermissoesInterface();
  crvValidarPermissaoPaginaAtual();
  crvInterceptarCliqueBloqueado();
  crvObservarMudancasInterface();
  document.dispatchEvent(new Event("crv:permissoes-prontas"));
}

window.crvOperadorPodeModulo = crvOperadorPodeModulo;
window.crvOperadorPodeEspecial = crvOperadorPodeEspecial;
window.crvAplicarPermissoesInterface = crvAplicarPermissoesInterface;
window.crvCarregarPermissoesOperadorAtual = crvCarregarPermissoesOperadorAtual;
window.crvInicializarPermissoesSistema = crvInicializarPermissoesSistema;

function crvObterUserGlobal() {
  if (window.USER) return window.USER;

  if (typeof USER !== "undefined" && USER) {
    return USER;
  }

  return null;
}

function crvSupabasePronto() {
  return Boolean(
    window.sb &&
    crvObterEmpresaIdGlobal()
  );
}

async function crvAguardarSupabaseGlobal() {
  let tentativas = 0;

  while (tentativas < 40) {
    if (crvSupabasePronto()) {
      return true;
    }

    await new Promise(resolve => setTimeout(resolve, 150));
    tentativas++;
  }

  return false;
}

window.crvAguardarEmpresa = async function (timeout = 5000) {
  const inicio = Date.now();

  while (
    !crvObterEmpresaIdGlobal() &&
    Date.now() - inicio < timeout
  ) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  if (!crvObterEmpresaIdGlobal()) {
    return false;
  }

  if (typeof window.crvCarregarConfiguracoesEmpresa === "function") {
    await window.crvCarregarConfiguracoesEmpresa();
  }

  return true;
};

// Caixa de outro dia mostra a data. Quem vira a madrugada trabalhando não recebe o destaque.
function crvDescreverAbertura(data) {
  const hora = crvFmtHora(data);
  if (!hora) return null;

  const abertura = new Date(data);
  if (abertura.toDateString() === new Date().toDateString()) return { texto: hora, esquecido: false };

  const dia = abertura.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return { texto: `${dia}, ${hora}`, dia, esquecido: Date.now() - abertura.getTime() > 14 * 3600000 };
}

function crvAplicarStatusCaixa(aberto, caixaData = null) {
  const caixaStatus = document.getElementById("caixaStatus");
  const statusDot = document.getElementById("statusDot");
  const statusText = document.getElementById("statusText");
  const btnDashboardCaixa = document.getElementById("btnDashboardCaixa");

  crvAppCaixaAberto = aberto === true;

  if (caixaStatus) {
    caixaStatus.classList.remove("open", "closed");
    caixaStatus.classList.add(crvAppCaixaAberto ? "open" : "closed");
  }

  if (statusDot) {
    statusDot.classList.remove("open", "closed");
    statusDot.classList.add(crvAppCaixaAberto ? "open" : "closed");
  }

  if (statusText) {
    const abertura = crvAppCaixaAberto ? crvDescreverAbertura(caixaData?.data_abertura) : null;
    const texto = !crvAppCaixaAberto
      ? "Caixa fechado"
      : abertura ? `Caixa aberto desde ${abertura.texto}` : "Caixa aberto";

    statusText.style.color = "";
    statusText.dataset.curto = !crvAppCaixaAberto
      ? "Fechado"
      : abertura?.esquecido ? `Aberto ${abertura.dia}` : "Aberto";
    if (statusText.textContent !== texto) statusText.textContent = texto;
    caixaStatus?.classList.toggle("de-outro-dia", Boolean(abertura?.esquecido));
    if (caixaStatus) {
      caixaStatus.title = abertura?.esquecido
        ? "Este caixa está aberto desde outro dia. Confira se ele deveria ter sido fechado."
        : texto;
    }
  }

  if (btnDashboardCaixa) {
    const span = btnDashboardCaixa.querySelector("span");

    if (span) {
      span.textContent = crvAppCaixaAberto ? "Ir para o Caixa" : "Abrir Caixa";
    }

    btnDashboardCaixa.title = crvAppCaixaAberto
      ? "Caixa já está aberto. Ir para o PDV."
      : "Abrir o caixa para iniciar as vendas.";
  }
}

async function crvAtualizarStatusCaixaGlobal() {
  const statusText = document.getElementById("statusText");

  if (navigator.onLine === false || window.APP_STATUS?.online === false) {
  if (statusText) {
    statusText.textContent = "Offline Ready";
    statusText.dataset.curto = "Offline";
    statusText.style.color = "#FFC857";
  }

  return;
}

  if (statusText) {
    if (!statusText.dataset.curto) statusText.dataset.curto = "Caixa";
    if (statusText.dataset.curto === "Caixa") statusText.textContent = "Verificando caixa...";
  }

  const pronto = await crvAguardarSupabaseGlobal();

if (!pronto) {
  if (navigator.onLine === false) {
    console.warn("[CRV PDV] Offline: status do caixa será lido pelo módulo local quando disponível.");
  }

  crvAplicarStatusCaixa(false);
  return;
}

  try {
    const empresaId = crvObterEmpresaIdGlobal();

    const { data, error } = await sb
      .from("caixa")
      .select("id, status, data_abertura, valor_inicial")
      .eq("empresa_id", empresaId)
      .eq("status", "aberto")
      .order("data_abertura", { ascending: false })
      .limit(1);

    if (error) throw error;

    const caixaAberto = Array.isArray(data) && data.length > 0
      ? data[0]
      : null;

    crvAplicarStatusCaixa(Boolean(caixaAberto), caixaAberto);

  } catch (err) {
    console.warn("[CRV PDV] Não foi possível atualizar status do caixa:", err.message);
    crvAplicarStatusCaixa(false);
  }
}

async function crvCarregarNomeUsuario() {
  const user = crvObterUserGlobal();

  if (user?.user_metadata?.nome) {
    return crvNomeDigitado(user.user_metadata.nome);
  }

  if (user?.nome) return crvNomeDigitado(user.nome);
  if (user?.nome_completo) return crvNomeDigitado(user.nome_completo);
  if (user?.name) return crvNomeDigitado(user.name);

  if (window.APP_USER?.nome) {
    return crvNomeDigitado(window.APP_USER.nome);
  }

  const pronto = await crvAguardarSupabaseGlobal();

  if (!pronto) {
    if (user?.email) return user.email.split("@")[0];
    return "";
  }

  try {
    const authUserId = user?.id;

    if (!authUserId) {
      if (user?.email) return user.email.split("@")[0];
      return "";
    }

    const { data, error } = await sb
      .from("usuarios")
      .select("nome, email")
      .eq("id", authUserId)
      .maybeSingle();

    if (error) throw error;

    if (data?.nome) return crvNomeDigitado(data.nome);
    if (data?.email) return data.email.split("@")[0];

    if (user?.email) return user.email.split("@")[0];

    return "";

  } catch (err) {
    console.warn("[CRV PDV] Não foi possível carregar nome do usuário:", err.message);

    if (user?.email) return user.email.split("@")[0];

    return "";
  }
}

async function crvObterNomePessoaAtual() {
  const operador = crvObterOperadorAtual();

  if (operador.id && operador.nome) {
    return crvNomeDigitado(operador.nome);
  }

  return crvCarregarNomeUsuario();
}

async function crvAtualizarSaudacao() {
  const greetEl = document.getElementById("greetingText");
  const greetDate = document.getElementById("greetingDate");

  if (greetEl) {
    const h = new Date().getHours();

    const saudacao = h < 12
      ? "Bom dia"
      : h < 18
        ? "Boa tarde"
        : "Boa noite";

    const nomePessoa = await crvObterNomePessoaAtual();
    greetEl.textContent = nomePessoa
      ? `${saudacao}, ${nomePessoa} 👋`
      : `${saudacao} 👋`;
  }

  if (greetDate) {
    greetDate.textContent = new Date().toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }
}

function crvInicializarTema() {

  const toggle = document.getElementById('themeToggle');

  const aplicarTema = (tema) => {

    document.documentElement.setAttribute(
      'data-theme',
      tema
    );

    localStorage.setItem(
      'crv-theme',
      tema
    );

    window.CRV_THEME = tema;

    toggle?.setAttribute('aria-checked', String(tema === 'dark'));
  };

  aplicarTema(
    localStorage.getItem('crv-theme') || 'dark'
  );

  if (!toggle) return;

  toggle.addEventListener('click', () => {

    const temaAtual =
      document.documentElement.getAttribute('data-theme') || 'dark';

    const novoTema =
      temaAtual === 'dark'
        ? 'light'
        : 'dark';

    aplicarTema(novoTema);
  });
}

function crvCriarRotuloSidebar(titulo, itens, rotaPreferencias = itens[0].getAttribute("href")) {
  if (itens.length < 2) {
    const label = document.createElement("span");
    label.className = "nav-section-label";
    label.textContent = titulo;
    return label;
  }

  const chave = "crv-menu-" + rotaPreferencias.replace(".html", "");
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "nav-section-label nav-section-toggle";
  const nome = document.createElement("span");
  nome.textContent = titulo;
  botao.append(nome);
  botao.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
  itens.forEach((item, indice) => {
    item.id ||= chave + "-" + indice;
  });
  botao.setAttribute("aria-controls", itens.map(item => item.id).join(" "));

  const aplicar = aberto => {
    botao.setAttribute("aria-expanded", String(aberto));
    itens.forEach(item => item.classList.toggle("nav-item-recolhido", !aberto));
  };
  aplicar(itens.some(item => item.classList.contains("active")) || localStorage.getItem(chave) !== "recolhido");
  botao.addEventListener("click", () => {
    const aberto = botao.getAttribute("aria-expanded") !== "true";
    aplicar(aberto);
    localStorage.setItem(chave, aberto ? "aberto" : "recolhido");
  });
  return botao;
}

function crvOrganizarSidebarPorSecoes() {
  const nav = document.querySelector(".sidebar-nav");

  if (!nav) return;

  const secoes = [
    {
      titulo: "Visão geral",
      rotas: ["dashboard.html"]
    },
    {
      titulo: "Operação",
      rotas: ["caixa.html"]
    },
    {
      titulo: "Cadastros",
      rotas: ["agenda.html", "clientes.html", "comandas.html", "fornecedores.html", "produtos.html"]
    },
    {
      titulo: "Gestão",
      rotas: ["compras.html", "relatorios.html", "vendas.html"],
      rotaPreferencias: "vendas.html"
    },
    {
      titulo: "Sistema",
      rotas: ["configuracoes.html"]
    }
  ];

  const novosLinks = [
    ["fornecedores.html", "truck", "Fornecedores"],
    ["compras.html", "shopping-bag", "Compras"]
  ].filter(([rota]) => !nav.querySelector(`[href="${rota}"]`));
  if (novosLinks.length) {
    nav.insertAdjacentHTML("beforeend", novosLinks.map(([rota, icone, rotulo]) =>
      `<a href="${rota}" class="nav-item"><i data-lucide="${icone}" class="nav-icon"></i>${rotulo}</a>`
    ).join(""));
    window.lucide?.createIcons();
  }

  const itens = Array.from(nav.querySelectorAll(".nav-item"));
  const itensPorRota = new Map();

  itens.forEach(item => {
    const href = item.getAttribute("href") || "";
    const rota = href.split("/").pop().split(/[?#]/)[0];

    if (rota) itensPorRota.set(rota, item);
  });

  nav.querySelectorAll(".nav-section-head, .nav-section-label").forEach(el => {
    el.remove();
  });

  const itensOrganizados = new Set();

  secoes.forEach(secao => {
    const itensSecao = secao.rotas
      .map(rota => itensPorRota.get(rota))
      .filter(Boolean);

    if (!itensSecao.length) return;

    nav.appendChild(crvCriarRotuloSidebar(secao.titulo, itensSecao, secao.rotaPreferencias));

    itensSecao.forEach(item => {
      nav.appendChild(item);
      itensOrganizados.add(item);
    });
  });

  const itensFuturos = itens.filter(item => !itensOrganizados.has(item));

  if (itensFuturos.length) {
    const label = document.createElement("span");
    label.className = "nav-section-label";
    label.textContent = "Mais";
    nav.appendChild(label);

    itensFuturos.forEach(item => nav.appendChild(item));
  }
}

function crvInicializarSidebarMobile() {
  const btnMenu = document.getElementById('btnMenu');
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');

  if (!btnMenu || !sidebar || !overlay) return;

  btnMenu.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    overlay.classList.toggle('open');
  });

  overlay.addEventListener('click', () => {
    sidebar.classList.remove('open');
    overlay.classList.remove('open');
  });
}

function crvInicializarSidebarDesktop() {
  const shell = document.querySelector(".app-shell");
  const sidebar = document.getElementById("sidebar");
  const nav = sidebar?.querySelector(".sidebar-nav");

  if (!shell || !sidebar || !nav) return;

  let toggle = document.getElementById("sidebarToggle");

  if (!toggle) {
    toggle = document.createElement("button");
    toggle.className = "sidebar-toggle";
    toggle.id = "sidebarToggle";
    toggle.type = "button";
  }

  // Logo, nome e botão ficam parados; só a lista do menu rola.
  sidebar.querySelector(".sidebar-logo")?.append(toggle);
  const rodape = sidebar.querySelector(":scope > .sidebar-footer");
  if (rodape) nav.append(rodape);

  const aplicar = (collapsed) => {
    shell.classList.toggle("sidebar-collapsed", collapsed);
    localStorage.setItem("crv-sidebar-collapsed", collapsed ? "1" : "0");
    toggle.title = collapsed ? "Abrir menu" : "Recolher menu";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    nav.querySelectorAll(".nav-section-toggle").forEach(botao => { botao.tabIndex = collapsed ? -1 : 0; });
    window.crvAjustarTopo?.();

    const iconName = collapsed ? "panel-left-open" : "panel-left-close";
    toggle.innerHTML = `<i data-lucide="${iconName}"></i>`;

    if (typeof lucide !== "undefined") {
      lucide.createIcons();
    }
  };

  aplicar(localStorage.getItem("crv-sidebar-collapsed") === "1");

  toggle.onclick = () => {
    aplicar(!shell.classList.contains("sidebar-collapsed"));
  };
}

// Cada tela é uma página nova: o menu volta para onde estava.
function crvManterRolagemDoMenu() {
  const nav = document.querySelector(".sidebar-nav");
  if (!nav) return;

  const CHAVE = "crv-menu-rolagem";
  const restaurar = () => {
    nav.scrollTop = Number(sessionStorage.getItem(CHAVE)) || 0;
    const ativo = nav.querySelector(".nav-item.active");
    if (!ativo || !nav.clientHeight) return;
    const area = nav.getBoundingClientRect();
    const item = ativo.getBoundingClientRect();
    if (item.bottom > area.bottom) nav.scrollTop += item.bottom - area.bottom + 12;
    else if (item.top < area.top) nav.scrollTop -= area.top - item.top + 12;
  };

  restaurar();
  crvMenuRestaurarRolagem = restaurar;
  window.addEventListener("pagehide", () => sessionStorage.setItem(CHAVE, String(Math.round(nav.scrollTop))));
}
let crvMenuRestaurarRolagem = null;

// Menu recolhido: o nome da opção aparece ao lado do ícone.
function crvInicializarDicaMenuRecolhido() {
  const shell = document.querySelector(".app-shell");
  const nav = document.querySelector(".sidebar-nav");
  if (!shell || !nav || !matchMedia("(hover: hover)").matches) return;

  const dica = document.createElement("div");
  dica.className = "crv-menu-dica";
  dica.setAttribute("aria-hidden", "true");
  document.body.append(dica);

  const esconder = () => dica.classList.remove("visivel");
  const mostrar = event => {
    const item = event.target.closest?.(".nav-item, .crv-logout, .crv-instalar");
    if (!item || !shell.classList.contains("sidebar-collapsed") || !matchMedia("(min-width: 769px)").matches) {
      esconder();
      return;
    }
    dica.textContent = item.textContent.trim();
    const area = item.getBoundingClientRect();
    dica.style.left = `${Math.round(shell.querySelector(".sidebar").getBoundingClientRect().right + 8)}px`;
    dica.style.top = `${Math.round(area.top + area.height / 2)}px`;
    dica.classList.add("visivel");
  };

  nav.addEventListener("pointerover", mostrar);
  nav.addEventListener("focusin", event => { if (event.target.matches?.(":focus-visible")) mostrar(event); });
  nav.addEventListener("pointerleave", esconder);
  nav.addEventListener("focusout", esconder);
  nav.addEventListener("scroll", esconder, { passive: true });
  nav.addEventListener("click", esconder);
}

// ======================================================
// CABEÇALHO: logo do PDV | empresa | tela
// Quando falta espaço, tira primeiro o que importa menos. Nome da tela, situação
// do caixa, aviso de conexão, assistente e perfil nunca saem.
// ======================================================
function crvInicializarTopo() {
  const topo = document.querySelector(".topbar");
  const titulo = topo?.querySelector(".topbar-title");
  const acoes = topo?.querySelector(".topbar-actions");
  if (!topo || !titulo || !acoes) return;

  const esquerda = titulo.parentElement;
  esquerda.classList.add("topo-esquerda");
  titulo.insertAdjacentHTML("beforebegin", `
    <a class="topo-marca" href="dashboard.html" aria-label="CRV PDV">
      <img class="topo-marca-inteira" src="assets/logo_topo.png" alt="">
      <img class="topo-marca-simbolo" src="assets/simbolo_topo.png" alt="">
    </a>
    <span class="topo-empresa" id="topoEmpresa"><span class="topo-empresa-nome"></span></span>`);
  // No Caixa travado ou para operador restrito, a logo não pode virar um desvio.
  const marca = topo.querySelector(".topo-marca");
  if (!document.querySelector('.sidebar-nav [href="dashboard.html"]') || document.getElementById("caixaTituloTopo")) {
    marca.removeAttribute("href");
  }
  crvAtualizarNomeEmpresaTopo();

  const celular = matchMedia("(max-width: 768px)");
  const tema = document.getElementById("themeToggle");
  const lugarTema = document.createComment("tema");
  tema?.before(lugarTema);
  const linhaTema = document.createElement("div");
  linhaTema.className = "sidebar-tema";
  linhaTema.innerHTML = "<span>Tema escuro</span>";

  // No celular a troca de tema fica no menu; no modo balcão não há menu.
  function posicionarTema() {
    if (!tema) return;
    const noMenu = celular.matches && !document.body.classList.contains("caixa-modo-balcao");
    if (noMenu && tema.parentElement !== linhaTema) {
      linhaTema.append(tema);
      const sair = document.querySelector(".sidebar-nav .crv-logout");
      sair ? sair.before(linhaTema) : document.querySelector(".sidebar-nav")?.append(linhaTema);
    } else if (!noMenu && tema.parentElement === linhaTema) {
      lugarTema.after(tema);
      linhaTema.remove();
    }
  }

  const NIVEIS = [
    "topo-sem-clima", "topo-sem-relogio", "topo-status-curto", "topo-marca-curta",
    "topo-sem-marca", "topo-empresa-curta", "topo-sem-empresa", "topo-titulo-curto"
  ];
  const NO_CELULAR = NIVEIS.slice(0, 7);

  function ajustar() {
    posicionarTema();
    topo.classList.remove(...NIVEIS);
    if (document.body.classList.contains("caixa-modo-balcao")) return;

    if (celular.matches) topo.classList.add(...NO_CELULAR);
    const falta = () => esquerda.scrollWidth > esquerda.clientWidth + 1;
    for (const nivel of NIVEIS) {
      if (!falta()) break;
      topo.classList.add(nivel);
    }
  }

  let agendado = 0;
  const agendar = () => {
    agendado ||= requestAnimationFrame(() => { agendado = 0; ajustar(); });
  };
  window.crvAjustarTopo = ajustar;

  new ResizeObserver(agendar).observe(topo);
  const relogio = document.getElementById("topbarDatetime");
  new MutationObserver(mudancas => {
    if (mudancas.some(({ target }) => !relogio?.contains(target))) agendar();
  }).observe(topo, { childList: true, subtree: true, characterData: true });
  new MutationObserver(agendar).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  topo.addEventListener("load", agendar, true);
  // O selo de conexão entra e sai por classe.
  new MutationObserver(agendar).observe(acoes, { attributes: true, subtree: true, attributeFilter: ["class"] });
  document.fonts?.ready.then(agendar);
  ajustar();
}

function crvAtualizarNomeEmpresaTopo() {
  const alvo = document.querySelector(".topo-empresa-nome");
  if (!alvo) return;
  const nome = document.querySelector(".sidebar-logo-sub")?.textContent.trim() || "";
  if (alvo.textContent !== nome) alvo.textContent = nome;
  alvo.title = nome;
  document.getElementById("topoEmpresa").classList.toggle("sem-nome", !nome);
}
window.crvAtualizarNomeEmpresaTopo = crvAtualizarNomeEmpresaTopo;

function crvInicializarRelogio() {
  const clockEl = document.getElementById('topbarDatetime');

  if (!clockEl) return;

  const tick = () => {
    const now = new Date();

    clockEl.textContent = now.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  tick();
  setInterval(tick, 1000);
}

function crvCriarModalUsuarioGlobal() {
  let modal = document.getElementById("userModal");

  if (modal) {
    modal.remove();
  }

  modal = document.createElement("div");
  modal.className = "modal-overlay hidden";
  modal.id = "userModal";

  modal.innerHTML = `
    <div class="user-modal" role="dialog" aria-modal="true" aria-labelledby="userModalNome">

      <div class="user-modal-header">
        <div class="user-info">
          <div class="user-avatar" data-crv-avatar>
            <i class="fa-solid fa-user" aria-hidden="true"></i>
          </div>

          <div>
            <strong id="userModalNome">Usuário</strong>
            <span id="userModalEmail">Carregando...</span>
          </div>
        </div>

        <button class="modal-close" id="closeUserModal" type="button">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="user-modal-body">

        <div class="user-row">
          <span>Último acesso:</span>
          <strong id="userModalUltimoAcesso">Sessão atual</strong>
        </div>

        <div class="user-row">
          <span>Operador atual:</span>
          <strong id="userModalOperador">Conta principal</strong>
        </div>

        <div class="user-row">
          <span>Perfil:</span>
          <strong id="userModalPerfil">Principal</strong>
        </div>

        <div class="user-row">
          <span>Sessão ativa há:</span>
          <strong id="userModalTempoSessao">0 min</strong>
        </div>

        <div class="user-actions">
          <button class="btn-secondary" id="btnUserConfiguracoes" data-crv-modulo="configuracoes" type="button">
            <span>Configurações</span>
          </button>

          <button class="btn-secondary" id="btnUserAlterarSenha" type="button">
            <span>Alterar Senha</span>
          </button>

          <button class="btn-secondary" id="btnUserTrocarOperador" type="button">
            <span>Trocar operador</span>
          </button>

          <button class="btn-primary" id="btnUserLogout" type="button">
            Sair do Sistema
          </button>
        </div>

      </div>

      <div class="user-modal-footer">
        Sistema seguro • CRV PDV
      </div>

    </div>
  `;

  document.body.appendChild(modal);

  return modal;
}

async function crvPreencherModalUsuarioGlobal() {
  const user =
    typeof crvObterUsuarioAtual === "function"
      ? await crvObterUsuarioAtual()
      : window.USER;

  const nomeEl = document.getElementById("userModalNome");
  const emailEl = document.getElementById("userModalEmail");
  const perfilEl = document.getElementById("userModalPerfil");
  const operadorEl = document.getElementById("userModalOperador");
  const tempoEl = document.getElementById("userModalTempoSessao");
  const btnAlterarSenha = document.getElementById("btnUserAlterarSenha");

  const email =
    user?.email ||
    window.APP_USER?.email ||
    "";

  const operadorAtual = crvObterOperadorAtual();
  const nome = operadorAtual.id
    ? operadorAtual.nome
    : await crvCarregarNomeUsuario() || "Usuário";

  if (nomeEl) nomeEl.textContent = crvNomeDigitado(nome);
  if (emailEl) {
    emailEl.textContent = operadorAtual.id
      ? `Operador interno · sessão de ${email || "conta principal"}`
      : email || "E-mail não encontrado";
  }

  if (operadorEl) {
    operadorEl.textContent = operadorAtual.nome || `${nome || "Conta"} · principal`;
  }

  if (perfilEl) {
    perfilEl.textContent = operadorAtual.id
      ? crvLabelPerfilOperador(operadorAtual.perfil)
      : "Conta principal (acesso completo)";
  }

    if (btnAlterarSenha) {
    btnAlterarSenha.classList.toggle(
      "crv-permissao-oculto",
      Boolean(operadorAtual.id)
    );
  }

  if (tempoEl) {
    tempoEl.textContent =
      typeof crvTempoSessaoTexto === "function"
        ? crvTempoSessaoTexto()
        : "0 min";
  }
}

function crvAbrirModalRedefinicaoSenhaGlobal() {
  const modalExistente = document.getElementById("modalEnviarRedefinicaoSenha");

  if (modalExistente) {
    modalExistente.remove();
  }

  const emailAtual =
    window.USER?.email ||
    window.APP_USER?.email ||
    "";

  const modal = document.createElement("div");
  modal.id = "modalEnviarRedefinicaoSenha";
  modal.className = "modal-overlay";

  modal.innerHTML = `
    <div class="user-modal" style="max-width:420px;">

      <div class="user-modal-header">
        <div class="user-info">
          <div class="user-avatar">
            <i class="fa-solid fa-envelope"></i>
          </div>

          <div>
            <strong>Redefinir senha</strong>
            <span>Enviaremos um link para seu e-mail</span>
          </div>
        </div>

        <button class="modal-close" id="btnFecharRedefinicaoSenha" type="button">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="user-modal-body">
        <label class="input-label">E-mail para redefinição</label>

        <input
          class="input"
          type="email"
          id="emailRedefinicaoSenha"
          value="${emailAtual}"
          placeholder="Digite o e-mail"
          autocomplete="email"
        >

        <div
          id="feedbackRedefinicaoSenha"
          style="margin:14px 0;color:var(--text-secondary);font-size:.88rem;"
        ></div>

        <div class="user-actions user-actions-dupla">
          <button class="btn-ghost" id="btnCancelarRedefinicaoSenha" type="button">
            <span>Cancelar</span>
          </button>

          <button class="btn-secondary" id="btnEnviarRedefinicaoSenha" type="button">
            Enviar link
          </button>
        </div>
      </div>

    </div>
  `;

  document.body.appendChild(modal);

  const fechar = () => modal.remove();

  document.getElementById("btnFecharRedefinicaoSenha").onclick = fechar;
  document.getElementById("btnCancelarRedefinicaoSenha").onclick = fechar;

  document.getElementById("btnEnviarRedefinicaoSenha").onclick = async () => {
    const feedback = document.getElementById("feedbackRedefinicaoSenha");
    const email = document.getElementById("emailRedefinicaoSenha").value.trim();

    if (!email) {
      feedback.textContent = "Informe um e-mail válido.";
      feedback.style.color = "#FF7070";
      return;
    }

    feedback.textContent = "Enviando link...";
    feedback.style.color = "var(--text-secondary)";

    const redirectTo = `${window.location.origin}/nova-senha.html`;

    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo
    });

    if (error) {
      feedback.textContent = error.message || "Erro ao enviar link.";
      feedback.style.color = "#FF7070";
      return;
    }

    feedback.textContent = "Link enviado. Verifique sua caixa de entrada e também spam/lixo eletrônico.";
    feedback.style.color = "var(--crv-green)";
  };
}

// Aviso no padrão do sistema, no lugar do alert() do navegador.
function crvMostrarAviso({ titulo = "Atenção", mensagem, acao = "Entendi" }) {
  return crvConfirmarAcao({ titulo, mensagem, acao, somenteAviso: true });
}

window.crvMostrarAviso = crvMostrarAviso;

// ======================================================
// AVISOS DE CAMPO
// Substitui o balão do navegador ("Preencha este campo") por um aviso com o
// visual do sistema. A obrigatoriedade continua sendo a do próprio campo.
// ======================================================
function crvTextoCampoInvalido(campo) {
  const v = campo.validity;

  if (v.customError) return campo.validationMessage;
  if (v.valueMissing) {
    if (campo.dataset.crvAviso) return campo.dataset.crvAviso;
    if (campo.type === "checkbox") return "Marque esta opção para continuar.";
    if (campo.type === "radio" || campo.tagName === "SELECT") return "Escolha uma opção para continuar.";
    if (campo.type === "date") return "Informe a data.";
    return "Preencha este campo para continuar.";
  }
  if (v.typeMismatch && campo.type === "email") return "Informe um e-mail válido, como nome@empresa.com.";
  if (v.tooShort) return `Escreva pelo menos ${campo.minLength} caracteres.`;
  if (v.tooLong) return `Use no máximo ${campo.maxLength} caracteres.`;
  if (v.rangeUnderflow) return `O menor valor aceito é ${campo.min}.`;
  if (v.rangeOverflow) return `O maior valor aceito é ${campo.max}.`;
  if (v.stepMismatch) return "Use um número inteiro.";
  if (v.badInput) return "Digite um valor válido.";
  return "Confira este campo para continuar.";
}

function crvInicializarAvisosDeCampo() {
  let campo = null;
  let aviso = null;
  let esperando = false;

  function fechar() {
    aviso?.remove();
    campo?.classList.remove("crv-campo-invalido");
    campo?.removeAttribute("aria-describedby");
    aviso = campo = null;
  }

  function posicionar() {
    if (!campo) return;
    if (!campo.isConnected || !campo.getClientRects().length) return fechar();
    const caixinha = campo.type === "checkbox" && campo.closest("label");
    // Na caixinha, o aviso fica depois do texto dela, para não cobrir a leitura.
    const alvo = (caixinha || campo).getBoundingClientRect();

    const margem = 12;
    const altura = aviso.offsetHeight;
    const cabeEmbaixo = alvo.bottom + 10 + altura <= innerHeight - margem;
    const esquerda = Math.max(margem, Math.min(alvo.left, innerWidth - aviso.offsetWidth - margem));
    aviso.classList.toggle("acima", !cabeEmbaixo);
    aviso.style.left = `${esquerda}px`;
    aviso.style.top = `${cabeEmbaixo ? alvo.bottom + 10 : Math.max(margem, alvo.top - altura - 10)}px`;
    aviso.style.setProperty("--seta", `${Math.max(12, Math.min(alvo.left - esquerda + (caixinha ? 6 : Math.min(alvo.width / 2, 24)), aviso.offsetWidth - 24))}px`);
  }

  function mostrar(novo) {
    fechar();
    if (!novo.isConnected || novo.validity.valid) return;

    const texto = crvTextoCampoInvalido(novo);
    if (!novo.getClientRects().length) {
      crvAvisoGlobal(texto, "erro");
      return;
    }

    campo = novo;
    campo.focus({ preventScroll: true });
    campo.scrollIntoView({ block: "nearest" });
    campo.classList.add("crv-campo-invalido");

    aviso = document.createElement("div");
    aviso.className = "crv-aviso-campo";
    aviso.id = "crvAvisoCampo";
    aviso.setAttribute("role", "alert");
    aviso.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5m0 3.2v.1"/></svg><span></span>`;
    aviso.querySelector("span").textContent = texto;
    // Dentro da janela aberta, senão o aviso ficaria atrás dela.
    (campo.closest("dialog[open]") || document.body).append(aviso);
    if (aviso.showPopover) {
      aviso.popover = "manual";
      aviso.showPopover();
    }
    campo.setAttribute("aria-describedby", "crvAvisoCampo");
    posicionar();
  }

  document.addEventListener("invalid", evento => {
    evento.preventDefault();
    if (esperando) return;
    // O navegador avisa todos os campos em sequência; vale o primeiro.
    esperando = true;
    const primeiro = evento.target;
    setTimeout(() => {
      esperando = false;
      mostrar(primeiro);
    }, 0);
  }, true);

  ["input", "change"].forEach(tipo => document.addEventListener(tipo, evento => {
    if (evento.target === campo) fechar();
  }, true));
  document.addEventListener("pointerdown", evento => {
    if (campo && evento.target !== campo) fechar();
  }, true);
  document.addEventListener("close", fechar, true);
  document.addEventListener("scroll", posicionar, true);
  window.addEventListener("resize", posicionar);
}

crvInicializarAvisosDeCampo();

function crvConfirmarAcao({ titulo, mensagem, acao, perigo = false, somenteAviso = false }) {
  const dialogo = document.createElement("dialog");
  dialogo.className = "crv-confirmacao";
  dialogo.setAttribute("aria-labelledby", "crvConfirmacaoTitulo");
  dialogo.setAttribute("aria-describedby", "crvConfirmacaoMensagem");
  dialogo.innerHTML = `
    <form method="dialog">
      <h2 id="crvConfirmacaoTitulo"></h2>
      <p id="crvConfirmacaoMensagem"></p>
      <div class="crv-confirmacao-acoes">
        <button class="btn-ghost" value="cancelar" autofocus>Cancelar</button>
        <button value="confirmar"></button>
      </div>
    </form>
  `;

  dialogo.querySelector("h2").textContent = titulo;
  dialogo.querySelector("p").textContent = mensagem;
  const confirmar = dialogo.querySelector('[value="confirmar"]');
  confirmar.textContent = acao;
  confirmar.className = perigo ? "btn-danger" : "btn-secondary";
  if (somenteAviso) {
    dialogo.querySelector('[value="cancelar"]').remove();
    confirmar.autofocus = true;
  }
  document.body.appendChild(dialogo);

  return new Promise(resolve => {
    dialogo.addEventListener("close", () => {
      const confirmado = dialogo.returnValue === "confirmar";
      dialogo.remove();
      resolve(confirmado);
    }, { once: true });
    dialogo.showModal();
  });
}

async function crvAbrirModalConfirmacaoSaidaGlobal() {
  // Sem internet a saída não se completa, e a tela de entrar também não abre.
  if (window.crvTravaCaixa) {
    if (!await window.crvTravaCaixa.liberar("sair", crvAbrirModalConfirmacaoSaidaGlobal)) return;
  } else if (window.crvNetwork && !await window.crvNetwork.verificarInternet()) {
    await crvMostrarAviso({
      titulo: "Você está sem internet",
      mensagem: "Para sair da conta é preciso ter conexão. Tente de novo quando a internet voltar."
    });
    return;
  }

  if (await crvConfirmarAcao({
    titulo: "Sair do sistema?",
    mensagem: "Sua sessão no CRV PDV será encerrada.",
    acao: "Sair",
    perigo: true
  })) {
    await crvLogout();
  }
}

function crvInicializarDicasDeCampo() {
  if (typeof ResizeObserver !== "function") return;

  const movimento = matchMedia("(prefers-reduced-motion: reduce)");
  const dicas = document.querySelectorAll("[data-crv-dica]");

  dicas.forEach(dica => {
    const texto = dica.firstElementChild;
    if (!texto?.animate) return;

    let animacao;
    const ajustar = () => {
      animacao?.cancel();
      const largura = dica.clientWidth;
      const excedente = texto.scrollWidth - largura;
      if (movimento.matches || !largura || excedente <= 1) return;

      animacao = texto.animate([
        { transform: "translateX(0)", offset: 0 },
        { transform: "translateX(0)", offset: .22, easing: "ease-in-out" },
        { transform: `translateX(-${excedente}px)`, offset: .50 },
        { transform: `translateX(-${excedente}px)`, offset: .72, easing: "ease-in-out" },
        { transform: "translateX(0)", offset: 1 }
      ], { duration: Math.max(6800, excedente * 110), iterations: Infinity });
    };

    const observar = new ResizeObserver(ajustar);
    observar.observe(dica);
    observar.observe(texto);
    movimento.addEventListener?.("change", ajustar);
  });
}

function crvInicializarBotaoSair() {
  const menu = document.querySelector(".sidebar-nav");
  if (!menu) return;

  const botao = document.createElement("button");
  botao.className = "crv-logout";
  botao.type = "button";
  botao.setAttribute("aria-label", "Sair");
  botao.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M10 3H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6v-2H4V5h6zm6 2-1.4 1.4 4.6 4.6H8v2h11.2l-4.6 4.6L16 19l7-7z"/>
  </svg><span>Sair</span>`;
  botao.addEventListener("click", crvAbrirModalConfirmacaoSaidaGlobal);
  const rodape = menu.querySelector(".sidebar-footer");
  rodape ? rodape.before(botao) : menu.append(botao);
}

function crvLabelPerfilOperador(perfil) {
  return {
    admin: "Admin",
    gerente: "Gerente",
    operador: "Operador",
    caixa: "Caixa",
    agenda: "Agenda",
    relatorios: "Relatórios",
    inativo: "Acesso desativado"
  }[String(perfil || "").toLowerCase()] || perfil || "Operador";
}

// Com motivo, a troca é obrigatória: não há como fechar sem se identificar.
async function crvAbrirModalTrocarOperadorGlobal({ motivo = "" } = {}) {
  const modalExistente = document.getElementById("modalTrocarOperador");

  if (modalExistente) {
    modalExistente.remove();
  }

  const operadorAntesDaTroca = crvObterOperadorAtual();
  const nomeContaPrincipal = await crvCarregarNomeUsuario();
  const exigeSenhaParaPrincipal = Boolean(operadorAntesDaTroca.id);

  const modal = document.createElement("div");
  modal.id = "modalTrocarOperador";
  modal.className = motivo ? "modal-overlay crv-troca-obrigatoria" : "modal-overlay";

  modal.innerHTML = `
    <div class="user-modal" style="max-width:440px;">
      <div class="user-modal-header">
        <div class="user-info">
          <div class="user-avatar">
            <i class="fa-solid fa-user-shield"></i>
          </div>

          <div>
            <strong>Trocar operador</strong>
            <span>Selecione quem está usando esta sessão</span>
          </div>
        </div>

        <button class="modal-close" id="btnFecharTrocarOperador" type="button">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="user-modal-body">
        <label class="input-label">Operador</label>

        <select class="input" id="selectTrocarOperador">
          <option value="" id="optionContaPrincipal">Conta principal — acesso completo</option>
        </select>

        <label class="input-label" id="labelSenhaTrocarOperador" style="margin-top:12px;">Senha interna</label>

        <input
          class="input"
          type="password"
          id="senhaTrocarOperador"
          placeholder="Digite a senha interna"
          autocomplete="off"
        >

        <div
          id="feedbackTrocarOperador"
          style="margin:14px 0;color:var(--text-secondary);font-size:.88rem;"
        ></div>

        <div class="user-actions user-actions-dupla">
          <button class="btn-ghost" id="btnCancelarTrocarOperador" type="button">
            <span>Cancelar</span>
          </button>

          <button class="btn-secondary" id="btnConfirmarTrocarOperador" type="button">
            Confirmar operador
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const select = document.getElementById("selectTrocarOperador");
  const senhaInput = document.getElementById("senhaTrocarOperador");
  const feedback = document.getElementById("feedbackTrocarOperador");
  const optionContaPrincipal = document.getElementById("optionContaPrincipal");

  const labelSenha = document.getElementById("labelSenhaTrocarOperador");

  if (optionContaPrincipal) {
    optionContaPrincipal.textContent = nomeContaPrincipal
      ? `${nomeContaPrincipal} — conta principal (acesso completo)`
      : "Conta principal — acesso completo";
  }

select.addEventListener("change", () => {
  const usandoContaPrincipal = !select.value;
  const mostrarSenha = !usandoContaPrincipal || exigeSenhaParaPrincipal;

  if (labelSenha) {
    labelSenha.style.display = mostrarSenha ? "" : "none";
    labelSenha.textContent = usandoContaPrincipal
      ? "Senha da conta principal"
      : "Senha interna do operador";
  }

  if (senhaInput) {
    senhaInput.style.display = mostrarSenha ? "" : "none";
    senhaInput.placeholder = usandoContaPrincipal
      ? "Confirme a senha da conta principal"
      : "Digite a senha interna";
    senhaInput.value = "";
  }
});

select.dispatchEvent(new Event("change"));

  if (motivo) {
    feedback.textContent = motivo;
    document.getElementById("btnFecharTrocarOperador").hidden = true;
    document.getElementById("btnCancelarTrocarOperador").style.display = "none";
  }

  senhaInput.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    document.getElementById("btnConfirmarTrocarOperador")?.click();
  });

  const fechar = () => modal.remove();

  document.getElementById("btnFecharTrocarOperador").onclick = fechar;
  document.getElementById("btnCancelarTrocarOperador").onclick = fechar;

  try {
    const empresaId = crvObterEmpresaIdGlobal();

    if (!empresaId) {
      throw new Error("Empresa não encontrada.");
    }

    const { data, error } = await sb
      .from("operadores_internos")
      .select("id, nome, usuario, perfil, ativo")
      .eq("empresa_id", empresaId)
      .eq("ativo", true)
      .order("nome", { ascending: true });

    if (error) throw error;

    (data || [])
      .forEach(operador => {
        const option = document.createElement("option");
        option.value = operador.id;
        option.textContent = `${operador.nome} (${crvLabelPerfilOperador(operador.perfil)})`;
        option.dataset.nome = operador.nome || "";
        option.dataset.perfil = operador.perfil || "";
        select.appendChild(option);
      });

  } catch (err) {
    feedback.textContent = err.message || "Erro ao carregar operadores.";
    feedback.style.color = "#FF7070";
  }

  document.getElementById("btnConfirmarTrocarOperador").onclick = async () => {
    const operadorId = select.value;
    // A senha da conta principal é conferida exatamente como digitada.
    const senha = operadorId
      ? String(senhaInput.value || "").trim()
      : String(senhaInput.value || "");

    if (!operadorId) {
      if (exigeSenhaParaPrincipal && !senha) {
        feedback.textContent = "Digite a senha da conta principal para retomar o acesso completo.";
        feedback.style.color = "#FF7070";
        return;
      }

      try {
        if (exigeSenhaParaPrincipal) {
          const emailConta = window.USER?.email || window.APP_USER?.email || "";

          if (!emailConta) {
            throw new Error("E-mail da conta principal não encontrado.");
          }

          feedback.textContent = "Confirmando conta principal...";
          feedback.style.color = "var(--text-secondary)";

          const { error } = await sb.auth.signInWithPassword({
            email: emailConta,
            password: senha
          });

          if (error) {
            throw new Error("Senha da conta principal inválida.");
          }
        }

        crvLimparOperadorAtual();
        await crvAplicarTrocaOperador();

        if (exigeSenhaParaPrincipal) {
          crvRegistrarAuditoria({
            modulo: "operadores",
            acao: "retorno_conta_principal",
            descricao: `Conta principal retomada após ${operadorAntesDaTroca.nome || "operador"}`
          });
        }

        fechar();

        await crvPreencherModalUsuarioGlobal();

        crvAvisoGlobal("Sessão voltou para a conta principal.", "sucesso");
      } catch (err) {
        feedback.textContent = err.message || "Não foi possível confirmar a conta principal.";
        feedback.style.color = "#FF7070";
      }

      return;
    }

    if (!senha) {
      feedback.textContent = "Digite a senha interna do operador.";
      feedback.style.color = "#FF7070";
      return;
    }

    try {
      feedback.textContent = "Validando operador...";
      feedback.style.color = "var(--text-secondary)";

      const { data, error } = await sb
        .rpc("validar_operador_interno", {
          p_operador_id: operadorId,
          p_senha: senha
        })
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error("Operador, senha ou status inválido.");
      }

      crvSalvarOperadorAtual(data);
      fechar();
      await crvAplicarTrocaOperador();

      crvRegistrarAuditoria({
        modulo: "operadores",
        acao: "entrada_operador",
        tabela: "operadores_internos",
        registroId: data.id,
        descricao: `${data.nome} entrou no sistema`
      });

      await crvPreencherModalUsuarioGlobal();

      crvAvisoGlobal(`Operador ativo: ${data.nome}`, "sucesso");

    } catch (err) {
      feedback.textContent = err.message || "Erro ao trocar operador.";
      feedback.style.color = "#FF7070";
    }
  };

  setTimeout(() => {
    select?.focus();
  }, 80);
}

function crvInicializarModalUsuario() {
  const avatar = document.querySelector(".topbar-avatar");

  if (!avatar) return;

  const modal = crvCriarModalUsuarioGlobal();

  avatar.addEventListener("click", async () => {
    await crvPreencherModalUsuarioGlobal();
    modal.classList.remove("hidden");
  });

  document.getElementById("closeUserModal").onclick = () => {
    modal.classList.add("hidden");
  };

  modal.addEventListener("click", event => {
    if (event.target === modal) {
      modal.classList.add("hidden");
    }
  });

  document.getElementById("btnUserConfiguracoes").onclick = async () => {
    const abrir = () => { window.location.href = "configuracoes.html"; };
    if (window.crvTravaCaixa && !await window.crvTravaCaixa.liberar("Configurações", abrir)) return;
    abrir();
  };

  document.getElementById("btnUserAlterarSenha").onclick = () => {
    modal.classList.add("hidden");
    crvAbrirModalRedefinicaoSenhaGlobal();
  };

  document.getElementById("btnUserTrocarOperador").onclick = () => {
    modal.classList.add("hidden");
    crvAbrirModalTrocarOperadorGlobal();
  };

document.getElementById("btnUserLogout").onclick = () => {
  modal.classList.add("hidden");
  crvAbrirModalConfirmacaoSaidaGlobal();
};
}

function crvAplicarLogoEmpresaTopbar(logoUrl) {

const sidebarLogo = document.querySelector(".sidebar-logo-img");

if (sidebarLogo && !sidebarLogo.src.includes("logo1.png")) {
  sidebarLogo.src = "assets/logo1.png";
}

  const titulo = document.querySelector(".topbar-title");

  if (!titulo) return;

  let logo = document.getElementById("empresaLogoTopbar");

  if (!logoUrl) {

    if (logo) {
      logo.remove();
    }

    document.getElementById("topoEmpresa")?.classList.remove("com-logo");

    document.querySelector(".dash-greeting")?.classList.remove("com-logo-empresa");
    return;
  }

  if (!logo) {

    logo = document.createElement("img");

    logo.id = "empresaLogoTopbar";

    logo.className = "empresa-logo-topbar";

    const destinoBalcao = document.querySelector(
  "body.caixa-modo-balcao #caixaLogoClienteBalcao"
);

// No Dashboard, a logo da empresa acompanha a saudação.
const saudacao = document.querySelector(".dash-greeting > div:first-child");

if (saudacao) {
  logo.classList.add("empresa-logo-saudacao");
  logo.alt = "Logo da empresa";
  logo.onload = () => saudacao.parentElement.classList.add("com-logo-empresa");
  logo.onerror = () => saudacao.parentElement.classList.remove("com-logo-empresa");
  saudacao.prepend(logo);
} else {
  // Se a imagem não vier, some em vez de aparecer quebrada, e volta com a internet.
  logo.alt = "Logo da empresa";
  const espaco = document.getElementById("topoEmpresa");
  logo.onload = () => { logo.style.display = ""; espaco?.classList.add("com-logo"); };
  logo.onerror = () => { logo.style.display = "none"; espaco?.classList.remove("com-logo"); };
  document.addEventListener("crv:online", () => {
    if (logo.isConnected && logo.style.display === "none") logo.src = logo.src;
  });
  (destinoBalcao || espaco || titulo.parentElement).appendChild(logo);
}
  }

  if (logo.src !== logoUrl) {
    logo.src = logoUrl;
  }
}

function crvAplicarNomeEmpresaSidebar(nomeEmpresa) {
  const sub = document.querySelector(".sidebar-logo-sub");

  if (!sub) return;

const nome =
  nomeEmpresa ||
  window.APP_EMPRESA_NOME ||
  window.APP_CONFIG?.nome_fantasia ||
  window.APP_CONFIG?.nome ||
  "";

  sub.textContent = nome.toUpperCase();
  sub.classList.add("ready");
  crvAtualizarNomeEmpresaTopo();
}

window.crvAplicarLogoEmpresaTopbar = crvAplicarLogoEmpresaTopbar;

async function crvCarregarLogoEmpresaTopbar() {
  try {
    const pronto = await crvAguardarSupabaseGlobal();

    if (!pronto) return;

    const empresaId = crvObterEmpresaIdGlobal();

    const { data, error } = await crvSemRepetir(sb
      .from("empresas")
      .select("logo_url, nome, nome_fantasia")
      .eq("id", empresaId)
      .single());

    if (error) throw error;

crvAplicarLogoEmpresaTopbar(data?.logo_url || "");
crvAplicarNomeEmpresaSidebar(
  data?.nome_fantasia ||
  data?.nome ||
  ""
);

  } catch (err) {
    console.warn("[CRV PDV] Não foi possível carregar logo da empresa:", err.message);
  }
}

function crvIconeClima(codigo, noite = false) {
  const tempestade = "ico_tempestade.png";
  const chuva = "ico_chuva.png";
  const nublado = noite ? "ico_nublado_noite.png" : "ico_nublado.png";
  const limpo = noite ? "ico_noite.png" : "ico_dia.png";
  const condicoes = {
    0: [limpo, "Céu limpo"],
    1: [limpo, "Predominantemente limpo"],
    2: [nublado, "Parcialmente nublado"],
    3: [nublado, "Nublado"],
    45: [nublado, "Neblina"],
    48: [nublado, "Neblina com geada"],
    51: [chuva, "Garoa fraca"],
    53: [chuva, "Garoa moderada"],
    55: [chuva, "Garoa intensa"],
    56: [chuva, "Garoa congelante fraca"],
    57: [chuva, "Garoa congelante intensa"],
    61: [chuva, "Chuva fraca"],
    63: [chuva, "Chuva moderada"],
    65: [chuva, "Chuva forte"],
    66: [chuva, "Chuva congelante fraca"],
    67: [chuva, "Chuva congelante forte"],
    71: [nublado, "Neve fraca"],
    73: [nublado, "Neve moderada"],
    75: [nublado, "Neve forte"],
    77: [nublado, "Grãos de neve"],
    80: [chuva, "Pancadas de chuva fracas"],
    81: [chuva, "Pancadas de chuva moderadas"],
    82: [chuva, "Pancadas de chuva fortes"],
    85: [nublado, "Pancadas de neve fracas"],
    86: [nublado, "Pancadas de neve fortes"],
    95: [tempestade, "Tempestade"],
    96: [tempestade, "Tempestade com granizo leve"],
    97: [tempestade, "Tempestade forte"],
    99: [tempestade, "Tempestade com granizo forte"]
  };
  return Number.isInteger(codigo) && condicoes[codigo] ? condicoes[codigo] : [nublado, "Condição indisponível"];
}

async function crvInicializarClimaTopbar() {
  const theme = document.getElementById("themeToggle");
  if (!theme || !document.getElementById("topbarDatetime")) return;

  let btn = document.getElementById("topbarWeather");
  if (!btn) {
    btn = document.createElement("button");
    btn.className = "topbar-weather";
    btn.id = "topbarWeather";
    btn.type = "button";
    btn.innerHTML = '<img class="crv-clima-icone" id="weatherIcon" src="assets/ico_nublado.png" alt=""><span id="weatherTemp">--°</span>';
    theme.before(btn);
  }

  const icon = document.getElementById("weatherIcon");
  const temp = document.getElementById("weatherTemp");
  const popover = document.createElement("div");
  popover.id = "weatherPopover";
  popover.className = "weather-popover hidden";
  document.body.append(popover);

  const dicaClima = document.createElement("span");
  dicaClima.className = "crv-tooltip-texto";
  dicaClima.setAttribute("aria-hidden", "true");
  dicaClima.textContent = "Previsão do tempo";
  btn.classList.add("crv-tooltip-alvo");
  btn.removeAttribute("title");
  btn.append(dicaClima);
  btn.setAttribute("aria-controls", popover.id);
  btn.setAttribute("aria-expanded", "false");

  const mostrarPrevisao = (mostrar) => {
    popover.classList.toggle("hidden", !mostrar);
    btn.setAttribute("aria-expanded", String(mostrar));
  };

  btn.onclick = () => mostrarPrevisao(popover.classList.contains("hidden"));
  btn.addEventListener("keydown", event => {
    if (event.key === "Escape") mostrarPrevisao(false);
  });
  popover.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    mostrarPrevisao(false);
    btn.focus();
  });
  document.getElementById("btnModoBalcao")?.addEventListener("click", () => mostrarPrevisao(false));
  document.addEventListener("click", event => {
    if (!popover.contains(event.target) && !btn.contains(event.target)) mostrarPrevisao(false);
  });

  const url = "https://api.open-meteo.com/v1/forecast?latitude=-23.35&longitude=-47.85"
    + "&current=weather_code,temperature_2m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min"
    + "&timezone=America/Sao_Paulo&forecast_days=3";

  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("Falha ao carregar clima.");

    const data = await resp.json();
    const atual = data.current || {};
    const [arquivo, condicao] = crvIconeClima(atual.weather_code, atual.is_day === 0);
    icon.src = `assets/${arquivo}`;
    temp.textContent = Number.isFinite(atual.temperature_2m) ? `${Math.round(atual.temperature_2m)}°` : "--°";
    btn.setAttribute("aria-label", `Previsão do tempo, ${condicao}, ${temp.textContent}`);
    dicaClima.textContent = `Agora: ${condicao}`;

    const dias = data.daily?.time || [];
    const max = data.daily?.temperature_2m_max || [];
    const min = data.daily?.temperature_2m_min || [];
    const codes = data.daily?.weather_code || [];

    popover.innerHTML = `
      <div class="weather-popover-title">Clima em Tatuí/SP</div>
      ${dias.map((dia, i) => {
        const dataDia = new Date(`${dia}T12:00:00`);
        const label = dataDia.toLocaleDateString("pt-BR", {
          weekday: "short", day: "2-digit", month: "2-digit"
        });
        const [arquivoDia, condicaoDia] = crvIconeClima(codes[i]);
        return `
          <div class="weather-day crv-tooltip-alvo" tabindex="0" aria-describedby="weatherCondition-${i}">
            <span class="weather-day-date"><img class="crv-clima-icone" src="assets/${arquivoDia}" alt=""> ${label}</span>
            <strong>${Number.isFinite(min[i]) ? Math.round(min[i]) + "°" : "—"} / ${Number.isFinite(max[i]) ? Math.round(max[i]) + "°" : "—"}</strong>
            <span class="crv-tooltip-texto" id="weatherCondition-${i}" role="tooltip">${condicaoDia}</span>
          </div>
        `;
      }).join("")}
      <div class="weather-source"><a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Fonte: Open-Meteo</a></div>
    `;
  } catch (err) {
    console.warn("[CRV PDV] Clima indisponível:", err.message);
    icon.src = "assets/ico_nublado.png";
    temp.textContent = "--°";
    btn.setAttribute("aria-label", "Previsão do tempo indisponível");
    dicaClima.textContent = "Previsão do tempo indisponível";
    popover.innerHTML = '<div class="weather-popover-title">Clima indisponível</div>';
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  if (typeof lucide !== "undefined") {
    lucide.createIcons();
  }

crvInicializarTema();
crvOrganizarSidebarPorSecoes();
crvInicializarSidebarMobile();
crvInicializarSidebarDesktop();
crvInicializarBotaoSair();
crvInicializarTopo();
crvInicializarDicaMenuRecolhido();
crvManterRolagemDoMenu();
crvInicializarDicasDeCampo();
crvInicializarRelogio();
crvInicializarClimaTopbar();
crvInicializarModalUsuario();


  const empresaOk = await window.crvAguardarEmpresa();

  if (!empresaOk) {
    console.warn("[CRV PDV][APP] Empresa não carregou. Permissões não serão validadas agora.");
    document.documentElement.classList.remove("crv-permissoes-carregando");
    return;
  }

  await crvAtualizarSaudacao();
  await crvAtualizarStatusCaixaGlobal();
  await crvCarregarLogoEmpresaTopbar();
  await crvInicializarPermissoesSistema();
  crvMenuRestaurarRolagem?.();
  window.crvInicializarFotoPerfil?.();

  if (document.querySelector(".topbar") && typeof window.HTMLDialogElement !== "undefined") {
    const assistente = document.createElement("script");
    assistente.src = "js/core/assistente.js?v=6";
    document.head.append(assistente);
  }

  if (
    window.crvSync &&
    typeof window.crvSync.sincronizarPendencias === "function"
  ) {
    window.crvSync.sincronizarPendencias();
  }

  setInterval(() => {
    if (
      navigator.onLine !== false &&
      window.APP_STATUS?.online !== false
    ) {
      crvAtualizarStatusCaixaGlobal();
    }
  }, 15000);

  if (typeof lucide !== "undefined") {
    lucide.createIcons();
  }
});

document.addEventListener("crv:identidade-atualizada", async () => {
  await crvAtualizarSaudacao();
  await crvPreencherModalUsuarioGlobal();
});

window.crvObterNomePessoaAtual = crvObterNomePessoaAtual;

// ======================================================
// NOMES EM UMA LINHA (rolam quando não cabem)
// O script só mede e marca; a animação fica em css/main.css.
// ======================================================
(function () {
  const ALVOS = [
    ".produto-nome", ".cliente-nome", ".agenda-card-responsavel",
    ".comanda-aberta-cliente", ".operador-nome", ".quick-item-name",
    ".produto-custo-info"
  ].join(",");
  const medidos = new WeakMap();
  let agendado = 0;

  function medir() {
    agendado = 0;
    const novos = [];

    document.querySelectorAll(ALVOS).forEach(el => {
      const largura = el.clientWidth;
      const texto = el.textContent.replace(/\s+/g, " ").trim();
      if (!largura || !texto) return;
      if (el.children.length && !el.querySelector(":scope > .crv-nome-texto")) return;

      const chave = `${largura}|${texto}`;
      if (medidos.get(el) === chave) return;
      medidos.set(el, chave);

      let interno = el.querySelector(":scope > .crv-nome-texto");
      if (!interno) {
        interno = document.createElement("span");
        interno.className = "crv-nome-texto";
        interno.textContent = texto;
        el.replaceChildren(interno);
      }
      el.classList.add("crv-nome-linha");
      el.classList.remove("crv-nome-rola");
      novos.push([el, texto]);
    });

    const sobras = novos.map(([el]) => el.scrollWidth - el.clientWidth);

    novos.forEach(([el, texto], i) => {
      if (sobras[i] <= 1) {
        if (el.title === texto) el.removeAttribute("title");
        return;
      }
      el.title = texto;
      el.style.setProperty("--nome-sobra", `${-(sobras[i] + 4)}px`);
      el.style.setProperty("--nome-tempo", `${Math.max(4, 2.5 + sobras[i] / 22).toFixed(1)}s`);
      el.classList.add("crv-nome-rola");
    });
  }

  function agendar() {
    if (!agendado) agendado = requestAnimationFrame(medir);
  }

  function iniciar() {
    new MutationObserver(agendar).observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ["hidden", "style", "class"]
    });
    window.addEventListener("resize", agendar);
    document.fonts?.ready.then(() => {
      document.querySelectorAll(ALVOS).forEach(el => medidos.delete(el));
      agendar();
    });
    agendar();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
