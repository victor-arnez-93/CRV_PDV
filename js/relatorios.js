// ======================================================
// CRV PDV - RELATÓRIOS GERENCIAIS
// Supabase real + lucro + PDF + Excel formatado
// ======================================================

const fmt = valor => Number(valor || 0).toLocaleString("pt-BR", {
  style: "currency",
  currency: "BRL"
});

let periodoAtivo = "hoje";
let chartHoras = null;
let chartPagtos = null;

let vendasData = [];
let itensData = [];
let produtosData = [];
let caixasHistorico = [];
let agendaFechadaData = [];
let agendaControleData = [];
let mensalidadesAgendaRelatorio = [];
let cobrancasExtrasAgendaRelatorio = [];
let configuracaoAgendaRelatorio = null;
let tipoNegocioRelatorio = "";
let nomeFantasiaRelatorio = "empresa";

const TIPOS_COM_AGENDA_ESPORTIVA = [
  "arena_quadras",
  "arena",
  "society",
  "arena_society",
  "arena_esportiva",
  "arena_beach",
  "beach_sports",
  "beach_tennis",
  "futvolei",
  "futevolei",
  "volei_areia",
  "quadras",
  "quadras_esportivas"
];

function normalizarFormaPagamentoRelatorio(forma) {
  const valor = String(forma || "").toLowerCase().trim();

  if (valor === "cartao") return "debito";
  if (valor === "débito") return "debito";
  if (valor === "crédito") return "credito";

  return valor || "—";
}

function labelFormaPagamentoRelatorio(forma) {
  const valor = normalizarFormaPagamentoRelatorio(forma);

  const labels = {
    dinheiro: "Dinheiro",
    debito: "Débito",
    credito: "Crédito",
    pix: "PIX",
    misto: "Misto",
    comanda: "Comanda",
    "—": "—"
  };

  return labels[valor] || valor.toUpperCase();
}

function empresaUsaAgendaEsportiva() {
  if (
    typeof window.crvSegmentoArena === "function" &&
    window.crvSegmentoArena()
  ) {
    return true;
  }

  const tipo = String(
    window.CRV_CONFIG?.empresa?.tipo_negocio ||
    tipoNegocioRelatorio ||
    window.APP_EMPRESA_TIPO ||
    ""
  )
    .toLowerCase()
    .trim();

  return TIPOS_COM_AGENDA_ESPORTIVA.includes(tipo);
}

// ======================================================
// OFFLINE RELATÓRIOS
// ======================================================

async function obterDadosOfflineRelatorios() {

  const vendasCache =
    await crvOfflineDB.obterCache("relatorios_vendas") || [];

  const itensCache =
    await crvOfflineDB.obterCache("relatorios_itens") || [];

  const caixasCache =
    await crvOfflineDB.obterCache("relatorios_caixas") || [];

  const fila =
    await crvOfflineDB.obterFilaOffline();

  const vendasPendentes =
    fila
      .filter(item => item.tabela === "vendas")
      .map(item => item.payload);

  const itensPendentes =
    fila
      .filter(item => item.tabela === "vendas_itens")
      .flatMap(item => {
        return Array.isArray(item.payload)
          ? item.payload
          : [item.payload];
      });

  return {
    vendas: [
      ...vendasPendentes,
      ...vendasCache
    ],

    itens: [
      ...itensPendentes,
      ...itensCache
    ],

    caixas: caixasCache
  };
}

// ======================================================
// INIT
// ======================================================

document.addEventListener("DOMContentLoaded", async () => {
  const hoje = obterHojeLocalRelatorio();

  document.getElementById("dataInicio").value = hoje;
  document.getElementById("dataFim").value = hoje;

  await aguardarContextoRelatorios();
  await carregarDados();

  if (typeof crvAtualizarStatusCaixaGlobal === "function") {
    crvAtualizarStatusCaixaGlobal();
  }

  renderRelatorio();

  document.getElementById("btnExportPDF")?.addEventListener("click", exportarPDF);
  document.getElementById("btnExportExcel")?.addEventListener("click", exportarExcel);
});

async function aguardarContextoRelatorios() {
  let tentativas = 0;

  while (tentativas < 40) {
    if (window.auth?.verificarSessao) {
      await window.auth.verificarSessao();
    }

    if (
  window.APP_EMPRESA_ID &&
  window.crvOfflineDB
) {
  return true;
}

    await new Promise(resolve => setTimeout(resolve, 150));
    tentativas++;
  }

  return false;
}

function obterHojeLocalRelatorio() {
  const agora = new Date();

  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;
}

function obterEmpresaId() {
  return window.APP_EMPRESA_ID || APP_EMPRESA_ID || null;
}

async function carregarPaginasSupabaseRelatorio(criarConsulta) {
  const registros = [];
  const tamanhoPagina = 1000;
  let inicio = 0;

  while (true) {
    const { data, error } = await criarConsulta()
      .range(inicio, inicio + tamanhoPagina - 1);

    if (error) throw error;

    const pagina = Array.isArray(data) ? data : [];
    registros.push(...pagina);

    if (pagina.length < tamanhoPagina) break;
    inicio += tamanhoPagina;
  }

  return registros;
}

// ======================================================
// CARREGAR DADOS
// ======================================================
async function carregarDados() {
  try {
    const empresaId = obterEmpresaId();

    if (!empresaId) {
      console.warn("[RELATÓRIOS] empresa_id não encontrado.");
      return;
    }

    let vendas = [];
    let itens = [];
    let caixas = [];
    let produtos = [];
    let classificacaoAtual=new Map();
    let empresa = null;

    if (
      window.APP_STATUS?.online &&
      window.APP_STATUS?.supabase_ok &&
      window.sb
    ) {

      const vendasSupabase = await carregarPaginasSupabaseRelatorio(() => sb
        .from("vendas")
        .select("*")
        .eq("empresa_id", empresaId)
        .order("data", { ascending: false }));

      const itensSupabase = await carregarPaginasSupabaseRelatorio(() => sb
        .from("vendas_itens")
        .select("*")
        .eq("empresa_id", empresaId));

      const caixasSupabase = await carregarPaginasSupabaseRelatorio(() => sb
        .from("caixa")
        .select("*")
        .eq("empresa_id", empresaId)
        .order("data_abertura", { ascending: false }));

      const { data: produtosSupabase, error: erroProdutos } = await sb
  .from("produtos")
  .select("*")
  .eq("empresa_id", empresaId)
  .eq("ativo", true)
  .order("estoque", { ascending: true });

if (erroProdutos) throw erroProdutos;

produtos = Array.isArray(produtosSupabase)
  ? produtosSupabase.filter(produto => {
      return produto.controla_estoque !== false &&
        Number(produto.estoque || 0) <= Number(produto.estoque_minimo ?? 5);
    })
  : [];

const { data: empresaSupabase, error: erroEmpresa } = await sb
        .from("empresas")
        .select("nome_fantasia,nome,tipo_negocio")
        .eq("id", empresaId)
        .maybeSingle();

      if (erroEmpresa) throw erroEmpresa;

empresa = empresaSupabase || null;

tipoNegocioRelatorio = String(
  empresa?.tipo_negocio ||
  window.CRV_CONFIG?.empresa?.tipo_negocio ||
  ""
)
  .toLowerCase()
  .trim();

vendas = Array.isArray(vendasSupabase)
        ? vendasSupabase
        : [];

      itens = Array.isArray(itensSupabase)
        ? itensSupabase
        : [];

      caixas = Array.isArray(caixasSupabase)
        ? caixasSupabase
        : [];

      classificacaoAtual=await window.crvTrilha?.porProduto(empresaId,itens.map(i=>i.produto_id))||new Map();
      const trilha=await window.crvTrilha?.carregar(empresaId);
      produtos=produtos.map(p=>({...p,categoria:trilha?.(p.categoria,p.tipo_item||"produto")||p.categoria}));
      await crvOfflineDB.salvarCache("relatorios_vendas", vendas);
      await crvOfflineDB.salvarCache("relatorios_itens", itens);
      await crvOfflineDB.salvarCache("relatorios_caixas", caixas);

    } else {

      crvLog(
        "RELATÓRIOS",
        "Modo offline - usando IndexedDB",
        "warn"
      );

      const dadosOffline =
        await obterDadosOfflineRelatorios();

      vendas = dadosOffline.vendas;
      itens = dadosOffline.itens;
      caixas = dadosOffline.caixas;
    }

    itensData = Array.isArray(itens)
      ? itens
      : [];

      produtosData = Array.isArray(produtos)
  ? produtos
  : [];

    const itensPorVenda = new Map();

    itensData.forEach(item => {
      const vendaId = String(item.venda_id || "");
      if (!vendaId) return;

      if (!itensPorVenda.has(vendaId)) {
        itensPorVenda.set(vendaId, []);
      }

      itensPorVenda.get(vendaId).push({...item,classificacao:classificacaoAtual.get(item.produto_id)||""});
    });

    vendasData = (vendas || []).map(venda => {
      const itensVenda = itensPorVenda.get(String(venda.id)) || [];

      const lucroTotal = itensVenda.reduce((acc, item) => {
        return acc + Number(item.lucro_total || 0);
      }, 0);

      return {
        ...venda,
        itens: itensVenda,
        lucro_total:
          venda.comanda_lucro_total != null ? Number(venda.comanda_lucro_total) : (Number(venda.lucro_total || 0) || lucroTotal)
      };
    });

    caixasHistorico =
      Array.isArray(caixas)
        ? caixas
        : [];

    if (
      empresaUsaAgendaEsportiva() &&
      window.APP_STATUS?.online &&
      window.APP_STATUS?.supabase_ok &&
      window.sb
    ) {
      const [jogosResp, configAgendaResp] = await Promise.all([
        sb
          .from("agenda")
          .select("id, tipo_jogo, local_recurso, hora_inicio, hora_fim, data_agendamento, cliente_nome, total_pago_jogadores, total_pendente_jogadores, total_jogadores, status_jogo")
          .eq("empresa_id", empresaId)
          .in("status_jogo", ["fechado", "pago", "cobranca"])
          .order("data_agendamento", { ascending: false })
          .limit(200),

        sb
          .from("agenda_configuracao")
          .select("hora_abertura,hora_fechamento,cobrar_quinta_semana")
          .eq("empresa_id", empresaId)
          .maybeSingle()
      ]);

      if (jogosResp.error) {
        console.warn("[RELATÓRIOS][AGENDA]", jogosResp.error);
        agendaFechadaData = [];
      } else {
        agendaFechadaData = Array.isArray(jogosResp.data)
          ? jogosResp.data
          : [];
      }

      if (configAgendaResp.error) {
        console.warn("[RELATÓRIOS][GRADE]", configAgendaResp.error);
        configuracaoAgendaRelatorio = null;
      } else {
        configuracaoAgendaRelatorio = configAgendaResp.data || null;
      }
    } else {
      agendaFechadaData = [];
      agendaControleData = [];
      mensalidadesAgendaRelatorio = [];
      cobrancasExtrasAgendaRelatorio = [];
      configuracaoAgendaRelatorio = null;
    }

    nomeFantasiaRelatorio =
      limparNomeArquivo(
        empresa?.nome_fantasia ||
        empresa?.nome ||
        window.CRV_CONFIG?.empresa?.nome_fantasia ||
        "empresa"
      );

  } catch (err) {
    console.error(err);

    crvLog(
      "RELATÓRIOS",
      err.message,
      "error"
    );

    mostrarModalAviso(
      "Não foi possível carregar os relatórios agora."
    );

    vendasData = [];
    itensData = [];
    produtosData = [];
    caixasHistorico = [];
    agendaFechadaData = [];
    agendaControleData = [];
    mensalidadesAgendaRelatorio = [];
    cobrancasExtrasAgendaRelatorio = [];
  }
}

// ======================================================
// PERÍODO
// ======================================================

function setPeriodo(btn, periodo) {
  document.querySelectorAll(".periodo-btn").forEach(b => b.classList.remove("active"));

  btn.classList.add("active");
  periodoAtivo = periodo;

  renderRelatorio();
}

function aplicarPeriodo() {
  const dataInicio = document.getElementById("dataInicio")?.value;
  const dataFim = document.getElementById("dataFim")?.value;

  if (!dataInicio || !dataFim) {
    mostrarModalAviso("Informe as datas inicial e final para filtrar o relatório.");
    return;
  }

  if (dataInicio > dataFim) {
    mostrarModalAviso("A data inicial não pode ser posterior à data final.");
    return;
  }

  periodoAtivo = "custom";
  document.querySelectorAll(".periodo-btn").forEach(b => b.classList.remove("active"));
  renderRelatorio();
}

function getPeriodoDetalhado() {
  const { inicio, fim } = getIntervaloPeriodo();

  return `${inicio.toLocaleDateString("pt-BR")} a ${fim.toLocaleDateString("pt-BR")}`;
}

function getPeriodoLabel() {
  return {
    hoje: "Hoje",
    semana: "Últimos 7 dias",
    mes: "Últimos 30 dias",
    trimestre: "Últimos 90 dias",
    semestre: "Últimos 180 dias",
    ano: "Últimos 365 dias",
    custom: "Personalizado"
  }[periodoAtivo] || "Hoje";
}

function getIntervaloPeriodo() {
  const agora = new Date();
  let inicio = new Date();
  let fim = new Date();

  if (periodoAtivo === "hoje") {
    inicio.setHours(0, 0, 0, 0);
    fim.setHours(23, 59, 59, 999);
  }

  if (periodoAtivo === "semana") {
    inicio.setDate(agora.getDate() - 6);
    inicio.setHours(0, 0, 0, 0);
    fim.setHours(23, 59, 59, 999);
  }

  const diasPorPeriodo = {
    mes: 30,
    trimestre: 90,
    semestre: 180,
    ano: 365
  };

  if (diasPorPeriodo[periodoAtivo]) {
    inicio.setDate(agora.getDate() - (diasPorPeriodo[periodoAtivo] - 1));
    inicio.setHours(0, 0, 0, 0);
    fim.setHours(23, 59, 59, 999);
  }

  if (periodoAtivo === "custom") {
    const dataInicio = document.getElementById("dataInicio")?.value;
    const dataFim = document.getElementById("dataFim")?.value;

    inicio = new Date(`${dataInicio}T00:00:00`);
    fim = new Date(`${dataFim}T23:59:59.999`);
  }

  return { inicio, fim };
}

function dataVendaRelatorio(data) {
  if (!data) return null;

  let valor = String(data).trim().replace(" ", "T");

  const temTimezone =
    /z$/i.test(valor) ||
    /[+-]\d{2}:\d{2}$/.test(valor);

  if (valor.includes("T") && !temTimezone) {
    valor += "Z";
  }

  const dataNormalizada = new Date(valor);

  return Number.isNaN(dataNormalizada.getTime())
    ? null
    : dataNormalizada;
}

function formatarDataVendaRelatorio(data) {
  const d = dataVendaRelatorio(data);
  if (!d) return "—";

  return d.toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo"
  });
}

function formatarHoraVendaRelatorio(data) {
  const d = dataVendaRelatorio(data);
  if (!d) return "—";

  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo"
  });
}

function vendaCanceladaRelatorio(venda) {
  return String(venda?.status_operacional || "concluida").toLowerCase() === "cancelada";
}

function getVendasFiltradas() {
  const { inicio, fim } = getIntervaloPeriodo();

  return vendasData
    .filter(venda => {
      if (vendaCanceladaRelatorio(venda)) return false;

      const dataVenda = dataVendaRelatorio(venda.data);
      if (!dataVenda || Number.isNaN(dataVenda.getTime())) return false;

      return dataVenda >= inicio && dataVenda <= fim;
    })
    .sort((a, b) => {
      const dataA = dataVendaRelatorio(a.data);
      const dataB = dataVendaRelatorio(b.data);

      return (dataB?.getTime() || 0) - (dataA?.getTime() || 0);
    });
}

// ======================================================
// RENDER GERAL
// ======================================================
function renderRelatorio() {
  const vendas = getVendasFiltradas();

  const faturamento = vendas.reduce((acc, v) => acc + Number(v.total || 0), 0);
  const lucro = vendas.reduce((acc, v) => acc + Number(v.lucro_total || 0), 0);
  const qtd = vendas.filter(v => v.comanda_evento !== "parcial").length;
  const ticket = qtd > 0 ? totalConcluidoComandas(vendas) / qtd : 0;
  const margem = totalConcluidoComandas(vendas) > 0 ? (lucro / totalConcluidoComandas(vendas)) * 100 : 0;

  document.getElementById("relRecebimentos").textContent = fmt(faturamento);
  document.getElementById("relLucro").textContent = fmt(lucro);
  document.getElementById("relMargem").textContent = `Margem: ${margem.toFixed(1)}%`;
  document.getElementById("relVendas").textContent = qtd;
  document.getElementById("relTicket").textContent = fmt(ticket);

renderComparativoPeriodo(faturamento);

  document.getElementById("badgePeriodo").textContent = getPeriodoLabel();
  document.getElementById("subtitleRelatorio").textContent =
    `Exibindo dados de: ${getPeriodoLabel()}`;

  renderGraficoHoras(vendas);
  renderGraficoPagamentos(vendas);
  renderTopProdutos(vendas);
  renderTopProdutosLucro(vendas);
  renderRecebimentosJogos(vendas);
  renderProdutosEstoqueBaixo();
  renderHistoricoCaixas();
}

function renderComparativoPeriodo(faturamentoAtual) {
  const delta = document.getElementById("relRecebimentosDelta");
  if (!delta) return;

  const { inicio, fim } = getIntervaloPeriodo();
  const duracao = fim.getTime() - inicio.getTime();

  const inicioAnterior = new Date(inicio.getTime() - duracao - 1);
  const fimAnterior = new Date(inicio.getTime() - 1);

const vendasAnterior = vendasData.filter(venda => {
  if (vendaCanceladaRelatorio(venda)) return false;

  const dataVenda = dataVendaRelatorio(venda.data);
  if (!dataVenda || Number.isNaN(dataVenda.getTime())) return false;

  return dataVenda >= inicioAnterior && dataVenda <= fimAnterior;
});

  const faturamentoAnterior = vendasAnterior.reduce((acc, venda) => {
    return acc + Number(venda.total || 0);
  }, 0);

  if (faturamentoAnterior <= 0) {
    delta.textContent = "sem período anterior";
    delta.className = "card-sub";
    return;
  }

  const variacao = ((faturamentoAtual - faturamentoAnterior) / faturamentoAnterior) * 100;
  const sinal = variacao >= 0 ? "↑" : "↓";

  delta.textContent = `${sinal} ${Math.abs(variacao).toFixed(1)}% vs período anterior`;
  delta.className = variacao >= 0 ? "card-sub relatorio-delta positivo" : "card-sub relatorio-delta negativo";
}

function renderProdutosEstoqueBaixo() {
  let card = document.getElementById("cardEstoqueBaixo");

  if (!card) {
    const referencia = document.getElementById("cardRelatorioJogos");

    if (!referencia) return;

    card = document.createElement("div");
    card.id = "cardEstoqueBaixo";
    card.className = "card relatorio-estoque-baixo";

    card.innerHTML = `
      <div class="grafico-header">
        <h3>Produtos com estoque baixo</h3>
        <span class="badge-soft" id="badgeEstoqueBaixo">0 item(ns)</span>
      </div>

      <div id="listaEstoqueBaixo"></div>
    `;

    referencia.insertAdjacentElement("afterend", card);
  }

  const lista = document.getElementById("listaEstoqueBaixo");
  const badge = document.getElementById("badgeEstoqueBaixo");

  const produtos = produtosData.filter(produto => {
    return (
      produto.controla_estoque !== false &&
      Number(produto.estoque || 0) <= Number(produto.estoque_minimo ?? 5)
    );
  })
    .sort((a, b) => Number(a.estoque || 0) - Number(b.estoque || 0))
    .slice(0, 5);

  if (badge) {
    badge.textContent = `${produtos.length} item(ns)`;
  }

  if (!lista) return;

  if (!produtos.length) {
    lista.innerHTML = `<div class="empty-relatorio"><p>Nenhum produto com estoque baixo.</p></div>`;
    return;
  }

  lista.innerHTML = produtos.map(produto => `
    <div class="estoque-baixo-item">
      <div>
        <strong>${produto.nome || "Produto"}</strong>
        <small>${escaparHTMLRelatorio(produto.categoria || "Sem categoria")}</small>
      </div>

      <span>${Number(produto.estoque || 0)} ${produto.unidade_venda || "un"} · mín. ${Number(produto.estoque_minimo ?? 5)}</span>
    </div>
  `).join("");
}

// ======================================================
// GRÁFICO HORAS
// ======================================================
function horaParaMinutosRelatorio(hora) {
  const partes = String(hora || "")
    .slice(0, 5)
    .split(":")
    .map(Number);

  const h = partes[0];
  const m = partes[1] || 0;

  if (!Number.isFinite(h) || !Number.isFinite(m)) {
    return null;
  }

  return h * 60 + m;
}

function obterHorasGraficoRelatorio(vendas = []) {
  const diaCompleto = Array.from({ length: 24 }, (_, i) => i);

  if (!empresaUsaAgendaEsportiva() || !configuracaoAgendaRelatorio) {
    return diaCompleto;
  }

  const abertura = horaParaMinutosRelatorio(
    configuracaoAgendaRelatorio.hora_abertura
  );

  let fechamento = horaParaMinutosRelatorio(
    configuracaoAgendaRelatorio.hora_fechamento
  );

  if (abertura === null || fechamento === null) {
    return diaCompleto;
  }

  if (fechamento <= abertura) {
    fechamento += 1440;
  }

  const primeiraHora = Math.floor(abertura / 60);
  const limiteHora = Math.ceil(fechamento / 60);
  const horas = [];

  for (let hora = primeiraHora; hora < limiteHora; hora++) {
    horas.push(hora % 24);
  }

  if (!horas.length) {
    return diaCompleto;
  }

  const existeVendaForaDaGrade = vendas.some(venda => {
    const horaVenda = obterHoraVendaRelatorio(venda.data);
    return horaVenda !== null && !horas.includes(horaVenda);
  });

  return existeVendaForaDaGrade
    ? diaCompleto
    : horas;
}

function obterHoraVendaRelatorio(data) {
  const dataVenda = dataVendaRelatorio(data);

  if (!dataVenda) return null;

  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    hourCycle: "h23"
  }).formatToParts(dataVenda);

  const hora = Number(
    partes.find(parte => parte.type === "hour")?.value
  );

  return Number.isFinite(hora) ? hora : null;
}

function renderGraficoHoras(vendas) {
  const horasNumericas = obterHorasGraficoRelatorio(vendas);

  const horas = horasNumericas.map(hora =>
    `${String(hora).padStart(2, "0")}h`
  );

  const dados = Array(horasNumericas.length).fill(0);

  vendas.forEach(venda => {
    const hora = obterHoraVendaRelatorio(venda.data);

    if (hora === null) return;

    const index = horasNumericas.indexOf(hora);

    if (index >= 0) {
      dados[index] += Number(venda.total || 0);
    }
  });

  const canvas = document.getElementById("chartHoras");
  const scroll = document.getElementById("graficoHorasScroll");
  const inner = document.getElementById("graficoHorasInner");

  if (!canvas) return;

  if (scroll && inner) {
    const larguraVisivel = scroll.clientWidth || 0;

    const larguraGrafico = Math.max(
      larguraVisivel,
      horasNumericas.length * 72
    );

    inner.style.width = `${larguraGrafico}px`;
    scroll.scrollLeft = 0;
  }

  const ctx = canvas.getContext("2d");

  if (!ctx) return;

  if (chartHoras) {
    chartHoras.destroy();
  }

  chartHoras = new Chart(ctx, {
    type: "bar",
    data: {
      labels: horas,
      datasets: [{
        data: dados,
        backgroundColor: "rgba(249,137,72,0.7)",
        borderColor: "#F98948",
        borderWidth: 1,
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        }
      }
    }
  });
}

// ======================================================
// GRÁFICO PAGAMENTOS
// ======================================================
function renderGraficoPagamentos(vendas) {
  const totais = {
    dinheiro: 0,
    debito: 0,
    credito: 0,
    pix: 0,
    misto: 0
  };

  vendas.forEach(venda => {
    for (const parcela of window.crvPagamentosVenda.parcelas(venda)) {
      const forma = normalizarFormaPagamentoRelatorio(parcela.forma);
      if (Object.hasOwn(totais, forma)) totais[forma] += Number(parcela.valor || 0);
    }
  });

  const ctx = document.getElementById("chartPagamentos")?.getContext("2d");
  if (!ctx) return;

  if (chartPagtos) chartPagtos.destroy();

  chartPagtos = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Dinheiro", "Débito", "Crédito", "PIX", "Misto"],
      datasets: [{
        data: [
          totais.dinheiro,
          totais.debito,
          totais.credito,
          totais.pix,
          totais.misto
        ],
        backgroundColor: ["#54CD16", "#F98948", "#D4A843", "#00D4FF", "#7C6354"]
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false
    }
  });

  const legenda = document.getElementById("pagamentoLegenda");

  if (legenda) {
    legenda.innerHTML = `
      <div class="legenda-item"><span>Dinheiro</span><strong>${fmt(totais.dinheiro)}</strong></div>
      <div class="legenda-item"><span>Débito</span><strong>${fmt(totais.debito)}</strong></div>
      <div class="legenda-item"><span>Crédito</span><strong>${fmt(totais.credito)}</strong></div>
      <div class="legenda-item"><span>PIX</span><strong>${fmt(totais.pix)}</strong></div>
      <div class="legenda-item"><span>Misto</span><strong>${fmt(totais.misto)}</strong></div>
    `;
  }
}

// ======================================================
// TOP ITENS DO CATÁLOGO
// ======================================================
function itemEhPagamentoJogo(item) {
  const origem = String(item.origem || "").toLowerCase().trim();
  const nome = String(item.nome || "").toLowerCase().trim();

  return (
    origem === "agenda" ||
    origem === "agenda_avulso" ||
    origem === "agenda_mensalidade" ||
    origem === "agenda_quinta_semana" ||
    Boolean(item.agenda_id) ||
    Boolean(item.agenda_jogador_id) ||
    nome.startsWith("pagamento de jogo") ||
    nome.startsWith("pagamento direto jogo") ||
    nome.includes("jogo -") ||
    nome.includes("jogo avulso") ||
    nome.includes("jogo mensal")
  );
}

function montarRankingProdutos(vendas) {
  const mapa = {};

  vendas.forEach(venda => {
    (venda.itens || []).forEach(item => {
      if (itemEhPagamentoJogo(item)) {
        return;
      }

      const chave = String(item.nome || "Item")
        .trim()
        .toLowerCase();

      const nomeFormatado =
        chave.charAt(0).toUpperCase() + chave.slice(1);

      if (!mapa[chave]) {
        mapa[chave] = {
          nome: nomeFormatado,
          classificacao:item.classificacao||"",
          qtd: 0,
          total: 0,
          lucro: 0
        };
      }

      if(mapa[chave].classificacao!==(item.classificacao||""))mapa[chave].classificacao="Várias classificações";
      mapa[chave].qtd += Number(item.quantidade || 0);
      mapa[chave].total += Number(item.preco || 0) * Number(item.quantidade || 0);
      mapa[chave].lucro += Number(item.lucro_total || 0);
    });
  });

  return Object.values(mapa);
}

function renderTopProdutos(vendas) {
  const lista = montarRankingProdutos(vendas)
    .sort((a, b) => b.qtd - a.qtd)
    .slice(0, 5);

  const container = document.getElementById("topProdutos");
  const badge = document.getElementById("badgeTopQtd");

  if (badge) badge.textContent = `${lista.length} item(ns)`;

  if (!container) return;

  if (!lista.length) {
    container.innerHTML = `<div class="empty-relatorio"><p>Sem dados</p></div>`;
    return;
  }

  const max = Math.max(...lista.map(p => p.qtd), 1);

  container.innerHTML = lista.map((p, index) => `
    <div class="top-produto-item">
      <div class="top-rank">${index + 1}</div>
      <div class="top-produto-info">
        <div class="top-produto-nome">${p.nome}</div>
        <div class="top-produto-qtd">${p.qtd} unidade(s)${p.classificacao?" · "+escaparHTMLRelatorio(p.classificacao):""}</div>
      </div>
      <div class="top-bar-wrap">
        <div class="top-bar" style="width:${((p.qtd / max) * 100).toFixed(1)}%"></div>
      </div>
      <span class="top-produto-val">${fmt(p.total)}</span>
    </div>
  `).join("");
}

function renderTopProdutosLucro(vendas) {
  const lista = montarRankingProdutos(vendas)
    .sort((a, b) => b.lucro - a.lucro)
    .slice(0, 5);

  const container = document.getElementById("topProdutosLucro");
  const badge = document.getElementById("badgeTopLucro");

  if (badge) badge.textContent = `${lista.length} item(ns)`;

  if (!container) return;

  if (!lista.length) {
    container.innerHTML = `<div class="empty-relatorio"><p>Sem dados</p></div>`;
    return;
  }

  const max = Math.max(...lista.map(p => p.lucro), 1);

  container.innerHTML = lista.map((p, index) => `
    <div class="top-produto-item">
      <div class="top-rank">${index + 1}</div>
      <div class="top-produto-info">
        <div class="top-produto-nome">${p.nome}</div>
        <div class="top-produto-qtd">${p.qtd} unidade(s) · ${fmt(p.total)} vendido</div>
      </div>
      <div class="top-bar-wrap">
        <div class="top-bar" style="width:${((p.lucro / max) * 100).toFixed(1)}%"></div>
      </div>
      <span class="top-produto-lucro">${fmt(p.lucro)}</span>
    </div>
  `).join("");
}

function renderRecebimentosJogos(vendas) {
  const card = document.getElementById("cardRelatorioJogos");
  const lista = document.getElementById("listaJogosRelatorio");
  const badge = document.getElementById("badgeJogosQtd");

  if (!card || !lista) return;

  if (!empresaUsaAgendaEsportiva()) {
    card.style.display = "none";
    lista.innerHTML = "";
    if (badge) badge.textContent = "0 jogo(s)";
    return;
  }

  const jogos = montarRecebimentosJogosAgrupados(vendas).slice(0, 5);

  if (badge) {
    badge.textContent = `${jogos.length} jogo(s)`;
  }

  if (!jogos.length) {
    card.style.display = "none";
    lista.innerHTML = "";
    return;
  }

  card.style.display = "block";

  lista.innerHTML = jogos.map(item => `
    <div class="jogo-relatorio-item">
      <div>
        <strong>${item.descricao}</strong>
        <small>
          ${formatarDataVendaRelatorio(item.data)}
          ·
          ${item.forma}
          ·
          ${
            item.ehMensalidade
              ? "Mensalidade do horário"
              : `Direto: ${item.qtdDireto} jogador${item.qtdDireto !== 1 ? "es" : ""}`
          }
          ·
          Comanda: ${item.qtdComanda} jogador${item.qtdComanda !== 1 ? "es" : ""}
        </small>
      </div>

      <span>${fmt(item.total)}</span>
    </div>
  `).join("");
}

// ======================================================
// HISTÓRICO DE CAIXAS
// ======================================================
function renderHistoricoCaixas() {
  const container = document.getElementById("historicoCaixas");
  const badge = document.getElementById("badgeCaixasQtd");

  if (!container) return;

  const { inicio, fim } = getIntervaloPeriodo();

  const fechados = caixasHistorico
    .filter(c => c.status === "fechado")
    .filter(caixa => {
      const dataReferencia = dataVendaRelatorio(
        caixa.data_fechamento || caixa.data_abertura
      );

      return (
        dataReferencia &&
        !Number.isNaN(dataReferencia.getTime()) &&
        dataReferencia >= inicio &&
        dataReferencia <= fim
      );
    })
    .sort((a, b) => {
      const dataA = dataVendaRelatorio(a.data_fechamento || a.data_abertura);
      const dataB = dataVendaRelatorio(b.data_fechamento || b.data_abertura);
      return (dataB?.getTime() || 0) - (dataA?.getTime() || 0);
    });

  if (badge) {
    badge.textContent = `${fechados.length} caixa(s)`;
  }

  if (!fechados.length) {
    container.innerHTML = `<div class="empty-relatorio"><p>Nenhum caixa fechado ainda</p></div>`;
    return;
  }

  container.innerHTML = fechados.map(caixa => `
    <div class="caixa-historico-item">
      <div class="caixa-hist-info">
        <div class="caixa-hist-col">
          <span class="caixa-hist-label">Abertura</span>
          <strong class="caixa-hist-val">${formatarDataHoraCaixa(caixa.data_abertura)}</strong>
          <span class="caixa-hist-label" data-operador-caixa="${caixa.operador_abertura_id || ""}"></span>
        </div>

        <div class="caixa-hist-col">
          <span class="caixa-hist-label">Fechamento</span>
          <strong class="caixa-hist-val">${formatarDataHoraCaixa(caixa.data_fechamento)}</strong>
          <span class="caixa-hist-label" data-operador-caixa="${caixa.operador_fechamento_id || ""}"></span>
        </div>

        <div class="caixa-hist-col">
          <span class="caixa-hist-label">Valor inicial</span>
          <strong class="caixa-hist-val">${fmt(caixa.valor_inicial)}</strong>
        </div>

        <div class="caixa-hist-col">
          <span class="caixa-hist-label">Valor final</span>
          <strong class="caixa-hist-val green">${fmt(caixa.valor_final)}</strong>
        </div>
      </div>
    </div>
  `).join("");

  window.crvCarregarNomesOperadores?.().then(nomes => {
    if (!nomes) return;
    container.querySelectorAll("[data-operador-caixa]").forEach(el => {
      el.textContent = `por ${crvNomeOperador(el.dataset.operadorCaixa)}`;
    });
  });
}

// vendas.data vem do banco em UTC, sem indicar o fuso.
function dataUTCRelatorio(data) {
  const texto = String(data);
  return /T[\d:.]+$/.test(texto) ? `${texto}Z` : data;
}

function formatarDataHoraCaixa(data) {
  if (!data) return "—";

  return new Date(dataUTCRelatorio(data)).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatarHora(data) {
  if (!data) return "—";

  return new Date(dataUTCRelatorio(data)).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function limparNomeArquivo(texto) {
  return String(texto || "empresa")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
}

function limparResponsavelJogoRelatorio(texto) {
  let valor = String(texto || "Responsável").trim();

  if (valor.includes("|")) {
    valor = valor.split("|")[0].trim();
  }

  if (valor.includes(" - ")) {
    const partes = valor.split(" - ");
    valor = partes[partes.length - 1].trim();
  }

  return valor || "Responsável";
}

function obterResponsavelJogoRelatorio(venda) {
  return limparResponsavelJogoRelatorio(venda.descricao || "Responsável");
}

function limparDescricaoJogoRelatorio(descricao) {
  let texto = String(descricao || "Jogo").trim();

  texto = texto.replace(/\s*\|\s*Total\s*R\$\s*[\d.,]+/gi, "");
  texto = texto.replace(/\s*\|\s*Direto\s*R\$\s*[\d.,]+/gi, "");
  texto = texto.replace(/\s*\|\s*Comanda\s*R\$\s*[\d.,]+/gi, "");
  texto = texto.replace(/\s*·\s*Comanda:\s*.*/gi, "");

  return texto.trim() || "Jogo";
}

function quebrarDescricaoJogoRelatorio(descricao) {
  let texto = String(descricao || "Jogo").trim();

  texto = limparDescricaoJogoRelatorio(texto);

  const lower = texto.toLowerCase();

  let tipo = "Jogo";
  let nome = texto;

  if (lower.includes("mensalidade")) {
    tipo = "Mensalidade";
  } else if (lower.includes("mensal")) {
    tipo = "Mensal";
  } else if (lower.includes("avulso")) {
    tipo = "Avulso";
  }

  nome = texto
    .replace(/^mensalidade\s*[-–—]?\s*/i, "")
    .replace(/^jogo\s*mensal\s*-\s*/i, "")
    .replace(/^jogo\s*avulso\s*-\s*/i, "")
    .replace(/^jogo\s*-\s*/i, "")
    .replace(/campo\s*maior\s*-\s*/i, "")
    .replace(/campo\s*menor\s*-\s*/i, "")
    .trim();

  return {
    tipo,
    nome: nome || texto
  };
}

function extrairResumoJogoDescricaoRelatorio(descricao) {
  const texto = String(descricao || "");

  const diretoMatch = texto.match(/Direto:\s*(\d+)\s*jogador/i);
  const comandaMatch = texto.match(/Comanda:\s*(\d+)\s*jogador/i);

  return {
    qtdDireto: diretoMatch ? Number(diretoMatch[1]) : null,
    qtdComanda: comandaMatch ? Number(comandaMatch[1]) : null
  };
}

function montarRecebimentosJogosAgrupados(vendas) {
  const mapa = {};

  vendas.forEach(venda => {
    const origemVenda = String(venda.origem || "").toLowerCase();
    const vendaMensalidade =
      origemVenda === "agenda_mensalidade" ||
      (venda.itens || []).some(item => {
        return String(item.origem || "").toLowerCase() ===
          "agenda_mensalidade";
      });
    const vendaQuintaSemana =
      origemVenda === "agenda_quinta_semana" ||
      (venda.itens || []).some(item => {
        return String(item.origem || "").toLowerCase() === "agenda_quinta_semana";
      });

    const itensJogo =
      (venda.itens || []).filter(item => itemEhPagamentoJogo(item));

const vendaDiretaJogo =
  origemVenda === "agenda" ||
  origemVenda === "agenda_avulso" ||
  origemVenda === "agenda_mensalidade" ||
  origemVenda === "agenda_quinta_semana";

    const vendaComandaComJogo =
      origemVenda === "comanda" &&
      itensJogo.length > 0;

    if (!vendaDiretaJogo && !vendaComandaComJogo) {
      return;
    }

const agendaReferenciaId = vendaDiretaJogo
  ? venda.agenda_id || venda.origem_id || venda.id
  : itensJogo[0]?.agenda_id || itensJogo[0]?.origem_id || venda.id;

const chave = vendaMensalidade && vendaDiretaJogo
  ? `mensalidade:${venda.origem_id || venda.id}`
  : vendaQuintaSemana && vendaDiretaJogo
    ? `quinta:${venda.origem_id || venda.id}`
    : `jogo:${agendaReferenciaId}`;

    const descricaoLimpa =
      vendaDiretaJogo
        ? limparDescricaoJogoRelatorio(venda.descricao)
        : limparDescricaoJogoRelatorio(
            itensJogo[0]?.nome || venda.descricao || "Jogo via comanda"
          );

    if (!mapa[chave]) {
      const jogoInfo = quebrarDescricaoJogoRelatorio(descricaoLimpa);

      mapa[chave] = {
        chave,
        agendaId: venda.agenda_id || agendaReferenciaId,
        responsavel: obterResponsavelJogoRelatorio(venda),
        descricao: descricaoLimpa,
        nome: jogoInfo.nome,
        tipo: jogoInfo.tipo,
        data: venda.data,
        formas: new Set(),
        total: 0,
        totalDireto: 0,
        totalComanda: 0,
        qtdDireto: 0,
        qtdComanda: 0,
        qtdMensalistas: 0,
        ehMensalidade: false,
        ehQuintaSemana: false
      };
    }

    mapa[chave].ehMensalidade =
      mapa[chave].ehMensalidade || vendaMensalidade;
    mapa[chave].ehQuintaSemana =
      mapa[chave].ehQuintaSemana || vendaQuintaSemana;

    if (vendaQuintaSemana) {
      mapa[chave].tipo = "5ª semana";
    }

    if (new Date(venda.data) > new Date(mapa[chave].data)) {
      mapa[chave].data = venda.data;
    }

    if (venda.forma_pagamento) {
      mapa[chave].formas.add(
        labelFormaPagamentoRelatorio(venda.forma_pagamento)
      );
    }

if (vendaDiretaJogo) {
  const resumoDescricao =
    extrairResumoJogoDescricaoRelatorio(venda.descricao);

  const qtdDireto =
    (vendaMensalidade || vendaQuintaSemana)
      ? 0
      : resumoDescricao.qtdDireto !== null
      ? resumoDescricao.qtdDireto
      : itensJogo.filter(item => {
          const origemItem = String(item.origem || "").toLowerCase();
          return (
            ["agenda", "agenda_avulso"].includes(origemItem) &&
            Boolean(item.agenda_jogador_id)
          );
        }).length || (Number(venda.total || 0) > 0 ? 1 : 0);

  const qtdComandaDescricao =
    resumoDescricao.qtdComanda !== null
      ? resumoDescricao.qtdComanda
      : 0;

  mapa[chave].totalDireto += Number(venda.total || 0);
  mapa[chave].qtdDireto += qtdDireto;
  mapa[chave].qtdComanda += qtdComandaDescricao;
}

    if (vendaComandaComJogo && origemVenda !== "agenda") {
      const totalItensComanda =
        itensJogo.reduce((acc, item) => {
          return acc + (
            Number(item.preco || 0) *
            Number(item.quantidade || 1)
          );
        }, 0);

      mapa[chave].totalComanda += totalItensComanda;
      mapa[chave].qtdComanda += itensJogo.length;
    }
  });

  return Object.values(mapa)
    .map(item => {
      item.total =
        Number(item.totalDireto || 0) +
        Number(item.totalComanda || 0);

      item.forma =
        item.formas.size > 1
          ? "MISTO"
          : [...item.formas][0] || "—";

      // Cruzar com agendaFechadaData para contar mensalistas isentos
      const jogoAgenda = agendaFechadaData.find(j =>
        String(j.id) === String(item.agendaId)
      );
      if (jogoAgenda) {
        const totalJogadores = Number(jogoAgenda.total_jogadores || 0);
        const cobrados = item.qtdDireto + item.qtdComanda;
        item.qtdMensalistas = Math.max(0, totalJogadores - cobrados);
      }

      return item;
    })
    .filter(item => Number(item.total || 0) > 0)
    .sort((a, b) => {
      const dataA = dataVendaRelatorio(a.data)?.getTime() || 0;
      const dataB = dataVendaRelatorio(b.data)?.getTime() || 0;
      return dataB - dataA;
    });
}

// ======================================================
// TIPOS DE EXPORTACAO - CAMADA INCREMENTAL
// O tipo "completo" chama os exportadores originais abaixo.
// ======================================================
function exportarExcel() {
  abrirSeletorTipoRelatorio("excel");
}

function exportarPDF() {
  abrirSeletorTipoRelatorio("pdf");
}

function escaparHTMLRelatorio(valor) {
  const div = document.createElement("div");
  div.textContent = String(valor ?? "");
  return div.innerHTML;
}

function abrirSeletorTipoRelatorio(formato) {
  document.getElementById("modalTipoRelatorio")?.remove();

  const tipos = [
    {
      codigo: "completo",
      titulo: "Completo",
      descricao: "Exatamente o relatório atual, com todos os blocos e indicadores."
    },
    {
      codigo: "financeiro",
      titulo: "Financeiro",
      descricao: "Resumo, faturamento, lucro e formas de pagamento."
    },
    {
      codigo: "vendas_produtos",
      titulo: "Vendas e produtos",
      descricao: "Transações e desempenho dos itens no período."
    }
  ];

  if (empresaUsaAgendaEsportiva()) {
    tipos.push({
      codigo: "jogos",
      titulo: "Controle de jogos",
      descricao: "Jogos, mensalidade, 5ª semana, avulsos e status."
    });
  }

  const exibirCompras = window.crvRelatorioCompras?.podeExportar() === true;
  if (exibirCompras) {
    tipos.push({
      codigo: "compras",
      titulo: "Compras e fornecedores",
      descricao: "Aquisições, custos por produto e totais por fornecedor."
    });
  }

  const modal = document.createElement("div");
  modal.id = "modalTipoRelatorio";
  modal.className = "relatorio-tipo-overlay";
  modal.innerHTML = `
    <div class="relatorio-tipo-card" role="dialog" aria-modal="true" aria-labelledby="tituloTipoRelatorio">
      <div class="relatorio-tipo-header">
        <div>
          <span>Exportar ${formato === "pdf" ? "PDF" : "Excel"}</span>
          <h3 id="tituloTipoRelatorio">Escolha o tipo de relatório</h3>
          <p>O período selecionado na tela será mantido.</p>
        </div>
        <button type="button" class="relatorio-tipo-fechar" aria-label="Fechar">×</button>
      </div>
      <div class="relatorio-tipo-opcoes">
        ${tipos.map((tipo, index) => `
          <label class="relatorio-tipo-opcao ${index === 0 ? "selecionada" : ""}">
            <input type="radio" name="tipoRelatorioExportacao" value="${tipo.codigo}" ${index === 0 ? "checked" : ""}>
            <span>
              <strong>${tipo.titulo}</strong>
              <small>${tipo.descricao}</small>
            </span>
            ${tipo.codigo === "completo" ? "<em>Padrão atual</em>" : ""}
          </label>
        `).join("")}
      </div>
      ${exibirCompras ? `
        <div class="relatorio-tipo-filtros" hidden>
          <label for="relatorioComprasFornecedor">Fornecedor</label>
          <select class="input" id="relatorioComprasFornecedor">
            <option value="">Todos os fornecedores</option>
            <option value="sem_fornecedor">Sem fornecedor</option>
          </select>
          <p data-status-fornecedores role="status" hidden></p>
        </div>
      ` : ""}
      <div class="relatorio-tipo-acoes">
        <button type="button" class="btn-secondary relatorio-tipo-cancelar">Cancelar</button>
        <button type="button" class="btn-primary relatorio-tipo-confirmar">Gerar relatório</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const fechar = () => modal.remove();
  modal.querySelector(".relatorio-tipo-fechar")?.addEventListener("click", fechar);
  modal.querySelector(".relatorio-tipo-cancelar")?.addEventListener("click", fechar);
  modal.addEventListener("click", event => {
    if (event.target === modal) fechar();
  });
  const filtroFornecedor = modal.querySelector("#relatorioComprasFornecedor");
  const statusFornecedores = modal.querySelector("[data-status-fornecedores]");
  const confirmar = modal.querySelector(".relatorio-tipo-confirmar");
  const tipoSelecionado = () => modal.querySelector("input[name='tipoRelatorioExportacao']:checked")?.value || "completo";
  let fornecedoresCarregados = false;
  let carregandoFornecedores = false;

  async function carregarFiltroFornecedor() {
    if (!filtroFornecedor || fornecedoresCarregados || carregandoFornecedores) return;

    carregandoFornecedores = true;
    filtroFornecedor.disabled = true;
    confirmar.disabled = true;
    statusFornecedores.textContent = "Carregando fornecedores…";
    statusFornecedores.hidden = false;
    try {
      const fornecedores = await window.crvRelatorioCompras.listarFornecedores();
      fornecedores.forEach(item => {
        filtroFornecedor.add(new Option(item.nome + (item.ativo ? "" : " (inativo)"), item.id));
      });
      fornecedoresCarregados = true;
      statusFornecedores.hidden = true;
    } catch {
      statusFornecedores.textContent = "Não foi possível carregar a lista. Você pode gerar o relatório com Todos os fornecedores.";
    } finally {
      carregandoFornecedores = false;
      filtroFornecedor.disabled = false;
      confirmar.disabled = false;
    }
  }

  modal.querySelectorAll("input[type='radio']").forEach(input => {
    input.addEventListener("change", () => {
      modal.querySelectorAll(".relatorio-tipo-opcao").forEach(opcao => {
        opcao.classList.toggle(
          "selecionada",
          opcao.querySelector("input")?.checked === true
        );
      });

      if (!filtroFornecedor) return;
      const mostrarFiltro = tipoSelecionado() === "compras";
      filtroFornecedor.parentElement.hidden = !mostrarFiltro;
      confirmar.disabled = mostrarFiltro && carregandoFornecedores;
      if (mostrarFiltro) carregarFiltroFornecedor();
    });
  });
  confirmar.addEventListener("click", () => {
    const tipo = tipoSelecionado();
    fechar();
    if (tipo === "compras") {
      window.crvRelatorioCompras.exportar(formato, {
        id: filtroFornecedor.value,
        nome: filtroFornecedor.selectedOptions[0].text
      });
      return;
    }
    executarExportacaoRelatorio(formato, tipo);
  });
}

function executarExportacaoRelatorio(formato, tipo) {
  const rotas = {
    pdf: {
      completo: exportarPDFCompleto,
      financeiro: exportarPDFFinanceiro,
      vendas_produtos: exportarPDFVendasProdutos,
      jogos: exportarPDFJogos
    },
    excel: {
      completo: exportarExcelCompleto,
      financeiro: exportarExcelFinanceiro,
      vendas_produtos: exportarExcelVendasProdutos,
      jogos: exportarExcelJogos
    }
  };

  const exportador = rotas[formato]?.[tipo];
  if (typeof exportador === "function") exportador();
}

function obterResumoFinanceiroRelatorio() {
  const vendas = getVendasFiltradas();
  const faturamento = vendas.reduce((acc, venda) => acc + Number(venda.total || 0), 0);
  const lucro = vendas.reduce((acc, venda) => acc + Number(venda.lucro_total || 0), 0);
  const quantidade = vendas.filter(v => v.comanda_evento !== "parcial").length;
  const ticket = quantidade ? totalConcluidoComandas(vendas) / quantidade : 0;
  const pagamentos = vendas.reduce((acc, venda) => {
    for (const parcela of window.crvPagamentosVenda.parcelas(venda)) {
      const forma = labelFormaPagamentoRelatorio(parcela.forma);
      acc[forma] = (acc[forma] || 0) + Number(parcela.valor || 0);
    }
    return acc;
  }, {});

  return { vendas, faturamento, lucro, ticket, pagamentos };
}

function dataAgendaRelatorio(dataISO) {
  const data = new Date(`${String(dataISO || "").slice(0, 10)}T12:00:00`);
  return Number.isNaN(data.getTime()) ? null : data;
}

function dataLocalParaISO(date) {
  const ano = date.getFullYear();
  const mes = String(date.getMonth() + 1).padStart(2, "0");
  const dia = String(date.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

async function carregarControleJogosRelatorio() {
  if (!empresaUsaAgendaEsportiva()) {
    agendaControleData = [];
    return;
  }

  if (!window.APP_STATUS?.online || !window.sb) {
    throw new Error("O controle de jogos precisa de conexão para consultar o período completo.");
  }

  const empresaId = obterEmpresaId();
  const { inicio, fim } = getIntervaloPeriodo();
  const inicioMes = dataLocalParaISO(new Date(inicio.getFullYear(), inicio.getMonth(), 1));
  const fimMes = dataLocalParaISO(new Date(fim.getFullYear(), fim.getMonth() + 1, 0));

  const [jogos, mensalidades, extras] = await Promise.all([
    carregarPaginasSupabaseRelatorio(() => sb
      .from("agenda")
      .select("id, recorrencia_origem_id, horario_original_data, tipo_jogo, recorrencia, local_recurso, hora_inicio, hora_fim, data_agendamento, cliente_nome, total_pago_jogadores, total_pendente_jogadores, total_jogadores, quantidade_pendente_jogadores, quantidade_paga_jogadores, status_jogo")
      .eq("empresa_id", empresaId)
      .gte("data_agendamento", inicioMes)
      .lte("data_agendamento", fimMes)
      .order("data_agendamento", { ascending: true })
      .order("hora_inicio", { ascending: true })),

    carregarPaginasSupabaseRelatorio(() => sb
      .from("agenda_mensalidades")
      .select("*")
      .eq("empresa_id", empresaId)
      .lte("data_inicio", fimMes)
      .gte("data_fim", inicioMes)
      .order("competencia", { ascending: true })),

    carregarPaginasSupabaseRelatorio(() => sb
      .from("agenda_cobrancas_extras")
      .select("*")
      .eq("empresa_id", empresaId)
      .eq("tipo", "quinta_semana")
      .neq("status", "cancelado")
      .order("criado_em", { ascending: true }))
  ]);

  agendaControleData = Array.isArray(jogos) ? jogos : [];
  mensalidadesAgendaRelatorio = Array.isArray(mensalidades) ? mensalidades : [];

  const idsJogos = new Set(agendaControleData.map(jogo => String(jogo.id)));
  cobrancasExtrasAgendaRelatorio = (Array.isArray(extras) ? extras : [])
    .filter(extra => idsJogos.has(String(extra.agenda_id)));
}

function buscarMensalidadeJogoRelatorio(jogo) {
  const origemId = jogo.recorrencia_origem_id || jogo.id;
  const dataJogo = String(jogo.horario_original_data || jogo.data_agendamento || "").slice(0, 10);

  return mensalidadesAgendaRelatorio.find(mensalidade => {
    const inicio = String(mensalidade.data_inicio || "").slice(0, 10);
    const fim = String(mensalidade.data_fim || "").slice(0, 10);
    return String(mensalidade.agenda_origem_id || "") === String(origemId) &&
      inicio && fim && dataJogo >= inicio && dataJogo <= fim;
  }) || null;
}

function obterIndiceJogoMensalRelatorio(jogo, mensalidade) {
  if (!mensalidade) return null;
  const origemId = jogo.recorrencia_origem_id || jogo.id;
  const ocorrencias = agendaControleData
    .filter(item => {
      const origemItem = item.recorrencia_origem_id || item.id;
      const dataItem = String(item.horario_original_data || item.data_agendamento || "").slice(0, 10);
      return String(origemItem) === String(origemId) &&
        dataItem >= String(mensalidade.data_inicio || "").slice(0, 10) &&
        dataItem <= String(mensalidade.data_fim || "").slice(0, 10);
    })
    .sort((a, b) => {
      const dataA = `${a.horario_original_data || a.data_agendamento} ${a.hora_inicio || ""}`;
      const dataB = `${b.horario_original_data || b.data_agendamento} ${b.hora_inicio || ""}`;
      return dataA.localeCompare(dataB);
    });
  const indice = ocorrencias.findIndex(item => String(item.id) === String(jogo.id));
  // A mensalidade cobre quatro jogos; o quinto é a 5ª semana.
  const total = Math.min(ocorrencias.length || 4, 4);
  return indice >= 0 ? { atual: indice + 1, total, ehExtra: indice + 1 > 4 } : null;
}

async function montarControleJogosRelatorio() {
  await carregarControleJogosRelatorio();
  const { inicio, fim } = getIntervaloPeriodo();

  return agendaControleData
    .filter(jogo => {
      const data = dataAgendaRelatorio(jogo.data_agendamento);
      return data && data >= inicio && data <= fim;
    })
    .sort((a, b) => {
      return `${a.data_agendamento} ${a.hora_inicio || ""}`
        .localeCompare(`${b.data_agendamento} ${b.hora_inicio || ""}`);
    })
    .map(jogo => {
      const mensalidade = buscarMensalidadeJogoRelatorio(jogo);
      const ciclo = obterIndiceJogoMensalRelatorio(jogo, mensalidade);
      const extra = cobrancasExtrasAgendaRelatorio.find(item => {
        return String(item.agenda_id || "") === String(jogo.id) &&
          item.tipo === "quinta_semana" &&
          item.status !== "cancelado";
      }) || null;
      const ehMensal = Boolean(mensalidade) || String(jogo.tipo_jogo || "") === "mensalista";

      return {
        data: jogo.data_agendamento,
        horario: `${String(jogo.hora_inicio || "").slice(0, 5)} - ${String(jogo.hora_fim || "").slice(0, 5)}`,
        local: jogo.local_recurso || "—",
        responsavel: jogo.cliente_nome || "—",
        tipo: ehMensal ? "Mensal" : "Avulso",
        ciclo: ciclo ? (ciclo.ehExtra ? "5ª semana" : `Jogo ${ciclo.atual}/${ciclo.total}`) : "—",
        mensalidade: mensalidade
          ? (mensalidade.status === "pago" ? "Paga" : mensalidade.status === "cancelado" ? "Cancelada" : "Pendente")
          : "—",
        quintaSemana: extra
          ? `${extra.status === "pago" ? "Paga" : "Pendente"} · ${fmt(extra.valor)}`
          : ciclo?.ehExtra ? "Sem valor configurado" : "—",
        avulsosRecebidos: Number(jogo.total_pago_jogadores || 0),
        avulsosPendentes: Number(jogo.total_pendente_jogadores || 0),
        status: String(jogo.status_jogo || "agendado").replaceAll("_", " ")
      };
    });
}

function abrirImpressaoRelatorio(titulo, conteudo, tipoRelatorio = titulo, opcoes = {}) {
  const janela = opcoes.janela || window.open("", "_blank");
  if (!janela) {
    mostrarModalAviso("O navegador bloqueou a janela de impressão.");
    return;
  }

  const filtros = opcoes.filtros ?? `${getPeriodoLabel()} (${getPeriodoDetalhado()})`;
  janela.document.open();
  janela.document.write(`
    <html>
    <head>
      <meta charset="UTF-8">
      <title>${escaparHTMLRelatorio(titulo)}_${escaparHTMLRelatorio(nomeFantasiaRelatorio)}_crv_pdv</title>

      <style>
        @page {
          size: A4;
          margin: 14mm;
        }

        * {
          box-sizing: border-box;
        }

        body {
          font-family: Arial, Helvetica, sans-serif;
          color: #111;
          margin: 0;
          padding: 0;
          background: #fff;
          font-size: 12px;
          line-height: 1.45;
        }

        .logo {
          text-align: center;
          margin-bottom: 14px;
        }

        .logo img {
          height: 64px;
          max-width: 180px;
          object-fit: contain;
        }

        h1 {
          text-align: center;
          font-size: 20px;
          margin: 0;
          letter-spacing: 0.04em;
          text-transform: uppercase;
        }

        .subtitulo {
          text-align: center;
          font-size: 12px;
          color: #555;
          margin-top: 4px;
          margin-bottom: 22px;
        }

        .subtitulo span {
          display: block;
        }

        h2 {
          font-size: 14px;
          margin: 22px 0 8px;
          padding-bottom: 5px;
          border-bottom: 1px solid #999;
          text-transform: uppercase;
        }

        .resumo {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 8px;
          margin-bottom: 14px;
        }

        .box {
          border: 1px solid #cfcfcf;
          padding: 10px;
          border-radius: 6px;
        }

        .label,
        .box small {
          display: block;
          color: #555;
          font-size: 11px;
          text-transform: uppercase;
          margin-bottom: 3px;
        }

        .valor,
        .box strong {
          display: block;
          margin-top: 0;
          font-size: 17px;
          font-weight: bold;
        }

        p {
          text-align: justify;
          margin: 8px 0;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 8px;
          page-break-inside: auto;
        }

        th {
          background: #f1f1f1;
          border: 1px solid #cfcfcf;
          padding: 7px;
          text-align: left;
          font-size: 11px;
          text-transform: uppercase;
        }

        td {
          border: 1px solid #d8d8d8;
          padding: 7px;
          font-size: 11px;
          vertical-align: top;
        }

        tr {
          page-break-inside: avoid;
        }

        .right {
          text-align: right;
        }

        .footer {
          margin-top: 28px;
          padding-top: 10px;
          border-top: 1px solid #ccc;
          text-align: center;
          font-size: 10px;
          color: #666;
        }
      </style>
    </head>

    <body>
      <div class="logo">
        <img src="assets/logo1.png">
      </div>

      <h1>${escaparHTMLRelatorio(titulo)}</h1>

      <div class="subtitulo">
        <span><strong>Tipo de relatório:</strong> ${escaparHTMLRelatorio(tipoRelatorio)}</span>
        <span><strong>Filtros aplicados:</strong> ${escaparHTMLRelatorio(filtros)} • Gerado em ${new Date().toLocaleString("pt-BR")}</span>
      </div>

      ${conteudo}

      <div class="footer">
        CRV PDV • Relatório gerado automaticamente pelo sistema
      </div>
    </body>
    </html>
  `);
  janela.onload = () => {
    janela.focus();
    janela.print();
  };
  janela.document.close();
}

function exportarPDFFinanceiro() {
  const resumo = obterResumoFinanceiroRelatorio();
  if (!resumo.vendas.length) return mostrarModalAviso("Sem dados financeiros para exportar.");

  abrirImpressaoRelatorio("Relatório financeiro", `
    <h2>Resumo do período</h2>

    <div class="resumo">
      <div class="box"><small>Recebimentos</small><strong>${fmt(resumo.faturamento)}</strong></div>
      <div class="box"><small>Lucro bruto</small><strong>${fmt(resumo.lucro)}</strong></div>
      <div class="box"><small>Vendas</small><strong>${resumo.vendas.filter(v => v.comanda_evento !== "parcial").length}</strong></div>
      <div class="box"><small>Ticket médio</small><strong>${fmt(resumo.ticket)}</strong></div>
    </div>

    <p>
      Recebimentos incluem parciais na data do pagamento. Itens, lucro, margem e ticket consideram vendas concluídas no período. O lucro bruto considera os custos cadastrados nos itens no momento da venda.
    </p>

    <h2>Formas de pagamento</h2>
    <table><thead><tr><th>Forma</th><th class="right">Total</th></tr></thead><tbody>
      ${Object.entries(resumo.pagamentos).sort((a, b) => b[1] - a[1]).map(([forma, total]) => `
        <tr><td>${escaparHTMLRelatorio(forma)}</td><td class="right">${fmt(total)}</td></tr>
      `).join("")}
    </tbody></table>
  `);
}

function classificacoesRelatorio(vendas){
  const grupos=new Map();
  const pais=new Set(vendas.flatMap(v=>(v.itens||[]).filter(i=>i.classificacao?.includes(" › ")).map(i=>i.classificacao.split(" › ")[0])));
  for(const venda of vendas) for(const item of venda.itens||[]){
    if(itemEhPagamentoJogo(item))continue;
    const caminho=item.classificacao||"Sem classificação";
    const registros=[pais.has(caminho)?caminho+" (diretos)":caminho];
    if(pais.has(caminho) || caminho.includes(" › ")) registros.push(caminho.split(" › ")[0]+" (total do grupo)");
    for(const chave of registros){
      const linha=grupos.get(chave)||{nome:chave,qtd:0,total:0};
      const qtd=Number(item.quantidade||0);
      linha.qtd+=qtd;linha.total+=qtd*Number(item.preco||0);
      grupos.set(chave,linha);
    }
  }
  return [...grupos.values()].sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR"));
}

function exportarPDFVendasProdutos() {
  const vendas = getVendasFiltradas();
  if (!vendas.length) return mostrarModalAviso("Sem vendas para exportar.");
  const ranking = montarRankingProdutos(vendas).sort((a, b) => b.total - a.total).slice(0, 20);

  abrirImpressaoRelatorio("Vendas e produtos", `
    <h2>Vendas</h2>
    <table><thead><tr><th>Data</th><th>Hora</th><th>Pagamento</th><th>Descrição</th><th class="right">Total</th></tr></thead><tbody>
      ${vendas.map(venda => `<tr>
        <td>${formatarDataVendaRelatorio(venda.data)}</td><td>${formatarHoraVendaRelatorio(venda.data)}</td>
        <td>${escaparHTMLRelatorio(labelFormaPagamentoRelatorio(venda.forma_pagamento))}</td>
        <td>${escaparHTMLRelatorio(venda.descricao || venda.origem || "Venda")}</td><td class="right">${fmt(venda.total)}</td>
      </tr>`).join("")}
    </tbody></table>
    <h2>Classificação atual dos itens</h2>
    <p>Valores brutos antes de descontos. Os subtotais incluem as subcategorias.</p>
    <table><thead><tr><th>Categoria</th><th>Quantidade</th><th>Valor bruto</th></tr></thead>
    <tbody>${classificacoesRelatorio(vendas).map(c=>`<tr><td>${escaparHTMLRelatorio(c.nome)}</td><td>${c.qtd}</td><td>${fmt(c.total)}</td></tr>`).join("")}</tbody></table>
    <h2>Produtos e itens</h2>
    <table><thead><tr><th>Item</th><th>Categoria atual</th><th class="right">Qtd.</th><th class="right">Recebimentos</th><th class="right">Lucro</th></tr></thead><tbody>
      ${ranking.map(item => `<tr><td>${escaparHTMLRelatorio(item.nome)}</td><td>${escaparHTMLRelatorio(item.classificacao||"—")}</td><td class="right">${item.qtd}</td><td class="right">${fmt(item.total)}</td><td class="right">${fmt(item.lucro)}</td></tr>`).join("")}
    </tbody></table>
  `);
}

async function exportarPDFJogos() {
  let jogos = [];
  try {
    jogos = await montarControleJogosRelatorio();
  } catch (err) {
    return mostrarModalAviso(err.message || "Não foi possível carregar os jogos.");
  }
  if (!jogos.length) return mostrarModalAviso("Sem jogos no período selecionado.");

  abrirImpressaoRelatorio("Controle de jogos", `
    <h2>Jogos do período</h2>

    <table><thead><tr>
      <th>Data / hora</th><th>Quadra</th><th>Responsável</th><th>Plano</th><th>Ciclo</th>
      <th>Mensalidade</th><th>5ª semana</th><th>Avulsos</th><th>Status</th>
    </tr></thead><tbody>
      ${jogos.map(jogo => `<tr>
        <td>${formatarDataVendaRelatorio(`${jogo.data}T12:00:00Z`)}<br>${escaparHTMLRelatorio(jogo.horario)}</td>
        <td>${escaparHTMLRelatorio(jogo.local)}</td><td>${escaparHTMLRelatorio(jogo.responsavel)}</td>
        <td>${jogo.tipo}</td><td>${jogo.ciclo}</td><td>${jogo.mensalidade}</td><td>${escaparHTMLRelatorio(jogo.quintaSemana)}</td>
        <td>Recebido: ${fmt(jogo.avulsosRecebidos)}<br>Pendente: ${fmt(jogo.avulsosPendentes)}</td>
        <td>${escaparHTMLRelatorio(jogo.status)}</td>
      </tr>`).join("")}
    </tbody></table>
  `);
}

function exportarExcelFinanceiro() {
  const resumo = obterResumoFinanceiroRelatorio();
  if (!resumo.vendas.length) return mostrarModalAviso("Sem dados financeiros para exportar.");
  if (typeof XLSX === "undefined") return mostrarModalAviso("Biblioteca de Excel não carregada.");

  const wb = XLSX.utils.book_new();
  const linhas = [
    ["RELATÓRIO FINANCEIRO - CRV PDV"],
    [`Empresa: ${nomeFantasiaRelatorio}`],
    [`Período: ${getPeriodoLabel()} (${getPeriodoDetalhado()})`],
    [], ["Indicador", "Valor"],
    ["Recebimentos", resumo.faturamento], ["Lucro bruto", resumo.lucro],
    ["Vendas concluídas", resumo.vendas.filter(v => v.comanda_evento !== "parcial").length], ["Ticket médio", resumo.ticket]
  ];
  const ws = XLSX.utils.aoa_to_sheet(linhas);
  ws["!cols"] = [{ wch: 24 }, { wch: 18 }];
  aplicarEstilosBasicosExcel(ws);
  ["B6", "B7", "B9"].forEach(endereco => {
    if (ws[endereco]) ws[endereco].z = '"R$" #,##0.00';
  });
  XLSX.utils.book_append_sheet(wb, ws, "Resumo financeiro");

  const pagamentos = [["Forma", "Total"], ...Object.entries(resumo.pagamentos)];
  const wsPagamentos = XLSX.utils.aoa_to_sheet(pagamentos);
  wsPagamentos["!cols"] = [{ wch: 20 }, { wch: 18 }];
  aplicarEstilosBasicosExcel(wsPagamentos, { headerRow: 1, moedaColunasPorIndice: [1] });
  XLSX.utils.book_append_sheet(wb, wsPagamentos, "Pagamentos");
  XLSX.writeFile(wb, `relatorio_financeiro_${nomeFantasiaRelatorio}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

function exportarExcelVendasProdutos() {
  const vendas = getVendasFiltradas();
  if (!vendas.length) return mostrarModalAviso("Sem vendas para exportar.");
  if (typeof XLSX === "undefined") return mostrarModalAviso("Biblioteca de Excel não carregada.");

  const wb = XLSX.utils.book_new();
  const linhasVendas = [["Data", "Hora", "Pagamento", "Descrição", "Subtotal", "Desconto", "Total", "Lucro"]];
  vendas.forEach(venda => linhasVendas.push([
    formatarDataVendaRelatorio(venda.data), formatarHoraVendaRelatorio(venda.data),
    labelFormaPagamentoRelatorio(venda.forma_pagamento), venda.descricao || venda.origem || "Venda",
    Number(venda.subtotal || 0), Number(venda.desconto || 0), Number(venda.total || 0), Number(venda.lucro_total || 0)
  ]));
  const wsVendas = XLSX.utils.aoa_to_sheet(linhasVendas);
  wsVendas["!cols"] = [{ wch: 12 }, { wch: 9 }, { wch: 15 }, { wch: 48 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
  wsVendas["!autofilter"] = { ref: `A1:H${linhasVendas.length}` };
  aplicarEstilosBasicosExcel(wsVendas, { headerRow: 1, moedaColunasPorIndice: [4, 5, 6, 7] });
  XLSX.utils.book_append_sheet(wb, wsVendas, "Vendas");

  const ranking = montarRankingProdutos(vendas).sort((a, b) => b.total - a.total);
  const linhasItens = [["Item", "Quantidade", "Recebimentos", "Lucro","Categoria atual"], ...ranking.map(item => [item.nome, item.qtd, item.total, item.lucro,item.classificacao||"—"])];
  const wsItens = XLSX.utils.aoa_to_sheet(linhasItens);
  wsItens["!cols"] = [{ wch: 38 }, { wch: 14 }, { wch: 18 }, { wch: 18 }, {wch:34}];
  aplicarEstilosBasicosExcel(wsItens, { headerRow: 1, moedaColunasPorIndice: [2, 3] });
  XLSX.utils.book_append_sheet(wb, wsItens, "Produtos e itens");
  const categorias=XLSX.utils.aoa_to_sheet([["Categoria atual","Quantidade","Bruto antes de descontos"],...classificacoesRelatorio(vendas).map(c=>[c.nome,c.qtd,c.total])]);
  categorias["!cols"]=[{wch:48},{wch:16},{wch:26}];
  aplicarEstilosBasicosExcel(categorias,{headerRow:1,moedaColunasPorIndice:[2]});
  XLSX.utils.book_append_sheet(wb,categorias,"Categorias e subtotais");
  XLSX.writeFile(wb, `relatorio_vendas_produtos_${nomeFantasiaRelatorio}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

async function exportarExcelJogos() {
  let jogos = [];
  try {
    jogos = await montarControleJogosRelatorio();
  } catch (err) {
    return mostrarModalAviso(err.message || "Não foi possível carregar os jogos.");
  }
  if (!jogos.length) return mostrarModalAviso("Sem jogos no período selecionado.");
  if (typeof XLSX === "undefined") return mostrarModalAviso("Biblioteca de Excel não carregada.");

  const linhas = [[
    "Data", "Horário", "Quadra/Campo", "Responsável", "Tipo", "Ciclo",
    "Mensalidade", "5ª semana", "Avulsos recebidos", "Avulsos pendentes", "Status do jogo"
  ]];
  jogos.forEach(jogo => linhas.push([
    jogo.data, jogo.horario, jogo.local, jogo.responsavel, jogo.tipo, jogo.ciclo,
    jogo.mensalidade, jogo.quintaSemana, jogo.avulsosRecebidos, jogo.avulsosPendentes, jogo.status
  ]));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(linhas);
  ws["!cols"] = [
    { wch: 12 }, { wch: 15 }, { wch: 22 }, { wch: 28 }, { wch: 11 }, { wch: 14 },
    { wch: 14 }, { wch: 24 }, { wch: 18 }, { wch: 18 }, { wch: 16 }
  ];
  ws["!autofilter"] = { ref: `A1:K${linhas.length}` };
  aplicarEstilosBasicosExcel(ws, { headerRow: 1, moedaColunasPorIndice: [8, 9] });
  XLSX.utils.book_append_sheet(wb, ws, "Controle de jogos");
  XLSX.writeFile(wb, `controle_jogos_${nomeFantasiaRelatorio}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// ======================================================
// EXPORTAR EXCEL COMPATÍVEL
// ======================================================
function exportarExcelCompleto() {
  const vendas = getVendasFiltradas();

  if (!vendas.length) {
    mostrarModalAviso("Sem dados para exportar.");
    return;
  }

  if (typeof XLSX === "undefined") {
    mostrarModalAviso("Biblioteca de Excel não carregada.");
    return;
  }

  const faturamento = vendas.reduce((acc, v) => acc + Number(v.total || 0), 0);
  const lucro = vendas.reduce((acc, v) => acc + Number(v.lucro_total || 0), 0);
  const qtd = vendas.filter(v => v.comanda_evento !== "parcial").length;
  const ticket = qtd > 0 ? totalConcluidoComandas(vendas) / qtd : 0;
  const margem = totalConcluidoComandas(vendas) > 0 ? (lucro / totalConcluidoComandas(vendas)) * 100 : 0;

  const rankingVendidos = montarRankingProdutos(vendas)
    .sort((a, b) => b.qtd - a.qtd)
    .slice(0, 5);

  const rankingLucro = montarRankingProdutos(vendas)
    .sort((a, b) => b.lucro - a.lucro)
    .slice(0, 5);

  const jogosAgrupados = empresaUsaAgendaEsportiva()
    ? montarRecebimentosJogosAgrupados(vendas).slice(0, 5)
    : [];

  const wb = XLSX.utils.book_new();

  // =========================
  // ABA RESUMO
  // =========================
  const resumo = [
    ["RELATÓRIO FINANCEIRO - CRV PDV"],
    [`Empresa: ${nomeFantasiaRelatorio}`],
    [`Período: ${getPeriodoLabel()} (${getPeriodoDetalhado()})`],
    [`Gerado em: ${new Date().toLocaleString("pt-BR")}`],
    [],
    ["Indicador", "Valor"],
    ["Recebimentos", Number(faturamento || 0)],
    ["Lucro bruto", Number(lucro || 0)],
    ["Total de vendas", Number(qtd || 0)],
    ["Ticket médio", Number(ticket || 0)],
    ["Margem", Number(margem || 0) / 100]
  ];

  const wsResumo = XLSX.utils.aoa_to_sheet(resumo);
  wsResumo["!cols"] = [{ wch: 24 }, { wch: 18 }];
  aplicarEstilosBasicosExcel(wsResumo, {
    titulo: "A1",
    moedaCols: ["B7", "B8", "B10"],
    percentCols: ["B11"]
  });
  XLSX.utils.book_append_sheet(wb, wsResumo, "Resumo");

  // =========================
  // ABA VENDAS
  // =========================
  const vendasLinhas = [
    ["Data", "Hora", "Pagamento", "Subtotal", "Desconto", "Total", "Lucro bruto", "Margem", "Origem", "Descrição"]
  ];

  vendas.forEach(v => {
    const total = Number(v.total || 0);
    const lucroVenda = Number(v.lucro_total || 0);
    const baseMargem = v.comanda_evento === "fechamento" ? Number(v.comanda_total_consumido)-Number(v.desconto||0) : total;
    const margemVenda = baseMargem > 0 ? (lucroVenda / baseMargem) : 0;

    vendasLinhas.push([
      formatarDataVendaRelatorio(v.data),
      formatarHoraVendaRelatorio(v.data),
      labelFormaPagamentoRelatorio(v.forma_pagamento),
      Number(v.subtotal || 0),
      Number(v.desconto || 0),
      Number(v.total || 0),
      lucroVenda,
      margemVenda,
      v.origem || "venda",
      v.descricao || "—"
    ]);
  });

  const wsVendas = XLSX.utils.aoa_to_sheet(vendasLinhas);
  wsVendas["!cols"] = [
    { wch: 12 }, { wch: 10 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
    { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 50 }
  ];
  wsVendas["!autofilter"] = { ref: `A1:J${vendasLinhas.length}` };
  aplicarEstilosBasicosExcel(wsVendas, {
    headerRow: 1,
    moedaColunasPorIndice: [3, 4, 5, 6],
    percentualColunasPorIndice: [7],
    totalLinhas: vendasLinhas.length
  });
  XLSX.utils.book_append_sheet(wb, wsVendas, "Vendas");

  // =========================
  // ABA ITENS
  // =========================
  const produtosLinhas = [
    ["Item", "Quantidade", "Total vendido", "Lucro"]
  ];

  rankingVendidos.forEach(produto => {
    produtosLinhas.push([
      produto.nome,
      Number(produto.qtd || 0),
      Number(produto.total || 0),
      Number(produto.lucro || 0)
    ]);
  });

  const wsProdutos = XLSX.utils.aoa_to_sheet(produtosLinhas);
  wsProdutos["!cols"] = [{ wch: 36 }, { wch: 14 }, { wch: 18 }, { wch: 18 }];
  wsProdutos["!autofilter"] = { ref: `A1:D${produtosLinhas.length}` };
  aplicarEstilosBasicosExcel(wsProdutos, {
    headerRow: 1,
    moedaColunasPorIndice: [2, 3],
    totalLinhas: produtosLinhas.length
  });
  XLSX.utils.book_append_sheet(wb, wsProdutos, "Itens");

  // =========================
  // ABA ITENS POR LUCRO
  // =========================
  const produtosLucroLinhas = [
    ["Item", "Quantidade", "Recebimentos", "Lucro"]
  ];

  rankingLucro.forEach(produto => {
    produtosLucroLinhas.push([
      produto.nome,
      Number(produto.qtd || 0),
      Number(produto.total || 0),
      Number(produto.lucro || 0)
    ]);
  });

  const wsProdutosLucro = XLSX.utils.aoa_to_sheet(produtosLucroLinhas);
  wsProdutosLucro["!cols"] = [{ wch: 36 }, { wch: 14 }, { wch: 18 }, { wch: 18 }];
  wsProdutosLucro["!autofilter"] = { ref: `A1:D${produtosLucroLinhas.length}` };
  aplicarEstilosBasicosExcel(wsProdutosLucro, {
    headerRow: 1,
    moedaColunasPorIndice: [2, 3],
    totalLinhas: produtosLucroLinhas.length
  });
  XLSX.utils.book_append_sheet(wb, wsProdutosLucro, "Lucro Itens");

  // =========================
  // ABA JOGOS
  // =========================
  if (jogosAgrupados.length) {
    const jogosLinhas = [
      ["Data", "Tipo", "Jogo", "Pagamento", "Direto", "Comanda", "Mensalistas", "Total"]
    ];

    jogosAgrupados.forEach(jogo => {
      jogosLinhas.push([
        formatarDataVendaRelatorio(jogo.data),
        jogo.tipo,
        jogo.nome,
        jogo.forma,
        jogo.ehQuintaSemana
          ? `5ª semana - ${fmt(jogo.totalDireto)}`
          : jogo.ehMensalidade
          ? `Mensalidade do horário - ${fmt(jogo.totalDireto)}`
          : `${jogo.qtdDireto} jogador${jogo.qtdDireto !== 1 ? "es" : ""} - ${fmt(jogo.totalDireto)}`,
        `${jogo.qtdComanda} jogador${jogo.qtdComanda !== 1 ? "es" : ""} - ${fmt(jogo.totalComanda)}`,
        jogo.qtdMensalistas > 0 ? jogo.qtdMensalistas : 0,
        Number(jogo.total || 0)
      ]);
    });

    const wsJogos = XLSX.utils.aoa_to_sheet(jogosLinhas);
    wsJogos["!cols"] = [
      { wch: 12 }, { wch: 12 }, { wch: 34 }, { wch: 14 },
      { wch: 28 }, { wch: 28 }, { wch: 14 }, { wch: 16 }
    ];
    wsJogos["!autofilter"] = { ref: `A1:H${jogosLinhas.length}` };
    aplicarEstilosBasicosExcel(wsJogos, {
      headerRow: 1,
      moedaColunasPorIndice: [7],
      totalLinhas: jogosLinhas.length
    });
    XLSX.utils.book_append_sheet(wb, wsJogos, "Jogos");
  }

  // =========================
  // ABA ESTOQUE BAIXO
  // =========================
  if (produtosData.length) {
    const estoqueLinhas = [
      ["Produto", "Categoria", "Estoque"]
    ];

    produtosData.slice(0, 5).forEach(produto => {
      estoqueLinhas.push([
        produto.nome || "Produto",
        produto.categoria || "Sem categoria",
        Number(produto.estoque || 0)
      ]);
    });

    const wsEstoque = XLSX.utils.aoa_to_sheet(estoqueLinhas);
    wsEstoque["!cols"] = [{ wch: 34 }, { wch: 24 }, { wch: 12 }];
    wsEstoque["!autofilter"] = { ref: `A1:C${estoqueLinhas.length}` };
    aplicarEstilosBasicosExcel(wsEstoque, {
      headerRow: 1,
      totalLinhas: estoqueLinhas.length
    });
    XLSX.utils.book_append_sheet(wb, wsEstoque, "Estoque Baixo");
  }

  XLSX.writeFile(
    wb,
    `relatorio_financeiro_${nomeFantasiaRelatorio}_crv_pdv_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

function aplicarEstilosBasicosExcel(ws, config = {}) {
  const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");
  const moedaColunasPorIndice = config.moedaColunasPorIndice || [];
  const percentualColunasPorIndice = config.percentualColunasPorIndice || [];

  for (let row = range.s.r; row <= range.e.r; row++) {
    for (let col = range.s.c; col <= range.e.c; col++) {
      const endereco = XLSX.utils.encode_cell({ r: row, c: col });
      const cell = ws[endereco];
      if (!cell) continue;

      if (row === 0) {
        cell.s = {
          font: { bold: true, sz: 14, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "1F4E78" } },
          alignment: { horizontal: "center", vertical: "center" }
        };
      }

      if (config.headerRow && row === config.headerRow - 1) {
        cell.s = {
          font: { bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "4472C4" } },
          alignment: { horizontal: "center", vertical: "center", wrapText: true }
        };
      }

      if (row > 0 && row % 2 === 1 && !cell.s) {
        cell.s = {
          fill: { fgColor: { rgb: "F8F9FA" } }
        };
      }

      if (moedaColunasPorIndice.includes(col) && typeof cell.v === "number") {
        cell.z = '"R$" #,##0.00';
      }

      if (percentualColunasPorIndice.includes(col) && typeof cell.v === "number") {
        cell.z = '0.0%';
      }
    }
  }
}

// ======================================================
// EXPORTAR PDF / IMPRESSÃO PROFISSIONAL
// ======================================================
function exportarPDFCompleto() {
  const vendas = getVendasFiltradas();

  if (!vendas.length) {
    mostrarModalAviso("Sem dados para exportar.");
    return;
  }

  const faturamento = vendas.reduce((acc, v) => acc + Number(v.total || 0), 0);
  const lucro = vendas.reduce((acc, v) => acc + Number(v.lucro_total || 0), 0);
  const qtd = vendas.filter(v => v.comanda_evento !== "parcial").length;
  const ticket = qtd > 0 ? totalConcluidoComandas(vendas) / qtd : 0;
  const margem = totalConcluidoComandas(vendas) > 0 ? (lucro / totalConcluidoComandas(vendas)) * 100 : 0;

  const rankingVendidos = montarRankingProdutos(vendas)
    .sort((a, b) => b.qtd - a.qtd)
    .slice(0, 5);

  const rankingLucro = montarRankingProdutos(vendas)
    .sort((a, b) => b.lucro - a.lucro)
    .slice(0, 5);

  const recebimentosJogos = empresaUsaAgendaEsportiva()
    ? montarRecebimentosJogosAgrupados(vendas).slice(0, 5)
    : [];

  const html = `
    <html>
    <head>
      <meta charset="UTF-8">
      <title>relatorio_financeiro_${nomeFantasiaRelatorio}_crv_pdv</title>

      <style>
        @page {
          size: A4;
          margin: 14mm;
        }

        * {
          box-sizing: border-box;
        }

        body {
          font-family: Arial, Helvetica, sans-serif;
          color: #111;
          margin: 0;
          padding: 0;
          background: #fff;
          font-size: 12px;
          line-height: 1.45;
        }

        .logo {
          text-align: center;
          margin-bottom: 14px;
        }

        .logo img {
          height: 64px;
          max-width: 180px;
          object-fit: contain;
        }

        h1 {
          text-align: center;
          font-size: 20px;
          margin: 0;
          letter-spacing: 0.04em;
          text-transform: uppercase;
        }

        .subtitulo {
          text-align: center;
          font-size: 12px;
          color: #555;
          margin-top: 4px;
          margin-bottom: 22px;
        }

        h2 {
          font-size: 14px;
          margin: 22px 0 8px;
          padding-bottom: 5px;
          border-bottom: 1px solid #999;
          text-transform: uppercase;
        }

        .resumo {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 8px;
          margin-bottom: 14px;
        }

        .box {
          border: 1px solid #cfcfcf;
          padding: 10px;
          border-radius: 6px;
        }

        .label {
          color: #555;
          font-size: 11px;
          text-transform: uppercase;
          margin-bottom: 3px;
        }

        .valor {
          font-size: 17px;
          font-weight: bold;
        }

        p {
          text-align: justify;
          margin: 8px 0;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 8px;
          page-break-inside: auto;
        }

        th {
          background: #f1f1f1;
          border: 1px solid #cfcfcf;
          padding: 7px;
          text-align: left;
          font-size: 11px;
          text-transform: uppercase;
        }

        td {
          border: 1px solid #d8d8d8;
          padding: 7px;
          font-size: 11px;
          vertical-align: top;
        }

        tr {
          page-break-inside: avoid;
        }

        .right {
          text-align: right;
        }

        .footer {
          margin-top: 28px;
          padding-top: 10px;
          border-top: 1px solid #ccc;
          text-align: center;
          font-size: 10px;
          color: #666;
        }
      </style>
    </head>

    <body>
      <div class="logo">
        <img src="assets/logo1.png">
      </div>

      <h1>Relatório Financeiro</h1>

      <div class="subtitulo">
        Período: ${getPeriodoLabel()} (${getPeriodoDetalhado()}) • Gerado em ${new Date().toLocaleString("pt-BR")}
      </div>

      <h2>Resumo do período</h2>

      <div class="resumo">
        <div class="box">
          <div class="label">Recebimentos</div>
          <div class="valor">${fmt(faturamento)}</div>
        </div>

        <div class="box">
          <div class="label">Lucro bruto</div>
          <div class="valor">${fmt(lucro)}</div>
        </div>

        <div class="box">
          <div class="label">Total de vendas</div>
          <div class="valor">${qtd}</div>
        </div>

        <div class="box">
          <div class="label">Ticket médio</div>
          <div class="valor">${fmt(ticket)}</div>
        </div>
      </div>

      <p>
        Recebimentos incluem parciais na data do pagamento. Itens, lucro, margem e ticket consideram vendas concluídas no período. O lucro bruto considera os custos cadastrados nos itens no momento da venda. A margem bruta estimada do período foi de ${margem.toFixed(1)}%.
      </p>

<h2>Formas de pagamento</h2>

<table>
  <thead>
    <tr>
      <th>Forma</th>
      <th class="right">Total</th>
    </tr>
  </thead>
  <tbody>
    ${Object.entries(
      vendas.reduce((acc, venda) => {
        const forma = labelFormaPagamentoRelatorio(
          venda.forma_pagamento
        );

        acc[forma] =
          (acc[forma] || 0) +
          Number(venda.total || 0);

        return acc;
      }, {})
    )
      .sort((a, b) => b[1] - a[1])
      .map(([forma, total]) => `
        <tr>
          <td>${forma}</td>
          <td class="right">${fmt(total)}</td>
        </tr>
      `)
      .join("")}
  </tbody>
</table>

      <h2>Itens mais vendidos</h2>

      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th class="right">Qtd.</th>
            <th class="right">Total vendido</th>
          </tr>
        </thead>
        <tbody>
          ${rankingVendidos.map(p => `
            <tr>
              <td>${p.nome}</td>
              <td class="right">${p.qtd}</td>
              <td class="right">${fmt(p.total)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>

      <h2>Itens mais lucrativos</h2>

      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th class="right">Qtd.</th>
            <th class="right">Recebimentos</th>
            <th class="right">Lucro</th>
          </tr>
        </thead>
        <tbody>
          ${rankingLucro.map(p => `
            <tr>
              <td>${p.nome}</td>
              <td class="right">${p.qtd}</td>
              <td class="right">${fmt(p.total)}</td>
              <td class="right">${fmt(p.lucro)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>

      ${
  produtosData.length
    ? `
      <h2>Produtos com estoque baixo</h2>

      <table>
        <thead>
          <tr>
            <th>Produto</th>
            <th>Categoria</th>
            <th class="right">Estoque</th>
          </tr>
        </thead>

        <tbody>
          ${produtosData.slice(0, 5).map(produto => `
            <tr>
              <td>${produto.nome}</td>
              <td>${escaparHTMLRelatorio(produto.categoria || "-")}</td>
              <td class="right">${produto.estoque}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `
    : ""
}

      ${
        recebimentosJogos.length
          ? `
            <h2>Recebimentos de jogos</h2>

            <table>
              <thead>
                <tr>
                  <th>Jogo</th>
                  <th>Tipo</th>
                  <th>Data</th>
                  <th class="right">Valor total</th>
                </tr>
              </thead>
              <tbody>
                ${recebimentosJogos.map(item => `
                  <tr>
                    <td>${item.nome}</td>
                    <td>${item.tipo}</td>
                    <td>${formatarDataVendaRelatorio(item.data)}</td>
                    <td class="right">${fmt(item.total)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          `
          : ""
      }

      <div class="footer">
        CRV PDV • Relatório gerado automaticamente pelo sistema
      </div>
    </body>
    </html>
  `;

  const janela = window.open("", "_blank");
  janela.document.write(html);
  janela.document.close();

  janela.onload = () => {
    janela.focus();
    janela.print();
  };
}

function mostrarModalAviso(mensagem) {
    const modalExistente = document.getElementById("modalAvisoSistema");
    if (modalExistente) modalExistente.remove();

    const modal = document.createElement("div");
    modal.id = "modalAvisoSistema";
    modal.className = "modal-aviso-overlay";

    modal.innerHTML = `
        <div class="modal-aviso-card">
            <h3>Aviso</h3>
            <p>${mensagem}</p>
            <button id="btnFecharModalAviso">OK</button>
        </div>
    `;

    document.body.appendChild(modal);

    document.getElementById("btnFecharModalAviso").onclick = () => {
        modal.remove();
    };
}

// Recebimentos entram na data do caixa; itens, lucro e ticket na conclusão da venda.
function totalConcluidoComandas(lista) {
 return lista.filter(v => v.comanda_evento !== "parcial").reduce((a,v) => a + (v.comanda_evento === "fechamento" ? Number(v.comanda_total_consumido)-Number(v.desconto||0) : Number(v.total||0)),0);
}
