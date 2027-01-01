window.crvFornecedores = (() => {
  const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const dia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" });
  const dataLocal = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });
  const dinheiro = valor => valor == null ? "—" : moeda.format(valor);
  const empresa = () => window.APP_EMPRESA_ID;
  const operador = () => window.crvObterOperadorAtual().id;
  const pode = (acao = "visualizar") => Boolean(empresa()) && window.crvOperadorPodeModulo("produtos", acao);
  const escape = valor => String(valor ?? "").replace(/[&<>"']/g, c => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));

  function campoValor(valor) {
    const texto = String(valor ?? "").trim();
    if (!texto) return null;
    if (!/^(?:\d{1,10}|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(texto)) return NaN;
    const numero = Number(texto.replaceAll(".", "").replace(",", "."));
    return numero <= 9999999999.99 ? numero : NaN;
  }

  async function todas(consulta) {
    const registros = [];
    const tamanho = 500;
    for (let inicio = 0; ; inicio += tamanho) {
      const { data, error } = await consulta().range(inicio, inicio + tamanho - 1);
      if (error) throw error;
      registros.push(...data);
      if (data.length < tamanho) return registros;
    }
  }

  function listar(ativos = false) {
    return todas(() => {
      let consulta = window.sb.from("fornecedores").select("*").eq("empresa_id", empresa());
      if (ativos) consulta = consulta.eq("ativo", true);
      return consulta.order("nome").order("id");
    });
  }

  function consultaCompras({ fornecedor, inicio, fim, empresaId = empresa() } = {}) {
    let consulta = window.sb.from("compras_fornecedor").select(
      "id, criado_em, produto_id, produto_nome, fornecedor_id, quantidade, custo_unitario, fornecedor:fornecedores(nome)"
    ).eq("empresa_id", empresaId);
    if (fornecedor === "sem_fornecedor") consulta = consulta.is("fornecedor_id", null);
    else if (fornecedor) consulta = consulta.eq("fornecedor_id", fornecedor);
    if (inicio) consulta = consulta.gte("criado_em", inicio + "T00:00:00-03:00");
    if (fim) {
      const diaSeguinte = new Date(fim + "T00:00:00Z");
      diaSeguinte.setUTCDate(diaSeguinte.getUTCDate() + 1);
      consulta = consulta.lt("criado_em", diaSeguinte.toISOString().slice(0, 10) + "T00:00:00-03:00");
    }
    return consulta.order("criado_em", { ascending: false }).order("id", { ascending: false });
  }

  // A coluna que repetiria o título da janela fica de fora.
  function tabelaCompras(registros, { semFornecedor = false, semProduto = false } = {}) {
    const linhas = registros.map(item => {
      const produto = escape(item.produto_nome);
      const link = semFornecedor
        ? '<a href="produtos.html?historicoCompra=' + encodeURIComponent(item.produto_id) + '" title="Ver compras deste produto">' + produto + "</a>"
        : produto;
      return "<tr><td>" + dia.format(new Date(item.criado_em)) + "</td>" +
        (semFornecedor ? "" : "<td>" + escape(item.fornecedor?.nome || "Sem fornecedor") + "</td>") +
        (semProduto ? "" : "<td>" + link + "</td>") +
        '<td class="num">' + escape(item.quantidade) + '</td><td class="num">' + dinheiro(item.custo_unitario) + '</td><td class="num">' +
        dinheiro(item.custo_unitario == null ? null : item.quantidade * item.custo_unitario) + "</td></tr>";
    });
    return "<table><thead><tr><th>Data</th>" + (semFornecedor ? "" : "<th>Fornecedor</th>") + (semProduto ? "" : "<th>Produto</th>") +
      '<th class="num">Qtd.</th><th class="num">Custo un.</th><th class="num">Total</th></tr></thead><tbody>' +
      linhas.join("") + "</tbody></table>";
  }

  return { dinheiro, dia, dataLocal, campoValor, empresa, operador, pode, escape, todas, listar, consultaCompras, tabelaCompras };
})();
