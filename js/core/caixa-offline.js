// ======================================================
// CRV PDV - CAIXA SEM INTERNET
// Carregado depois de caixa.js e comandas-caixa.js. Cada função daqui assume
// só quando não há internet; com internet, vale a função original.
//
// Tudo o que é feito sem internet:
//   1. muda a tela e a cópia local na hora;
//   2. vira uma operação com identificador único na fila (js/core/sync.js);
//   3. é enviado na ordem quando a conexão volta. Repetir o envio não duplica.
//
// Exige o SQL offline_caixa.sql. Sem ele, valem os avisos antigos.
// ======================================================
window.crvCaixaOffline = (() => {
  const completo = () => window.crvSync?.completo?.() === true;
  const agora = () => new Date().toISOString();
  const cent = valor => Math.round(Number(valor || 0) * 100) / 100;
  const igual = (a, b) => String(a ?? "") === String(b ?? "");
  const chaveItens = id => `caixa_comanda_itens_${id}`;
  const chaveParciais = id => `caixa_comanda_parciais_${id}`;

  const semInternet = () => completo() && !sistemaOnline() && Boolean(obterEscopoOfflineCaixa());
  const operavel = () => sistemaOnline() || semInternet();

  const enfileirar = (tipo, payload, operacaoId = null) => salvarOperacaoCaixaOffline({
    tipo,
    operacaoId,
    payload: { ocorrido_em: agora(), ...payload }
  });

  // Envia o que está na fila e diz se esta operação chegou ao servidor.
  // Devolve o resultado, ou null se ela ficou guardada para depois.
  async function enviarAgora(operacaoId) {
    if (!sistemaOnline() && !(navigator.onLine && window.APP_STATUS?.supabase_ok)) return null;
    let relogio;
    await Promise.race([
      window.crvSync.sincronizarPendencias({ silencioso: true })
        // Se outro envio já estava em curso, este item pode ter ficado para a próxima volta.
        .then(async () => {
          const item = await lerOperacao(operacaoId);
          if (item?.status === "pendente" && window.APP_STATUS?.supabase_ok) {
            await window.crvSync.sincronizarPendencias({ silencioso: true });
          }
        }),
      new Promise(resolve => { relogio = setTimeout(resolve, 9000); })
    ]);
    clearTimeout(relogio);

    const item = await lerOperacao(operacaoId);
    if (item?.status === "sincronizada") return item.resultado || {};
    if (item?.status === "erro") {
      // O servidor respondeu e desfez tudo: não houve venda. O carrinho continua na tela.
      await window.crvOfflineDB.atualizarOperacaoOffline(operacaoId, { status: "descartada" });
      throw new Error(item.ultimo_erro || "O servidor recusou a operação.");
    }
    // Sem resposta a tempo: quando chegar, a tela é atualizada com o servidor.
    window.crvSync.marcarQueda();
    return null;
  }

  async function lerOperacao(id) {
    const todas = await window.crvOfflineDB.obterOperacoesOffline(obterEscopoOfflineCaixa() || {});
    return todas.find(item => item.operacao_id === id) || null;
  }

  function avisar(titulo, mensagem) {
    crvToast({ titulo, mensagem, tipo: "warn", tempo: 5000 });
  }

  // ---------------------------------------------------------
  // CÓPIA LOCAL
  // ---------------------------------------------------------
  const salvarComandas = () => salvarCacheCaixa("caixa_comandas", comandasCaixa);

  async function salvarJogos() {
    await salvarCacheCaixa("caixa_jogos", jogosCaixa);
    await salvarCacheCaixa("caixa_jogadores_agenda", Object.values(jogadoresCaixaPorAgenda).flat());
    await salvarCacheCaixa("caixa_mensalidades_agenda", mensalidadesCaixa);
    await salvarCacheCaixa("caixa_cobrancas_extras_agenda", cobrancasExtrasCaixa);
    await salvarCacheCaixa("caixa_vinculos_comanda_jogador", vinculosComandaJogadorCaixa);
  }

  async function guardarVenda(venda) {
    vendas.unshift(venda);
    await salvarCacheCaixa("caixa_vendas", vendas);
  }

  async function baixarEstoqueLocal(itens) {
    for (const item of itens) {
      const produto = item.produto_manual ? null : obterItemCatalogoCaixa(item.id);
      if (!produto || !itemControlaEstoqueCaixa(produto)) continue;
      produto.estoque = Math.max(0, Number(produto.estoque || 0) - Number(item.quantidade || 0));
    }
    await salvarCacheCaixa("caixa_produtos", produtos);
    await salvarCacheCaixa("caixa_catalogo_itens", catalogoItensCaixa);
    atualizarProdutosRapidosCaixa();
  }

  function itemDoBanco(item) {
    const produto = item.produto_id ? obterItemCatalogoCaixa(item.produto_id) : null;
    return {
      id: item.produto_id || item.id,
      comanda_item_id: item.id,
      nome: item.nome,
      preco: Number(item.preco || 0),
      preco_custo: Number(item.preco_custo || 0),
      quantidade: Number(item.quantidade || 0),
      produto_manual: !item.produto_id,
      tipo_item: produto ? tipoItemProdutoCaixa(produto) : "produto",
      controla_estoque: produto ? itemControlaEstoqueCaixa(produto) : false,
      origem: item.origem || "pdv",
      origem_id: item.origem_id || null,
      agenda_jogador_id: item.agenda_jogador_id || null
    };
  }

  // Com internet, guarda antes tudo o que o Caixa vai precisar se ela cair.
  let preparando = false;
  async function preparar() {
    if (preparando || !completo() || !sistemaOnline() || !caixaPermiteComandas()) return;
    preparando = true;
    try {
      const empresa = obterEmpresaId();
      const lista = await buscarPaginasCaixa(() => sb.from("comandas").select("*")
        .eq("empresa_id", empresa).in("status", ["livre", "aberta", "fechada"])
        .order("codigo", { ascending: true }).order("id", { ascending: true }));
      const abertas = lista.filter(item => item.status === "aberta");
      const ids = abertas.map(item => item.id);
      const [itens, parciais] = await Promise.all([
        buscarPorJogosCaixa(ids, lote => sb.from("comanda_itens").select("*")
          .eq("empresa_id", empresa).in("comanda_id", lote)
          .order("created_at", { ascending: true }).order("id", { ascending: true })),
        buscarPorJogosCaixa(ids, lote => sb.from("vendas").select("*")
          .eq("empresa_id", empresa).in("comanda_id", lote).eq("comanda_evento", "parcial")
          .order("data", { ascending: true }).order("id", { ascending: true }))
      ]);
      // A conexão pode ter caído ou uma operação local pode ter começado no meio.
      if (!sistemaOnline()) return;

      for (const comanda of abertas) {
        const pagos = parciais.filter(venda => (
          venda.comanda_id === comanda.id && venda.comanda_atendimento_id === comanda.crv_atendimento_id
        ));
        comanda._crvParcial = pagos.some(venda => venda.status_operacional !== "cancelada");
        await salvarCacheCaixa(chaveItens(comanda.id), itens
          .filter(item => item.comanda_id === comanda.id).map(itemDoBanco));
        await salvarCacheCaixa(chaveParciais(comanda.id), pagos);
      }
      await salvarCacheCaixa("caixa_comandas", lista);
    } catch (err) {
      console.warn("[CAIXA][PREPARAR OFFLINE]", err);
    } finally {
      preparando = false;
    }
  }

  // ---------------------------------------------------------
  // COMANDAS
  // ---------------------------------------------------------
  async function lerItens(id) {
    if (comandaAtiva && igual(comandaAtiva.id, id) && modoPDV === "comanda") return carrinho;
    return await obterCacheCaixa(chaveItens(id)) || [];
  }

  async function atualizarComanda(id, dados) {
    const indice = comandasCaixa.findIndex(item => igual(item.id, id));
    if (indice >= 0) comandasCaixa[indice] = { ...comandasCaixa[indice], ...dados };
    else comandasCaixa.push({ id, ...dados });
    if (comandaAtiva && igual(comandaAtiva.id, id)) comandaAtiva = { ...comandaAtiva, ...dados };
    await salvarComandas();
    return comandasCaixa.find(item => igual(item.id, id));
  }

  async function gravarItens(id, itens) {
    await salvarCacheCaixa(chaveItens(id), itens);
    await atualizarComanda(id, {
      total: cent(itens.reduce((soma, item) => soma + item.preco * item.quantidade, 0))
    });
  }

  function redesenharComanda() {
    renderCarrinho();
    atualizarInterfaceModoPDV();
    renderComandasAbertasNoCaixa();
    contarModos();
  }

  function contarModos() {
    qtdComandasAbertasCaixa = caixaPermiteComandas()
      ? comandasCaixa.filter(item => item.status === "aberta").length : 0;
    qtdJogosAbertosCaixa = caixaPermiteJogos()
      ? jogosCaixa.filter(jogo => !jogoQuitadoCaixa(jogo) &&
        ["andamento", "cobranca"].includes(calcularStatusJogoCaixa(jogo))).length : 0;
    aplicarBadgeModoCaixa("btnModoComanda", qtdComandasAbertasCaixa);
    aplicarBadgeModoCaixa("btnModoJogos", qtdJogosAbertosCaixa);
  }

  async function abrirComanda(comanda, nome) {
    const atendimento = gerarUUIDCaixa();
    const abertura = agora();
    await enfileirar("comanda_abrir", {
      comanda_id: comanda.id, codigo: comanda.codigo, atendimento_id: atendimento, nome: nome || null
    });
    await salvarCacheCaixa(chaveItens(comanda.id), []);
    await salvarCacheCaixa(chaveParciais(comanda.id), []);
    return atualizarComanda(comanda.id, {
      codigo: comanda.codigo, status: "aberta", nome_cliente: nome || null, data_abertura: abertura,
      total: 0, observacoes: null, crv_atendimento_id: atendimento, crv_desconto: 0, crv_revisao: 0,
      _crvParcial: false
    });
  }

  async function selecionarComanda(comanda) {
    if (!comanda?.id) return;
    if (!jogadorComandaPendenteCaixa && carrinho.length && !comandaAtiva) {
      await alertaCaixa("Carrinho em andamento", "Finalize ou limpe o carrinho atual antes de selecionar uma comanda.");
      return;
    }

    let atual = comandasCaixa.find(item => igual(item.id, comanda.id)) || comanda;
    if (atual.status === "livre") {
      let nome = "";
      if (!jogadorComandaPendenteCaixa) {
        nome = await abrirModalIdentificacaoComandaCaixa(atual);
        if (nome === null) return;
      }
      atual = await abrirComanda(atual, nome);
    }
    if (atual.status !== "aberta") {
      await alertaCaixa("Comanda fechada", "Escolha uma comanda livre ou aberta.");
      return;
    }

    if (jogadorComandaPendenteCaixa) {
      await finalizarEnvioJogadorParaComandaCaixa(atual);
      return;
    }

    comandaAtiva = { ...atual };
    comandaOculta = false;
    modoPDV = "comanda";
    carrinho = await obterCacheCaixa(chaveItens(atual.id)) || [];
    fecharModalSelecionarComanda();
    redesenharComanda();
  }

  async function lerComanda(codigoLido) {
    const codigo = String(codigoLido || "").trim();
    const campo = document.getElementById("inputBusca");
    if (!codigo) return;
    let comanda = comandasCaixa.find(item => igual(item.codigo, codigo));

    if (!comanda) {
      const criar = await abrirConfirmacaoCaixa({
        titulo: "Criar comanda",
        mensagem: `Comanda <strong>${escaparHTMLCaixa(codigo)}</strong> não existe neste aparelho.<br><br>Deseja criar agora?`,
        textoConfirmar: "Criar comanda"
      });
      if (criar) comanda = await abrirComanda({ id: gerarUUIDCaixa(), codigo }, null);
    }
    if (comanda) await selecionarComanda(comanda);
    if (campo) {
      campo.value = "";
      campo.focus();
    }
  }

  async function lancarItem(item, delta, comanda = comandaAtiva, extras = {}) {
    await enfileirar("comanda_item", {
      comanda_id: comanda.id, codigo: comanda.codigo, atendimento_id: comanda.crv_atendimento_id,
      item_id: item.comanda_item_id, produto_id: item.produto_manual ? null : item.id,
      nome: item.nome, preco: item.preco, preco_custo: item.preco_custo || 0, delta, ...extras
    });
  }

  async function adicionarProduto(produto) {
    if (!comandaAtiva?.id) {
      await alertaCaixa("Comanda", "Nenhuma comanda ativa.");
      return;
    }
    const preco = normalizarNumero(produto.preco);
    if (preco <= 0) {
      await alertaCaixa("Preço inválido", `Item sem preço válido: <strong>${escaparHTMLCaixa(produto.nome)}</strong>`);
      return;
    }
    const existente = carrinho.find(item => !item.produto_manual && igual(item.id, produto.id));
    const estoque = Number(produto.estoque || 0);
    if (itemControlaEstoqueCaixa(produto) && Number(existente?.quantidade || 0) + 1 > estoque) {
      await alertaCaixa("Estoque insuficiente",
        `Estoque insuficiente para <strong>${escaparHTMLCaixa(produto.nome)}</strong>.<br><br>Disponível: ${estoque}`);
      return;
    }

    const item = existente || {
      id: produto.id, comanda_item_id: gerarUUIDCaixa(), nome: produto.nome, preco,
      preco_custo: Number(produto.preco_custo || 0), quantidade: 0, produto_manual: false,
      tipo_item: tipoItemProdutoCaixa(produto), controla_estoque: itemControlaEstoqueCaixa(produto),
      origem: "pdv", origem_id: null, agenda_jogador_id: null
    };
    await lancarItem(item, 1);
    item.quantidade += 1;
    if (!existente) carrinho.push(item);
    await gravarItens(comandaAtiva.id, carrinho);
    redesenharComanda();
  }

  async function adicionarManual({ nome, preco, quantidade }) {
    if (!comandaAtiva?.id) {
      await alertaCaixa("Comanda", "Nenhuma comanda ativa.");
      return;
    }
    const id = gerarUUIDCaixa();
    const item = {
      id, comanda_item_id: id, nome, preco: Number(preco || 0), preco_custo: 0,
      quantidade: Number(quantidade || 1), produto_manual: true, origem: "pdv",
      origem_id: null, agenda_jogador_id: null
    };
    await lancarItem(item, item.quantidade);
    carrinho.push(item);
    await gravarItens(comandaAtiva.id, carrinho);
    redesenharComanda();
  }

  async function podeReduzir(item, quantidade) {
    const detalhe = await detalhes(comandaAtiva.id);
    if (detalhe.recebido > 0 && cent(detalhe.saldo - item.preco * quantidade) < 0) {
      await alertaCaixa("Comanda com pagamento",
        "O consumo ficaria menor que o valor já recebido. Estorne o pagamento quando a internet voltar.");
      return false;
    }
    return true;
  }

  async function removerItem(indice) {
    const item = carrinho[indice];
    if (!item) return;
    if (item.agenda_jogador_id) {
      await alertaCaixa("Precisa de internet", "Para tirar um jogador da comanda, aguarde a conexão voltar.");
      return;
    }
    if (!await podeReduzir(item, item.quantidade)) return;
    const confirmou = await abrirConfirmacaoCaixa({
      titulo: "Remover item",
      mensagem: `Remover <strong>${escaparHTMLCaixa(item.nome)}</strong> da comanda?`,
      textoConfirmar: "Remover"
    });
    if (!confirmou) return;
    await lancarItem(item, -item.quantidade);
    carrinho.splice(carrinho.indexOf(item), 1);
    await gravarItens(comandaAtiva.id, carrinho);
    redesenharComanda();
  }

  async function mudarQuantidade(indice, delta) {
    const item = carrinho[indice];
    if (!item) return;
    if (item.agenda_jogador_id) {
      await alertaCaixa("Cobrança individual", "Uma cobrança de jogador sempre corresponde a uma pessoa.");
      return;
    }
    const nova = Number(item.quantidade || 0) + Number(delta || 0);
    if (nova <= 0) return removerItem(indice);
    if (delta < 0 && !await podeReduzir(item, -delta)) return;
    const produto = item.produto_manual ? null : obterItemCatalogoCaixa(item.id);
    if (delta > 0 && produto && itemControlaEstoqueCaixa(produto) && nova > Number(produto.estoque || 0)) {
      await alertaCaixa("Estoque insuficiente",
        `Estoque insuficiente para <strong>${escaparHTMLCaixa(item.nome)}</strong>.<br><br>Disponível: ${Number(produto.estoque || 0)}`);
      return;
    }
    await lancarItem(item, Number(delta));
    item.quantidade = nova;
    await gravarItens(comandaAtiva.id, carrinho);
    redesenharComanda();
  }

  // Mesmo formato de crv_comanda_detalhes no banco.
  async function detalhes(id) {
    const comanda = comandasCaixa.find(item => igual(item.id, id)) ||
      (await obterCacheCaixa("caixa_comandas") || []).find(item => igual(item.id, id));
    if (!comanda || comanda.status !== "aberta") {
      throw new Error("Esta comanda não está mais aberta. Atualize a lista.");
    }
    const itens = await lerItens(id);
    const pagamentos = (await obterCacheCaixa(chaveParciais(id)) || [])
      .filter(venda => igual(venda.comanda_atendimento_id, comanda.crv_atendimento_id));
    const consumo = cent(itens.reduce((soma, item) => soma + item.preco * item.quantidade, 0));
    const recebido = cent(pagamentos.filter(venda => venda.status_operacional !== "cancelada")
      .reduce((soma, venda) => soma + Number(venda.total || 0), 0));
    const desconto = cent(comanda.crv_desconto);
    return {
      comanda, itens, pagamentos, consumo, desconto, recebido, saldo: cent(consumo - desconto - recebido)
    };
  }

  async function receberComanda(pedido) {
    const dados = await detalhes(pedido.p_comanda_id);
    const { comanda } = dados;
    if (!igual(comanda.crv_atendimento_id, pedido.p_atendimento_id)) {
      throw new Error("Atendimento alterado ou encerrado. Reabra os detalhes.");
    }
    const valor = cent(pedido.p_valor);
    const desconto = cent(pedido.p_desconto);
    const saldo = cent(dados.consumo - desconto - dados.recebido);
    if (saldo < 0 || valor > saldo || (pedido.p_fechar && valor !== saldo)) {
      throw new Error("Valor divergente do saldo. Recarregue a comanda.");
    }
    const troco = pedido.p_forma === "dinheiro" ? cent(Math.max(0, pedido.p_entregue - valor)) : 0;
    const quando = agora();

    await enfileirar("comanda_receber", {
      ocorrido_em: quando, comanda_id: comanda.id, codigo: comanda.codigo,
      atendimento_id: pedido.p_atendimento_id, caixa_id: pedido.p_caixa_id, valor, desconto,
      forma: pedido.p_forma, entregue: pedido.p_entregue, fechar: pedido.p_fechar, pagador: pedido.p_pagador
    }, pedido.p_operacao_id);

    const semVenda = pedido.p_fechar && !dados.itens.length && dados.recebido === 0;
    const venda = semVenda ? null : {
      id: `offline-${pedido.p_operacao_id}`, empresa_id: obterEmpresaId(), caixa_id: pedido.p_caixa_id,
      subtotal: pedido.p_fechar ? dados.consumo : valor, desconto: pedido.p_fechar ? desconto : 0,
      total: valor, forma_pagamento: pedido.p_forma, troco, origem: "comanda", origem_id: comanda.id,
      comanda_id: comanda.id, comanda_atendimento_id: comanda.crv_atendimento_id,
      comanda_evento: pedido.p_fechar ? "fechamento" : "parcial", comanda_pagador: pedido.p_pagador,
      descricao: `${pedido.p_fechar ? "Fechamento" : "Pagamento parcial"} · Comanda ${comanda.codigo} · ${comanda.nome_cliente || ""}`,
      data: quando, operador_id: pedido.p_operador_id, status_operacional: "concluida", _offline: true
    };
    if (venda) await guardarVenda(venda);

    if (pedido.p_fechar) {
      await baixarEstoqueLocal(dados.itens);
      for (const item of dados.itens.filter(linha => linha.agenda_jogador_id)) {
        marcarJogador(item.agenda_jogador_id, {
          pago: true, status_pagamento: STATUS_JOGADOR_CAIXA.PAGO_EM_COMANDA, comanda_id: null, pago_em: quando
        });
        delete vinculosComandaJogadorCaixa[item.agenda_jogador_id];
      }
      await salvarJogos();
      await salvarCacheCaixa(chaveItens(comanda.id), []);
      await salvarCacheCaixa(chaveParciais(comanda.id), []);
      await atualizarComanda(comanda.id, {
        status: "livre", nome_cliente: null, observacoes: null, data_abertura: null, total: 0,
        crv_desconto: 0, _crvParcial: false
      });
    } else {
      await salvarCacheCaixa(chaveParciais(comanda.id), [...dados.pagamentos, venda]);
      await atualizarComanda(comanda.id, { crv_desconto: desconto, _crvParcial: true });
    }
    avisar("Recebimento guardado", "Será enviado quando a internet voltar. Não cobre de novo.");
    return { fechada: pedido.p_fechar, venda, valor, troco, comanda_id: comanda.id };
  }

  // ---------------------------------------------------------
  // JOGOS
  // ---------------------------------------------------------
  function marcarJogador(id, dados) {
    for (const lista of Object.values(jogadoresCaixaPorAgenda)) {
      const jogador = lista.find(item => igual(item.id, id));
      if (jogador) {
        Object.assign(jogador, dados);
        resumirJogo(jogador.agenda_id);
        return jogador;
      }
    }
    return null;
  }

  function resumirJogo(id) {
    const jogo = jogosCaixa.find(item => igual(item.id, id));
    if (!jogo) return;
    const cobraveis = jogadoresCobraveisCaixa(jogadoresCaixaPorAgenda[id] || []);
    const pagos = cobraveis.filter(jogadorPagoCaixa);
    const comanda = cobraveis.filter(jogadorEmComandaCaixa);
    const pendentes = cobraveis.filter(jogadorPendenteCaixa);
    const somar = lista => cent(lista.reduce((soma, item) => soma + Number(item.valor || 0), 0));
    Object.assign(jogo, {
      quantidade_pagos_jogadores: pagos.length,
      quantidade_paga_jogadores: pagos.length,
      quantidade_comanda_jogadores: comanda.length,
      quantidade_pendente_jogadores: pendentes.length,
      total_pago_jogadores: somar(pagos),
      total_pendente_jogadores: somar(pendentes)
    });
    if (cobraveis.length && !pendentes.length && ["cobranca", "fechado"].includes(jogo.status_jogo)) {
      jogo.status_jogo = "fechado";
    }
  }

  async function adicionarJogador(dados) {
    const jogador = { ...dados, id: gerarUUIDCaixa(), criado_em: agora() };
    await enfileirar("agenda_jogador", {
      id: jogador.id, agenda_id: jogador.agenda_id, nome: jogador.nome,
      time_jogador: jogador.time_jogador, valor: jogador.valor
    });
    (jogadoresCaixaPorAgenda[jogador.agenda_id] ||= []).push(jogador);
    resumirJogo(jogador.agenda_id);
    await salvarJogos();
  }

  async function salvarRateio(rateio) {
    await enfileirar("agenda_rateio", { agenda_id: jogoSelecionadoCaixa.id, rateio });
    atualizarRateioLocalJogoCaixa(rateio);
    capturarValoresJogoAtualCaixa();
    await salvarJogos();
    return rateio;
  }

  async function vincularJogador(comanda) {
    const pendente = jogadorComandaPendenteCaixa;
    if (!pendente?.jogo?.id || !pendente?.jogador?.id) {
      jogadorComandaPendenteCaixa = null;
      return;
    }
    const { jogo, jogador } = pendente;
    const valor = Number(pendente.valorCobrado || 0);
    const id = gerarUUIDCaixa();
    const item = {
      id, comanda_item_id: id, nome: `Jogo - ${jogador.nome || "Jogador"}`, preco: valor, preco_custo: 0,
      quantidade: 1, produto_manual: true, origem: "agenda", origem_id: jogo.id, agenda_jogador_id: jogador.id
    };
    const observacoes = montarDescricaoJogoComandaCaixa(jogo, jogador);
    await lancarItem(item, 1, comanda, { jogador_id: jogador.id, observacoes });

    const itens = await lerItens(comanda.id);
    itens.push(item);
    const nome = comanda.nome_cliente || jogador.nome || null;
    await atualizarComanda(comanda.id, { nome_cliente: nome, observacoes });
    await gravarItens(comanda.id, itens);
    vinculosComandaJogadorCaixa[jogador.id] = {
      comanda_id: comanda.id, codigo: comanda.codigo, status: "aberta", nome_cliente: nome || "", total: valor
    };
    marcarJogador(jogador.id, {
      valor, pago: false, forma_pagamento: "comanda", comanda_id: comanda.id,
      status_pagamento: STATUS_JOGADOR_CAIXA.EM_COMANDA
    });
    await salvarJogos();

    if (jogadoresSelecionadosTemporariosJogoCaixa[jogo.id]) {
      jogadoresSelecionadosTemporariosJogoCaixa[jogo.id][jogador.id] = false;
    }
    jogadorComandaPendenteCaixa = null;
    const modal = document.getElementById("modalSelecionarComanda");
    if (modal) {
      modal.style.display = "none";
      modal.style.zIndex = "";
    }
    contarModos();
    renderComandasAbertasNoCaixa();
    abrirFinalizacaoJogoCaixa(jogo.id);
    await alertaCaixa("Jogador vinculado à comanda",
      `<strong>${escaparHTMLCaixa(jogador.nome || "Jogador")}</strong> foi vinculado à comanda <strong>${escaparHTMLCaixa(comanda.codigo)}</strong>.`);
  }

  // Cobranças da Agenda. Com ou sem internet passam pela fila, porque só assim
  // uma queda no meio da resposta não cobra duas vezes.
  async function receberAgenda({ tipo, payload, valor, forma, parcelas = null, entregue, descricao, agendaId, origemId, aplicar }) {
    const operacaoId = gerarUUIDCaixa();
    const quando = agora();
    const troco = forma === "dinheiro" ? cent(Math.max(0, entregue - valor)) : 0;
    await enfileirar(tipo, {
      ocorrido_em: quando, caixa_id: caixa.id, valor, forma, entregue, descricao, ...payload
    }, operacaoId);

    const resultado = await enviarAgora(operacaoId);
    if (resultado) return { valor: Number(resultado.venda?.total ?? valor), troco, enviado: true };

    aplicar(quando);
    await salvarJogos();
    await guardarVenda({
      id: `offline-${operacaoId}`, empresa_id: obterEmpresaId(), caixa_id: caixa.id, subtotal: valor,
      desconto: 0, total: valor, forma_pagamento: forma, pagamentos_balcao: parcelas, troco, origem: tipo, origem_id: origemId,
      agenda_id: agendaId, descricao, data: quando, operador_id: obterOperadorAtualId(),
      status_operacional: "concluida", _offline: true
    });
    avisar("Recebimento guardado", "Será enviado quando a internet voltar. Não cobre de novo.");
    return { valor, troco, enviado: false };
  }

  async function receberItensAgenda(itens, { total, valorRecebido }) {
    const primeiro = itens[0];
    const forma = metodoPagamento;
    const base = {
      valor: cent(total), forma, entregue: forma === "dinheiro" ? cent(valorRecebido || total) : cent(total),
      agendaId: primeiro.agenda_id, origemId: primeiro.origem_id, descricao: primeiro.nome
    };
    if (primeiro.origem === "agenda_mensalidade" || primeiro.origem === "agenda_quinta_semana") {
      const mensalidade = primeiro.origem === "agenda_mensalidade";
      const id = mensalidade ? primeiro.mensalidade_id : primeiro.cobranca_id;
      return receberAgenda({
        ...base, tipo: primeiro.origem, payload: { cobranca_id: id },
        aplicar: quando => {
          const cobranca = (mensalidade ? mensalidadesCaixa : cobrancasExtrasCaixa).find(item => igual(item.id, id));
          if (cobranca) Object.assign(cobranca, { status: "pago", pago_em: quando, forma_pagamento: forma });
        }
      });
    }
    return receberJogadores(primeiro.agenda_id, itens.map(item => ({
      id: item.agenda_jogador_id, valor: item.preco, forma_pagamento: forma,
      nome: String(item.nome || "").replace(/^Jogo avulso - /, "")
    })), base);
  }

  function receberJogadores(agendaId, pagamentos, base) {
    return receberAgenda({
      ...base, agendaId, origemId: agendaId, tipo: "agenda_avulso",
      payload: { agenda_id: agendaId, jogadores_ids: pagamentos.map(item => item.id), rateio: pagamentos },
      aplicar: quando => pagamentos.forEach(item => marcarJogador(item.id, {
        valor: item.valor, pago: true, status_pagamento: STATUS_JOGADOR_CAIXA.PAGO_DIRETO,
        forma_pagamento: item.forma_pagamento, pago_em: quando
      }))
    });
  }

  function receberJogo(jogo, pagamentos, total) {
    const nomes = new Map((jogadoresCaixaPorAgenda[jogo.id] || []).map(item => [String(item.id), item.nome]));
    const formas = [...new Set(pagamentos.map(item => item.formaPagamento))];
    // Cada forma com o seu valor, para o dinheiro entrar no saldo esperado.
    const parcelas = formas.length > 1 ? formas.map(forma => ({
      forma, valor: cent(pagamentos.filter(item => item.formaPagamento === forma)
        .reduce((soma, item) => soma + Number(item.valorCobrado || 0), 0))
    })) : null;
    return receberJogadores(jogo.id, pagamentos.map(item => ({
      id: item.jogadorId, valor: item.valorCobrado, forma_pagamento: item.formaPagamento,
      nome: nomes.get(String(item.jogadorId))
    })), {
      valor: cent(total), entregue: cent(total), forma: formas.length > 1 ? "misto" : formas[0], parcelas,
      descricao: `Avulsos - ${jogo.local_recurso || "Jogo"} - ${formatarDataCaixa(jogo.data_agendamento)}`
    });
  }

  // ---------------------------------------------------------
  // SANGRIA E SUPRIMENTO
  // ---------------------------------------------------------
  async function movimentar({ tipo, valor, motivo }) {
    const operacaoId = gerarUUIDCaixa();
    const quando = agora();
    await enfileirar("movimentacao", { ocorrido_em: quando, caixa_id: caixa.id, tipo, valor, motivo }, operacaoId);
    if (await enviarAgora(operacaoId)) return;
    caixaMovimentacoes.unshift({
      id: `offline-${operacaoId}`, caixa_id: caixa.id, tipo, valor, motivo, status: "ativa",
      criado_em: quando, operador_id: obterOperadorAtualId(), _offline: true
    });
    await salvarCacheCaixa("caixa_movimentacoes", caixaMovimentacoes);
  }

  // Consulta o banco com internet e a cópia local sem ela.
  const consultar = (consulta, local) => semInternet()
    ? Promise.resolve({ data: local(), error: null }) : consulta();

  // ---------------------------------------------------------
  // LIGAÇÃO COM O CAIXA
  // ---------------------------------------------------------
  // Enquanto houver operação na fila, o Caixa segue no modo local. Assim nada
  // novo passa na frente do que ainda não chegou ao servidor.
  const onlineOriginal = sistemaOnline;
  sistemaOnline = () => onlineOriginal() && !(window.crvSync?.aguardando?.() > 0);

  const trocar = (original, local) => function (...args) {
    return semInternet() ? local(...args) : original.apply(this, args);
  };

  selecionarComandaCaixaInterno = trocar(selecionarComandaCaixaInterno, selecionarComanda);
  processarLeituraComandaInterno = trocar(processarLeituraComandaInterno, lerComanda);
  adicionarProdutoNaComandaInterno = trocar(adicionarProdutoNaComandaInterno, adicionarProduto);
  adicionarItemManualNaComandaInterno = trocar(adicionarItemManualNaComandaInterno, adicionarManual);
  finalizarEnvioJogadorParaComandaCaixa = trocar(finalizarEnvioJogadorParaComandaCaixa, vincularJogador);
  salvarRateioPendenteJogoCaixa = (original => async (rateio = null) => {
    if (!semInternet()) return original(rateio);
    const atual = rateio || montarRateioPendenteJogoCaixa();
    validarRateioPendenteJogoCaixa(atual);
    return salvarRateio(atual);
  })(salvarRateioPendenteJogoCaixa);

  const removerOriginal = removerItemCarrinhoInterno;
  removerItemCarrinhoInterno = indice => (
    semInternet() && modoPDV === "comanda" ? removerItem(indice) : removerOriginal(indice)
  );
  const quantidadeOriginal = alterarQuantidadeCarrinhoInterno;
  alterarQuantidadeCarrinhoInterno = (indice, delta) => (
    semInternet() && modoPDV === "comanda" ? mudarQuantidade(indice, delta) : quantidadeOriginal(indice, delta)
  );

  const badgesOriginal = atualizarBadgesModosCaixa;
  atualizarBadgesModosCaixa = async opcoes => {
    if (!semInternet()) return badgesOriginal(opcoes);
    contarModos();
  };

  // Sem internet, ou com vendas ainda na fila, a cópia local é a mais atual:
  // o servidor ainda não conhece as últimas operações.
  const usarCopiaLocal = () => !sistemaOnline() && Boolean(obterEscopoOfflineCaixa());

  const dadosOriginal = carregarDadosSupabase;
  carregarDadosSupabase = async () => {
    if (!usarCopiaLocal()) {
      await dadosOriginal();
      if (ultimoFechamentoCaixa) await salvarCacheCaixa("caixa_ultimo_fechamento", ultimoFechamentoCaixa);
      return;
    }
    caixa = await obterCacheCaixa("caixa_status") || null;
    vendas = await obterCacheCaixa("caixa_vendas") || [];
    caixaMovimentacoes = await obterCacheCaixa("caixa_movimentacoes") || [];
    ultimoFechamentoCaixa = caixa ? null : await obterCacheCaixa("caixa_ultimo_fechamento") || null;
  };

  const produtosOriginal = carregarProdutos;
  carregarProdutos = async () => {
    if (!usarCopiaLocal()) return produtosOriginal();
    const lista = await obterCacheCaixa("caixa_catalogo_itens") || await obterCacheCaixa("caixa_produtos") || [];
    if (!lista.length) return;
    catalogoItensCaixa = lista;
    produtos = lista.filter(produto => produto.ativo === true);
    atualizarProdutosRapidosCaixa();
  };

  // Consultar o banco com o login vencido e sem internet leva até 30 segundos.
  const negocioOriginal = carregarTipoNegocioCaixa;
  carregarTipoNegocioCaixa = async () => {
    const salvo = usarCopiaLocal() ? await obterCacheCaixa("caixa_tipo_negocio") : null;
    if (!salvo) return negocioOriginal();
    tipoNegocioCaixa = salvo;
  };

  const comandasOriginal = carregarComandasCaixa;
  carregarComandasCaixa = async opcoes => {
    if (!usarCopiaLocal()) {
      await comandasOriginal(opcoes);
      preparar();
      return;
    }
    comandasCaixa = await obterCacheCaixa("caixa_comandas") || [];
    ultimaCargaComandasCaixa = Date.now();
    if (document.getElementById("modalSelecionarComanda")?.style.display === "flex") {
      filtrarComandasCaixa(document.getElementById("inputBuscaModalComanda")?.value || "");
    }
  };

  const jogosOriginal = carregarJogosCaixa;
  carregarJogosCaixa = async () => {
    if (!usarCopiaLocal()) return jogosOriginal();
    jogosCaixa = await obterCacheCaixa("caixa_jogos") || [];
    mensalidadesCaixa = await obterCacheCaixa("caixa_mensalidades_agenda") || [];
    cobrancasExtrasCaixa = await obterCacheCaixa("caixa_cobrancas_extras_agenda") || [];
    jogadoresCaixaPorAgenda = agruparJogadoresCaixa(await obterCacheCaixa("caixa_jogadores_agenda") || []);
    vinculosComandaJogadorCaixa = await obterCacheCaixa("caixa_vinculos_comanda_jogador") || {};
    if (document.getElementById("modalSelecionarJogo")?.style.display === "flex") filtrarJogosCaixa();
  };

  // Depois que a fila foi embora, troca a cópia local pelos dados do servidor.
  document.addEventListener("crv:sync-concluido", async () => {
    if (!caixaInicializado || !sistemaOnline()) return;
    try {
      const ativa = comandaAtiva;
      if (caixaPermiteComandas()) {
        await carregarComandasCaixa({ forcar: true });
        if (ativa) {
          const atual = comandasCaixa.find(item => (
            item.status === "aberta" && (igual(item.id, ativa.id) || igual(item.codigo, ativa.codigo))
          ));
          if (atual) {
            comandaAtiva = atual;
            await carregarItensComanda();
          } else {
            comandaAtiva = null;
            carrinho = [];
            renderCarrinho();
          }
        }
        renderComandasAbertasNoCaixa();
      }
      await atualizarBadgesModosCaixa();
      if (modoPDV === "jogos") renderJogosAtivosNoCaixa();
      atualizarInterfaceModoPDV();
      if (!intervaloAvisosJogosCaixa) iniciarAvisosFimDeJogoCaixa();
    } catch (err) {
      console.warn("[CAIXA][ATUALIZAR APÓS SINCRONIZAR]", err);
    }
  });

  document.addEventListener("DOMContentLoaded", () => {
    setTimeout(preparar, 6000);
    setInterval(() => { if (!document.hidden) preparar(); }, 90000);
  });

  return {
    completo, semInternet, operavel, enviarAgora, detalhes, receberComanda, consultar,
    receberItensAgenda, receberJogo, adicionarJogador, movimentar, contarModos
  };
})();
