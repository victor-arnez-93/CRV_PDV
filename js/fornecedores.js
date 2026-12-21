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
  const detalheDialog = $("fornDetalhe");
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
  const limpaDocumento = texto => String(texto ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const opcoesSituacao = Object.entries(situacoes).map(([valor, rotulo]) => '<option value="' + valor + '">' + rotulo + "</option>").join("");
  $("cotacaoFiltroSituacao").insertAdjacentHTML("beforeend", opcoesSituacao);
  cotacaoForm.elements.situacao.innerHTML = opcoesSituacao;

  const categoriasCatalogo = window.crvCategoriasCatalogo;
  const outraCategoria = "__outra__";
  let produtosCatalogo = [];
  let categoriasPersonalizadas = [];
  let empresaCatalogo = null;

  function rotuloCategoria(valor) {
    const categoria = String(valor ?? "").trim();
    return categoria && Object.hasOwn(categoriasCatalogo.rotulos, categoria)
      ? categoriasCatalogo.rotulos[categoria]
      : categoria;
  }

  function formatarBlocos(valor, tamanhos, separadores) {
    let inicio = 0;
    const blocos = [];
    tamanhos.forEach((tamanho, indice) => {
      const bloco = valor.slice(inicio, inicio + tamanho);
      if (bloco) blocos.push((indice ? separadores[indice - 1] : "") + bloco);
      inicio += tamanho;
    });
    return blocos.join("");
  }

  function mascaraCnpj(valor) {
    return formatarBlocos(limpaDocumento(valor), [2, 3, 3, 4, 2], [".", ".", "/", "-"]);
  }

  function mascaraCpf(valor) {
    return formatarBlocos(digitos(valor), [3, 3, 3, 2], [".", ".", "-"]);
  }

  function mascaraRg(valor) {
    const rg = limpaDocumento(valor);
    return /^\d{0,8}(?:[0-9X])?$/.test(rg)
      ? formatarBlocos(rg, [2, 3, 3, 1], [".", ".", "-"])
      : rg.slice(0, 20);
  }

  function normalizarTelefone(valor) {
    const texto = String(valor ?? "").trim();
    const numero = digitos(texto).slice(0, 15);
    if (!numero) return texto.startsWith("+") ? "+" : "";
    if (texto.startsWith("+") || (numero.startsWith("55") && numero.length > 11)) return "+" + numero;
    return numero.slice(0, 11);
  }

  function mascaraTelefone(valor) {
    const contato = normalizarTelefone(valor);
    if (contato.startsWith("+") && !contato.startsWith("+55")) return contato;
    const internacional = contato.startsWith("+55");
    const local = contato.slice(internacional ? 3 : 0);
    const prefixo = internacional ? "+55" : "";
    if (!local) return prefixo;
    const ddd = local.slice(0, 2);
    const linha = local.slice(2);
    const meio = linha.length === 9 ? 5 : 4;
    return (prefixo ? prefixo + " " : "") + (linha
      ? `(${ddd}) ${linha.slice(0, meio)}${linha.length > meio ? "-" + linha.slice(meio) : ""}`
      : `(${ddd}`);
  }

  function mascaraValor(valor) {
    const texto = String(valor || "").replace(/[^\d,]/g, "");
    const [inteiro, ...decimal] = texto.split(",");
    if (!texto) return "";
    const unidade = (inteiro.replace(/^0+(?=\d)/, "").slice(0, 10) || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return decimal.length ? unidade + "," + decimal.join("").slice(0, 2) : unidade;
  }

  function aplicarMascara(campo, formatar, caractere = /[A-Z0-9+]/gi) {
    campo.value = formatar(campo.value);
    campo.addEventListener("input", () => {
      const valor = campo.value;
      const cursor = campo.selectionStart ?? valor.length;
      const esquerda = (valor.slice(0, cursor).match(caractere) || []).length;
      const formatado = formatar(valor);
      if (formatado === valor) return;
      campo.value = formatado;
      if (cursor === valor.length) return;
      let posicao = 0;
      let restantes = esquerda;
      while (restantes > 0 && posicao < formatado.length) {
        if (formatado[posicao].match(caractere)) restantes--;
        posicao++;
      }
      campo.setSelectionRange(posicao, posicao);
    });
  }

  const camposForn = fornecedorForm.elements;
  aplicarMascara(camposForn.cnpj, mascaraCnpj);
  aplicarMascara(camposForn.cpf, mascaraCpf);
  aplicarMascara(camposForn.rg, mascaraRg);
  aplicarMascara(camposForn.whatsapp, mascaraTelefone);
  aplicarMascara(cotacaoForm.elements.valor, mascaraValor, /[0-9,]/g);

  function atualizarDocumento() {
    const pessoaFisica = $("fornTipoDocumento").value === "cpf";
    $("fornCnpjGrupo").hidden = pessoaFisica;
    $("fornCpfGrupo").hidden = $("fornRgGrupo").hidden = !pessoaFisica;
    camposForn.cnpj.disabled = pessoaFisica;
    camposForn.cpf.disabled = camposForn.rg.disabled = !pessoaFisica;
  }

  function preencherCategoriasCadastro(selecionada = "") {
    const segmento = window.CRV_CONFIG?.segmento;
    const porSegmento = categoriasCatalogo.porSegmento;
    const sugestoes = [
      ...(Object.hasOwn(porSegmento, segmento) ? porSegmento[segmento] : porSegmento.comercio_geral)
        .filter(categoria => !["outros", "combos", "servicos"].includes(categoria)),
      ...produtosCatalogo.map(item => item.categoria),
      ...categoriasPersonalizadas.map(item => item.nome),
      ...lista.map(item => item.categoria),
      selecionada !== outraCategoria ? selecionada : ""
    ].filter(Boolean);
    const categorias = new Map();
    sugestoes.map(rotuloCategoria).filter(Boolean).forEach(categoria => categorias.set(normalizar(categoria), categoria));
    const select = $("fornCampo-categoria");
    select.replaceChildren(new Option("Selecione uma categoria", ""));
    [...categorias.values()].sort(ordem.compare).forEach(categoria => select.add(new Option(categoria, categoria)));
    select.add(new Option("Outra categoria", outraCategoria));
    select.value = selecionada === outraCategoria ? outraCategoria : (categorias.get(normalizar(rotuloCategoria(selecionada))) || "");
    atualizarCategoria();
  }

  async function carregarCatalogoFornecedor() {
    const empresa = api.empresa();
    if (!empresa || empresaCatalogo === empresa) return;
    empresaCatalogo = empresa;
    produtosCatalogo = [];
    categoriasPersonalizadas = [];
    const [produtos, personalizadas] = await Promise.allSettled([
      api.todas(() => window.sb.from("produtos").select("id, nome, categoria")
        .eq("empresa_id", empresa).eq("tipo_item", "produto").order("nome").order("id")),
      api.todas(() => window.sb.from("categorias_catalogo_personalizadas").select("id, nome")
        .eq("empresa_id", empresa).eq("tipo_item", "produto").eq("ativo", true).order("nome").order("id"))
    ]);
    if (empresaCatalogo !== empresa || api.empresa() !== empresa || !api.pode()) return;
    produtosCatalogo = produtos.value || [];
    categoriasPersonalizadas = personalizadas.value || [];
    if (produtos.status === "rejected" || personalizadas.status === "rejected") empresaCatalogo = null;
    if (fornecedorDialog.open) preencherCategoriasCadastro($("fornCampo-categoria").value);
    if (cotacaoDialog.open) sugerirCotacao();
  }

  function itensDaCategoria(categoria) {
    const referencia = normalizar(rotuloCategoria(categoria));
    if (!referencia) return [];
    return [...new Set(produtosCatalogo.filter(item => normalizar(rotuloCategoria(item.categoria)) === referencia)
      .map(item => item.nome).filter(Boolean))].slice(0, 3);
  }

  function categoriaDoFormulario() {
    const selecionada = $("fornCampo-categoria").value;
    return selecionada === outraCategoria ? $("fornCategoriaOutra").value.trim() : selecionada;
  }

  function atualizarCategoria() {
    const outra = $("fornCampo-categoria").value === outraCategoria;
    const campo = $("fornCategoriaOutra");
    $("fornCategoriaOutraGrupo").hidden = !outra;
    campo.disabled = !outra;
    campo.required = outra;
    const categoria = categoriaDoFormulario();
    const produtos = itensDaCategoria(categoria);
    camposForn.nome.placeholder = categoria ? `Ex.: Distribuidora · ${categoria}` : "Ex.: Distribuidora de Bebidas";
    camposForn.observacoes.placeholder = produtos.length
      ? `Ex.: Fornece ${produtos.slice(0, 2).join(" e ")}. Informar pedido mínimo e prazo de entrega.`
      : "Ex.: produtos fornecidos, pedido mínimo e dias de entrega.";
  }

  function sugerirCotacao() {
    const fornecedor = lista.find(item => item.id === cotacaoForm.elements.fornecedor_id.value);
    const itens = itensDaCategoria(fornecedor?.categoria);
    cotacaoForm.elements.titulo.placeholder = fornecedor?.categoria
      ? `Ex.: Reposição de ${rotuloCategoria(fornecedor.categoria).toLowerCase()}`
      : "Ex.: Reposição de estoque";
    cotacaoForm.elements.itens.placeholder = itens.length
      ? `Ex.: 24 un. de ${itens[0]}${itens[1] ? "\n12 un. de " + itens[1] : ""}`
      : "Ex.: 24 unidades de um produto e 12 unidades de outro";
  }

  $("fornTipoDocumento").addEventListener("change", atualizarDocumento);
  $("fornCampo-categoria").addEventListener("change", () => {
    atualizarCategoria();
    if (!$("fornCategoriaOutra").disabled) $("fornCategoriaOutra").focus();
  });
  $("fornCategoriaOutra").addEventListener("input", atualizarCategoria);
  cotacaoForm.elements.fornecedor_id.addEventListener("change", sugerirCotacao);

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

  function vinculosContato(item, mensagem = "", nome = item.nome) {
    let telefone = digitos(item.whatsapp);
    if (!String(item.whatsapp || "").trim().startsWith("+") && [10, 11].includes(telefone.length)) telefone = "55" + telefone;
    const texto = mensagem ? "?text=" + encodeURIComponent(mensagem) : "";
    const whatsapp = /^[1-9]\d{9,14}$/.test(telefone)
      ? `<a class="produto-btn" ${rotuloAcao("WhatsApp", nome)} target="_blank" rel="noopener noreferrer"
          href="https://wa.me/${telefone}${texto}">${icone("message-circle")}</a>`
      : "";
    const corpoEmail = mensagem
      ? "?subject=" + encodeURIComponent("Solicitação de cotação") + "&amp;body=" + encodeURIComponent(mensagem)
      : "";
    const email = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(item.email || "")
      ? `<a class="produto-btn" ${rotuloAcao("E-mail", nome)}
          href="mailto:${encodeURIComponent(item.email).replace("%40", "@")}${corpoEmail}">${icone("mail")}</a>`
      : "";
    return whatsapp + email;
  }

  function botao(acao, item, texto, imagem) {
    return `<button class="produto-btn" type="button" data-acao="${acao}" data-id="${escape(item.id)}"
      ${rotuloAcao(texto, item.nome ?? item.titulo)}>${icone(imagem)}</button>`;
  }

  function card(nome, tipo, imagem, categoria, corpo, estado, acoes) {
    return `<article class="produto-card forn-card">
      <div><div class="produto-badges">
        <span class="produto-tipo-badge">${icone(imagem)} ${tipo}</span>
        ${categoria ? `<span class="produto-categoria" title="${escape(categoria)}">${escape(categoria)}</span>` : ""}
      </div></div>
      <div class="produto-nome" title="${escape(nome)}">${escape(nome)}</div>
      ${corpo}
      <div class="produto-footer">
        <div class="forn-estado">${estado}</div>
        <div class="produto-actions">${acoes}</div>
      </div>
    </article>`;
  }

  function badge(texto, cor) {
    return `<span class="badge badge-${cor}">${escape(texto)}</span>`;
  }

  function estadoFornecedor(item, emCard = false) {
    if (!emCard) return badge(item.ativo ? "Ativo" : "Inativo", item.ativo ? "success" : "warning");
    return item.ativo
      ? `<span class="produto-estoque estoque-ok">${icone("circle-check")} <span>Ativo</span></span>`
      : badge("Inativo", "warning");
  }

  function renderLista(alvo, colunas, linhas, mensagemVazia, ariaLabel, imagem) {
    const emLista = visao === "lista" && linhas.length > 0;
    alvo.classList.toggle("modo-lista", emLista);
    if (!linhas.length) {
      alvo.innerHTML = `<div class="forn-vazio">${icone(imagem)}<p>${mensagemVazia}</p></div>`;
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
    const texto = normalizar($("buscaFornecedor").value);
    const numero = /^[\d()./+ -]+$/.test(texto) ? digitos(texto) : "";
    const documento = /^[a-z\d./-]+$/i.test(texto) ? limpaDocumento(texto) : "";
    const categoria = $("filtroCategoriaFornecedor").value;
    const direcao = $("ordenarFornecedor").value === "za" ? -1 : 1;
    const visiveis = lista.filter(item => {
      if (filtroSituacao !== "todos" && item.ativo !== (filtroSituacao === "ativos")) return false;
      if (categoria && rotuloCategoria(item.categoria) !== categoria) return false;
      return !texto || [item.nome, rotuloCategoria(item.categoria), item.contato, item.email, item.whatsapp].some(
        campo => normalizar(campo).includes(texto)
      ) || (documento.length >= 3 && [item.cnpj, item.cpf, item.rg].some(campo => limpaDocumento(campo).includes(documento)))
        || (numero.length >= 3 && digitos(item.whatsapp).includes(numero));
    }).sort((a, b) => direcao * ordem.compare(a.nome, b.nome));

    const podeCriar = api.pode("criar");
    const podeEditar = api.pode("editar");
    const linhas = visiveis.map(item => {
      const categoria = rotuloCategoria(item.categoria);
      const telefone = mascaraTelefone(item.whatsapp);
      const acoes = botao("ver", item, "Ver fornecedor", "eye") +
        botao("historico", item, "Histórico de compras", "history") +
        (item.ativo && podeCriar ? botao("cotar", item, "Nova cotação", "clipboard-plus") : "") +
        (podeEditar ? botao("editar", item, "Editar fornecedor", "pencil") : "");
      if (visao === "lista") {
        const contato = item.contato ? `<strong>${escape(item.contato)}</strong>` : "";
        const telefoneLinha = telefone ? `<span class="forn-telefone">${escape(telefone)}</span>` : "";
        return `<tr class="${item.ativo ? "" : "produto-linha-inativa"}">
          <td class="produto-tabela-nome"><strong>${escape(item.nome)}</strong><small>${escape(categoria || "Sem categoria")}</small></td>
          <td class="forn-contato-linha">${contato || telefoneLinha ? contato + telefoneLinha : "—"}</td>
          <td>${estadoFornecedor(item)}</td>
          <td class="col-acoes"><div class="produto-actions">${acoes}</div></td>
        </tr>`;
      }
      const contato = telefone ? `<span class="produto-custo-info forn-telefone">${icone("phone")} ${escape(telefone)}</span>` : "";
      return card(item.nome, "Fornecedor", "truck", categoria, contato, estadoFornecedor(item, true), acoes);
    });
    renderLista($("fornecedoresLista"), [
      ["Fornecedor", "col-item"], ["Contato", "forn-col-contato"], ["Situação", "forn-col-situacao"], ["Ações", "col-acoes"]
    ], linhas, lista.length ? "Nenhum fornecedor corresponde aos filtros." : "Nenhum fornecedor cadastrado.", "Lista de fornecedores", "truck");
    window.lucide?.createIcons();
  }

  function renderCotacoes() {
    if (!dadosProntos) return;
    const fornecedor = $("cotacaoFiltroFornecedor").value;
    const situacao = $("cotacaoFiltroSituacao").value;
    const busca = normalizar($("buscaCotacao").value);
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
      const validade = item.validade ? item.validade.split("-").reverse().join("/") : "";
      const valor = dinheiro(item.valor);
      const estado = badge(situacoes[item.situacao], item.situacao === "aprovado" ? "success" : "info");
      const acoes = botao("verCotacao", item, "Ver cotação", "eye") +
        (podeEditar ? botao("editarCotacao", item, "Editar cotação", "pencil") : "");
      if (visao === "lista") {
        return `<tr>
          <td class="produto-tabela-nome"><strong>${escape(item.titulo)}</strong><small>${escape(fornecedorNome)}</small></td>
          <td>${estado}</td><td>${escape(validade || "—")}</td>
          <td class="produto-tabela-preco">${valor}</td>
          <td class="col-acoes"><div class="produto-actions">${acoes}</div></td>
        </tr>`;
      }
      const corpo = `<div class="produto-custo-info">${escape(fornecedorNome)}</div>` +
        (item.valor == null ? "" : `<div class="produto-preco">${valor}</div>`);
      return card(item.titulo, "Cotação", "clipboard-list", "", corpo, estado, acoes);
    });
    renderLista($("cotacoesLista"), [
      ["Cotação", "col-item"], ["Situação", "forn-col-situacao"], ["Validade", ""], ["Valor", ""], ["Ações", "col-acoes"]
    ], linhas, orcamentos.length ? "Nenhuma cotação corresponde aos filtros." : "Nenhuma cotação cadastrada.", "Lista de cotações", "clipboard-list");
    window.lucide?.createIcons();
  }

  function mostrarDetalhes(titulo, campos, contatos) {
    $("fornDetalheTitulo").textContent = titulo;
    $("fornDetalheCampos").innerHTML = campos.filter(([, valor]) => valor != null && valor !== "").map(([rotulo, valor]) =>
      `<div><dt>${rotulo}</dt><dd>${escape(valor)}</dd></div>`
    ).join("");
    $("fornDetalheContatos").innerHTML = contatos;
    $("fornDetalheContatos").hidden = !contatos;
    detalheDialog.showModal();
    window.lucide?.createIcons();
  }

  function verFornecedor(item) {
    mostrarDetalhes(item.nome, [
      ["Categoria", rotuloCategoria(item.categoria)], ["Situação", item.ativo ? "Ativo" : "Inativo"],
      ["Contato", item.contato], ["WhatsApp", mascaraTelefone(item.whatsapp)], ["E-mail", item.email],
      ["CNPJ", mascaraCnpj(item.cnpj)], ["CPF", mascaraCpf(item.cpf)], ["RG", mascaraRg(item.rg)],
      ["Observações", item.observacoes]
    ], vinculosContato(item));
  }

  function verCotacao(item) {
    const contato = lista.find(f => f.id === item.fornecedor_id);
    const mensagem = "Olá! Poderia enviar uma cotação para os itens abaixo?\n\n" + item.itens +
      "\n\nPor favor, informe o preço, o prazo de entrega e as condições de pagamento.";
    mostrarDetalhes(item.titulo, [
      ["Fornecedor", contato?.nome], ["Situação", situacoes[item.situacao]],
      ["Validade", item.validade?.split("-").reverse().join("/")], ["Valor", item.valor == null ? "" : dinheiro(item.valor)],
      ["Itens e quantidades", item.itens], ["Condições da proposta", item.condicoes]
    ], contato?.ativo ? vinculosContato(contato, mensagem, item.titulo) : "");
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
    carregarCatalogoFornecedor();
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
      const categorias = [...new Set(lista.map(item => rotuloCategoria(item.categoria)).filter(Boolean))].sort(ordem.compare);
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
    registro = { id: item?.id || crypto.randomUUID(), existente: Boolean(item), form };
    form.reset();
    form.querySelector("[data-status]").textContent = "";
    const titulo = cotacao ? $("cotacaoTitulo") : $("fornecedorTitulo");
    titulo.textContent = cotacao
      ? (item ? "Editar cotação" : "Nova cotação")
      : (item ? "Editar fornecedor" : "Novo fornecedor");
    if (!cotacao) {
      $("fornTipoDocumento").value = item?.cpf || item?.rg ? "cpf" : "cnpj";
      preencherCategoriasCadastro(item?.categoria);
      atualizarDocumento();
    } else {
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
    if (cotacao) {
      sugerirCotacao();
    } else {
      camposForn.cnpj.value = mascaraCnpj(camposForn.cnpj.value);
      camposForn.cpf.value = mascaraCpf(camposForn.cpf.value);
      camposForn.rg.value = mascaraRg(camposForn.rg.value);
      camposForn.whatsapp.value = mascaraTelefone(camposForn.whatsapp.value);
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
    if (salvo?.form !== form || confirmar.disabled || !api.pode(salvo.existente ? "editar" : "criar")) return;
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
      dados.categoria = categoriaDoFormulario();
      dados.cnpj = limpaDocumento(dados.cnpj);
      dados.cpf = digitos(dados.cpf);
      dados.rg = limpaDocumento(dados.rg);
      dados.whatsapp = normalizarTelefone(dados.whatsapp);

      if (dados.cnpj && !/^[A-Z0-9]{12}[0-9]{2}$/.test(dados.cnpj)) {
        formStatus.textContent = "Informe um CNPJ de 14 posições com os dois últimos caracteres numéricos.";
        camposForn.cnpj.focus();
        return;
      }
      if (dados.cpf && dados.cpf.length !== 11) {
        formStatus.textContent = "Informe os 11 dígitos do CPF.";
        camposForn.cpf.focus();
        return;
      }
      if (dados.rg && dados.rg.length < 3) {
        formStatus.textContent = "Confira o número do RG.";
        camposForn.rg.focus();
        return;
      }
      if (dados.whatsapp && !/^(?:[0-9]{10,11}|\+[1-9][0-9]{9,14})$/.test(dados.whatsapp)) {
        formStatus.textContent = "Informe o número com DDD, ou inclua + e o código do país.";
        camposForn.whatsapp.focus();
        return;
      }
    }

    confirmar.disabled = true;
    formStatus.textContent = "Salvando…";
    try {
      const parametros = {
        p_id: salvo.id, p_dados: dados, p_operador_id: api.operador(), p_edicao: salvo.existente
      };
      const { error } = cotacao
        ? await window.sb.rpc("crv_salvar_fornecedor", { ...parametros, p_tipo: "cotacao" })
        : await window.sb.rpc("crv_salvar_cadastro_fornecedor", parametros);
      if (error) throw error;
      if (registro === salvo) {
        form.closest("dialog").close();
        await carregar();
        if (!status.textContent) status.textContent = cotacao ? "Cotação salva." : "Fornecedor salvo.";
      }
    } catch (erro) {
      if (registro === salvo) formStatus.textContent = erro.code === "42501"
        ? "Seu perfil não tem permissão para salvar."
        : (erro.code === "23505" ? "Já existe um fornecedor cadastrado com esse documento."
          : (erro.code === "PGRST202" ? "A atualização do cadastro precisa ser aplicada no Supabase."
          : "Não foi possível salvar. Confira os campos e a conexão antes de tentar novamente."));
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

  [fornecedorDialog, cotacaoDialog, historico, detalheDialog].forEach(dialogo => {
    dialogo.querySelectorAll("[data-fechar]").forEach(b => b.addEventListener("click", () => dialogo.close()));
    dialogo.addEventListener("close", () => {
      if (dialogo.open) return;
      if (dialogo === detalheDialog) {
        $("fornDetalheCampos").replaceChildren();
        $("fornDetalheContatos").replaceChildren();
        return;
      }
      if (dialogo === historico) consultaHistorico = null;
      else {
        if (registro?.form === dialogo.querySelector("form")) registro = null;
        if (dialogo === cotacaoDialog) cotacaoForm.elements.fornecedor_id.disabled = false;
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
    if (acao.dataset.acao === "ver") verFornecedor(item);
    if (acao.dataset.acao === "editar") abrir(fornecedorForm, item);
    if (acao.dataset.acao === "historico") abrirHistorico(item);
    if (acao.dataset.acao === "cotar") abrir(cotacaoForm, null, item.id);
  });
  $("cotacoesLista").addEventListener("click", event => {
    const acao = event.target.closest("[data-acao]");
    const item = orcamentos.find(c => c.id === acao?.dataset.id);
    if (!item || !api.pode()) return;
    if (acao.dataset.acao === "verCotacao") verCotacao(item);
    if (acao.dataset.acao === "editarCotacao") abrir(cotacaoForm, item);
  });
  document.addEventListener("crv:permissoes-prontas", carregar);
  document.addEventListener("crv:operador-alterado", () => {
    [fornecedorDialog, cotacaoDialog, historico, detalheDialog].forEach(dialogo => { if (dialogo.open) dialogo.close(); });
    registro = consultaHistorico = null;
    carregar();
  });
})();
