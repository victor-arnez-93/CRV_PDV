// ===== FORMATAÇÃO =====
const fmt = v => Number(v || 0).toLocaleString("pt-BR", {
  style: "currency",
  currency: "BRL"
});

const fmtDataHora = valor => {
  const data = criarDataVendaBrasil(valor);

  if (!data) return "--:--";

  return data.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo"
  });
};

function normalizarFormaPagamento(valor) {
  const tipo = String(valor || "").toLowerCase();

  if (tipo.includes("dinheiro")) return "dinheiro";
  if (/cart|d[eé]bito|cr[eé]dito/.test(tipo)) return "cartao";
  if (tipo.includes("pix")) return "pix";
  if (tipo.includes("misto")) return "misto";

  return "outros";
}

function obterDataVenda(venda) {
  return venda.data || venda.created_at || venda.createdAt || venda.criado_em || null;
}

function vendaCanceladaDashboard(venda) {
  return String(venda?.status_operacional || "concluida").toLowerCase() === "cancelada";
}

function criarDataVendaBrasil(valor) {
  if (!valor) return null;

  let dataNormalizada = String(valor);

  if (
    dataNormalizada.includes("T") &&
    !dataNormalizada.endsWith("Z") &&
    !/[+-]\d{2}:?\d{2}$/.test(dataNormalizada)
  ) {
    dataNormalizada += "Z";
  }

  const data = new Date(dataNormalizada);

  if (Number.isNaN(data.getTime())) {
    return null;
  }

  return data;
}

const fusoDashboard = "America/Sao_Paulo";
const formatoDataDashboard = new Intl.DateTimeFormat("sv-SE", {
  timeZone: fusoDashboard, year: "numeric", month: "2-digit", day: "2-digit"
});
const formatoHoraDashboard = new Intl.DateTimeFormat("pt-BR", {
  timeZone: fusoDashboard, hour: "2-digit", hourCycle: "h23"
});

function dataIsoDashboard(data = new Date()) {
  return formatoDataDashboard.format(data);
}

function deslocarDiaDashboard(data, dias) {
  const dia = new Date(`${data}T12:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

function rotuloDataDashboard(data) {
  return data.split("-").reverse().join("/");
}

async function paginarDashboard(criarConsulta) {
  const registros = [];
  const tamanho = 500;
  for (let inicio = 0; ; inicio += tamanho) {
    const { data, error } = await criarConsulta().range(inicio, inicio + tamanho - 1);
    if (error) throw error;
    registros.push(...(data || []));
    if (!data || data.length < tamanho) return registros;
  }
}

function selecionarVendasDashboard(vendas, { inicio, fim }) {
  return vendas
    .filter(venda => !vendaCanceladaDashboard(venda))
    .map(venda => {
      const instante = criarDataVendaBrasil(obterDataVenda(venda));
      return { venda, instante, dia: instante ? dataIsoDashboard(instante) : "" };
    })
    .filter(({ dia }) => dia >= inicio && dia <= fim)
    .sort((a, b) => b.instante - a.instante);
}

async function consultarRecebimentosDashboard(empresaId, periodo) {
  // As bordas incluem folga para mudanças históricas de fuso; o recorte exato é feito em São Paulo.
  const candidatas = await paginarDashboard(() => sb.from("vendas").select("*")
    .eq("empresa_id", empresaId)
    .gte("data", `${periodo.inicio}T00:00:00Z`)
    .lt("data", `${deslocarDiaDashboard(periodo.fim, 1)}T06:00:00Z`)
    .order("id"));

  const vendas = selecionarVendasDashboard(candidatas, periodo).map(({ venda }) => venda);
  const ids = vendas.filter(venda => venda.comanda_lucro_total == null).map(venda => venda.id);
  const itens = [];
  for (let inicio = 0; inicio < ids.length; inicio += 100) {
    const lote = ids.slice(inicio, inicio + 100);
    itens.push(...await paginarDashboard(() => sb.from("vendas_itens").select("venda_id,lucro_total")
      .eq("empresa_id", empresaId)
      .in("venda_id", lote)
      .order("id")));
  }
  return { vendas, itens, ...periodo };
}

async function obterDadosOfflineDashboard(empresaId, periodo, cache) {
  const usuarioId = window.USER?.id;
  const possuiCobertura = cache && cache.inicio <= periodo.inicio && cache.fim >= periodo.fim;
  const escopo = { empresa_id: empresaId, usuario_id: usuarioId };
  const pendentes = usuarioId
    ? await crvOfflineDB.obterOperacoesPendentes?.(escopo) || []
    : [];
  const legadas = (await crvOfflineDB.obterFilaOffline() || []).filter(item =>
    item.tabela === "vendas" && String(item.payload?.empresa_id) === String(empresaId));
  const vendas = [...(cache?.vendas || [])];
  const itens = [...(cache?.itens || [])];
  const chaves = new Set(vendas.flatMap(venda => [venda.id, venda.operacao_id]).filter(Boolean).map(String));

  for (const operacao of pendentes) {
    const payload = operacao.payload;
    if (operacao.tipo !== "venda" || !payload?.venda || !operacao.operacao_id ||
        chaves.has(String(operacao.operacao_id))) continue;
    const id = operacao.operacao_id;
    vendas.push({ ...payload.venda, id });
    chaves.add(String(id));
    for (const item of payload.itens || []) itens.push({ ...item, venda_id: id });
  }
  for (const { payload } of legadas) {
    if (!payload.id || chaves.has(String(payload.id))) continue;
    vendas.push(payload);
    chaves.add(String(payload.id));
  }
  return { vendas, itens, possuiCobertura };
}

async function aplicarNomePessoaDashboard() {
  try {
    const greetingText = document.getElementById("greetingText");

    if (!greetingText) return;

    const operadorNome = String(
      sessionStorage.getItem("CRV_OPERADOR_NOME") || ""
    ).trim();

    const nomePessoa = operadorNome || String(
      window.USER?.user_metadata?.nome ||
      window.APP_USER?.nome ||
      window.USER?.email?.split("@")[0] ||
      ""
    ).trim();

    if (!nomePessoa) return;

    const hora = new Date().getHours();

    const saudacao =
      hora < 12
        ? "Bom dia"
        : hora < 18
          ? "Boa tarde"
          : "Boa noite";

    greetingText.textContent = `${saudacao}, ${nomePessoa} 👋`;

  } catch (err) {
    console.warn("[DASHBOARD][NOME PESSOA]", err);
  }
}

// ===== INIT =====
async function initDashboard() {
  if (!window.APP_EMPRESA_ID) {
    logSistema("DASHBOARD", "Empresa não carregada", "error");
    return;
  }

  logSistema("DASHBOARD", "Inicializando dashboard...");

  await aplicarNomePessoaDashboard();

  document.documentElement.classList.toggle(
  "crv-agenda-ativa",
  empresaUsaAgendaEsportivaDashboard()
);

  try {
    let caixaAtual = null;
    let produtosBaixo = [];
    let jogosHoje = [];
    let dadosRemotosCarregados = false;

    const navegadorOnline =
      typeof navigator === "undefined" ||
      navigator.onLine !== false;

    const podeConsultarSupabase =
      navegadorOnline &&
      Boolean(window.sb);

    if (podeConsultarSupabase) {
      try {
      logSistema("DASHBOARD", "Buscando dados do Supabase...");

      const { data: caixaData, error: caixaError } = await sb
        .from("caixa")
        .select("*")
        .eq("empresa_id", APP_EMPRESA_ID)
        .order("data_abertura", { ascending: false })
        .limit(1);

      if (caixaError) throw caixaError;

      caixaAtual = caixaData?.[0] || null;

const { data: produtosBaixoData, error: produtosBaixoError } = await sb
  .from("produtos")
  .select("id,nome,estoque,estoque_minimo,controla_estoque,tipo_item")
  .eq("empresa_id", APP_EMPRESA_ID)
  .eq("ativo", true);

if (produtosBaixoError) throw produtosBaixoError;

produtosBaixo = (produtosBaixoData || []).filter(produto => {
  const controla = typeof produto.controla_estoque === "boolean"
    ? produto.controla_estoque : (produto.tipo_item || "produto") === "produto";
  return controla && Number(produto.estoque || 0) <= Number(produto.estoque_minimo ?? 5);
});

if (empresaUsaAgendaEsportivaDashboard()) {
  const hojeLocal = obterHojeLocalDashboard();

  try {
    const { data: jogosData, error: jogosError } = await sb
      .from("agenda")
      .select("id,status_jogo,data_agendamento")
      .eq("empresa_id", APP_EMPRESA_ID)
      .eq("data_agendamento", hojeLocal)
      .neq("status_jogo", "cancelado");

    if (jogosError) throw jogosError;

    jogosHoje = jogosData || [];
  } catch (erroAgenda) {
    jogosHoje = [];

    console.warn(
      "[CRV PDV][DASHBOARD][AGENDA]",
      erroAgenda
    );
  }
}

      await crvOfflineDB.salvarCache(`dashboard_caixa:${APP_EMPRESA_ID}`, caixaAtual);

      dadosRemotosCarregados = true;

      logSistema("DASHBOARD", "Dados carregados do Supabase", "success");
      } catch (erroSupabase) {
        console.warn(
          "[CRV PDV][DASHBOARD][SUPABASE]",
          erroSupabase
        );

        logSistema(
          "DASHBOARD",
          "Supabase indisponível - usando dados offline",
          "warn"
        );
      }
    }

    if (!dadosRemotosCarregados) {
      logSistema("DASHBOARD", "Modo offline - usando IndexedDB", "warn");

      caixaAtual = await crvOfflineDB.obterCache(`dashboard_caixa:${APP_EMPRESA_ID}`);
    }

    atualizarStatusCaixa(caixaAtual);
    atualizarAtalhoCaixaDashboard(caixaAtual);
    atualizarAtencaoHojeDashboard({ produtosBaixo, jogosHoje });
  } catch (err) {
    logSistema("DASHBOARD", "Erro: " + err.message, "error");
    console.error("[CRV PDV][DASHBOARD]", err);
  }
}

function renderizarPeriodoDashboard(dados, periodo) {
  const registros = selecionarVendasDashboard(dados.vendas, periodo);
  const vendasPeriodo = registros.map(({ venda }) => venda);
  const lucroPorVenda = new Map();
  dados.itens.forEach(item => {
    const id = String(item.venda_id);
    lucroPorVenda.set(id, (lucroPorVenda.get(id) || 0) + Number(item.lucro_total || 0));
  });

  const faturamento = vendasPeriodo.reduce((acc, v) => acc + Number(v.total || 0), 0);
  const concluidas = vendasPeriodo.filter(v => v.comanda_evento !== "parcial");
  const totalConcluido = concluidas.reduce((total, venda) => {
    const valor = venda.comanda_evento === "fechamento" && venda.comanda_total_consumido != null
      ? Number(venda.comanda_total_consumido) - Number(venda.desconto || 0)
      : Number(venda.total || 0);
    return total + valor;
  }, 0);
  const totalVendas = concluidas.length;
  const ticketMedio = totalVendas > 0 ? totalConcluido / totalVendas : 0;

  const lucroBruto = vendasPeriodo.reduce((total, venda) => {
    const lucro = venda.comanda_lucro_total ?? lucroPorVenda.get(String(venda.id)) ?? 0;
    return total + Number(lucro);
  }, 0);

  const margem = totalConcluido > 0 ? (lucroBruto / totalConcluido) * 100 : 0;

  const pagamentos = {
    dinheiro: 0,
    cartao: 0,
    pix: 0
  };

  vendasPeriodo.forEach(v => {
    for (const parcela of window.crvPagamentosVenda.parcelas(v)) {
      const tipo = normalizarFormaPagamento(parcela.forma);
      if (Object.hasOwn(pagamentos, tipo)) pagamentos[tipo] += Number(parcela.valor || 0);
    }
  });

  const ultimas = registros.slice(0, 5).map(({ venda: v, dia }) => ({
    hora: periodo.inicio === periodo.fim
      ? fmtDataHora(obterDataVenda(v))
      : `${rotuloDataDashboard(dia)} · ${fmtDataHora(obterDataVenda(v))}`,
    desc:
v.descricao ||
(v.origem === "agenda"
  ? "Pagamento de jogo"
  : `${v.total_itens || 1} item(ns)`),
    valor: Number(v.total || 0),
    pagto: normalizarFormaPagamento(v.forma_pagamento || v.pagamento).toUpperCase()
  }));

  document.getElementById("faturamentoDia").textContent = fmt(faturamento);
  document.getElementById("totalVendas").textContent = totalVendas;
  document.getElementById("ticketMedio").textContent = fmt(ticketMedio);

  const lucroEl = document.getElementById("lucroBrutoDia");
  const margemEl = document.getElementById("margemDia");

  if (lucroEl) lucroEl.textContent = fmt(lucroBruto);
  if (margemEl) margemEl.textContent = `Margem: ${margem.toFixed(1)}%`;

  document.getElementById("deltaDia").textContent =
    vendasPeriodo.length > 0 ? `${vendasPeriodo.length} transação(ões)` : "sem movimentação";

  document.getElementById("deltaDia").classList.add("positive");
  document.getElementById("deltaVendas").textContent = "vendas no período";
  document.getElementById("deltaTicket").textContent = "por venda";

  atualizarPagamentos(pagamentos);
  renderizarUltimasVendas(ultimas);
  initChart(registros, periodo);
}

// ===== COMPRAS NO PERÍODO =====
// Só informa. Não desconta dos recebimentos nem do lucro: o custo já entra em cada venda.
let periodoComprasDashboard = null;
let consultaComprasDashboard = 0;

async function atualizarComprasDashboard(periodo = periodoComprasDashboard) {
  periodoComprasDashboard = periodo;
  const cartao = document.getElementById("cardCompras");
  const api = window.crvFornecedores;
  if (!cartao || !periodo || !api) return;

  const consulta = ++consultaComprasDashboard;
  const permitido = typeof window.crvOperadorPodeModulo === "function" && api.pode();
  cartao.hidden = !permitido;
  cartao.parentElement.classList.toggle("com-compras", permitido);
  if (!permitido) return;

  const valor = document.getElementById("comprasPeriodo");
  const detalhe = document.getElementById("deltaCompras");
  cartao.href = `compras.html?inicio=${periodo.inicio}&fim=${periodo.fim}`;

  try {
    if (navigator.onLine === false || !window.sb) throw new Error("Sem conexão");
    const compras = await api.todas(() => api.consultaCompras(periodo));
    if (consulta !== consultaComprasDashboard) return;
    const centavos = compras.reduce((total, compra) =>
      total + Math.round(Number(compra.custo_unitario || 0) * 100) * Number(compra.quantidade || 0), 0);
    valor.textContent = fmt(centavos / 100);
    detalhe.textContent = compras.length
      ? `${compras.length} ${compras.length === 1 ? "entrada" : "entradas"} · só informativo`
      : "nenhuma compra";
  } catch (_) {
    if (consulta !== consultaComprasDashboard) return;
    valor.textContent = "—";
    detalhe.textContent = "indisponível sem internet";
  }
}

document.addEventListener("crv:permissoes-prontas", () => atualizarComprasDashboard());
document.addEventListener("crv:operador-alterado", () => atualizarComprasDashboard());

function periodoCalendarioDashboard(tipo, hoje) {
  if (tipo === "semanal") {
    const diaDaSemana = new Date(`${hoje}T12:00:00Z`).getUTCDay();
    const diasDesdeSegunda = (diaDaSemana + 6) % 7;
    return { inicio: deslocarDiaDashboard(hoje, -diasDesdeSegunda), fim: hoje };
  }

  const mesesPorPeriodo = { mensal: 1, trimestral: 3, semestral: 6, anual: 12 };
  const meses = mesesPorPeriodo[tipo];
  if (!meses) return { inicio: hoje, fim: hoje };

  const [ano, mes] = hoje.split("-");
  const primeiroMes = Math.floor((Number(mes) - 1) / meses) * meses + 1;
  return { inicio: `${ano}-${String(primeiroMes).padStart(2, "0")}-01`, fim: hoje };
}

function inicializarPeriodoDashboard() {
  const form = document.getElementById("dashFiltroPeriodo");
  const select = document.getElementById("dashPeriodo");
  const datas = document.getElementById("dashDatas");
  const inicio = document.getElementById("dashDataInicio");
  const fim = document.getElementById("dashDataFim");
  const status = document.getElementById("dashPeriodoStatus");
  const empresaId = window.APP_EMPRESA_ID;
  const prefixoCache = `dashboard-periodo:${empresaId}:${window.USER?.id || ""}:`;
  let consultaAtiva = 0;

  inicio.value = deslocarDiaDashboard(dataIsoDashboard(), -6);
  fim.value = dataIsoDashboard();
  inicio.max = fim.max = fim.value;
  select.value = "hoje";

  async function consultar(periodo, chave) {
    const consulta = ++consultaAtiva;
    const mensagem = `${rotuloDataDashboard(periodo.inicio)} a ${rotuloDataDashboard(periodo.fim)}`;
    status.textContent = `Carregando ${mensagem}…`;
    atualizarComprasDashboard(periodo);

    try {
      if (navigator.onLine === false || !window.sb) throw new Error("Sem conexão");
      const dados = await consultarRecebimentosDashboard(empresaId, periodo);
      if (consulta !== consultaAtiva) return;
      renderizarPeriodoDashboard(dados, periodo);
      status.textContent = mensagem;
      await crvOfflineDB.salvarCache(prefixoCache + chave, dados);
    } catch (err) {
      if (consulta !== consultaAtiva) return;
      console.warn("[CRV PDV][DASHBOARD][PERÍODO]", err);
      const cache = await crvOfflineDB.obterCache(prefixoCache + chave);
      const dados = await obterDadosOfflineDashboard(empresaId, periodo, cache);
      if (consulta !== consultaAtiva) return;
      renderizarPeriodoDashboard(dados, periodo);
      status.textContent = dados.possuiCobertura
        ? `${mensagem} · Dados locais da última consulta e vendas pendentes.`
        : `${mensagem} · Sem consulta completa salva. Os valores podem estar incompletos.`;
    }
  }

  function aplicar() {
    const personalizado = select.value === "personalizado";
    const hoje = dataIsoDashboard();
    const periodo = personalizado
      ? { inicio: inicio.value, fim: fim.value }
      : periodoCalendarioDashboard(select.value, hoje);
    fim.setCustomValidity(periodo.fim < periodo.inicio ? "A data final deve ser igual ou posterior à inicial." : "");
    if (!form.reportValidity()) return;
    consultar(periodo, select.value);
  }

  select.addEventListener("change", () => {
    const personalizado = select.value === "personalizado";
    datas.hidden = !personalizado;
    inicio.disabled = fim.disabled = !personalizado;
    if (!personalizado) aplicar();
    else {
      consultaAtiva++;
      status.textContent = "Escolha as datas e clique em Aplicar.";
    }
  });

  [inicio, fim].forEach(campo => campo.addEventListener("input", () => fim.setCustomValidity("")));
  form.addEventListener("submit", event => {
    event.preventDefault();
    aplicar();
  });
  aplicar();
}

// ===== STATUS CAIXA =====
function atualizarStatusCaixa(caixaAtual) {
  const dot = document.getElementById("statusDot");
  const text = document.getElementById("statusText");

  if (!dot || !text) return;

  if (caixaAtual?.status === "aberto") {
    dot.classList.remove("closed");
    dot.classList.add("open");

    crvAplicarStatusCaixa(true, caixaAtual);
  } else {
    dot.classList.remove("open");
    dot.classList.add("closed");

    crvAplicarStatusCaixa(false);
  }
}

function obterHojeLocalDashboard() {
  const agora = new Date();

  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;
}

function empresaUsaAgendaEsportivaDashboard() {
  const tipo = String(window.CRV_CONFIG?.empresa?.tipo_negocio || "")
    .toLowerCase()
    .trim();

  return [
    "arena_quadras",
    "arena",
    "society",
    "arena_society",
    "arena_beach",
    "beach_sports",
    "beach_tennis",
    "futvolei",
    "volei_areia",
    "quadras"
  ].includes(tipo);
}

function atualizarAtalhoCaixaDashboard(caixaAtual) {
  const btnTopo = document.getElementById("btnDashboardCaixa");

  if (!btnTopo) return;

  const caixaAberto = caixaAtual?.status === "aberto";

  const texto = caixaAberto ? "Nova venda" : "Abrir Caixa";
  const icone = caixaAberto ? "fa-cart-shopping" : "fa-cash-register";

  btnTopo.href = "caixa.html";
  btnTopo.innerHTML = `
    <i class="fa-solid ${icone}"></i>
    <span>${texto}</span>
  `;
}

function atualizarAtencaoHojeDashboard({ produtosBaixo, jogosHoje }) {
  const elResumo = document.getElementById("dashEstoqueResumo");
  const elJogos = document.getElementById("dashJogosHoje");

  const zerados = produtosBaixo.filter(produto => Number(produto.estoque || 0) <= 0).length;
  const baixos = produtosBaixo.length - zerados;
  if (elResumo) elResumo.textContent = zerados || baixos
    ? `${zerados} sem estoque · ${baixos} com estoque baixo`
    : "Estoque em dia";
  elResumo?.closest(".dash-op-produto")?.classList.toggle("dash-estoque-urgente", zerados > 0);
  elResumo?.closest(".dash-op-produto")?.classList.toggle("dash-estoque-baixo", !zerados && baixos > 0);
  if (elJogos) elJogos.textContent = jogosHoje.length;

  document.documentElement.classList.toggle(
    "crv-agenda-ativa",
    empresaUsaAgendaEsportivaDashboard()
  );
}

// ===== PAGAMENTOS =====
function atualizarPagamentos(pagamentos) {
  const totalPag = pagamentos.dinheiro + pagamentos.cartao + pagamentos.pix;

  const pct = v => totalPag > 0 ? `${((v / totalPag) * 100).toFixed(1)}%` : "0%";

  document.getElementById("valDinheiro").textContent = fmt(pagamentos.dinheiro);
  document.getElementById("valCartao").textContent = fmt(pagamentos.cartao);
  document.getElementById("valPix").textContent = fmt(pagamentos.pix);

  setTimeout(() => {
    document.getElementById("barDinheiro").style.width = pct(pagamentos.dinheiro);
    document.getElementById("barCartao").style.width = pct(pagamentos.cartao);
    document.getElementById("barPix").style.width = pct(pagamentos.pix);
  }, 250);
}

// ===== ÚLTIMAS VENDAS =====
function renderizarUltimasVendas(ultimas) {
  const container = document.getElementById("recentSales");
  if (!container) return;

  container.innerHTML = "";

  if (!ultimas.length) {
    container.innerHTML = `
      <div class="empty-state">
        <i data-lucide="inbox" width="32" height="32"></i>
        <p>Nenhuma venda no período</p>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
    return;
  }

  ultimas.forEach(v => {
    const item = document.createElement("div");
    item.className = "sale-item";
    item.innerHTML = `
      <div class="sale-item-left">
        <span class="sale-item-hora"></span>
        <span class="sale-item-desc"></span>
      </div>
      <span class="sale-item-value"></span>
    `;
    item.querySelector(".sale-item-hora").textContent = `${v.hora} · ${v.pagto}`;
    item.querySelector(".sale-item-desc").textContent = v.desc;
    item.querySelector(".sale-item-value").textContent = fmt(v.valor);
    container.append(item);
  });
}

// ===== GRÁFICO =====
function initChart(registros, { inicio, fim }) {
  const canvas = document.getElementById("chartRecebimentos");
  if (!canvas || typeof Chart !== "function") return;

  const ctx = canvas.getContext("2d");
  const dias = Math.round((Date.parse(fim) - Date.parse(inicio)) / 86400000) + 1;
  const agrupamento = dias === 1 ? "hora" : dias <= 31 ? "dia" :
    dias <= 100 ? "semana" : dias <= 730 ? "mês" : "ano";
  document.getElementById("dashGraficoTitulo").textContent = `Recebimentos por ${agrupamento}`;

  const blocos = new Map();
  const semanas = dias <= 100 && dias > 31;
  function chaveDia(dia) {
    if (agrupamento === "ano") return dia.slice(0, 4);
    if (agrupamento === "mês") return dia.slice(0, 7);
    if (!semanas) return dia;
    const indice = Math.round((Date.parse(dia) - Date.parse(inicio)) / 86400000);
    return deslocarDiaDashboard(inicio, Math.floor(indice / 7) * 7);
  }

  if (dias === 1) {
    for (let hora = 0; hora < 24; hora++) blocos.set(String(hora).padStart(2, "0"), 0);
  } else if (agrupamento === "ano") {
    for (let ano = Number(inicio.slice(0, 4)); ano <= Number(fim.slice(0, 4)); ano++) {
      blocos.set(String(ano).padStart(4, "0"), 0);
    }
  } else {
    for (let dia = inicio; dia <= fim; dia = deslocarDiaDashboard(dia, 1)) {
      blocos.set(chaveDia(dia), 0);
    }
  }

  registros.forEach(({ venda, instante, dia }) => {
    const chave = dias === 1 ? formatoHoraDashboard.format(instante) : chaveDia(dia);
    blocos.set(chave, (blocos.get(chave) || 0) + Number(venda.total || 0));
  });

  const labels = [...blocos.keys()].map(chave => {
    if (agrupamento === "hora") return `${chave}h`;
    if (agrupamento === "ano") return chave;
    return chave.split("-").reverse().slice(0, 2).join("/");
  });
  const valores = [...blocos.values()];

  if (window.dashboardChart) {
    window.dashboardChart.destroy();
  }

  // Mesma cor da legenda, no tema claro e no escuro.
  const corDestaque = () => getComputedStyle(document.documentElement)
    .getPropertyValue("--crv-orange").trim() || "#D4A843";
  const preenchimento = () => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 260);
    gradient.addColorStop(0, `${corDestaque()}59`);
    gradient.addColorStop(1, `${corDestaque()}00`);
    return gradient;
  };

  window.dashboardChart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [{
        data: valores,
        borderColor: corDestaque,
        backgroundColor: preenchimento,
        borderWidth: 2,
        pointBackgroundColor: corDestaque,
        pointRadius: 4,
        // Curva que não passa acima dos valores reais.
        cubicInterpolationMode: "monotone",
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
scales: {
  y: {
    beginAtZero: true,
    // Sem vendas, a escala vai de R$ 0 a R$ 100 em vez de repetir R$ 0 e R$ 1.
    suggestedMax: valores.some(v => Number(v) > 0) ? undefined : 100,
    ticks: {
      maxTicksLimit: 6,
      callback: value => {
        return Number(value || 0).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
          minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
          maximumFractionDigits: Number.isInteger(value) ? 0 : 2
        });
      }
    }
  }
}
    }
  });
}

// Ao trocar o tema, o gráfico acompanha a cor da legenda.
new MutationObserver(() => window.dashboardChart?.update("none"))
  .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

// ===== MODAL USUÁRIO =====
async function initUserModalDashboard() {
  const btnUserModal = document.getElementById("btnUserModal");
  const userModal = document.getElementById("userModal");
  const closeUserModal = document.getElementById("closeUserModal");
  const btnSair = [...userModal.querySelectorAll("button")]
  .find(btn => btn.innerText.trim().includes("Sair do Sistema"));
  const btnAlterarSenha = [...userModal.querySelectorAll("button")]
  .find(btn => btn.innerText.trim().includes("Alterar Senha"));

  if (!btnUserModal || !userModal || !closeUserModal) return;

  btnUserModal.addEventListener("click", async () => {
    userModal.classList.remove("hidden");

    const user = await crvObterUsuarioAtual();

    if (user) {
      const strongNome = userModal.querySelector(".user-info strong");
      const spanEmail = userModal.querySelector(".user-info span");

      if (strongNome) strongNome.textContent = user.email?.split("@")[0] || "Usuário";
      if (spanEmail) spanEmail.textContent = user.email || "";
    }

    const sessaoEl = [...userModal.querySelectorAll(".user-row")]
      .find(row => row.innerText.includes("Sessão ativa"))
      ?.querySelector("strong");

    if (sessaoEl) sessaoEl.textContent = crvTempoSessaoTexto();
  });

  closeUserModal.addEventListener("click", () => {
    userModal.classList.add("hidden");
  });

  userModal.addEventListener("click", e => {
    if (e.target === userModal) {
      userModal.classList.add("hidden");
    }
  });
  if (btnSair) {
  btnSair.addEventListener("click", () => {
    abrirModalConfirmacaoSaida();
  });
}
  if (btnAlterarSenha) {
  btnAlterarSenha.addEventListener("click", () => {
    abrirModalEnviarRedefinicaoSenha();
  });
}

}

function abrirModalConfirmacaoSaida() {
  const modalExistente = document.getElementById("modalConfirmarSaida");
  if (modalExistente) modalExistente.remove();

  const modal = document.createElement("div");
  modal.id = "modalConfirmarSaida";
  modal.className = "modal-overlay";

  modal.innerHTML = `
    <div class="user-modal" style="max-width:420px;">
      <div class="user-modal-header">
        <div class="user-info">
          <div class="user-avatar">
            <i class="fa-solid fa-right-from-bracket"></i>
          </div>
          <div>
            <strong>Sair do sistema?</strong>
            <span>Confirme para encerrar sua sessão.</span>
          </div>
        </div>

        <button class="modal-close" id="btnFecharConfirmarSaida">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="user-modal-body">
        <p style="color:var(--text-secondary); margin-bottom:20px;">
          Tem certeza que deseja sair do CRV PDV?
        </p>

        <div class="user-actions user-actions-dupla">
          <button class="btn-ghost" id="btnCancelarSaida">
            <span>Cancelar</span>
          </button>

          <button class="btn-secondary" id="btnConfirmarSaida">
            Sair do Sistema
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById("btnFecharConfirmarSaida").onclick = () => modal.remove();
  document.getElementById("btnCancelarSaida").onclick = () => modal.remove();
  document.getElementById("btnConfirmarSaida").onclick = () => crvLogout();
}

// ======================================================
// MODAL ALTERAR SENHA
// ======================================================

function abrirModalAlterarSenha() {

  const modalExistente = document.getElementById("modalAlterarSenha");

  if (modalExistente) {
    modalExistente.remove();
  }

  const modal = document.createElement("div");

  modal.id = "modalAlterarSenha";
  modal.className = "modal-overlay";

  modal.innerHTML = `
    <div class="user-modal" style="max-width:420px;">

      <div class="user-modal-header">

        <div class="user-info">
          <div class="user-avatar">
            <i class="fa-solid fa-lock"></i>
          </div>

          <div>
            <strong>Alterar senha</strong>
            <span>Atualize sua senha de acesso</span>
          </div>
        </div>

        <button class="modal-close" id="btnFecharAlterarSenha">
          <i class="fa-solid fa-xmark"></i>
        </button>

      </div>

      <div class="user-modal-body">

        <div class="form-group" style="margin-bottom:16px;">
          <label style="display:block; margin-bottom:8px;">
            Nova senha
          </label>

          <input
            type="password"
            id="novaSenhaInput"
            class="input"
            placeholder="Digite a nova senha"
            style="
              width:100%;
              padding:14px;
              border-radius:14px;
              border:1px solid var(--border);
              background:var(--bg-elevated);
              color:var(--text-primary);
            "
          >
        </div>

        <div class="form-group" style="margin-bottom:20px;">
          <label style="display:block; margin-bottom:8px;">
            Confirmar senha
          </label>

          <input
            type="password"
            id="confirmarSenhaInput"
            class="input"
            placeholder="Confirme a nova senha"
            style="
              width:100%;
              padding:14px;
              border-radius:14px;
              border:1px solid var(--border);
              background:var(--bg-elevated);
              color:var(--text-primary);
            "
          >
        </div>

        <div
          id="alterarSenhaFeedback"
          style="
            margin-bottom:16px;
            font-size:.9rem;
            color:var(--text-secondary);
          "
        ></div>

        <div class="user-actions user-actions-dupla">

          <button
            class="btn-ghost"
            id="btnCancelarAlterarSenha"
          >
            <span>Cancelar</span>
          </button>

          <button
            class="btn-secondary"
            id="btnSalvarNovaSenha"
          >
            Salvar senha
          </button>

        </div>

      </div>

    </div>
  `;

  document.body.appendChild(modal);

  const fechar = () => modal.remove();

  document.getElementById("btnFecharAlterarSenha").onclick = fechar;

  document.getElementById("btnCancelarAlterarSenha").onclick = fechar;

  document.getElementById("btnSalvarNovaSenha").onclick = async () => {

    const senha = document.getElementById("novaSenhaInput").value.trim();

    const confirmar = document.getElementById("confirmarSenhaInput").value.trim();

    const feedback = document.getElementById("alterarSenhaFeedback");

    if (!senha || !confirmar) {

      feedback.innerHTML = "Preencha todos os campos.";
      feedback.style.color = "#FF7070";

      return;
    }

    if (senha.length < 6) {

      feedback.innerHTML = "A senha deve ter pelo menos 6 caracteres.";
      feedback.style.color = "#FF7070";

      return;
    }

    if (senha !== confirmar) {

      feedback.innerHTML = "As senhas não coincidem.";
      feedback.style.color = "#FF7070";

      return;
    }

    feedback.innerHTML = "Alterando senha...";
    feedback.style.color = "var(--text-secondary)";

    const resultado = await crvAlterarSenha(senha);

    if (resultado.ok) {

      feedback.innerHTML = resultado.mensagem;
      feedback.style.color = "var(--crv-green)";

      setTimeout(() => {
        fechar();
      }, 1200);

    } else {

      feedback.innerHTML = resultado.mensagem;
      feedback.style.color = "#FF7070";
    }
  };
}

// ==== REDEFINIÇÃO DE SENHA ====
async function abrirModalEnviarRedefinicaoSenha() {
  const user = await crvObterUsuarioAtual();
  const email = user?.email || "";

  const modalExistente = document.getElementById("modalEnviarRedefinicaoSenha");
  if (modalExistente) modalExistente.remove();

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
        <div style="display:flex; flex-direction:column; gap:4px;">
  <strong>Redefinir senha</strong>

  <span style="
    font-size:.9rem;
    color:var(--text-secondary);
    font-weight:500;
    line-height:1.4;
  ">
    Enviaremos um link para seu e-mail
  </span>
</div>
      </div>

      <button class="modal-close" id="btnFecharRedefinicaoSenha">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>

    <div class="user-modal-body">
      <label style="display:block; margin-bottom:10px; font-weight:700;">
        E-mail para redefinição
      </label>

      <input
        type="email"
        id="emailRedefinicaoSenha"
        value="${email || ""}"
        placeholder="Digite o e-mail"
        style="
          width:100%;
          padding:16px 18px;
          border-radius:16px;
          border:1px solid var(--border);
          background:var(--bg-elevated);
          color:var(--text-primary);
          font-size:1rem;
          font-weight:700;
          margin-bottom:18px;
        "
      >

      <div id="feedbackRedefinicaoSenha" style="margin-bottom:16px; color:var(--text-secondary);"></div>

      <div class="user-actions user-actions-dupla">
        <button class="btn-ghost" id="btnCancelarRedefinicaoSenha">
          <span>Cancelar</span>
        </button>

        <button class="btn-secondary" id="btnEnviarRedefinicaoSenha">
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
    feedback.textContent = "Enviando link...";
    feedback.style.color = "var(--text-secondary)";

    const emailDigitado = document.getElementById("emailRedefinicaoSenha").value.trim();

if (!emailDigitado) {
  feedback.textContent = "Informe um e-mail válido.";
  feedback.style.color = "#FF7070";
  return;
}

    const resultado = await crvEnviarLinkRedefinicaoSenha(emailDigitado);

    feedback.textContent = resultado.mensagem;
    feedback.style.color = resultado.ok ? "var(--crv-green)" : "#FF7070";
  };
}

// ===== INIT =====
document.addEventListener("DOMContentLoaded", async () => {

  if (typeof window.crvAguardarEmpresa === "function") {
    const empresaOk = await window.crvAguardarEmpresa();

    if (!empresaOk) {
      logSistema(
        "DASHBOARD",
        "Empresa não carregou após aguardar autenticação.",
        "error"
      );
      return;
    }
  }

  if (!window.APP_EMPRESA_ID) return;
  inicializarPeriodoDashboard();
  await initDashboard();

});
