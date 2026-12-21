(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const api = window.crvFornecedores;
  const { escape, dinheiro } = api;
  const situacoes = { rascunho: "Rascunho", solicitado: "Solicitado", recebido: "Recebido", aprovado: "Aprovado", arquivado: "Arquivado" };
  const cadastros = $("fornCadastros");
  const cotacoes = $("fornCotacoes");
  const status = $("fornStatus");
  const fornecedorDialog = $("fornecedorDialog");
  const cotacaoDialog = $("cotacaoDialog");
  const historico = $("fornecedorHistorico");
  const fornecedorForm = $("fornecedorForm");
  const cotacaoForm = $("cotacaoForm");
  let lista = [];
  let orcamentos = [];
  let registro;
  let consultaHistorico;
  let geracao = 0;

  const normalizar = texto => String(texto ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const digitos = texto => String(texto ?? "").replace(/\D/g, "");
  const opcoesSituacao = Object.entries(situacoes).map(([valor, rotulo]) => '<option value="' + valor + '">' + rotulo + "</option>").join("");
  $("cotacaoFiltroSituacao").insertAdjacentHTML("beforeend", opcoesSituacao);
  cotacaoForm.elements.situacao.innerHTML = opcoesSituacao;

  function opcoesFornecedor(registros) {
    return registros.map(item => '<option value="' + escape(item.id) + '">' + escape(item.nome) +
      (item.ativo ? "" : " (inativo)") + "</option>").join("");
  }

  function vinculosContato(item, mensagem = "") {
    let telefone = digitos(item.whatsapp);
    if ([10, 11].includes(telefone.length)) telefone = "55" + telefone;
    const texto = mensagem ? "?text=" + encodeURIComponent(mensagem) : "";
    const whatsapp = /^[1-9]\d{9,14}$/.test(telefone)
      ? '<a class="btn-ghost" target="_blank" rel="noopener noreferrer" href="https://wa.me/' + telefone + texto + '">WhatsApp</a>'
      : "";
    const email = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(item.email || "")
      ? '<a class="btn-ghost" href="mailto:' + encodeURIComponent(item.email).replace("%40", "@") +
        (mensagem ? "?subject=" + encodeURIComponent("Solicitação de cotação") + "&amp;body=" + encodeURIComponent(mensagem) : "") + '">E-mail</a>'
      : "";
    return whatsapp + email;
  }

  function botao(acao, id, texto) {
    return '<button class="btn-ghost" type="button" data-acao="' + acao + '" data-id="' +
      escape(id) + '">' + texto + "</button>";
  }

  function renderFornecedores() {
    const texto = normalizar($("buscaFornecedor").value.trim());
    const cnpj = /^[\d./ -]+$/.test(texto) ? digitos(texto) : "";
    const filtro = $("filtroFornecedor").value;
    const visiveis = lista.filter(item => {
      if (filtro !== "todos" && item.ativo !== (filtro === "ativos")) return false;
      return !texto || [item.nome, item.categoria, item.contato, item.email, item.whatsapp].some(
        campo => normalizar(campo).includes(texto)
      ) || (cnpj.length >= 3 && digitos(item.cnpj).includes(cnpj));
    });

    $("fornecedoresLista").innerHTML = visiveis.map(item => {
      const dados = [item.categoria, item.cnpj ? "CNPJ " + item.cnpj : "", item.contato, item.whatsapp, item.email].filter(Boolean);
      return '<article class="forn-item"><span class="badge forn-estado ' + (item.ativo ? "badge-success" : "badge-warning") +
        '">' + (item.ativo ? "Ativo" : "Inativo") + "</span><h3>" + escape(item.nome) + "</h3>" +
        (dados.length ? "<p>" + dados.map(escape).join(" · ") + "</p>" : "") +
        (item.observacoes ? "<p>" + escape(item.observacoes) + "</p>" : "") +
        '<div class="forn-acoes">' + botao("historico", item.id, "Histórico de compras") +
        (item.ativo && api.pode("criar") ? botao("cotar", item.id, "Nova cotação") : "") +
        (api.pode("editar") ? botao("editar", item.id, "Editar") : "") +
        vinculosContato(item) + "</div></article>";
    }).join("") || "<p>Nenhum fornecedor encontrado.</p>";
  }

  function renderCotacoes() {
    const fornecedor = $("cotacaoFiltroFornecedor").value;
    const situacao = $("cotacaoFiltroSituacao").value;
    const contatos = new Map(lista.map(item => [item.id, item]));
    $("cotacoesLista").innerHTML = orcamentos.filter(item =>
      (!fornecedor || item.fornecedor_id === fornecedor) && (!situacao || item.situacao === situacao)
    ).map(item => {
      const contato = contatos.get(item.fornecedor_id);
      const mensagem = "Olá! Poderia enviar uma cotação para os itens abaixo?\n\n" + item.itens +
        "\n\nPor favor, informe o preço, o prazo de entrega e as condições de pagamento.";
      const validade = item.validade ? " · Válida até " + item.validade.split("-").reverse().join("/") : "";
      const valor = item.valor == null ? "" : " · " + dinheiro(item.valor);
      return '<article class="forn-item"><span class="badge badge-info forn-estado">' + situacoes[item.situacao] +
        "</span><h3>" + escape(item.titulo) + "</h3><p>" + escape((contato?.nome || "Fornecedor") + validade + valor) +
        "</p><p>" + escape(item.itens).replace(/\n/g, "<br>") + "</p>" +
        (item.condicoes ? "<p>" + escape(item.condicoes).replace(/\n/g, "<br>") + "</p>" : "") +
        '<div class="forn-acoes">' + (api.pode("editar") ? botao("editarCotacao", item.id, "Editar cotação") : "") +
        (contato?.ativo ? vinculosContato(contato, mensagem) : "") + "</div></article>";
    }).join("") || "<p>Nenhuma cotação encontrada.</p>";
  }

  async function carregar() {
    const atual = ++geracao;
    const filtroAnterior = $("cotacaoFiltroFornecedor").value;
    lista = [];
    orcamentos = [];
    $("fornecedoresLista").replaceChildren();
    $("cotacoesLista").replaceChildren();
    $("cotacaoFiltroFornecedor").length = 1;
    $("novoFornecedor").disabled = $("novaCotacao").disabled = true;
    if (!api.pode()) {
      status.textContent = "Seu perfil precisa de acesso a Produtos para consultar fornecedores.";
      return;
    }
    status.textContent = "Carregando fornecedores…";
    try {
      const [fornecedores, novasCotacoes] = await Promise.all([
        api.listar(),
        api.todas(() => window.sb.from("fornecedor_cotacoes").select("*").eq("empresa_id", api.empresa())
          .order("criado_em", { ascending: false }).order("id", { ascending: false }))
      ]);
      if (atual !== geracao || !api.pode()) return;
      lista = fornecedores;
      orcamentos = novasCotacoes;
      $("cotacaoFiltroFornecedor").insertAdjacentHTML("beforeend", opcoesFornecedor(lista));
      if (lista.some(item => item.id === filtroAnterior)) $("cotacaoFiltroFornecedor").value = filtroAnterior;
      renderFornecedores();
      renderCotacoes();
      $("novoFornecedor").disabled = !api.pode("criar");
      $("novaCotacao").disabled = !api.pode("criar") || !lista.some(item => item.ativo);
      status.textContent = "";
    } catch {
      if (atual === geracao) status.textContent = "Não foi possível carregar os cadastros. Confira a conexão e tente recarregar a página.";
    }
  }

  function abrir(form, item, fornecedorId = "") {
    const cotacao = form === cotacaoForm;
    if (!api.pode(item ? "editar" : "criar")) return;
    registro = { id: item?.id || crypto.randomUUID(), existente: Boolean(item) };
    form.reset();
    form.querySelector("[data-status]").textContent = "";
    const titulo = cotacao ? $("cotacaoTitulo") : $("fornecedorTitulo");
    titulo.textContent = cotacao
      ? (item ? "Editar cotação" : "Nova cotação")
      : (item ? "Editar fornecedor" : "Novo fornecedor");
    if (cotacao) {
      const fornecedores = lista.filter(f => f.ativo || f.id === item?.fornecedor_id);
      form.elements.fornecedor_id.innerHTML = '<option value="">Selecione</option>' + opcoesFornecedor(fornecedores);
      form.elements.fornecedor_id.value = item?.fornecedor_id || fornecedorId || "";
      if (item?.id) form.elements.fornecedor_id.disabled = true;
    }

    for (const campo of form.elements) {
      if (!campo.name || !item || !(campo.name in item)) continue;
      if (campo.type === "checkbox") campo.checked = item[campo.name];
      else if (campo.name === "valor") campo.value = item.valor == null ? "" : Number(item.valor).toFixed(2).replace(".", ",");
      else campo.value = item[campo.name] ?? "";
    }
    form.closest("dialog").showModal();
  }

  async function salvar(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formStatus = form.querySelector("[data-status]");
    const confirmar = form.querySelector('[type="submit"]');
    const salvo = registro;
    const cotacao = form === cotacaoForm;
    if (!salvo || confirmar.disabled || !api.pode(salvo.existente ? "editar" : "criar")) return;
    const dados = Object.fromEntries([...new FormData(form)].map(([chave, valor]) => [chave, valor.trim()]));
    if (cotacao) {
      dados.fornecedor_id = form.elements.fornecedor_id.value;
      dados.valor = api.campoValor(dados.valor);
      if (Number.isNaN(dados.valor)) {
        formStatus.textContent = "Informe o valor no formato 150,00.";
        return;
      }
    } else {
      dados.ativo = form.elements.ativo.checked;
      dados.cnpj = digitos(dados.cnpj);
      if (dados.cnpj && dados.cnpj.length !== 14) {
        formStatus.textContent = "Informe os 14 dígitos do CNPJ.";
        return;
      }
    }

    confirmar.disabled = true;
    formStatus.textContent = "Salvando…";
    try {
      const { error } = await window.sb.rpc("crv_salvar_fornecedor", {
        p_tipo: cotacao ? "cotacao" : "fornecedor", p_id: salvo.id, p_dados: dados,
        p_operador_id: api.operador(), p_edicao: salvo.existente
      });
      if (error) throw error;
      if (registro === salvo) {
        form.closest("dialog").close();
        await carregar();
        if (!status.textContent) status.textContent = cotacao ? "Cotação salva." : "Fornecedor salvo.";
      }
    } catch (erro) {
      if (registro === salvo) formStatus.textContent = erro.code === "42501"
        ? "Seu perfil não tem permissão para salvar."
        : (erro.code === "23505" ? "Já existe um fornecedor cadastrado com esse CNPJ." :
          "Não foi possível salvar. Confira os campos e a conexão antes de tentar novamente.");
    } finally {
      confirmar.disabled = false;
    }
  }

  async function carregarHistorico() {
    const atual = consultaHistorico;
    if (!atual || atual.busy || !api.pode()) return;
    atual.busy = true;
    const botaoMais = $("fornHistoricoMais");
    const mensagem = historico.querySelector("[data-status]");
    botaoMais.disabled = true;
    mensagem.textContent = "Carregando compras…";
    try {
      const { data, error } = await api.consultaCompras({ fornecedor: atual.id }).range(atual.linhas.length, atual.linhas.length + 49);
      if (error) throw error;
      if (consultaHistorico !== atual || !historico.open) return;
      atual.linhas.push(...data);
      $("fornHistoricoLista").innerHTML = atual.linhas.length ? api.tabelaCompras(atual.linhas, true) : "";
      mensagem.textContent = atual.linhas.length ? "" : "Nenhuma compra registrada para este fornecedor.";
      botaoMais.hidden = data.length < 50;
    } catch {
      if (consultaHistorico === atual) {
        mensagem.textContent = "Não foi possível consultar as compras.";
        botaoMais.hidden = false;
      }
    } finally {
      atual.busy = false;
      if (consultaHistorico === atual) botaoMais.disabled = false;
    }
  }

  function abrirHistorico(item) {
    consultaHistorico = { id: item.id, linhas: [], busy: false };
    $("fornHistoricoNome").textContent = item.nome;
    $("fornHistoricoLista").replaceChildren();
    $("fornHistoricoMais").hidden = true;
    historico.showModal();
    carregarHistorico();
  }

  document.querySelectorAll("[data-forn-aba]").forEach(botaoAba => {
    botaoAba.addEventListener("click", () => {
      const mostrarCotacoes = botaoAba.dataset.fornAba === "cotacoes";
      cotacoes.hidden = !mostrarCotacoes;
      cadastros.hidden = mostrarCotacoes;
      document.querySelectorAll("[data-forn-aba]").forEach(b => b.setAttribute("aria-pressed", String(b === botaoAba)));
    });
  });

  [fornecedorDialog, cotacaoDialog, historico].forEach(dialogo => {
    dialogo.querySelectorAll("[data-fechar]").forEach(b => b.addEventListener("click", () => dialogo.close()));
    dialogo.addEventListener("close", () => {
      if (dialogo === historico) consultaHistorico = null;
      else {
        registro = null;
        cotacaoForm.elements.fornecedor_id.disabled = false;
      }
    });
  });

  $("buscaFornecedor").addEventListener("input", renderFornecedores);
  $("filtroFornecedor").addEventListener("change", renderFornecedores);
  $("cotacaoFiltroFornecedor").addEventListener("change", renderCotacoes);
  $("cotacaoFiltroSituacao").addEventListener("change", renderCotacoes);
  $("novoFornecedor").addEventListener("click", () => abrir(fornecedorForm));
  $("novaCotacao").addEventListener("click", () => abrir(cotacaoForm));
  $("fornHistoricoMais").addEventListener("click", carregarHistorico);
  fornecedorForm.addEventListener("submit", salvar);
  cotacaoForm.addEventListener("submit", salvar);
  $("fornecedoresLista").addEventListener("click", event => {
    const acao = event.target.closest("[data-acao]");
    const item = lista.find(f => f.id === acao?.dataset.id);
    if (!item || !api.pode()) return;
    if (acao.dataset.acao === "editar") abrir(fornecedorForm, item);
    if (acao.dataset.acao === "historico") abrirHistorico(item);
    if (acao.dataset.acao === "cotar") abrir(cotacaoForm, null, item.id);
  });
  $("cotacoesLista").addEventListener("click", event => {
    const acao = event.target.closest('[data-acao="editarCotacao"]');
    const item = orcamentos.find(c => c.id === acao?.dataset.id);
    if (item) abrir(cotacaoForm, item);
  });
  document.addEventListener("crv:permissoes-prontas", carregar);
  document.addEventListener("crv:operador-alterado", () => {
    [fornecedorDialog, cotacaoDialog, historico].forEach(dialogo => { if (dialogo.open) dialogo.close(); });
    registro = consultaHistorico = null;
    carregar();
  });
})();
