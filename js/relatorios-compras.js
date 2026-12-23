window.crvRelatorioCompras = (() => {
  "use strict";

  const api = window.crvFornecedores;
  const titulo = "Compras e fornecedores";
  const colunas = ["Data", "Fornecedor", "Produto", "Quantidade", "Custo unitário", "Total"];

  function podeExportar() {
    return api.pode() && window.crvOperadorPodeModulo("relatorios");
  }

  function listarFornecedores() {
    return api.listar();
  }

  function montarLinhas(compras) {
    return compras.map(item => {
      const custo = item.custo_unitario == null ? null : Number(item.custo_unitario);
      const total = custo == null ? null : Math.round(custo * 100) * item.quantidade / 100;
      return [
        api.dia.format(new Date(item.criado_em)),
        item.fornecedor?.nome || "Sem fornecedor",
        item.produto_nome,
        item.quantidade,
        custo,
        total
      ];
    });
  }

  const colunasFornecedores = ["Fornecedor","Entradas","Total de compras"];
  const colunasCustos = ["Produto","Último custo","Data","Fornecedor do último custo","Custo médio","Variação (%)","Menor custo"];
  function consolidar(compras) {
    const fornecedores = new Map(), produtos = new Map();
    for (const item of compras) {
      const k = item.fornecedor_id || "";
      const f = fornecedores.get(k) || {nome:item.fornecedor?.nome || "Sem fornecedor", entradas:0, total:0, conhecidos:0};
      f.entradas++;
      if (item.custo_unitario != null) { f.total += Math.round(Number(item.custo_unitario)*100)*Number(item.quantidade); f.conhecidos++; }
      fornecedores.set(k,f);
      const grupo = produtos.get(item.produto_id) || {nome:item.produto_nome, custos:[]};
      if (item.custo_unitario != null) grupo.custos.push(item);
      produtos.set(item.produto_id,grupo);
    }
    const porFornecedor = [...fornecedores.values()].sort((a,b)=>b.total-a.total).map(f=>[f.nome,f.entradas,f.conhecidos ? f.total/100 : null]);
    const porProduto = [...produtos.values()].sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR")).map(p=>{
      const ultimo = p.custos[0], anterior = p.custos[1];
      const qtd = p.custos.reduce((s,c)=>s+Number(c.quantidade),0);
      const media = qtd ? p.custos.reduce((s,c)=>s+Math.round(Number(c.custo_unitario)*100)*Number(c.quantidade),0)/qtd/100 : null;
      const variacao = ultimo && anterior && Number(anterior.custo_unitario)>0 ? (Number(ultimo.custo_unitario)/Number(anterior.custo_unitario)-1)*100 : null;
      return [p.nome, ultimo ? Number(ultimo.custo_unitario) : null, ultimo ? api.dia.format(new Date(ultimo.criado_em)) : "—", ultimo ? ultimo.fornecedor?.nome || "Sem fornecedor" : "—", media, variacao, p.custos.length ? Math.min(...p.custos.map(c=>Number(c.custo_unitario))) : null];
    });
    return {porFornecedor, porProduto, fornecedores: new Set(compras.map(c=>c.fornecedor_id).filter(Boolean)).size, produtos: produtos.size};
  }

  function tabelaPDF(colunas, dados, moedas, numeros = [], percentuais = []) {
    return `<table><thead><tr>${colunas.map((c,i)=>`<th class="${moedas.includes(i)||numeros.includes(i)||percentuais.includes(i)?"right":""}">${escaparHTMLRelatorio(c)}</th>`).join("")}</tr></thead>
      <tbody>${dados.map(linha=>`<tr>${linha.map((v,i)=>`<td class="${moedas.includes(i)||numeros.includes(i)||percentuais.includes(i)?"right":""}">${moedas.includes(i)?api.dinheiro(v):percentuais.includes(i)?(v==null?"—":v.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%"):escaparHTMLRelatorio(v??"—")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }

  function montarPDF({ linhas, total, pendentes, janela, filtros, porFornecedor, porProduto, fornecedores, produtos }) {
    const cabecalho = colunas.map((nome, indice) =>
      `<th${indice >= 3 ? ' class="right"' : ""}>${nome}</th>`).join("");
    const linhasHTML = linhas.map(linha => `<tr>${linha.map((valor, indice) =>
      `<td${indice >= 3 ? ' class="right"' : ""}>${indice >= 4 ? api.dinheiro(valor) : escaparHTMLRelatorio(valor)}</td>`
    ).join("")}</tr>`).join("");

    abrirImpressaoRelatorio(titulo, `
      <h2>Resumo do período</h2>
      <div class="resumo">
        <div class="box"><small>Entradas de compra</small><strong>${linhas.length}</strong></div>
        <div class="box"><small>Total com custo informado</small><strong>${api.dinheiro(total)}</strong></div>
        <div class="box"><small>Produtos distintos</small><strong>${produtos}</strong></div>
        <div class="box"><small>Fornecedores</small><strong>${fornecedores}</strong></div>
      </div>
      ${pendentes ? `<p>Entradas sem custo informado: ${pendentes}.</p>` : ""}
      <p>Valores de aquisição, não pagamentos nem saídas de caixa.</p>
      <h2>Compras do período</h2>
      <table><thead><tr>${cabecalho}</tr></thead><tbody>${linhasHTML}</tbody></table>
      <h2>Compras por fornecedor</h2>
      ${tabelaPDF(colunasFornecedores, porFornecedor, [2],[1])}
      <h2>Custos por produto no período</h2>
      ${tabelaPDF(colunasCustos, porProduto, [1,4,6],[],[5])}
    `, titulo, { janela, filtros });
  }

  function gravarExcel({ linhas, total, pendentes, filtros, porFornecedor, porProduto, fornecedores, produtos }) {
    const wb = XLSX.utils.book_new();
    const resumo = XLSX.utils.aoa_to_sheet([
      ["COMPRAS E FORNECEDORES - CRV PDV"],
      [`Empresa: ${nomeFantasiaRelatorio}`],
      [`Filtros: ${filtros}`],
      [],
      ["Indicador", "Valor"],
      ["Entradas de compra", linhas.length],
      ["Total com custo informado", total],
      ["Entradas sem custo informado", pendentes],
      ["Produtos distintos", produtos],
      ["Fornecedores", fornecedores],
      ["Valores de aquisição; não saídas de caixa"]
    ]);
    resumo["!cols"] = [{ wch: 54 }, { wch: 22 }];
    resumo["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
    aplicarEstilosBasicosExcel(resumo, { headerRow: 5 });
    if (resumo.B7) resumo.B7.z = '"R$" #,##0.00';
    XLSX.utils.book_append_sheet(wb, resumo, "Resumo");

    const compras = XLSX.utils.aoa_to_sheet([colunas, ...linhas]);
    compras["!cols"] = [13, 32, 36, 13, 18, 18].map(wch => ({ wch }));
    compras["!autofilter"] = { ref: `A1:F${linhas.length + 1}` };
    aplicarEstilosBasicosExcel(compras, { headerRow: 1, moedaColunasPorIndice: [4, 5] });
    XLSX.utils.book_append_sheet(wb, compras, "Compras e fornecedores");
    function planilha(nome, col, dados, larguras, moedas) {
      const ws = XLSX.utils.aoa_to_sheet([col,...dados]);
      ws["!cols"] = larguras.map(wch=>({wch}));
      aplicarEstilosBasicosExcel(ws,{headerRow:1,moedaColunasPorIndice:moedas});
      ws["!autofilter"] = {ref: ws["!ref"]};
      XLSX.utils.book_append_sheet(wb,ws,nome);
      return ws;
    }
    planilha("Por fornecedor",colunasFornecedores,porFornecedor,[36,15,22],[2]);
    const custos = planilha("Custos por produto",colunasCustos,porProduto,[36,16,14,36,16,16,16],[1,4,6]);
    for (let i=2;i<=porProduto.length+1;i++) { const cell = custos["F"+i]; if(cell && cell.t==="n") cell.z='0.0"%"'; }
    XLSX.writeFile(wb, `relatorio_compras_fornecedores_${nomeFantasiaRelatorio}_${dataLocalParaISO(new Date())}.xlsx`);
  }

  async function exportar(formato, fornecedor) {
    if (!podeExportar()) return mostrarModalAviso("Seu perfil precisa de acesso a Produtos e Relatórios para exportar compras.");
    if (navigator.onLine === false || !window.sb) return mostrarModalAviso("Conecte-se à internet para consultar as compras.");
    if (formato === "excel" && typeof XLSX === "undefined") return mostrarModalAviso("Biblioteca de Excel não carregada.");

    const empresa = api.empresa();
    const { inicio, fim } = getIntervaloPeriodo();
    if (!Number.isFinite(inicio.getTime()) || !Number.isFinite(fim.getTime()) || inicio > fim) {
      return mostrarModalAviso("Confira o período selecionado para gerar o relatório.");
    }
    const filtros = `${getPeriodoLabel()} (${getPeriodoDetalhado()}) • Fornecedor: ${fornecedor.nome}`;

    // A janela precisa abrir no clique para preservar a autorização do navegador durante a consulta.
    const janela = formato === "pdf" ? window.open("", "_blank") : null;
    if (formato === "pdf" && !janela) return mostrarModalAviso("O navegador bloqueou a janela de impressão.");
    if (janela) {
      janela.document.title = titulo;
      janela.document.body.textContent = "Carregando compras do período…";
    }

    try {
      const compras = await api.todas(() => api.consultaCompras({
        empresaId: empresa,
        fornecedor: fornecedor.id,
        inicio: dataLocalParaISO(inicio),
        fim: dataLocalParaISO(fim)
      }));

      if (janela?.closed) return;
      if (api.empresa() !== empresa || !podeExportar()) {
        janela?.close();
        return mostrarModalAviso("O acesso mudou durante a consulta. Abra o relatório novamente.");
      }
      if (!compras.length) {
        janela?.close();
        return mostrarModalAviso("Nenhuma compra encontrada para o período e o fornecedor selecionados.");
      }

      const linhas = montarLinhas(compras);
      const pendentes = linhas.filter(linha => linha[5] == null).length;
      const total = pendentes === linhas.length ? null : linhas.reduce((soma, linha) => soma + Math.round((linha[5] ?? 0) * 100), 0) / 100;
      const dados = { linhas, total, pendentes, janela, filtros, ...consolidar(compras) };
      if (formato === "pdf") montarPDF(dados);
      else gravarExcel(dados);
    } catch {
      janela?.close();
      mostrarModalAviso("Não foi possível gerar o relatório de compras. Confira a conexão e tente novamente.");
    }
  }

  return { podeExportar, listarFornecedores, exportar };
})();
