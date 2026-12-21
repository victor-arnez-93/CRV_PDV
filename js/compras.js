(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const api = window.crvFornecedores;
  const { escape, dinheiro } = api;
  const relogio = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit"
  });
  const formPeriodo = $("compraPeriodoForm");
  const fimNav = $("compraDiaSeguinte");
  const inicioNav = $("compraDiaAnterior");
  const filtroFornecedor = $("compraFiltroFornecedor");
  const tabela = $("comprasTableBody");
  const detalhe = $("modalDetalhe");
  const modalNova = $("modalNovaCompra");
  const botoesCusto = document.querySelectorAll("[data-compra-custo]");
  const hoje = () => api.dataLocal.format(new Date());
  const normalizar = texto => String(texto ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
  const dataCurta = data => data.split("-").reverse().join("/");
  const moedaCentavos = centavos => dinheiro(centavos == null ? null : centavos / 100);
  const nomeFornecedor = item => item.fornecedor?.nome || "Sem fornecedor";
  const totalCentavos = item => item.custo_unitario == null ? null : Math.round(item.custo_unitario * 100) * item.quantidade;

  let periodo = { inicio: hoje(), fim: hoje() };
  let compras = [];
  let produtos = [];
  let custo = "todas";
  let limite = 50;
  let consulta = 0;
  let consultaProdutos = 0;
  let carregadas = false;

  function podeRegistrar() {
    return api.pode("visualizar") && api.pode("editar") &&
      window.crvOperadorPodeEspecial("movimentar_estoque") &&
      window.crvFeatureAtiva?.("estoque_operacional") === true;
  }

  function atualizarAcaoCadastro() {
    $("compraAcaoCadastro").hidden = !podeRegistrar();
  }

  function rotuloPeriodo() {
    return periodo.inicio === periodo.fim
      ? dataCurta(periodo.inicio)
      : `${dataCurta(periodo.inicio)} a ${dataCurta(periodo.fim)}`;
  }

  function atualizarNavegacao() {
    const diaUnico = periodo.inicio === periodo.fim;
    const emHoje = diaUnico && periodo.inicio === hoje();
    inicioNav.disabled = !diaUnico;
    fimNav.disabled = !diaUnico || periodo.fim >= hoje();
    $("compraHoje").classList.toggle("active", emHoje);
    $("compraHoje").setAttribute("aria-pressed", String(emHoje));
    $("compraDataSelecionada").textContent = `${diaUnico ? "Data selecionada" : "Período selecionado"}: ${rotuloPeriodo()}`;
    formPeriodo.elements.inicio.max = formPeriodo.elements.fim.max = hoje();
    formPeriodo.elements.inicio.value = periodo.inicio;
    formPeriodo.elements.fim.value = periodo.fim;
  }

  function selecionarPeriodo(inicio, fim = inicio) {
    periodo = { inicio, fim };
    atualizarNavegacao();
    carregarCompras();
  }

  function moverDia(passos) {
    const data = new Date(periodo.inicio + "T12:00:00Z");
    data.setUTCDate(data.getUTCDate() + passos);
    const dia = data.toISOString().slice(0, 10);
    if (dia <= hoje()) selecionarPeriodo(dia);
  }

  function alternarPeriodo(aberto) {
    formPeriodo.hidden = !aberto;
    $("compraPeriodo").setAttribute("aria-expanded", String(aberto));
    $("compraPeriodoAviso").textContent = "";
  }

  function renderEstado(texto, repetir = false) {
    $("subtitleCompras").textContent = rotuloPeriodo();
    ["comprasTotal", "comprasQuantidade", "comprasMedia", "comprasFornecedores", "comprasSemCusto", "comprasSemFornecedor"]
      .forEach(id => { $(id).textContent = "—"; });
    tabela.innerHTML = `<tr><td colspan="8" class="table-empty">
      <i data-lucide="${repetir ? "alert-circle" : "inbox"}" width="28" height="28" aria-hidden="true"></i>
      <p role="status">${escape(texto)}</p></td></tr>`;
    $("comprasTabelaAcoes").hidden = !repetir;
    $("comprasMais").hidden = true;
    $("comprasRecarregar").hidden = !repetir;
    window.lucide?.createIcons();
  }

  function preencherFornecedores() {
    const ativo = filtroFornecedor.selectedOptions[0];
    const vistos = new Map(compras.filter(item => item.fornecedor_id)
      .map(item => [item.fornecedor_id, nomeFornecedor(item)]));
    if (ativo?.value && ativo.value !== "sem_fornecedor" && !vistos.has(ativo.value)) {
      vistos.set(ativo.value, ativo.text);
    }

    filtroFornecedor.length = 2;
    [...vistos.entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).forEach(([id, nome]) => {
      filtroFornecedor.add(new Option(nome, id));
    });
    filtroFornecedor.value = ativo?.value || "";
  }

  async function carregarCompras() {
    const atual = ++consulta;
    carregadas = false;
    compras = [];
    if (!api.pode()) {
      renderEstado("Seu perfil precisa de acesso a Produtos para consultar compras.");
      return;
    }

    const empresaId = api.empresa();
    const filtros = { ...periodo, empresaId };
    renderEstado("Carregando compras…");
    try {
      const registros = await api.todas(() => api.consultaCompras(filtros));
      if (atual !== consulta || api.empresa() !== empresaId || !api.pode()) return;
      compras = registros;
      carregadas = true;
      preencherFornecedores();
      refiltrar();
    } catch {
      if (atual === consulta) renderEstado("Não foi possível carregar as compras. Confira a conexão.", true);
    }
  }

  function comprasVisiveis() {
    const busca = normalizar($("compraBusca").value);
    const selecionado = filtroFornecedor.value;
    return compras.filter(item => {
      const fornecedor = item.fornecedor_id || "sem_fornecedor";
      const comCusto = item.custo_unitario != null;
      return (!selecionado || selecionado === fornecedor) &&
        (custo === "todas" || comCusto === (custo === "com_custo")) &&
        (!busca || [item.produto_nome, nomeFornecedor(item), dinheiro(item.custo_unitario), moedaCentavos(totalCentavos(item))]
          .some(valor => normalizar(valor).includes(busca)));
    });
  }

  function renderResumo(itens) {
    const apuradas = itens.filter(item => item.custo_unitario != null);
    const total = apuradas.reduce((soma, item) => soma + totalCentavos(item), 0);
    const fornecedores = new Set(itens.map(item => item.fornecedor_id).filter(Boolean));
    $("subtitleCompras").textContent = `${itens.length} ${itens.length === 1 ? "entrada registrada" : "entradas registradas"} · ${rotuloPeriodo()}`;
    $("comprasTotal").textContent = moedaCentavos(total);
    $("comprasQuantidade").textContent = itens.length;
    $("comprasMedia").textContent = moedaCentavos(apuradas.length ? Math.round(total / apuradas.length) : null);
    $("comprasFornecedores").textContent = fornecedores.size;
    $("comprasSemCusto").textContent = itens.length - apuradas.length;
    $("comprasSemFornecedor").textContent = itens.filter(item => !item.fornecedor_id).length;
  }

  function renderTabela(itens) {
    const existemMais = itens.length > limite;
    $("comprasTabelaAcoes").hidden = !existemMais;
    $("comprasMais").hidden = !existemMais;
    $("comprasRecarregar").hidden = true;
    if (!itens.length) {
      tabela.innerHTML = `<tr><td colspan="8" class="table-empty">
        <i data-lucide="inbox" width="28" height="28" aria-hidden="true"></i>
        <p role="status">Nenhuma compra encontrada</p></td></tr>`;
    } else {
      const exibeData = periodo.inicio !== periodo.fim;
      tabela.innerHTML = itens.slice(0, limite).map((item, indice) => {
        const data = new Date(item.criado_em);
        return `<tr data-compra-id="${escape(item.id)}">
          <td><span class="venda-num">#${String(itens.length - indice).padStart(3, "0")}</span></td>
          <td><span class="venda-hora">${exibeData ? api.dia.format(data) + " · " : ""}${relogio.format(data)}</span></td>
          <td><span class="venda-item-nome">${escape(item.produto_nome)}</span></td>
          <td>${escape(nomeFornecedor(item))}</td>
          <td>${escape(item.quantidade)}</td>
          <td>${item.custo_unitario == null ? "Não informado" : dinheiro(item.custo_unitario)}</td>
          <td><span class="venda-total">${moedaCentavos(totalCentavos(item))}</span></td>
          <td><button class="btn-ver" type="button" aria-label="Ver compra de ${escape(item.produto_nome)}">
            <i data-lucide="eye" width="14" height="14" aria-hidden="true"></i></button></td>
        </tr>`;
      }).join("");
    }
    window.lucide?.createIcons();
  }

  function refiltrar() {
    if (!carregadas) return;
    limite = 50;
    const itens = comprasVisiveis();
    renderResumo(itens);
    renderTabela(itens);
  }

  function abrirDetalhe(item) {
    const data = new Date(item.criado_em);
    $("modalDetalheBody").innerHTML = `
      <div class="detalhe-row"><span>Data e horário</span><span>${api.dia.format(data)} · ${relogio.format(data)}</span></div>
      <div class="detalhe-row"><span>Fornecedor</span><strong>${escape(nomeFornecedor(item))}</strong></div>
      <div class="detalhe-itens">
        <div class="detalhe-item">
          <div><div class="detalhe-item-nome">${escape(item.produto_nome)}</div>
          <div class="detalhe-item-qty">Quantidade: ${escape(item.quantidade)}</div></div>
          <span class="detalhe-item-val">${moedaCentavos(totalCentavos(item))}</span>
        </div>
      </div>
      <div class="detalhe-row"><span>Custo unitário</span><span>${item.custo_unitario == null ? "Não informado" : dinheiro(item.custo_unitario)}</span></div>
      <div class="divider"></div>
      <div class="detalhe-row total"><span>Total da entrada</span><span>${moedaCentavos(totalCentavos(item))}</span></div>`;
    $("compraHistoricoProduto").href = "produtos.html?historicoCompra=" + encodeURIComponent(item.produto_id);
    detalhe.showModal();
  }

  function renderProdutos() {
    const busca = normalizar($("compraProdutoBusca").value);
    const encontrados = produtos.filter(item => [item.nome, item.codigo, item.codigo_barras]
      .some(campo => normalizar(campo).includes(busca)));
    const lista = encontrados.slice(0, 35);
    $("compraProdutoStatus").textContent = !lista.length
      ? "Nenhum produto com estoque controlado encontrado."
      : (encontrados.length > lista.length ? `Mostrando ${lista.length} de ${encontrados.length} produtos. Use a busca para localizar o item.` : "");
    $("compraProdutos").innerHTML = lista.map(item => `
      <a class="detalhe-item" href="produtos.html?entradaCompra=${encodeURIComponent(item.id)}">
        <div><strong class="detalhe-item-nome">${escape(item.nome)}</strong>
          ${item.codigo_barras || item.codigo ? `<div class="detalhe-item-qty">${escape(item.codigo_barras || item.codigo)}</div>` : ""}</div>
        <i data-lucide="chevron-right" width="15" height="15" aria-hidden="true"></i>
      </a>`).join("");
    window.lucide?.createIcons();
  }

  async function abrirNovaCompra() {
    if (!podeRegistrar()) return;
    const atual = ++consultaProdutos;
    const empresa = api.empresa();
    const busca = $("compraProdutoBusca");
    produtos = [];
    busca.value = "";
    busca.disabled = true;
    $("compraProdutos").replaceChildren();
    $("compraProdutoStatus").textContent = "Carregando produtos…";
    modalNova.showModal();

    try {
      const registros = await api.todas(() => window.sb.from("produtos")
        .select("id, nome, codigo, codigo_barras")
        .eq("empresa_id", empresa)
        .eq("controla_estoque", true)
        .not("ativo", "is", false)
        .order("nome").order("id"));

      if (atual !== consultaProdutos || api.empresa() !== empresa || !modalNova.open || !podeRegistrar()) return;
      produtos = registros;
      busca.disabled = false;
      renderProdutos();
      busca.focus();
    } catch {
      if (atual === consultaProdutos) $("compraProdutoStatus").textContent = "Não foi possível carregar os produtos. Confira a conexão ou use Abrir Produtos.";
    }
  }

  [detalhe, modalNova].forEach(dialogo => {
    dialogo.querySelectorAll("[data-fechar]").forEach(botao => botao.addEventListener("click", () => dialogo.close()));
    dialogo.addEventListener("click", event => { if (event.target === dialogo) dialogo.close(); });
  });
  modalNova.addEventListener("close", () => { consultaProdutos++; produtos = []; });
  tabela.addEventListener("click", event => {
    const linha = event.target.closest("[data-compra-id]");
    const item = compras.find(compra => compra.id === linha?.dataset.compraId);
    if (item && api.pode()) abrirDetalhe(item);
  });

  botoesCusto.forEach(botao => {
    botao.addEventListener("click", () => {
      custo = botao.dataset.compraCusto;
      botoesCusto.forEach(outro => {
        outro.classList.toggle("active", outro === botao);
        outro.setAttribute("aria-pressed", String(outro === botao));
      });
      refiltrar();
    });
  });

  inicioNav.addEventListener("click", () => moverDia(-1));
  fimNav.addEventListener("click", () => moverDia(1));
  $("compraHoje").addEventListener("click", () => selecionarPeriodo(hoje()));
  $("compraPeriodo").addEventListener("click", () => alternarPeriodo(formPeriodo.hidden));
  formPeriodo.addEventListener("submit", event => {
    event.preventDefault();
    const { inicio, fim } = formPeriodo.elements;
    if (!inicio.value || !fim.value || inicio.value > fim.value || fim.value > hoje()) {
      $("compraPeriodoAviso").textContent = "Informe um período válido, até hoje.";
      return;
    }
    selecionarPeriodo(inicio.value, fim.value);
    alternarPeriodo(false);
  });
  $("compraBusca").addEventListener("input", refiltrar);
  filtroFornecedor.addEventListener("change", refiltrar);
  $("comprasMais").addEventListener("click", () => { limite += 50; renderTabela(comprasVisiveis()); });
  $("comprasRecarregar").addEventListener("click", carregarCompras);
  $("novaCompra").addEventListener("click", abrirNovaCompra);
  $("compraProdutoBusca").addEventListener("input", renderProdutos);

  atualizarNavegacao();
  document.addEventListener("crv:permissoes-prontas", () => {
    atualizarAcaoCadastro();
    carregarCompras();
  });
  document.addEventListener("crv:config-pronta", atualizarAcaoCadastro);
  document.addEventListener("crv:operador-alterado", () => {
    [detalhe, modalNova].forEach(dialogo => { if (dialogo.open) dialogo.close(); });
    filtroFornecedor.value = "";
    atualizarAcaoCadastro();
    carregarCompras();
  });
  setTimeout(() => {
    if (!api.empresa() && !consulta) renderEstado("Não foi possível carregar a empresa. Atualize a página para tentar novamente.", true);
  }, 6500);
})();
