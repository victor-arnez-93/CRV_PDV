window.crvPagamentosVenda = {
  parcelas(venda) {
    if (Array.isArray(venda?.pagamentos_balcao) && venda.pagamentos_balcao.length) {
      return venda.pagamentos_balcao;
    }
    return [{
      forma: String(venda?.forma_pagamento || venda?.formaPagamento || venda?.pagamento || "").trim().toLowerCase(),
      valor: Number(venda?.total || 0)
    }];
  }
};
