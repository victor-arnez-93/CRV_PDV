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
  const filtroProduto = $("compraFiltroProduto");
  const filtroCategoria = $("compraFiltroCategoria");
  const botoesCusto = document.querySelectorAll("[data-compra-custo]");
  const hoje = () => api.dataLocal.format(new Date());
  const normalizar = texto => String(texto ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
  const dataCurta = data => data.split("-").reverse().join("/");
  const moedaCentavos = centavos => dinheiro(centavos == null ? null : centavos / 100);
  const nomeFornecedor = item => item.fornecedor?.nome || "Sem fornecedor";
  const totalCentavos = item => item.custo_unitario == null ? null : Math.round(item.custo_unitario * 100) * item.quantidade;

  // O cartão do Dashboard abre esta tela no mesmo período.
  function periodoDoEndereco() {
    const dados = new URLSearchParams(location.search);
    const inicio = dados.get("inicio"), fim = dados.get("fim");
    const valida = data => /^\d{4}-\d{2}-\d{2}$/.test(data || "") && !Number.isNaN(Date.parse(data));
    return valida(inicio) && valida(fim) && inicio <= fim && fim <= hoje() ? { inicio, fim } : null;
  }

  let periodo = periodoDoEndereco() || { inicio: hoje(), fim: hoje() };
  let graficoTempo = null;
  let compras = [];
  let catalogo = new Map();
  let custo = "todas";
  let limite = 50;
  let consulta = 0;

  let carregadas = false;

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
    $("compraMes").classList.toggle("active", periodo.inicio === hoje().slice(0,7)+"-01" && periodo.fim === hoje());
    $("compraTrimestre").classList.toggle("active", periodo.inicio === diasAtras(89) && periodo.fim === hoje());
    for (const id of ["compraHoje","compraMes","compraTrimestre"]) $(id).setAttribute("aria-pressed",String($(id).classList.contains("active")));
    const porPeriodo = !diaUnico && !["compraMes","compraTrimestre"].some(id => $(id).classList.contains("active"));
    $("compraPeriodo").classList.toggle("active", porPeriodo);
    $("compraPeriodo").title = rotuloPeriodo();
    $("compraDataSelecionada").textContent = `${diaUnico ? "Data selecionada" : "Período selecionado"}: ${rotuloPeriodo()}`;
    formPeriodo.elements.inicio.max = formPeriodo.elements.fim.max = hoje();
    formPeriodo.elements.inicio.value = periodo.inicio;
    formPeriodo.elements.fim.value = periodo.fim;
  }

  function diasAtras(dias) {
    const d = new Date(hoje()+"T12:00:00Z"); d.setUTCDate(d.getUTCDate()-dias);
    return d.toISOString().slice(0,10);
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
    $("comprasNota").textContent = "Compras atualizam o estoque. O caixa só muda quando a compra é paga com dinheiro do caixa.";
    $("comprasAnalises").hidden = true;
    graficoTempo?.destroy(); graficoTempo = null;
    for (const id of ["comprasGraficoTempo","comprasGraficoFornecedor"]) $(id).textContent = texto;
    $("comprasCustosBody").innerHTML = `<tr><td colspan="7" class="table-empty">${escape(texto)}</td></tr>`;
    ["comprasTotal", "comprasQuantidade", "comprasProdutos", "comprasFornecedores"]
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
    catalogo = new Map();
    $("novaCompra").hidden = !(api.pode("editar") && window.crvOperadorPodeEspecial?.("movimentar_estoque") && window.crvFeatureAtiva?.("estoque_operacional"));
    if (!api.pode()) {
      renderEstado("Seu perfil precisa de acesso a Produtos para consultar compras.");
      return;
    }

    const empresaId = api.empresa();
    const filtros = { ...periodo, empresaId };
    renderEstado("Carregando compras…");
    try {
      const [registros, metadados, trilha] = await Promise.all([
        api.todas(() => api.consultaCompras(filtros)),
        api.todas(() => window.sb.from("produtos").select("id, nome, categoria, preco")
          .eq("empresa_id", empresaId).order("nome").order("id")).catch(() => null), window.crvTrilha?.carregar(empresaId)
      ]);
      if (atual !== consulta || api.empresa() !== empresaId || !api.pode()) return;
      compras = registros;
      catalogo = new Map((metadados || []).map(p => [p.id,{...p,trilha:trilha?.(p.categoria)}]));
      filtroCategoria.disabled = !metadados;
      preencherFiltrosCatalogo();
      carregadas = true;
      preencherFornecedores();
      refiltrar();
    } catch {
      if (atual === consulta) renderEstado("Não foi possível carregar as compras. Confira a conexão.", true);
    }
  }

  function categoria(item) {
    const p=catalogo.get(item.produto_id);
    if(p?.trilha)return p.trilha;
    const valor=p?.categoria;
    return valor ? window.crvCategoriasCatalogo?.rotulos?.[valor] || valor : "Sem categoria";
  }
  function preencherFiltrosCatalogo() {
    const anterior = filtroProduto.value, catAnterior = filtroCategoria.value;
    filtroProduto.length = filtroCategoria.length = 1;
    const nomes = new Map(compras.map(item => [item.produto_id, catalogo.get(item.produto_id)?.nome || item.produto_nome]));
    [...nomes].sort((a,b)=>a[1].localeCompare(b[1],"pt-BR")).forEach(([id,nome])=>filtroProduto.add(new Option(nome,id)));
    [...new Set(compras.flatMap(i=>[categoria(i),categoria(i).split(" › ")[0]]))].sort((a,b)=>a.localeCompare(b,"pt-BR")).forEach(cat=>filtroCategoria.add(new Option(cat,cat)));
    filtroProduto.value = nomes.has(anterior) ? anterior : "";
    filtroCategoria.value = !filtroCategoria.disabled && [...filtroCategoria.options].some(o=>o.value===catAnterior) ? catAnterior : "";
  }

  function comprasVisiveis() {
    const busca = normalizar($("compraBusca").value);
    const selecionado = filtroFornecedor.value;
    return compras.filter(item => {
      const fornecedor = item.fornecedor_id || "sem_fornecedor";
      const comCusto = item.custo_unitario != null;
      return (!selecionado || selecionado === fornecedor) &&
        (!filtroProduto.value || item.produto_id === filtroProduto.value) &&
        (!filtroCategoria.value || categoria(item) === filtroCategoria.value || categoria(item).startsWith(filtroCategoria.value+" › ")) &&
        (custo === "todas" || comCusto === (custo === "com_custo")) &&
        (!busca || [item.produto_nome, nomeFornecedor(item), categoria(item), dinheiro(item.custo_unitario), moedaCentavos(totalCentavos(item))]
          .some(valor => normalizar(valor).includes(busca)));
    });
  }

  function renderResumo(itens) {
    const apuradas = itens.filter(item => item.custo_unitario != null);
    const total = apuradas.reduce((soma, item) => soma + totalCentavos(item), 0);
    const fornecedores = new Set(itens.map(item => item.fornecedor_id).filter(Boolean));
    $("subtitleCompras").textContent = `${itens.length} ${itens.length === 1 ? "entrada registrada" : "entradas registradas"} · ${rotuloPeriodo()}`;
    $("comprasTotal").textContent = moedaCentavos(itens.length && !apuradas.length ? null : total);
    $("comprasQuantidade").textContent = itens.length;
    $("comprasProdutos").textContent = new Set(itens.map(item=>item.produto_id)).size;
    $("comprasNota").textContent = "Compras atualizam o estoque. O caixa só muda quando a compra é paga com dinheiro do caixa." +
      (filtroCategoria.disabled ? " Filtro por categoria temporariamente indisponível." : "") +
      (itens.length > apuradas.length ? ` ${itens.length-apuradas.length} entrada(s) sem custo foram excluídas dos totais e gráficos.` : "");
    $("comprasFornecedores").textContent = fornecedores.size;
    const semFornecedor = itens.filter(item => !item.fornecedor_id).length;
    if (semFornecedor) $("comprasNota").textContent += ` ${semFornecedor} entrada(s) sem fornecedor.`;
  }

  function renderBarras(id, valores) {
    const max = Math.max(1, ...valores.map(v=>v.total));
    $(id).innerHTML = valores.length ? valores.map(v => `<div class="compras-barra-item">
      <div><span>${escape(v.nome)}</span><strong>${moedaCentavos(v.total)}</strong></div>
      <div class="compras-barra-trilho"><span style="width:${Math.max(0,v.total/max*100)}%"></span></div></div>`).join("") :
      '<p class="compras-vazio">Nenhum custo registrado nos filtros.</p>';
  }
  function renderGraficoTempo(valores) {
    graficoTempo?.destroy(); graficoTempo = null;
    if (!valores.length || !window.Chart) return renderBarras("comprasGraficoTempo", valores);
    const alvo = $("comprasGraficoTempo");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role","img");
    canvas.setAttribute("aria-label","Compras por data: "+valores.map(v=>v.nome+" "+moedaCentavos(v.total)).join("; "));
    alvo.replaceChildren(canvas);
    const css = getComputedStyle(document.documentElement);
    const cor = css.getPropertyValue("--crv-orange").trim() || "#d0ab47";
    const texto = css.getPropertyValue("--text-muted").trim() || "#999";
    const borda = css.getPropertyValue("--border").trim() || "#555";
    try {
      graficoTempo = new window.Chart(canvas, {
        type: "bar",
        data: {labels: valores.map(v=>v.nome), datasets:[{label:"Compras",data:valores.map(v=>v.total/100),backgroundColor:cor,borderRadius:4,maxBarThickness:36}]},
        options: {responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>dinheiro(ctx.raw)}}},scales:{x:{ticks:{color:texto,maxTicksLimit:8},grid:{display:false}},y:{beginAtZero:true,ticks:{color:texto,callback:v=>dinheiro(v)},grid:{color:borda}}}}
      });
    } catch { renderBarras("comprasGraficoTempo", valores); }
  }

  function renderAnalises(itens) {
    $("comprasAnalises").hidden = !itens.length;
    if (!itens.length) { graficoTempo?.destroy(); graficoTempo = null; return; }
    const tempo = new Map(), fornecedores = new Map(), grupos = new Map();
    const porMes = (new Date(periodo.fim)-new Date(periodo.inicio))/86400000 > 31;
    for (const item of itens) {
      const grupo = grupos.get(item.produto_id) || [];
      grupo.push(item); grupos.set(item.produto_id,grupo);
      const total = totalCentavos(item);
      if (total == null) continue;
      const dia = api.dataLocal.format(new Date(item.criado_em));
      const chave = porMes ? dia.slice(0,7) : dia;
      tempo.set(chave,(tempo.get(chave)||0)+total);
      const f = item.fornecedor_id || "sem_fornecedor";
      const atual = fornecedores.get(f) || {nome:nomeFornecedor(item),total:0,qtd:0};
      atual.total += total; atual.qtd += Number(item.quantidade); fornecedores.set(f,atual);
    }
    renderGraficoTempo([...tempo].sort((a,b)=>a[0].localeCompare(b[0])).map(([dia,total])=>({nome:dia.split("-").reverse().join("/"),total})));
    const porProduto = Boolean(filtroProduto.value);
    $("comprasFornecedorTitulo").textContent = porProduto ? "Custo médio por fornecedor" : "Compras por fornecedor";
    $("comprasFornecedorSub").textContent = porProduto ? "Custo unitário médio ponderado do produto selecionado" : "Maiores valores no período";
    const valoresFornecedor = [...fornecedores.values()].map(f=>({...f,total:porProduto && f.qtd ? f.total/f.qtd : f.total}));
    renderBarras("comprasGraficoFornecedor",valoresFornecedor.sort((a,b)=>porProduto ? a.total-b.total : b.total-a.total).slice(0,8));
    const linhas = [...grupos].sort((a,b)=>a[1][0].produto_nome.localeCompare(b[1][0].produto_nome,"pt-BR")).map(([id,rows])=>{
      const conhecidos = rows.filter(r=>r.custo_unitario!=null);
      const ultimo = conhecidos[0], anterior = conhecidos[1];
      const qtd = conhecidos.reduce((a,r)=>a+Number(r.quantidade),0);
      const media = qtd ? conhecidos.reduce((a,r)=>a+totalCentavos(r),0)/qtd : null;
      const menor = conhecidos.reduce((a,r)=>!a || Number(r.custo_unitario)<Number(a.custo_unitario)?r:a,null);
      const delta = anterior && Number(anterior.custo_unitario)>0 ? (Number(ultimo.custo_unitario)/Number(anterior.custo_unitario)-1)*100 : null;
      const preco = Number(catalogo.get(id)?.preco);
      const margem = ultimo && preco > 0 ? (1-Number(ultimo.custo_unitario)/preco)*100 : null;
      return `<tr><td><strong>${escape(catalogo.get(id)?.nome || rows[0].produto_nome)}</strong></td>
      <td>${dinheiro(ultimo?.custo_unitario)}</td><td>${ultimo ? escape(api.dia.format(new Date(ultimo.criado_em))+" · "+nomeFornecedor(ultimo)) : "—"}</td>
      <td>${moedaCentavos(media)}</td><td><span class="${delta>0?"compra-aumento":delta<0?"compra-reducao":""}">${delta==null?"—":(delta>0?"+":"")+delta.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%"}</span></td>
      <td>${menor ? dinheiro(menor.custo_unitario)+" · "+escape(nomeFornecedor(menor)) : "—"}</td><td><span class="${margem<0?"compra-aumento":""}">${margem==null?"—":margem.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%"}</span></td></tr>`;
    });
    $("comprasCustosBody").innerHTML = linhas.join("") || '<tr><td colspan="7" class="table-empty">Nenhuma compra encontrada.</td></tr>';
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

  // Com um filtro escondido ligado, o botão avisa quantos são.
  function atualizarBotaoFiltros() {
    const ligados = [filtroFornecedor.value, filtroProduto.value, filtroCategoria.value, custo !== "todas"].filter(Boolean).length;
    const botao = $("comprasFiltros");
    botao.classList.toggle("active", ligados > 0);
    botao.querySelector("span").textContent = ligados ? `Filtros (${ligados})` : "Filtros";
  }

  function refiltrar() {
    atualizarBotaoFiltros();
    if (!carregadas) return;
    limite = 50;
    const itens = comprasVisiveis();
    renderResumo(itens);
    renderAnalises(itens);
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
    detalhe.dataset.compra = item.id;
    $("compraHistoricoProduto").href = "produtos.html?historicoCompra=" + encodeURIComponent(item.produto_id);
    detalhe.showModal();
    mostrarPagamentoCaixa(item.id);
  }

  // Só aparece quando a compra lançou a sangria. Sem resposta, o detalhe segue igual.
  async function mostrarPagamentoCaixa(id) {
    try {
      const { data, error } = await window.sb.from("compras_fornecedor")
        .select("id, sangria:caixa_movimentacoes(status)").eq("empresa_id", api.empresa()).eq("id", id).maybeSingle();
      if (error || !data?.sangria || !detalhe.open || detalhe.dataset.compra !== id) return;
      const linha = document.createElement("div");
      linha.className = "detalhe-row";
      linha.innerHTML = `<span>Pagamento</span><span>Dinheiro do caixa${data.sangria.status === "cancelada" ? " (sangria cancelada)" : ""}</span>`;
      $("modalDetalheBody").querySelector(".divider").before(linha);
    } catch { /* Informação extra: não impede a consulta. */ }
  }

  detalhe.querySelectorAll("[data-fechar]").forEach(botao => botao.addEventListener("click", () => detalhe.close()));
  detalhe.addEventListener("click", event => { if(event.target === detalhe) detalhe.close(); });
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
  $("comprasFiltros").addEventListener("click", () => {
    const caixa = $("comprasMaisFiltros");
    caixa.hidden = !caixa.hidden;
    $("comprasFiltros").setAttribute("aria-expanded", String(!caixa.hidden));
  });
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
  $("comprasAtualizar").addEventListener("click", carregarCompras);
  $("compraMes").addEventListener("click",()=>selecionarPeriodo(hoje().slice(0,7)+"-01",hoje()));
  $("compraTrimestre").addEventListener("click",()=>selecionarPeriodo(diasAtras(89),hoje()));
  filtroProduto.addEventListener("change",refiltrar);
  filtroCategoria.addEventListener("change",refiltrar);

  new MutationObserver(() => { if (carregadas) renderAnalises(comprasVisiveis()); }).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  document.addEventListener("crv:config-pronta",()=>{ $("novaCompra").hidden = !(api.pode("editar") && window.crvOperadorPodeEspecial?.("movimentar_estoque") && window.crvFeatureAtiva?.("estoque_operacional")); });
  atualizarNavegacao();
  document.addEventListener("crv:permissoes-prontas", () => {
    carregarCompras();
  });
  document.addEventListener("crv:operador-alterado", () => {
    if(detalhe.open) detalhe.close();
    filtroFornecedor.value = filtroProduto.value = filtroCategoria.value = "";
    carregarCompras();
  });
  setTimeout(() => {
    if (!api.empresa() && !consulta) renderEstado("Não foi possível carregar a empresa. Atualize a página para tentar novamente.", true);
  }, 6500);
})();
