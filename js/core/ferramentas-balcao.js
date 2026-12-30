const ferramentasBalcao = (() => {
  const campo = id => document.getElementById(id);
  const formas = { dinheiro: "Dinheiro", pix: "Pix", debito: "Débito", credito: "Crédito", cartao: "Cartão", misto: "Misto" };
  const centavos = valor => Math.round(Number(valor || 0) * 100);
  const vendaRapida = () => modoPDV === "venda" && caixa?.status === "aberto"
    && carrinho.every(item => !item.origem || item.origem === "pdv");
  const disponivel = () => modoBalcaoCaixa && vendaRapida() && !vendaEmProcessamento;
  // Dividir pagamento vale nos dois modos do Caixa; as demais ferramentas, só no balcão.
  const podeDividir = () => vendaRapida() && !vendaEmProcessamento;
  const podeConsultarClientes = () => window.crvOperadorPodeModulo?.("clientes", "visualizar") === true;
  let cliente = null;
  let parcelas = null;
  let envioPendente = null;
  let contexto = "";
  let geracao = 0;

  function escopo() {
    const empresa = obterEmpresaId();
    const usuario = obterUsuarioId();
    return empresa && usuario && caixa?.status === "aberto"
      ? [empresa, usuario, obterOperadorAtualId(), caixa.id].join("|")
      : "";
  }

  function chaveEspera() {
    return escopo() ? "crv-pdv-espera:" + escopo() : "";
  }

  function vendasEmEspera() {
    try {
      const chave = chaveEspera();
      const lista = chave ? JSON.parse(sessionStorage.getItem(chave) || "[]") : [];
      return Array.isArray(lista) ? lista : [];
    } catch {
      return [];
    }
  }

  function guardarEspera(lista) {
    const chave = chaveEspera();
    if (!chave) throw new Error("Abra o caixa para guardar a venda.");
    sessionStorage.setItem(chave, JSON.stringify(lista));
  }

  function atualizar() {
    const atual = escopo();
    if (atual !== contexto) {
      contexto = atual;
      cliente = null;
      parcelas = null;
      envioPendente = null;
    }

    const ativo = modoBalcaoCaixa && vendaRapida();
    campo("balcaoFerramentas").hidden = !ativo;
    campo("balcaoDividir").hidden = !vendaRapida();
    campo("balcaoCliente").hidden = !podeConsultarClientes() && !cliente;
    campo("balcaoCliente").textContent = cliente?.nome || "Vincular cliente";
    const espera = vendasEmEspera().length;
    campo("balcaoEspera").textContent = espera ? `Em espera (${espera})` : "Em espera";
    const resumo = campo("balcaoDivisaoResumo");
    resumo.hidden = !parcelas || !vendaRapida();
    resumo.textContent = parcelas
      ? parcelas.map(p => `${formas[p.forma]} ${fmt(p.valor)}`).join(" + ")
      : "";
    campo("balcaoDividir").classList.toggle("active", Boolean(parcelas));
    campo("balcaoDividir").disabled = !carrinho.length || centavos(calcularTotalCarrinho()) < 2 || !caixaOperavel() || vendaEmProcessamento || Boolean(envioPendente);
    campo("balcaoCliente").disabled = vendaEmProcessamento || Boolean(envioPendente);
    campo("balcaoEspera").disabled = vendaEmProcessamento || Boolean(envioPendente);
  }

  function abrir(titulo, html) {
    const dialogo = campo("modalFerramentasBalcao");
    campo("balcaoModalTitulo").textContent = titulo;
    campo("balcaoModalCorpo").innerHTML = html;
    dialogo.dataset.geracao = String(++geracao);
    if (!dialogo.open) dialogo.showModal();
    return geracao;
  }

  function fechar() {
    campo("modalFerramentasBalcao").close();
  }

  function mensagem(texto) {
    campo("balcaoModalAviso").textContent = texto;
  }

  function abrirCliente() {
    if (!disponivel() || (!podeConsultarClientes() && !cliente)) return;
    const versao = abrir("Cliente da venda", `
      <form id="balcaoBuscaClienteForm" class="balcao-form">
        <label class="input-label" for="balcaoBuscaCliente">Nome do cliente</label>
        <div class="balcao-form-linha">
          <input class="input" type="search" id="balcaoBuscaCliente" autocomplete="off" placeholder="Ex.: Maria Silva" maxlength="80" />
          <button class="btn-secondary" type="submit">Buscar</button>
        </div>
      </form>
      <p class="balcao-modal-aviso" id="balcaoModalAviso" role="status"></p>
      <div id="balcaoListaClientes" class="balcao-modal-lista"></div>
      ${cliente ? '<button class="btn-ghost" id="balcaoRemoverCliente" type="button">Remover cliente</button>' : ''}`);
    const busca = campo("balcaoBuscaCliente");
    const lista = campo("balcaoListaClientes");
    const empresa = obterEmpresaId();
    const contextoBusca = escopo();
    campo("balcaoRemoverCliente")?.addEventListener("click", () => {
      cliente = null;
      atualizar();
      fechar();
    });
    if (!sistemaOnline() || !podeConsultarClientes()) {
      busca.disabled = true;
      campo("balcaoBuscaClienteForm").querySelector("button").disabled = true;
      mensagem("A busca de clientes está disponível com conexão e permissão de consulta.");
      return;
    }
    busca.focus();
    let pedido = 0;
    campo("balcaoBuscaClienteForm").onsubmit = async event => {
      event.preventDefault();
      const termo = busca.value.trim().replace(/[%_\\]/g, "");
      const requisicao = ++pedido;
      lista.replaceChildren();
      if (termo.length < 2) {
        mensagem("Digite pelo menos dois caracteres.");
        return;
      }
      mensagem("Buscando…");
      try {
        const { data, error } = await sb.from("clientes").select("id,nome,telefone")
          .eq("empresa_id", empresa).ilike("nome", `%${termo}%`).order("nome").limit(20);
        if (geracao !== versao || requisicao !== pedido || !campo("modalFerramentasBalcao").open
            || contextoBusca !== escopo() || !disponivel() || !podeConsultarClientes()) return;
        if (error) throw error;
        mensagem(data.length ? "" : "Nenhum cliente encontrado.");
        for (const registro of data) {
          const botao = document.createElement("button");
          botao.className = "btn-ghost balcao-modal-opcao";
          botao.type = "button";
          botao.textContent = registro.telefone ? `${registro.nome} · ${registro.telefone}` : registro.nome;
          botao.onclick = () => {
            if (contextoBusca !== escopo() || !disponivel() || !podeConsultarClientes()) return;
            cliente = { id: registro.id, nome: registro.nome };
            atualizar();
            fechar();
          };
          lista.append(botao);
        }
      } catch {
        if (geracao === versao && requisicao === pedido && campo("modalFerramentasBalcao").open) {
          mensagem("Não foi possível consultar clientes.");
        }
      }
    };
  }

  function abrirEspera() {
    if (!disponivel() || envioPendente) return;
    const contextoEspera = escopo();
    abrir("Vendas em espera", `
      <p class="balcao-modal-ajuda">Disponíveis nesta aba, para o caixa e operador atuais. O estoque é conferido ao finalizar.</p>
      <p class="balcao-modal-aviso" id="balcaoModalAviso" role="status"></p>
      <div id="balcaoListaEspera" class="balcao-modal-lista"></div>
      <button class="btn-secondary" id="balcaoGuardarAtual" type="button" ${carrinho.length ? "" : "disabled"}>Colocar venda atual em espera</button>`);
    const lista = campo("balcaoListaEspera");
    const salvas = vendasEmEspera();
    if (!salvas.length) lista.textContent = "Nenhuma venda em espera.";
    for (const venda of salvas) {
      const linha = document.createElement("div");
      linha.className = "balcao-espera-linha";
      const info = document.createElement("span");
      info.textContent = `${venda.cliente?.nome || "Venda"} · ${formatarDataHoraBrasil(venda.data)} · ${fmt(venda.total)}`;
      const retomar = document.createElement("button");
      retomar.type = "button";
      retomar.className = "btn-ghost";
      retomar.textContent = "Retomar";
      retomar.disabled = carrinho.length > 0;
      retomar.title = retomar.disabled ? "Coloque o carrinho atual em espera primeiro" : "";
      retomar.onclick = () => {
        if (!disponivel() || escopo() !== contextoEspera || carrinho.length) return;
        const salvo = vendasEmEspera().find(item => item.id === venda.id);
        if (!salvo) return;
        try {
          guardarEspera(vendasEmEspera().filter(item => item.id !== venda.id));
        } catch {
          mensagem("Não foi possível atualizar as vendas em espera.");
          return;
        }
        carrinho = salvo.itens;
        cliente = podeConsultarClientes() ? salvo.cliente : null;
        const desconto = campo("inputDesconto");
        desconto.value = operadorPodeEspecialCaixa("desconto") ? salvo.desconto || "" : "";
        fechar();
        renderCarrinho();
        campo("inputBusca").focus();
      };
      linha.append(info, retomar);
      lista.append(linha);
    }

    campo("balcaoGuardarAtual").onclick = () => {
      if (!disponivel() || escopo() !== contextoEspera || !carrinho.length) return;
      const listaAtual = vendasEmEspera();
      if (listaAtual.length >= 20) {
        mensagem("Retome uma venda da lista antes de guardar outra.");
        return;
      }
      try {
        guardarEspera([{
          id: gerarUUIDCaixa(), data: new Date().toISOString(), itens: carrinho,
          cliente, desconto: campo("inputDesconto").value, total: calcularTotalCarrinho()
        }, ...listaAtual]);
      } catch {
        mensagem("Não foi possível guardar a venda neste navegador.");
        return;
      }
      limparVenda();
      carrinho = [];
      campo("inputDesconto").value = "";
      campo("valorRecebido").value = "";
      fechar();
      renderCarrinho();
      campo("inputBusca").focus();
    };
  }

  function abrirDivisao() {
    if (!podeDividir() || !caixaOperavel() || !carrinho.length || envioPendente) return;
    const total = centavos(calcularTotalCarrinho());
    if (total < 2) return;
    const opcoes = '<option value="">Escolha</option>' + Object.keys(formas).slice(0, 4)
      .map(forma => `<option value="${forma}">${formas[forma]}</option>`).join("");
    const linha = (numero, forma, valor) => `<div class="balcao-form-linha">
      <div class="input-group"><label class="input-label" for="balcaoForma${numero}">Forma ${numero}</label>
      <select class="input" id="balcaoForma${numero}">${opcoes}</select></div>
      <div class="input-group"><label class="input-label" for="balcaoValor${numero}">Valor (R$)</label>
      <input class="input" id="balcaoValor${numero}" inputmode="decimal" placeholder="0,00" value="${valor ? fmt(valor).replace(/[^\d.,]/g, "") : ""}" data-forma="${forma}" /></div>
    </div>`;
    abrir("Dividir pagamento", `
      <p class="balcao-modal-ajuda">Total ${fmt(total / 100)}. Registre a quantia aplicada em cada forma, já descontado eventual troco.</p>
      <form id="balcaoDivisaoForm" class="balcao-form">
        ${linha(1, parcelas?.[0].forma || "", parcelas?.[0].valor)}
        ${linha(2, parcelas?.[1].forma || "", (total - centavos(parcelas?.[0].valor)) / 100)}
        <p class="balcao-modal-aviso" id="balcaoModalAviso" role="status"></p>
        <button class="btn-secondary" type="submit">Aplicar divisão</button>
      </form>`);
    const primeiro = campo("balcaoValor1");
    const segundo = campo("balcaoValor2");
    campo("balcaoForma1").value = primeiro.dataset.forma;
    campo("balcaoForma2").value = segundo.dataset.forma;
    aplicarMascaraMoedaCaixa(primeiro, () => {
      const restante = total - centavos(normalizarNumero(primeiro.value));
      segundo.value = restante > 0 ? fmt(restante / 100) : "";
    });
    aplicarMascaraMoedaCaixa(segundo);
    primeiro.focus();
    campo("balcaoDivisaoForm").onsubmit = event => {
      event.preventDefault();
      const nova = [primeiro, segundo].map((input, i) => ({
        forma: campo(`balcaoForma${i + 1}`).value,
        valor: centavos(normalizarNumero(input.value)) / 100
      }));
      if (nova.some(p => !p.forma)) {
        mensagem("Escolha as duas formas de pagamento.");
        return;
      }
      if (nova[0].forma === nova[1].forma || nova.some(p => p.valor <= 0)) {
        mensagem("Use duas formas diferentes e preencha os dois valores.");
        return;
      }
      if (nova.reduce((soma, p) => soma + centavos(p.valor), 0) !== centavos(calcularTotalCarrinho())) {
        mensagem("A soma dos valores precisa ser igual ao total da venda.");
        return;
      }
      parcelas = nova;
      fecharSubopcoesCartaoCaixa();
      aplicarMetodoPagamentoCaixa(campo("balcaoDividir"), "misto");
      fechar();
    };
  }

  function atualizarMetodo(metodo) {
    if (metodo !== "misto") parcelas = null;
    atualizar();
  }

  function protegida() {
    return Boolean(envioPendente) || (modoBalcaoCaixa && vendaEmProcessamento);
  }

  function limparVenda() {
    cliente = null;
    parcelas = null;
    envioPendente = null;
    limparFormaPagamentoCaixa();
  }

  async function verificarVenda() {
    if (modoPDV !== "venda" || (!cliente && !parcelas && !envioPendente)) return true;
    if (cliente && !podeConsultarClientes()) {
      await alertaCaixa("Permissão alterada", "Remova o cliente vinculado para continuar com a venda.");
      return false;
    }
    if (!caixaOperavel()) {
      await alertaCaixa("Conexão necessária", "Reconecte para concluir esta venda vinculada a cliente ou com pagamento misto.");
      return false;
    }
    if (!vendaRapida()) {
      await alertaCaixa("Venda rápida", "Para recebimentos da Agenda, selecione uma forma de pagamento simples.");
      return false;
    }
    if (parcelas && parcelas.reduce((soma, p) => soma + centavos(p.valor), 0) !== centavos(calcularTotalCarrinho())) {
      await alertaCaixa("Confira a divisão", "Ajuste os valores de pagamento ao novo total da venda.");
      return false;
    }
    return true;
  }

  function dados() {
    return vendaRapida() ? { cliente, parcelas } : { cliente: null, parcelas: null };
  }

  async function registrarMisto(venda, itens) {
    venda = {
      ...venda, subtotal: centavos(venda.subtotal) / 100,
      desconto: centavos(venda.desconto) / 100, total: centavos(venda.total) / 100
    };
    const assinatura = JSON.stringify([venda.caixa_id, venda.empresa_id, venda.operador_id,
      venda.cliente_id, venda.desconto, venda.pagamentos_balcao, itens]);
    if (envioPendente && envioPendente.assinatura !== assinatura) {
      throw new Error("A confirmação da venda anterior está pendente. Restaure os itens e os valores da tentativa para consultar o resultado.");
    }
    envioPendente ??= { assinatura, id: gerarUUIDCaixa() };
    const { data, error } = await sb.rpc("crv_finalizar_venda_mista_balcao", {
      p_id: envioPendente.id, p_venda: venda, p_itens: itens
    });
    if (error) {
      if (/^[A-Z0-9]{5}$/.test(error.code || "") || error.code === "PGRST202") {
        envioPendente = null;
      }
      if (error.code === "PGRST202") throw new Error("Aplique o SQL de pagamento misto no Supabase antes de usar esta opção.");
      throw error;
    }
    if (!data?.id) throw new Error("O servidor ainda não confirmou a venda. Confira a conexão e tente novamente.");
    return data;
  }

  function comprovante(venda, itens, nome) {
    const loja = document.querySelector(".sidebar-logo-sub")?.textContent?.trim() || "CRV PDV";
    const pagamentos = window.crvPagamentosVenda.parcelas(venda);
    return `<article class="balcao-comprovante">
      <strong>${escaparHTMLCaixa(loja)}</strong>
      <p>Comprovante de venda · sem valor fiscal</p>
      <p>${escaparHTMLCaixa(formatarDataHoraBrasil(venda.data))} · ${escaparHTMLCaixa(venda.id)}</p>
      ${nome ? `<p>Cliente: ${escaparHTMLCaixa(nome)}</p>` : ""}
      ${vendaCanceladaCaixa(venda) ? '<p><strong>Venda estornada</strong></p>' : ''}
      <ul>${itens.map(i => `<li><span>${Number(i.quantidade)} × ${escaparHTMLCaixa(i.nome)}</span><span>${fmt(Number(i.quantidade) * Number(i.preco))}</span></li>`).join("")}</ul>
      <p>Subtotal: ${fmt(venda.subtotal ?? venda.total)}</p>
      ${Number(venda.desconto) ? `<p>Desconto: ${fmt(venda.desconto)}</p>` : ""}
      <p><strong>Total: ${fmt(venda.total)}</strong></p>
      <ul>${pagamentos.map(p => `<li><span>${formas[p.forma] || "Pagamento"}</span><span>${fmt(p.valor)}</span></li>`).join("")}</ul>
      ${Number(venda.troco) > 0 ? `<p>Troco: ${fmt(venda.troco)}</p>` : ""}
    </article>`;
  }

  async function ultimaVenda(selecionada = null) {
    if (!disponivel()) return;
    const contextoVenda = escopo();
    const empresa = obterEmpresaId();
    const caixaId = caixa.id;
    const versao = abrir("Última venda", '<p id="balcaoModalAviso" role="status">Buscando a última venda…</p>');
    const ativa = () => geracao === versao && campo("modalFerramentasBalcao").open && contextoVenda === escopo();
    try {
      let venda = selecionada || vendas.filter(v => v.caixa_id === caixaId && (v.origem || "pdv") === "pdv" && !v.agenda_id)
        .sort((a, b) => String(b.data).localeCompare(String(a.data)))[0];
      let itens = venda?._itens_balcao;
      let nome = venda?._cliente_balcao;
      if (!selecionada && sistemaOnline() && !venda?._offline) {
        const { data, error } = await sb.from("vendas").select("*").eq("empresa_id", empresa)
          .eq("caixa_id", caixaId).eq("origem", "pdv").is("agenda_id", null)
          .order("data", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle();
        if (error) throw error;
        venda = data;
        if (venda) {
          const consulta = await sb.from("vendas_itens").select("nome,quantidade,preco,origem,agenda_id,agenda_jogador_id")
            .eq("empresa_id", empresa).eq("venda_id", venda.id);
          if (consulta.error) throw consulta.error;
          itens = consulta.data;
          if (venda.cliente_id && podeConsultarClientes()) {
            const res = await sb.from("clientes").select("nome").eq("empresa_id", empresa)
              .eq("id", venda.cliente_id).maybeSingle();
            nome = res.data?.nome;
          } else nome = "";
        }
      }
      if (!ativa()) return;
      if (!venda) {
        mensagem("Nenhuma venda rápida registrada neste caixa.");
        return;
      }
      if (!itens?.length) {
        mensagem("Os itens desta venda estarão disponíveis para consulta e impressão após a sincronização.");
        return;
      }
      venda.itens = itens;
      campo("balcaoModalCorpo").innerHTML = comprovante(venda, itens, nome) + `
        <div class="balcao-comprovante-acoes">
          <button class="btn-ghost" id="balcaoImprimir" type="button">Imprimir / 2ª via</button>
          ${window.crvEstornos?.permitido(venda, caixaId) ? '<button class="btn-danger" id="balcaoEstornar" type="button">Estornar venda</button>' : ''}
        </div><p id="balcaoModalAviso" role="status"></p>`;
      campo("balcaoImprimir").onclick = () => {
        const pagina = window.open("", "_blank");
        if (!pagina) {
          mensagem("Permita pop-ups para abrir o comprovante.");
          return;
        }
        pagina.opener = null;
        pagina.document.write(`<!doctype html><html lang="pt-BR"><meta charset="UTF-8"><title>Comprovante da venda</title>
          <style>body{font:14px sans-serif;margin:12px}article{max-width:76mm;margin:auto}ul{padding:0;list-style:none}li{display:flex;justify-content:space-between;gap:8px}p{overflow-wrap:anywhere}</style>
          ${comprovante(venda, itens, nome)}</html>`);
        pagina.document.close();
        pagina.focus();
        pagina.print();
      };
      campo("balcaoEstornar")?.addEventListener("click", () => {
        if (!ativa() || !window.crvEstornos?.permitido(venda, caixaId)) return;
        fechar();
        window.crvEstornos.abrir(venda, caixaId, resultado => aplicarResultadoEstornoCaixa(venda, resultado));
      });
    } catch {
      if (ativa()) mensagem("Não foi possível consultar os detalhes da última venda.");
    }
  }

  function quantidade() {
    const indice = carrinho.length - 1;
    const item = carrinho[indice];
    if (!item || !disponivel() || envioPendente) return;
    abrir("Quantidade do último item", `
      <form id="balcaoQtdForm" class="balcao-form">
        <label for="balcaoQtd">${escaparHTMLCaixa(item.nome)}</label>
        <input type="number" class="input" id="balcaoQtd" min="1" max="99999" step="1" value="${Number(item.quantidade)}" required />
        <button class="btn-secondary" type="submit">Aplicar quantidade</button>
      </form>`);
    campo("balcaoQtd").select();
    campo("balcaoQtdForm").onsubmit = async event => {
      event.preventDefault();
      if (!disponivel() || carrinho[indice] !== item) return;
      const novo = Number(campo("balcaoQtd").value);
      fechar();
      await alterarQuantidadeCarrinho(indice, novo - Number(item.quantidade));
    };
  }

  function atalhos() {
    abrir("Atalhos do Balcão", `
      <dl class="balcao-atalhos-lista">
        <dt>F2</dt><dd>Buscar ou ler produto</dd><dt>F4</dt><dd>Finalizar venda</dd>
        <dt>F6</dt><dd>Selecionar dinheiro</dd><dt>F7</dt><dd>Escolher débito ou crédito</dd>
        <dt>F8</dt><dd>Selecionar Pix</dd><dt>F9</dt><dd>Aplicar desconto, conforme permissão</dd>
        <dt>F10</dt><dd>Editar quantidade do último item</dd>
      </dl>`);
  }

  function tecla(event) {
    if (!disponivel() || envioPendente || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if ([...document.querySelectorAll(".modal-overlay")].some(modal => modal.getClientRects().length)) return;
    const acoes = {
      F6: () => campo("caixaCarrinho").querySelector('[data-method="dinheiro"]').click(),
      F7: () => {
        campo("caixaCarrinho").querySelector('[data-method="cartao"]').click();
        campo("cartaoSubopcoes").querySelector("button").focus();
      },
      F8: () => campo("caixaCarrinho").querySelector('[data-method="pix"]').click(),
      F9: () => { campo("inputDesconto").focus(); campo("inputDesconto").select(); },
      F10: quantidade
    };
    if (!acoes[event.key]) return;
    event.preventDefault();
    if (!event.repeat) acoes[event.key]();
  }

  document.addEventListener("DOMContentLoaded", () => {
    campo("balcaoCliente").onclick = abrirCliente;
    campo("balcaoEspera").onclick = abrirEspera;
    campo("balcaoUltimaVenda").onclick = () => ultimaVenda();
    campo("balcaoAtalhos").onclick = atalhos;
    campo("balcaoDividir").onclick = abrirDivisao;
    campo("balcaoFecharFerramentas").onclick = fechar;
    for (const evento of ["crv:operador-alterado", "crv:supabase-status", "crv:online", "crv:offline"]) {
      document.addEventListener(evento, atualizar);
    }
  });

  return { atualizar, tecla, atualizarMetodo, limparVenda, verificarVenda, dados, registrarMisto, ultimaVenda, protegida };
})();
