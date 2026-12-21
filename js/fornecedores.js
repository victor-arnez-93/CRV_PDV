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
  let dadosProntos = false;
  let aba = "cadastros";
  let filtroSituacao = "todos";
  const chaveVisao = "crv-fornecedores-visualizacao";
  const ordem = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
  let visao = "cards";
  try {
    visao = localStorage.getItem(chaveVisao) === "lista" ? "lista" : "cards";
  } catch {
    // A preferência continua disponível nesta página.
  }

  const normalizar = texto => String(texto ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const digitos = texto => String(texto ?? "").replace(/\D/g, "");
  const opcoesSituacao = Object.entries(situacoes).map(([valor, rotulo]) => '<option value="' + valor + '">' + rotulo + "</option>").join("");
  $("cotacaoFiltroSituacao").insertAdjacentHTML("beforeend", opcoesSituacao);
  cotacaoForm.elements.situacao.innerHTML = opcoesSituacao;

  function opcoesFornecedor(registros) {
    return registros.map(item => '<option value="' + escape(item.id) + '">' + escape(item.nome) +
      (item.ativo ? "" : " (inativo)") + "</option>").join("");
  }

  function icone(nome) {
    return `<i data-lucide="${nome}" width="15" height="15" aria-hidden="true"></i>`;
  }

  function rotuloAcao(texto, nome) {
    const rotulo = escape(`${texto} · ${nome}`);
    return `aria-label="${rotulo}" title="${rotulo}"`;
  }

  function vinculosContato(item, mensagem = "", nome = item.nome, comTexto = false) {
    let telefone = digitos(item.whatsapp);
    if ([10, 11].includes(telefone.length)) telefone = "55" + telefone;
    const texto = mensagem ? "?text=" + encodeURIComponent(mensagem) : "";
    const classeWhats = comTexto ? "cliente-telefone forn-contato" : "cliente-btn whatsapp";
    const conteudoWhats = comTexto ? `${icone("phone")}<span>${escape(item.whatsapp)}</span>` : icone("message-circle");
    const whatsapp = /^[1-9]\d{9,14}$/.test(telefone)
      ? `<a class="${classeWhats}" ${rotuloAcao("WhatsApp", nome)} target="_blank" rel="noopener noreferrer"
          href="https://wa.me/${telefone}${texto}">${conteudoWhats}</a>`
      : (comTexto ? detalhe(item.whatsapp, "cliente-telefone", "phone") : "");
    const corpoEmail = mensagem
      ? "?subject=" + encodeURIComponent("Solicitação de cotação") + "&amp;body=" + encodeURIComponent(mensagem)
      : "";
    const classeEmail = comTexto ? "cliente-obs forn-contato" : "cliente-btn";
    const conteudoEmail = comTexto ? `${icone("mail")}<span>${escape(item.email)}</span>` : icone("mail");
    const email = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(item.email || "")
      ? `<a class="${classeEmail}" ${rotuloAcao("E-mail", nome)}
          href="mailto:${encodeURIComponent(item.email).replace("%40", "@")}${corpoEmail}">${conteudoEmail}</a>`
      : (comTexto ? detalhe(item.email, "cliente-obs", "mail") : "");
    return whatsapp + email;
  }

  function botao(acao, item, texto, imagem) {
    return `<button class="cliente-btn" type="button" data-acao="${acao}" data-id="${escape(item.id)}"
      ${rotuloAcao(texto, item.nome ?? item.titulo)}>${icone(imagem)}</button>`;
  }

  function detalhe(texto, classe = "cliente-obs", imagem = "") {
    if (!texto) return "";
    const valor = escape(texto);
    return `<span class="${classe}" title="${valor}">${imagem ? icone(imagem) : ""}<span>${valor}</span></span>`;
  }

  function badge(texto, cor) {
    return `<span class="badge badge-${cor} forn-estado">${escape(texto)}</span>`;
  }

  function nomeCadastro(nome, classe = "cliente-nome") {
    const texto = escape(nome);
    return `<strong class="${classe}" title="${texto}">${texto}</strong>`;
  }

  function card(nome, avatar, detalhes, acoes) {
    return `<article class="cliente-card forn-card">
      <div class="cliente-avatar" aria-hidden="true">${avatar}</div>
      <div class="cliente-info">${nomeCadastro(nome)}${detalhes}</div>
      ${acoes ? `<div class="cliente-actions forn-acoes">${acoes}</div>` : ""}
    </article>`;
  }

  function renderLista(alvo, colunas, linhas, mensagemVazia, ariaLabel, imagem) {
    const emLista = visao === "lista" && linhas.length > 0;
    alvo.classList.toggle("clientes-lista", !emLista);
    alvo.classList.toggle("forn-modo-lista", emLista);
    if (!linhas.length) {
      alvo.innerHTML = `<div class="clientes-empty">${icone(imagem)}<p>${mensagemVazia}</p></div>`;
      return;
    }
    if (!emLista) {
      alvo.innerHTML = linhas.join("");
      return;
    }
    alvo.innerHTML = `<div class="produtos-tabela-wrap" tabindex="0" role="region" aria-label="${ariaLabel}">
      <table class="produtos-tabela" aria-label="${ariaLabel}">
        <thead><tr>${colunas.map(([nome, classe]) => `<th scope="col" class="${classe}">${nome}</th>`).join("")}</tr></thead>
        <tbody>${linhas.join("")}</tbody>
      </table>
    </div>`;
  }

  function renderFornecedores() {
    if (!dadosProntos) return;
    const texto = normalizar($("buscaFornecedor").value.trim());
    const numero = /^[\d()./+ -]+$/.test(texto) ? digitos(texto) : "";
    const categoria = $("filtroCategoriaFornecedor").value;
    const direcao = $("ordenarFornecedor").value === "za" ? -1 : 1;
    const visiveis = lista.filter(item => {
      if (filtroSituacao !== "todos" && item.ativo !== (filtroSituacao === "ativos")) return false;
      if (categoria && item.categoria !== categoria) return false;
      return !texto || [item.nome, item.categoria, item.contato, item.email, item.whatsapp].some(
        campo => normalizar(campo).includes(texto)
      ) || (numero.length >= 3 && [item.cnpj, item.whatsapp].some(campo => digitos(campo).includes(numero)));
    }).sort((a, b) => direcao * ordem.compare(a.nome, b.nome));

    const podeCriar = api.pode("criar");
    const podeEditar = api.pode("editar");
    const linhas = visiveis.map(item => {
      const estado = badge(item.ativo ? "Ativo" : "Inativo", item.ativo ? "success" : "warning");
      const cnpj = digitos(item.cnpj).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
      const contato = detalhe(item.contato) + detalhe(item.whatsapp, "cliente-telefone", "phone") +
        detalhe(item.email, "cliente-obs", "mail");
      const acoes = botao("historico", item, "Histórico de compras", "history") +
        (item.ativo && podeCriar ? botao("cotar", item, "Nova cotação", "clipboard-plus") : "") +
        (podeEditar ? botao("editar", item, "Editar fornecedor", "pencil") : "");
      if (visao === "lista") {
        return `<tr>
          <td class="produto-tabela-nome">${nomeCadastro(item.nome, "forn-nome-lista")}
            ${cnpj ? `<small>CNPJ ${escape(cnpj)}</small>` : ""}${detalhe(item.observacoes)}</td>
          <td>${escape(item.categoria || "—")}</td>
          <td>${contato || "—"}</td><td>${estado}</td>
          <td class="col-acoes"><div class="produto-actions forn-acoes">${vinculosContato(item)}${acoes}</div></td>
        </tr>`;
      }
      const iniciais = item.nome.trim().split(/\s+/).slice(0, 2).map(palavra => [...palavra][0]).join("");
      const detalhes = `<div class="forn-metadados">${estado}${detalhe(item.categoria)}</div>` +
        detalhe(item.contato) + vinculosContato(item, "", item.nome, true) +
        detalhe(cnpj ? "CNPJ " + cnpj : "", "cliente-data") + detalhe(item.observacoes);
      return card(item.nome, escape(iniciais), detalhes, acoes);
    });
    renderLista($("fornecedoresLista"), [
      ["Fornecedor", "col-item"], ["Categoria", ""], ["Contato", "forn-col-contato"], ["Situação", "forn-col-situacao"], ["Ações", "col-acoes"]
    ], linhas, lista.length ? "Nenhum fornecedor corresponde aos filtros." : "Nenhum fornecedor cadastrado.", "Lista de fornecedores", "truck");
    window.lucide?.createIcons();
  }

  function renderCotacoes() {
    if (!dadosProntos) return;
    const fornecedor = $("cotacaoFiltroFornecedor").value;
    const situacao = $("cotacaoFiltroSituacao").value;
    const busca = normalizar($("buscaCotacao").value.trim());
    const contatos = new Map(lista.map(item => [item.id, item]));
    const podeEditar = api.pode("editar");

    const linhas = orcamentos.filter(item => {
      if (fornecedor && item.fornecedor_id !== fornecedor) return false;
      if (situacao && item.situacao !== situacao) return false;
      return !busca || [item.titulo, item.itens, item.condicoes, contatos.get(item.fornecedor_id)?.nome]
        .some(campo => normalizar(campo).includes(busca));
    }).map(item => {
      const contato = contatos.get(item.fornecedor_id);
      const fornecedorNome = contato?.nome || "Fornecedor";
      const mensagem = "Olá! Poderia enviar uma cotação para os itens abaixo?\n\n" + item.itens +
        "\n\nPor favor, informe o preço, o prazo de entrega e as condições de pagamento.";
      const validade = item.validade ? item.validade.split("-").reverse().join("/") : "";
      const valor = item.valor == null ? "" : dinheiro(item.valor);
      const estado = badge(situacoes[item.situacao], item.situacao === "aprovado" ? "success" : "info");
      const descricao = detalhe(item.itens, "forn-descricao") + detalhe(item.condicoes, "forn-descricao");
      const acoes = (contato?.ativo ? vinculosContato(contato, mensagem, item.titulo) : "") +
        (podeEditar ? botao("editarCotacao", item, "Editar cotação", "pencil") : "");
      if (visao === "lista") {
        return `<tr>
          <td class="produto-tabela-nome">${nomeCadastro(item.titulo, "forn-nome-lista")}${descricao}</td>
          <td>${escape(fornecedorNome)}</td><td>${estado}</td>
          <td>${validade || "—"}</td><td class="produto-tabela-preco">${valor || "—"}</td>
          <td class="col-acoes"><div class="produto-actions forn-acoes">${acoes}</div></td>
        </tr>`;
      }
      const detalhes = `<div class="forn-metadados">${estado}${detalhe(valor, "forn-valor")}</div>` +
        detalhe(fornecedorNome) + detalhe(validade ? "Válida até " + validade : "", "cliente-data") + descricao;
      return card(item.titulo, icone("clipboard-list"), detalhes, acoes);
    });
    renderLista($("cotacoesLista"), [
      ["Cotação", "col-item"], ["Fornecedor", ""], ["Situação", "forn-col-situacao"],
      ["Validade", "forn-col-situacao"], ["Valor", "forn-col-situacao"], ["Ações", "col-acoes"]
    ], linhas, orcamentos.length ? "Nenhuma cotação corresponde aos filtros." : "Nenhuma cotação cadastrada.", "Lista de cotações", "clipboard-list");
    window.lucide?.createIcons();
  }

  function atualizarResumo() {
    const resumo = $("fornResumo");
    if (!dadosProntos) return;
    const ativos = lista.filter(item => item.ativo).length;
    resumo.textContent = aba === "cadastros"
      ? `${lista.length} ${lista.length === 1 ? "fornecedor cadastrado" : "fornecedores cadastrados"} · ${ativos} ${ativos === 1 ? "ativo" : "ativos"}`
      : `${orcamentos.length} ${orcamentos.length === 1 ? "cotação cadastrada" : "cotações cadastradas"}`;
    $("fornTotal").textContent = lista.length;
    $("fornTotalCotacoes").textContent = orcamentos.length;
  }

  async function carregar() {
    const atual = ++geracao;
    const filtroAnterior = $("cotacaoFiltroFornecedor").value;
    const categoriaAnterior = $("filtroCategoriaFornecedor").value;
    dadosProntos = false;
    $("fornResumo").textContent = "Carregando cadastros…";
    $("fornTotal").textContent = $("fornTotalCotacoes").textContent = "—";
    lista = [];
    orcamentos = [];
    $("fornecedoresLista").replaceChildren();
    $("cotacoesLista").replaceChildren();
    $("cotacaoFiltroFornecedor").length = $("filtroCategoriaFornecedor").length = 1;
    $("novoFornecedor").disabled = $("novaCotacao").disabled = true;
    if (!api.pode()) {
      $("fornResumo").textContent = "Acesso ao cadastro";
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
      dadosProntos = true;
      const categorias = [...new Set(lista.map(item => item.categoria).filter(Boolean))].sort(ordem.compare);
      categorias.forEach(categoria => $("filtroCategoriaFornecedor").add(new Option(categoria, categoria)));
      if (categorias.includes(categoriaAnterior)) $("filtroCategoriaFornecedor").value = categoriaAnterior;
      $("cotacaoFiltroFornecedor").insertAdjacentHTML("beforeend", opcoesFornecedor(lista));
      if (lista.some(item => item.id === filtroAnterior)) $("cotacaoFiltroFornecedor").value = filtroAnterior;
      atualizarResumo();
      renderFornecedores();
      renderCotacoes();
      $("novoFornecedor").disabled = !api.pode("criar");
      $("novaCotacao").disabled = !api.pode("criar") || !lista.some(item => item.ativo);
      status.textContent = "";
    } catch {
      if (atual === geracao) {
        $("fornResumo").textContent = "Cadastros indisponíveis";
        status.textContent = "Não foi possível carregar os cadastros. Confira a conexão e tente recarregar a página.";
      }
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

  function marcar(botao, ativo) {
    botao.classList.toggle("active", ativo);
    botao.setAttribute("aria-pressed", String(ativo));
  }

  const abas = document.querySelectorAll("[data-forn-aba]");
  abas.forEach(botaoAba => {
    botaoAba.addEventListener("click", () => {
      aba = botaoAba.dataset.fornAba;
      cotacoes.hidden = aba !== "cotacoes";
      cadastros.hidden = aba !== "cadastros";
      document.querySelectorAll("[data-forn-acao-aba]").forEach(acao => {
        acao.hidden = acao.dataset.fornAcaoAba !== aba;
      });
      abas.forEach(b => marcar(b, b === botaoAba));
      atualizarResumo();
    });
  });

  const filtros = document.querySelectorAll("[data-forn-situacao]");
  filtros.forEach(botaoFiltro => {
    botaoFiltro.addEventListener("click", () => {
      filtroSituacao = botaoFiltro.dataset.fornSituacao;
      filtros.forEach(b => marcar(b, b === botaoFiltro));
      renderFornecedores();
    });
  });

  const botoesVisao = document.querySelectorAll("[data-forn-visao]");
  botoesVisao.forEach(botaoVisao => {
    marcar(botaoVisao, botaoVisao.dataset.fornVisao === visao);
    botaoVisao.addEventListener("click", () => {
      visao = botaoVisao.dataset.fornVisao;
      try {
        localStorage.setItem(chaveVisao, visao);
      } catch {
        // A apresentação continua disponível nesta página.
      }
      botoesVisao.forEach(b => marcar(b, b.dataset.fornVisao === visao));
      renderFornecedores();
      renderCotacoes();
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
  $("filtroCategoriaFornecedor").addEventListener("change", renderFornecedores);
  $("ordenarFornecedor").addEventListener("change", renderFornecedores);
  $("buscaCotacao").addEventListener("input", renderCotacoes);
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
