// ===== ESTADO =====
const fmt = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

let vendasData = [];
let historicoComandasVendas = [];
let filtroAtivo = 'todos';
let filtroOrigem = 'todos';
let empresaAtualVendas = null;
let caixaAbertoIdVendas = null;
let vendaSelecionadaIdVendas = null;
let cancelamentoVendaEmProcessamento = false;

let dataSelecionada = new Date();
const CATEGORIAS_INTELIGENTES = {
  bebidas: [
    "coca","coca-cola","pepsi","guarana","guaraná",
    "fanta","sprite","agua","água","suco",
    "energetico","energético","cerveja","refrigerante"
  ],

  refrigerantes: [
    "coca","coca-cola","pepsi","guarana","guaraná",
    "fanta","sprite","refrigerante"
  ],

  alimentos: [
    "lanche","hamburguer","hambúrguer",
    "pastel","coxinha","risoles",
    "salgado","porcao","porção",
    "espetinho","pizza","batata"
  ],

  lanches: [
    "lanche","hamburguer","hambúrguer",
    "x-burger","x-salada","x-tudo"
  ],

  salgados: [
    "pastel","coxinha","risoles",
    "enroladinho","kibe","esfiha","hambúrguer",
    "salgado"
  ],

  doces: [
    "brigadeiro","bolo","trufa",
    "chocolate","doce","sorvete"
  ]
};


function isoDataLocal(data) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function formatarDataTitulo(data) {
  return data.toLocaleDateString("pt-BR");
}

function inicioDiaISO(data) {
  const d = new Date(data);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function fimDiaISO(data) {
  const d = new Date(data);
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
}

const labelPagto = {
  dinheiro: "Dinheiro",
  cartao: "Cartão",
  debito: "Débito",
  credito: "Crédito",
  pix: "PIX",
  misto: "Misto",
  outros: "Outro"
};

const iconPagto = {
  dinheiro: "banknote",
  cartao: "credit-card",
  debito: "credit-card",
  credito: "credit-card",
  pix: "zap",
  misto: "split",
  outros: "receipt"
};

function normalizarPagamento(valor) {
  const texto = String(valor || "").toLowerCase().trim();

  if (texto.includes("dinheiro")) return "dinheiro";
  if (texto === "debito" || texto.includes("débito")) return "debito";
  if (texto === "credito" || texto.includes("crédito")) return "credito";
  if (texto.includes("cart")) return "cartao";
  if (texto.includes("pix")) return "pix";
  if (texto.includes("misto")) return "misto";

  return "outros";
}

function escaparHTMLVendas(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function vendaCanceladaVendas(venda) {
  return String(venda?.status_operacional || "concluida").toLowerCase() === "cancelada";
}

function operadorPodeCancelarVenda() {
  return typeof window.crvOperadorPodeEspecial !== "function" ||
    window.crvOperadorPodeEspecial("cancelar_venda") === true;
}

function featureCancelamentoVendaAtiva() {
  return typeof window.crvFeatureAtiva === "function" &&
    window.crvFeatureAtiva("cancelamento_venda") === true;
}

function itemEhJogoVendas(item) {
  const origem = String(item.origem || "").toLowerCase();
  const nome = String(item.nome || "").toLowerCase();

  return (
    origem === "agenda" ||
    origem === "agenda_avulso" ||
    origem === "agenda_mensalidade" ||
    Boolean(item.agenda_id) ||
    Boolean(item.agenda_jogador_id) ||
    nome.includes("jogo -") ||
    nome.includes("pagamento direto jogo") ||
    nome.includes("jogo avulso") ||
    nome.includes("jogo mensal")
  );
}

function vendaTemJogoVendas(venda) {
  const origem = String(venda.origem || "").toLowerCase();

  return (
    ["agenda", "agenda_avulso", "agenda_mensalidade"].includes(origem) ||
    (venda.itens || []).some(item => itemEhJogoVendas(item))
  );
}

function vendaEhMensalidadeVendas(venda) {
  const origemVenda = String(venda.origem || "").toLowerCase();

  return (
    origemVenda === "agenda_mensalidade" ||
    (venda.itens || []).some(item => {
      return String(item.origem || "").toLowerCase() === "agenda_mensalidade";
    })
  );
}

function vendaEhComandaVendas(venda) {
  const origem = String(venda.origem || "").toLowerCase();
  const descricao = String(venda.descricao || "").toLowerCase();

  return (
    origem === "comanda" ||
    descricao.includes("comanda") ||
    Boolean(venda.origem_id && origem === "comanda")
  );
}

function podeCancelarVendaDiretaVendas(venda) {
  return window.crvEstornos?.permitido(venda, caixaAbertoIdVendas) === true;
}

function obterOrigemVisualVenda(venda) {
  if (vendaTemJogoVendas(venda)) {
    return vendaEhComandaVendas(venda)
      ? "comanda_jogo"
      : "agenda";
  }

  if (vendaEhComandaVendas(venda)) {
    return "comanda";
  }

  return "pdv";
}

function limparDescricaoJogoVendas(descricao) {
  let texto = String(descricao || "Pagamento de jogo").trim();

  texto = texto.replace(/\s*\|\s*Total\s*R\$\s*[\d.,]+/gi, "");
texto = texto.replace(/\s*\|\s*Direto\s*R\$\s*[\d.,]+/gi, "");
texto = texto.replace(/\s*\|\s*Comanda\s*R\$\s*[\d.,]+/gi, "");

// NOVO
texto = texto.replace(/\s*\|\s*Direto:\s*\d+\s*jogadores?/gi, "");
texto = texto.replace(/\s*\|\s*Comanda:\s*\d+\s*jogadores?/gi, "");

texto = texto.replace(/\s*·\s*Comanda:\s*.*/gi, "");

  return texto.trim() || "Pagamento de jogo";
}

function extrairMetaJogoVendas(descricao) {
  const texto = String(descricao || "");

  const direto = texto.match(/Direto:\s*(\d+)\s*jogador/i);
  const comanda = texto.match(/Comanda:\s*(\d+)\s*jogador/i);

  const partes = [];

  if (direto) partes.push(`Direto: ${direto[1]} jogador${Number(direto[1]) !== 1 ? "es" : ""}`);
  if (comanda) partes.push(`Comanda: ${comanda[1]} jogador${Number(comanda[1]) !== 1 ? "es" : ""}`);

  return partes.join(" • ");
}

function obterDataVenda(venda) {
  return venda.data || venda.created_at || venda.criado_em || new Date().toISOString();
}

function normalizarDataSupabaseVendas(data) {
  if (!data) return null;

  let texto = String(data);

  const temTimezone =
    texto.endsWith("Z") ||
    /[+-]\d{2}:\d{2}$/.test(texto);

  if (texto.includes("T") && !temTimezone) {
    texto += "Z";
  }

  return texto;
}

function formatarHoraVendaBrasil(data) {
  const normalizada = normalizarDataSupabaseVendas(data);
  const objetoData = new Date(normalizada);

  if (Number.isNaN(objetoData.getTime())) {
    return "—";
  }

  return objetoData.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo"
  });
}

async function obterEmpresaAtualVendas() {
  if (empresaAtualVendas) return empresaAtualVendas;

  if (window.APP_EMPRESA_ID) {
    empresaAtualVendas = window.APP_EMPRESA_ID;
    return empresaAtualVendas;
  }

  if (typeof crvObterEmpresaAtual === "function") {
    const empresa = await crvObterEmpresaAtual();
    empresaAtualVendas = empresa?.id || empresa;
    return empresaAtualVendas;
  }

  if (window.sb) {
    const { data: userData } = await sb.auth.getUser();
    const userId = userData?.user?.id;

    if (!userId) return null;

    const { data, error } = await sb
      .from("usuarios")
      .select("empresa_id")
      .eq("id", userId)
      .single();

    if (error) throw error;

    empresaAtualVendas = data?.empresa_id || null;
    return empresaAtualVendas;
  }

  return null;
}

async function aguardarContextoVendas() {
  let tentativas = 0;

  while (tentativas < 50) {
    if (window.auth?.verificarSessao) {
      await window.auth.verificarSessao();
    }

    const empresaId = await obterEmpresaAtualVendas();

    if (
      empresaId &&
      window.APP_STATUS?.online &&
      window.APP_STATUS?.supabase_ok &&
      window.sb
    ) {
      return true;
    }

    await new Promise(resolve => setTimeout(resolve, 150));
    tentativas++;
  }

  return false;
}

function criarNavegacaoDataVendas() {
  const subtitulo = document.getElementById("subtitleVendas");

  if (!subtitulo || document.getElementById("navDataVendas")) return;

  const nav = document.createElement("div");
  nav.id = "navDataVendas";
  nav.style.display = "flex";
  nav.style.alignItems = "center";
  nav.style.gap = "8px";
  nav.style.marginTop = "10px";
  nav.style.flexWrap = "wrap";

  nav.innerHTML = `
    <button class="filtro-btn" type="button" id="btnDiaAnterior">← Dia anterior</button>
    <button class="filtro-btn active" type="button" id="btnHojeVendas">Hoje</button>
    <button class="filtro-btn" type="button" id="btnProximoDia">Dia seguinte →</button>
    <span id="dataSelecionadaVendas" style="color:var(--text-muted);font-weight:700;margin-left:6px;"></span>
  `;

  subtitulo.insertAdjacentElement("afterend", nav);

  document.getElementById("btnDiaAnterior").onclick = async () => {
    dataSelecionada.setDate(dataSelecionada.getDate() - 1);
    await recarregarVendasPorData();
  };

  document.getElementById("btnHojeVendas").onclick = async () => {
    dataSelecionada = new Date();
    await recarregarVendasPorData();
  };

  document.getElementById("btnProximoDia").onclick = async () => {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const proximaData = new Date(dataSelecionada);
  proximaData.setDate(proximaData.getDate() + 1);
  proximaData.setHours(0, 0, 0, 0);

  if (proximaData > hoje) return;

  dataSelecionada = proximaData;
  await recarregarVendasPorData();
};

  atualizarTextoDataSelecionada();
}

function atualizarTextoDataSelecionada() {
  const el = document.getElementById("dataSelecionadaVendas");
  const btnProximo = document.getElementById("btnProximoDia");

  if (el) {
    el.textContent = `Data selecionada: ${formatarDataTitulo(dataSelecionada)}`;
  }

  if (btnProximo) {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const dataAtual = new Date(dataSelecionada);
    dataAtual.setHours(0, 0, 0, 0);

    if (dataAtual >= hoje) {
      btnProximo.disabled = true;
      btnProximo.classList.add("disabled");
    } else {
      btnProximo.disabled = false;
      btnProximo.classList.remove("disabled");
    }
  }
}

async function recarregarVendasPorData() {
  atualizarTextoDataSelecionada();
  await carregarVendas();
  renderResumo();
  renderTabela();
  renderResumo();
}

async function obterDadosOfflineVendas() {
  const vendasCache =
    await crvOfflineDB.obterCache("vendas_lista") || [];

  const itensCache =
    await crvOfflineDB.obterCache("vendas_itens_lista") || [];

  const fila =
    await crvOfflineDB.obterFilaOffline();

  const vendasPendentes =
    fila
      .filter(item => item.tabela === "vendas")
      .map(item => item.payload);

  const itensPendentes =
    fila
      .filter(item => item.tabela === "vendas_itens")
      .flatMap(item => Array.isArray(item.payload) ? item.payload : [item.payload]);

  return {
    vendas: [...vendasPendentes, ...vendasCache],
    itens: [...itensPendentes, ...itensCache]
  };
}

// ===== INIT =====
document.addEventListener("DOMContentLoaded", async () => {
  logSistema("VENDAS", "Inicializando...");

  await aguardarContextoVendas();

  criarNavegacaoDataVendas();

  await carregarVendas();

  criarFiltroOrigemArena();

  renderResumo();
  renderTabela();
  renderResumo();
  atualizarStatusCaixa();
});

// ===== CARREGAR =====
async function carregarVendas() {
  try {
    let vendas = [];
    let itens = [];
    let classificacaoAtual=new Map();

    if (
      window.APP_STATUS?.online &&
      window.APP_STATUS?.supabase_ok &&
      window.sb
    ) {
      logSistema("VENDAS", "Buscando do Supabase...");

const empresaId = await obterEmpresaAtualVendas();

if (!empresaId) {
  throw new Error("empresa_id não encontrado para buscar vendas.");
}

const { data: vendasSupabase, error: erroVendas } = await sb
  .from("vendas")
  .select("*")
  .eq("empresa_id", empresaId)
  .gte("data", inicioDiaISO(dataSelecionada))
  .lte("data", fimDiaISO(dataSelecionada))
  .order("data", { ascending: false });

      if (erroVendas) throw erroVendas;

const comandasFechadas = (vendasSupabase || [])
  .filter(v => v.comanda_evento === "fechamento" && v.comanda_id)
  .map(v => v.comanda_id);
historicoComandasVendas = vendasSupabase || [];
if (comandasFechadas.length) {
  try {
    const { data: historico, error: erroHistorico } = await sb
      .from("vendas")
      .select("*")
      .eq("empresa_id", empresaId)
      .in("comanda_id", [...new Set(comandasFechadas)])
      .in("comanda_evento", ["parcial", "fechamento"])
      .order("data", { ascending: true });
    if (erroHistorico) throw erroHistorico;
    historicoComandasVendas = historico || [];
  } catch (erroHistorico) {
    console.warn("Histórico de pagamentos de comanda indisponível.", erroHistorico);
  }
}

const { data: caixasAbertos, error: erroCaixaAberto } = await sb
  .from("caixa")
  .select("id")
  .eq("empresa_id", empresaId)
  .eq("status", "aberto")
  .order("data_abertura", { ascending: false })
  .limit(1);

if (erroCaixaAberto) throw erroCaixaAberto;
caixaAbertoIdVendas = caixasAbertos?.[0]?.id || null;

const idsVendas = (vendasSupabase || []).map(v => v.id);

let itensSupabase = [];

if (idsVendas.length) {
  const { data: itensData, error: erroItens } = await sb
    .from("vendas_itens")
    .select("*")
    .eq("empresa_id", empresaId)
    .in("venda_id", idsVendas);

  if (erroItens) throw erroItens;

  itensSupabase = itensData || [];
  classificacaoAtual=await window.crvTrilha?.porProduto(empresaId,itensSupabase.map(i=>i.produto_id))||new Map();
}

      await window.crvCarregarNomesOperadores?.();

      vendas = Array.isArray(vendasSupabase) ? vendasSupabase : [];
      itens = Array.isArray(itensSupabase) ? itensSupabase : [];

      await crvOfflineDB.salvarCache("vendas_lista", vendas);
      await crvOfflineDB.salvarCache("vendas_itens_lista", itens);

      logSistema("VENDAS", "Dados carregados", "success");

    } else {
      logSistema("VENDAS", "Modo offline - usando IndexedDB", "warn");
      caixaAbertoIdVendas = null;

      const dadosOffline =
        await obterDadosOfflineVendas();

      vendas = dadosOffline.vendas;
      itens = dadosOffline.itens;
    }

    vendasData = vendas.map(v => {
      const itensVenda = itens.filter(i => {
        return String(i.venda_id) === String(v.id);
      });

      return {
        id: v.id,
        comanda_evento: v.comanda_evento,
        comanda_total_consumido: v.comanda_total_consumido,
        comanda_total_recebido_antes: v.comanda_total_recebido_antes,
        hora: formatarHoraVendaBrasil(obterDataVenda(v)),
        data: obterDataVenda(v),
        total: Number(v.total || 0),
        subtotal: Number(v.subtotal || v.total || 0),
        desconto: Number(v.desconto || 0),
        formaPagamento: normalizarPagamento(v.forma_pagamento || v.pagamento),
    pagamentos_balcao: v.pagamentos_balcao,
        origem: v.origem || "pdv",
        origem_id: v.origem_id || null,
        operador_id: v.operador_id || null,
        cancelada_operador_id: v.cancelada_operador_id || v.cancelada_por_operador_id || null,
        caixa_id: v.caixa_id || null,
        comanda_id: v.comanda_id || null,
        agenda_id: v.agenda_id || null,
        agenda_jogador_id: v.agenda_jogador_id || null,
        status_operacional: v.status_operacional || "concluida",
        cancelada_em: v.cancelada_em || null,
        motivo_cancelamento: v.motivo_cancelamento || null,
        descricao:
          v.descricao ||
          (v.origem === "agenda"
            ? "Pagamento de jogo"
            : null),
        offline: v.offline === true,
        itens: itensVenda.map(i => ({
          nome: i.nome || "Produto",
          classificacao:classificacaoAtual.get(i.produto_id)||"",
          quantidade: Number(i.quantidade || 0),
          preco: Number(i.preco || 0),
          origem: i.origem || null,
          origem_id: i.origem_id || null,
          agenda_id: i.agenda_id || null,
          agenda_jogador_id: i.agenda_jogador_id || null
        }))
      };
    });

atualizarTextoDataSelecionada();

  } catch (err) {
    logSistema("VENDAS", "Erro: " + err.message, "error");
    caixaAbertoIdVendas = null;

    const dadosOffline =
      await obterDadosOfflineVendas();

    const vendas = dadosOffline.vendas || [];
historicoComandasVendas = vendas;
const itens = dadosOffline.itens || [];

vendasData = vendas.map(v => {
  const itensVenda = itens.filter(i => String(i.venda_id) === String(v.id));

  return {
    id: v.id,
        comanda_evento: v.comanda_evento,
        comanda_total_consumido: v.comanda_total_consumido,
        comanda_total_recebido_antes: v.comanda_total_recebido_antes,
    hora: formatarHoraVendaBrasil(obterDataVenda(v)),
    data: obterDataVenda(v),
    total: Number(v.total || 0),
    subtotal: Number(v.subtotal || v.total || 0),
    desconto: Number(v.desconto || 0),
    formaPagamento: normalizarPagamento(v.forma_pagamento || v.pagamento),
    pagamentos_balcao: v.pagamentos_balcao,
    origem: v.origem || "pdv",
    origem_id: v.origem_id || null,
    operador_id: v.operador_id || null,
    cancelada_operador_id: v.cancelada_operador_id || v.cancelada_por_operador_id || null,
    caixa_id: v.caixa_id || null,
    comanda_id: v.comanda_id || null,
    agenda_id: v.agenda_id || null,
    agenda_jogador_id: v.agenda_jogador_id || null,
    status_operacional: v.status_operacional || "concluida",
    cancelada_em: v.cancelada_em || null,
    motivo_cancelamento: v.motivo_cancelamento || null,
    descricao: v.descricao || (v.origem === "agenda" ? "Pagamento de jogo" : null),
    offline: v.offline === true,
itens: itensVenda.map(i => ({
  nome: i.nome || "Produto",
  quantidade: Number(i.quantidade || 0),
  preco: Number(i.preco || 0),
  origem: i.origem || null,
  origem_id: i.origem_id || null,
  agenda_id: i.agenda_id || null,
  agenda_jogador_id: i.agenda_jogador_id || null
}))
  };
});
  }
}

// ===== RESUMO =====
function renderResumo() {

  const base = getVendasFiltradas({ incluirCanceladas: false });

  const total = base.reduce((a, v) => a + v.total, 0);
  const concluidas = base.filter(v => v.comanda_evento !== "parcial");
  const qtd = concluidas.length;
  const ticket = qtd > 0 ? concluidas.reduce((a,v) => a + (v.comanda_evento === "fechamento" ? Number(v.comanda_total_consumido)-v.desconto : v.total),0) / qtd : 0;

  const pagamentos = base.flatMap(v => window.crvPagamentosVenda.parcelas(v));
  const somaPagamento = formas => pagamentos.reduce((soma, parcela) => (
    formas.includes(normalizarPagamento(parcela.forma)) ? soma + Number(parcela.valor || 0) : soma
  ), 0);
  const dinheiro = somaPagamento(["dinheiro"]);
  const cartao = somaPagamento(["cartao", "debito", "credito"]);
  const pix = somaPagamento(["pix"]);

  document.getElementById('resumoTotal').textContent    = fmt(total);
  document.getElementById('resumoQtd').textContent      = qtd;
  // Mesmo número do cartão: canceladas ficam fora e o filtro vale para os dois.
  document.getElementById('subtitleVendas').textContent =
    `${qtd} venda(s) concluída(s) · ${formatarDataTitulo(dataSelecionada)}`;
  document.getElementById('resumoTicket').textContent   = fmt(ticket);
  document.getElementById('resumoDinheiro').textContent = fmt(dinheiro);
  document.getElementById('resumoCartao').textContent   = fmt(cartao);
  document.getElementById('resumoPix').textContent      = fmt(pix);
}

function empresaUsaAgendaVendas() {
  const tipo =
    window.APP_EMPRESA_TIPO ||
    window.empresaTipoNegocio ||
    window.tipoNegocioEmpresa ||
    "";

  const tiposArena = [
    "arena_quadras",
    "arena",
    "arena_society",
    "society",
    "arena_esportiva",
    "arena_beach",
    "beach_sports",
    "beach_tennis",
    "futvolei",
    "volei_areia",
    "quadras",
    "quadras_esportivas"
  ];

  if (tiposArena.includes(String(tipo).toLowerCase())) return true;

  return (
    typeof crvModuloAtivo === "function" &&
    crvModuloAtivo("agenda")
  );
}

function criarFiltroOrigemArena() {
  if (!empresaUsaAgendaVendas()) return;

const filtrosBox =
  document.querySelector(".vendas-filtros") ||
  document.querySelector(".filtros-actions") ||
  document.querySelector(".filtros-vendas") ||
  document.querySelector(".filters-actions") ||
  document.querySelector(".sales-filters") ||
  document.querySelector(".search-filters") ||
  document.querySelector(".vendas-toolbar");

  if (!filtrosBox) return;

  if (document.getElementById("filtroOrigemArena")) return;

  const grupo = document.createElement("div");
  grupo.id = "filtroOrigemArena";
  grupo.style.display = "flex";
  grupo.style.gap = "8px";
  grupo.style.marginLeft = "8px";

  grupo.innerHTML = `
    <button class="filtro-btn active" type="button" data-origem="todos">
      Todos
    </button>

    <button class="filtro-btn" type="button" data-origem="pdv">
      Produtos
    </button>

    <button class="filtro-btn" type="button" data-origem="agenda">
      Jogos
    </button>

    <button class="filtro-btn" type="button" data-origem="comanda">
      Comandas
    </button>
  `;

  filtrosBox.appendChild(grupo);

  grupo.querySelectorAll("[data-origem]").forEach(btn => {
    btn.addEventListener("click", () => {
      grupo
        .querySelectorAll("[data-origem]")
        .forEach(b => b.classList.remove("active"));

      btn.classList.add("active");

      filtroOrigem = btn.dataset.origem || "todos";

      renderTabela();
      renderResumo();
    });
  });
}

// ===== FILTROS =====
function setFiltro(btn, filtro) {
  document.querySelectorAll('.filtro-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  filtroAtivo = filtro;
  renderTabela();
  renderResumo();
}

function filtrarVendas() { renderTabela(); }

function getVendasFiltradas({ incluirCanceladas = true } = {}) {
  const texto = document.getElementById('filtroTexto')?.value.toLowerCase().trim() || '';

  return vendasData.filter(v => {
    if (!incluirCanceladas && vendaCanceladaVendas(v)) return false;

    const passaFiltro =
      filtroAtivo === "todos" ||
      v.formaPagamento === filtroAtivo ||
      v.pagamentos_balcao?.some(p => p.forma === filtroAtivo ||
        (filtroAtivo === "cartao" && ["debito", "credito"].includes(p.forma))) ||
      pagamentosDaComanda(v).some(p =>
        !vendaCanceladaVendas(p) && (
          normalizarPagamento(p.forma_pagamento) === filtroAtivo ||
          (filtroAtivo === "cartao" && ["debito", "credito", "cartao"].includes(normalizarPagamento(p.forma_pagamento)))
        )
      ) ||
      (
        filtroAtivo === "cartao" &&
        ["cartao", "debito", "credito"].includes(v.formaPagamento)
      );

const origemVisual = obterOrigemVisualVenda(v);

const passaOrigem =
  filtroOrigem === "todos" ||
  origemVisual === filtroOrigem ||
  (
    filtroOrigem === "agenda" &&
    origemVisual === "comanda_jogo"
  );

let passaTexto = !texto;

if (!passaTexto) {

  const itensTexto = v.itens
    .map(i => [i.nome,i.classificacao].filter(Boolean).join(" ").toLowerCase())
    .join(" ");

  const categoriaEncontrada =
    CATEGORIAS_INTELIGENTES[texto];

  if (categoriaEncontrada) {

    passaTexto =
      itensTexto.includes(texto) || categoriaEncontrada.some(termo =>
        itensTexto.includes(termo)
      );

  } else {

    passaTexto =
      itensTexto.includes(texto) ||
      String(v.descricao || "").toLowerCase().includes(texto) ||
      String(v.origem || "").toLowerCase().includes(texto) ||
      fmt(v.total).includes(texto);
  }
}

    return passaFiltro && passaOrigem && passaTexto;
  });
}


// ===== TABELA =====
function pagamentosDaComanda(venda) {
  if (venda.comanda_evento !== "fechamento" || !venda.comanda_id) return [];
  const eventos = historicoComandasVendas
    .filter(item => String(item.comanda_id) === String(venda.comanda_id) &&
      ["parcial", "fechamento"].includes(item.comanda_evento) &&
      new Date(item.data).getTime() <= new Date(venda.data).getTime())
    .sort((a, b) => new Date(a.data) - new Date(b.data));
  const fim = eventos.findIndex(item => String(item.id) === String(venda.id));
  if (fim < 0) return [venda];
  let inicio = -1;
  for (let i = 0; i < fim; i++) {
    if (eventos[i].comanda_evento === "fechamento") inicio = i;
  }
  return eventos.slice(inicio + 1, fim + 1);
}

function renderTabela() {

  const tbody = document.getElementById('vendasTableBody');
  const lista = getVendasFiltradas().filter(v => v.comanda_evento !== "parcial");
  const reversed = [...lista];

  if (!reversed.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="table-empty">
          <i data-lucide="inbox" width="28" height="28"></i>
          <p>Nenhuma venda encontrada</p>
        </td>
      </tr>`;
      prepararScrollTabelaVendas();
    if (typeof lucide !== 'undefined') lucide.createIcons();
    return;
  }

  tbody.innerHTML = reversed.map((v, idx) => {

    const num = reversed.length - idx;
    const cancelada = vendaCanceladaVendas(v);
    const primeiro = {
      nome:
        vendaTemJogoVendas(v)
          ? limparDescricaoJogoVendas(v.descricao || v.itens.find(itemEhJogoVendas)?.nome)
          : v.itens[0]?.nome || (v.offline ? "Venda offline" : "Venda")
    };
    const metaJogo = vendaTemJogoVendas(v)
  ? extrairMetaJogoVendas(v.descricao)
  : "";

const maisItens =
  metaJogo ||
  (v.itens.length > 1 ? `+${v.itens.length - 1} item(ns)` : '');

    return `
      <tr class="${cancelada ? "venda-cancelada" : ""}" onclick="verDetalhe('${v.id}')">
        <td><span class="venda-num">#${String(num).padStart(3,'0')}</span></td>
        <td><span class="venda-hora">${v.hora}</span></td>
        <td>
          <div class="venda-itens">
            <span class="venda-item-nome">${escaparHTMLVendas(v.comanda_evento === 'fechamento' ? (v.descricao || 'Comanda finalizada') : (primeiro?.nome || v.descricao || '—'))}</span>
            ${maisItens ? `<span class="venda-item-more">${maisItens}</span>` : ''}
            ${cancelada ? '<span class="venda-status-cancelada">Cancelada</span>' : ''}
          </div>
        </td>
        <td>
          <span class="pagto-badge ${pagamentosDaComanda(v).length > 1 ? 'misto' : v.formaPagamento}">
            <i data-lucide="${iconPagto[v.formaPagamento] || 'receipt'}" width="11" height="11"></i>
            ${pagamentosDaComanda(v).length > 1 ? 'Vários pagamentos' : (labelPagto[v.formaPagamento] || 'Outro')}
          </span>
        </td>
        <td>${v.desconto > 0 ? `<span class="venda-desconto">- ${fmt(v.desconto)}</span>` : '<span style="color:var(--text-muted)">—</span>'}</td>
        <td><span class="venda-total">${fmt(v.comanda_evento === 'fechamento' ? Number(v.comanda_total_consumido || v.subtotal) - v.desconto : v.total)}</span></td>
        <td>
          <button class="btn-ver" onclick="event.stopPropagation(); verDetalhe('${v.id}')">
            <i data-lucide="eye" width="14" height="14"></i>
          </button>
        </td>
      </tr>`;
  }).join('');

  if (typeof lucide !== 'undefined') lucide.createIcons();
}


// ===== DETALHE =====
function verDetalhe(id) {

  const venda = vendasData.find(v => v.id === id);
  if (!venda) return;

  vendaSelecionadaIdVendas = venda.id;

  const body = document.getElementById('modalDetalheBody');
  const pagamentos = pagamentosDaComanda(venda);
  const recebido = pagamentos
    .filter(item => !vendaCanceladaVendas(item))
    .reduce((soma, item) => soma + Number(item.total || 0), 0);
  const primeiraParcial = pagamentos.find(item => item.comanda_evento === 'parcial' && !vendaCanceladaVendas(item));
  const consumoAntes = primeiraParcial ? Number(primeiraParcial.comanda_total_consumido || 0) : 0;
  const acrescimo = Number(venda.comanda_total_consumido || 0) - consumoAntes;

  body.innerHTML = `
    ${venda.comanda_evento === 'fechamento' ? `<div class="detalhe-row"><strong>Comanda finalizada</strong></div>
    <div class="detalhe-row"><span>Consumo final</span><strong>${fmt(Number(venda.comanda_total_consumido || venda.subtotal))}</strong></div>
    ${primeiraParcial && acrescimo > 0 ? `<div class="detalhe-row"><span>Consumo acrescentado após o primeiro pagamento</span><span>${fmt(acrescimo)}</span></div>` : ''}
    <div class="detalhe-row"><span>Desconto total</span><span>${fmt(venda.desconto)}</span></div>
    <div class="detalhe-row"><span>Total recebido</span><strong>${fmt(recebido)}</strong></div>
    <h4 class="vendas-comanda-titulo">Pagamentos da comanda</h4>
    <div class="vendas-comanda-pagamentos">${pagamentos.map((item, index) => `
      <div class="vendas-comanda-pagamento">
        <strong>${index + 1}. ${item.comanda_evento === 'fechamento' ? 'Fechamento' : 'Parcial'} · ${fmt(Number(item.total || 0))}</strong>
        <small>${escaparHTMLVendas(new Date(/T[\d:.]+$/.test(item.data || '') ? item.data + 'Z' : item.data).toLocaleString('pt-BR'))} · ${escaparHTMLVendas(labelPagto[normalizarPagamento(item.forma_pagamento)] || item.forma_pagamento || 'Outro')}${item.comanda_pagador ? ' · ' + escaparHTMLVendas(item.comanda_pagador) : ''}${vendaCanceladaVendas(item) ? ' · Estornado' : ''}</small>
      </div>`).join('')}</div>` : venda.comanda_evento ? `<div class="detalhe-row"><strong>Recebimento parcial — comanda aberta no momento do pagamento</strong></div>
    <div class="detalhe-row"><span>Consumo no momento</span><span>${fmt(venda.comanda_total_consumido)}</span></div>
    <div class="detalhe-row"><span>Recebido anteriormente</span><span>${fmt(venda.comanda_total_recebido_antes)}</span></div>
    <div class="detalhe-row"><span>Recebido neste lançamento</span><strong>${fmt(venda.total)}</strong></div>` : ''}
    ${(venda.pagamentos_balcao || []).map(p => `<div class="detalhe-row">
      <span>${escaparHTMLVendas(labelPagto[p.forma] || "Pagamento")}</span>
      <strong>${fmt(p.valor)}</strong></div>`).join('')}
    ${vendaCanceladaVendas(venda) ? `
      <div class="detalhe-cancelamento">
        <strong>Venda cancelada</strong>
        <span>${escaparHTMLVendas(venda.motivo_cancelamento || "Motivo não informado")}</span>
        <span>Estornada por ${escaparHTMLVendas(crvNomeOperador(venda.cancelada_operador_id))}</span>
      </div>
    ` : ""}
    <div class="detalhe-row">
      <span>Horário</span>
      <span style="font-family:'Courier New',monospace;">${venda.hora}</span>
    </div>
    <div class="detalhe-row">
      <span>Registrada por</span>
      <span>${escaparHTMLVendas(crvNomeOperador(venda.operador_id))}</span>
    </div>

${vendaTemJogoVendas(venda) || vendaEhComandaVendas(venda) ? `
<div class="detalhe-row">
  <span>Origem</span>
  <span>${
    vendaTemJogoVendas(venda)
      ? vendaEhMensalidadeVendas(venda)
        ? "Agenda / Mensalidade"
        : vendaEhComandaVendas(venda)
        ? "Comanda / Jogo"
        : "Agenda / Jogo"
      : "Comanda"
  }</span>
</div>

<div class="detalhe-row detalhe-row-descricao">
  <span>Descrição</span>
  <span>
    ${
      vendaTemJogoVendas(venda)
        ? limparDescricaoJogoVendas(venda.descricao || venda.itens.find(itemEhJogoVendas)?.nome)
        : escaparHTMLVendas(venda.descricao || "Venda em comanda")
    }

    ${
      vendaTemJogoVendas(venda) && extrairMetaJogoVendas(venda.descricao)
        ? `<small>${extrairMetaJogoVendas(venda.descricao)}</small>`
        : ""
    }
  </span>
</div>
` : ""}

    ${venda.comanda_evento !== 'fechamento' ? `<div class="detalhe-row" style="margin-bottom:12px;">
      <span>Pagamento</span>
      <span class="pagto-badge ${venda.formaPagamento}">
        <i data-lucide="${iconPagto[venda.formaPagamento] || 'receipt'}" width="11" height="11"></i>
        ${labelPagto[venda.formaPagamento] || 'Outro'}
      </span>
    </div>` : ''}

    <div class="detalhe-itens">
      ${(venda.itens.length ? venda.itens : [{ nome: venda.descricao || "Venda", quantidade: 1, preco: venda.total }]).map(i => `
        <div class="detalhe-item">
          <div>
            <div class="detalhe-item-nome">${escaparHTMLVendas(i.nome)}${i.classificacao?`<br><small>Categoria atual · ${escaparHTMLVendas(i.classificacao)}</small>`:""}</div>
            <div class="detalhe-item-qty">x${i.quantidade} · ${fmt(i.preco)} un.</div>
          </div>
          <span class="detalhe-item-val">${fmt(i.preco * i.quantidade)}</span>
        </div>
      `).join('')}
    </div>

    <div class="detalhe-row">
      <span>Subtotal</span>
      <span>${fmt(venda.subtotal || venda.total)}</span>
    </div>

    ${venda.desconto > 0 ? `
    <div class="detalhe-row">
      <span>Desconto</span>
      <span style="color:#FF5050;">- ${fmt(venda.desconto)}</span>
    </div>` : ''}

    <div class="divider" style="margin:8px 0;"></div>

    <div class="detalhe-row total">
      <span>${venda.comanda_evento === 'fechamento' ? "TOTAL DA COMANDA" : venda.comanda_evento ? "RECEBIDO NESTE LANÇAMENTO" : "TOTAL"}</span>
      <span>${fmt(venda.comanda_evento === 'fechamento' ? Number(venda.comanda_total_consumido || venda.subtotal) - venda.desconto : venda.total)}</span>
    </div>
  `;

  const btnCancelar = document.getElementById("btnCancelarVendaDetalhe");
  if (btnCancelar) {
    btnCancelar.style.display = podeCancelarVendaDiretaVendas(venda) ? "inline-flex" : "none";
  }

  document.getElementById('modalDetalhe').style.display = 'flex';

  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function abrirModalCancelamentoVenda() {
  const venda = vendasData.find(item => String(item.id) === String(vendaSelecionadaIdVendas));
  if (!venda) return;
  await window.crvEstornos.abrir(venda, caixaAbertoIdVendas, async resultado => {
    for (const alterada of resultado.vendas || [resultado.venda]) {
      const atual = vendasData.find(v => String(v.id) === String(alterada.id));
      if (atual) Object.assign(atual, alterada);
    }
    fecharModalDetalheVendas();
    renderResumo();
    renderTabela();
    await carregarVendas();
    renderResumo();
    renderTabela();
  });
}

// Compatibilidade com os listeners antigos; o diálogo é compartilhado com o Caixa.
function fecharModalCancelamentoVenda() { window.crvEstornos?.fechar(); }
function confirmarCancelamentoVenda() { window.crvEstornos?.confirmar(); }

// ===== STATUS CAIXA =====
// Status agora é controlado globalmente pelo app.js via Supabase.
// Mantido apenas para evitar erro em chamadas antigas.
function atualizarStatusCaixa() {
  if (typeof crvAtualizarStatusCaixaGlobal === "function") {
    crvAtualizarStatusCaixaGlobal();
  }
}

setTimeout(() => {
  crvCarregarConfiguracoesEmpresa();
}, 900);

// ======================================================
// AJUSTE FINAL — MODAL DETALHE + SCROLL TABELA
// ======================================================

function fecharModalDetalheVendas() {
  const modal = document.getElementById("modalDetalhe");

  if (modal) {
    modal.style.display = "none";
  }

  vendaSelecionadaIdVendas = null;

  const btnCancelar = document.getElementById("btnCancelarVendaDetalhe");
  if (btnCancelar) btnCancelar.style.display = "none";
}

function prepararScrollTabelaVendas() {
  const tbody = document.getElementById("vendasTableBody");
  if (!tbody) return;

  const table = tbody.closest("table");
  if (!table) return;

  const parent = table.parentElement;
  if (!parent || parent.classList.contains("vendas-scroll-area")) return;

  const wrapper = document.createElement("div");
  wrapper.className = "vendas-scroll-area";

  parent.insertBefore(wrapper, table);
  wrapper.appendChild(table);
}

document.addEventListener("click", event => {
  const modalCancelar = document.getElementById("modalCancelarVenda");

  if (
    modalCancelar &&
    modalCancelar.style.display === "flex" &&
    event.target === modalCancelar
  ) {
    fecharModalCancelamentoVenda();
    return;
  }

  const fechar =
    event.target.closest("#closeModalDetalhe") ||
    event.target.closest("#btnFecharModalDetalhe") ||
    event.target.closest("#modalDetalhe .modal-close") ||
    event.target.closest("#modalDetalhe .btn-ghost");

  if (fechar) {
    event.preventDefault();
    fecharModalDetalheVendas();
    return;
  }

  const modal = document.getElementById("modalDetalhe");

  if (
    modal &&
    modal.style.display === "flex" &&
    event.target === modal
  ) {
    fecharModalDetalheVendas();
  }
});

document.addEventListener("keydown", event => {
    if (document.querySelector(".crv-estorno-dialog[open]")) return;
  if (event.key === "Escape") {
    const modalCancelar = document.getElementById("modalCancelarVenda");

    if (modalCancelar?.style.display === "flex") {
      fecharModalCancelamentoVenda();
      return;
    }

    fecharModalDetalheVendas();
  }
});

setTimeout(() => {
  prepararScrollTabelaVendas();
}, 300);
