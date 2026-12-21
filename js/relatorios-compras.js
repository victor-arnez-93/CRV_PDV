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

  function montarPDF({ linhas, total, pendentes, janela, filtros }) {
    const cabecalho = colunas.map((nome, indice) =>
      `<th${indice >= 3 ? ' class="right"' : ""}>${nome}</th>`).join("");
    const linhasHTML = linhas.map(linha => `<tr>${linha.map((valor, indice) =>
      `<td${indice >= 3 ? ' class="right"' : ""}>${indice >= 4 ? api.dinheiro(valor) : escaparHTMLRelatorio(valor)}</td>`
    ).join("")}</tr>`).join("");

    abrirImpressaoRelatorio(titulo, `
      <h2>Resumo do período</h2>
      <div class="resumo">
        <div class="box"><small>Entradas de compra</small><strong>${linhas.length}</strong></div>
        <div class="box"><small>Total com custo informado</small><strong>${fmt(total)}</strong></div>
      </div>
      ${pendentes ? `<p>Entradas sem custo informado: ${pendentes}.</p>` : ""}
      <h2>Compras do período</h2>
      <table><thead><tr>${cabecalho}</tr></thead><tbody>${linhasHTML}</tbody></table>
    `, titulo, { janela, filtros });
  }

  function gravarExcel({ linhas, total, pendentes, filtros }) {
    const wb = XLSX.utils.book_new();
    const resumo = XLSX.utils.aoa_to_sheet([
      ["COMPRAS E FORNECEDORES - CRV PDV"],
      [`Empresa: ${nomeFantasiaRelatorio}`],
      [`Filtros: ${filtros}`],
      [],
      ["Indicador", "Valor"],
      ["Entradas de compra", linhas.length],
      ["Total com custo informado", total],
      ["Entradas sem custo informado", pendentes]
    ]);
    resumo["!cols"] = [{ wch: 54 }, { wch: 22 }];
    resumo["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
    aplicarEstilosBasicosExcel(resumo, { headerRow: 5 });
    resumo.B7.z = '"R$" #,##0.00';
    XLSX.utils.book_append_sheet(wb, resumo, "Resumo");

    const compras = XLSX.utils.aoa_to_sheet([colunas, ...linhas]);
    compras["!cols"] = [13, 32, 36, 13, 18, 18].map(wch => ({ wch }));
    compras["!autofilter"] = { ref: `A1:F${linhas.length + 1}` };
    aplicarEstilosBasicosExcel(compras, { headerRow: 1, moedaColunasPorIndice: [4, 5] });
    XLSX.utils.book_append_sheet(wb, compras, "Compras e fornecedores");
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
      const total = linhas.reduce((soma, linha) => soma + Math.round((linha[5] ?? 0) * 100), 0) / 100;
      const dados = { linhas, total, pendentes, janela, filtros };
      if (formato === "pdf") montarPDF(dados);
      else gravarExcel(dados);
    } catch {
      janela?.close();
      mostrarModalAviso("Não foi possível gerar o relatório de compras. Confira a conexão e tente novamente.");
    }
  }

  return { podeExportar, listarFornecedores, exportar };
})();
