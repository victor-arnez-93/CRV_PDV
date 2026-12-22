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
  let cotacaoEstruturada = null;
  let cotacaoBaseComparativo = null;
  const comparativo = $("cotacaoComparativo");
  const PREFIXO_COTACAO = "CRVQ1:";
  const valorCampo = valor => valor == null ? "" : Number(valor).toFixed(2).replace(".",",");
  const emCentavos = valor => Math.round(Number(valor)*100);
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
      api.todas(() => window.sb.from("produtos").select("id, nome, categoria, codigo, codigo_barras, ativo, controla_estoque")
        .eq("empresa_id", empresa).eq("tipo_item", "produto").order("nome").order("id")),
      api.todas(() => window.sb.from("categorias_catalogo_personalizadas").select("id, nome")
        .eq("empresa_id", empresa).eq("tipo_item", "produto").eq("ativo", true).order("nome").order("id"))
    ]);
    if (empresaCatalogo !== empresa || api.empresa() !== empresa || !api.pode()) return;
    produtosCatalogo = produtos.value || [];
    categoriasPersonalizadas = personalizadas.value || [];
    if (produtos.status === "rejected" || personalizadas.status === "rejected") empresaCatalogo = null;
    if (fornecedorDialog.open) preencherCategoriasCadastro($("fornCampo-categoria").value);
    if (cotacaoDialog.open) { sugerirCotacao(); preencherProdutosCotacao(); }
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

  // Usa o campo de itens já persistido pela RPC existente; cotações antigas continuam legíveis.
  function lerCotacao(item) {
    if (!String(item?.itens || "").startsWith(PREFIXO_COTACAO)) return null;
    try {
      const q = JSON.parse(item.itens.slice(PREFIXO_COTACAO.length));
      if (typeof q.g !== "string" || !Array.isArray(q.i) || !q.i.length ||
          q.i.some(i => !Array.isArray(i) || typeof i[0]!=="string" || typeof i[1]!=="string" || !Number.isInteger(i[2]) || i[2]<=0 || !(i[3]===null || Number.isFinite(i[3]) && i[3]>=0))) return null;
      if (![q.f,q.d].every(v=>Number.isFinite(v)&&v>=0)) return null;
      return q;
    } catch { return null; }
  }
  function mesmaCesta(a,b) {
    const chave = q => JSON.stringify(q.i.map(i=>[i[0],i[2]]).sort((x,y)=>x[0].localeCompare(y[0])));
    return a && b && a.g === b.g && chave(a) === chave(b);
  }
  function totalCotacao(q) {
    if (!q?.i.length || q.i.some(i=>i[3]===null || !Number.isFinite(i[3]) || i[3]<0)) return null;
    return q.i.reduce((t,i)=>t+emCentavos(i[3])*i[2],0)+emCentavos(q.f)-emCentavos(q.d);
  }
  function propostaComparavel(p) {
    const total=totalCotacao(lerCotacao(p));
    return ["recebido","aprovado"].includes(p.situacao) &&
      (!p.validade || p.validade>=api.dataLocal.format(new Date())) &&
      Number.isSafeInteger(total) && total>=0;
  }
  function propostasDaCotacao(item) {
    const q = lerCotacao(item);
    return q ? orcamentos.filter(p=>mesmaCesta(q,lerCotacao(p))) : [];
  }
  function textoItens(item) {
    const q = lerCotacao(item);
    return q ? q.i.map(i=>`${i[2]} × ${i[1]}${i[3]==null?"":" · "+dinheiro(i[3])+"/un."}`).join("\n") : item.itens;
  }
  function preencherProdutosCotacao() {
    const busca = normalizar($("cotacaoBuscaProduto").value);
    const sel = $("cotacaoProduto");
    const anterior = sel.value;
    sel.replaceChildren(new Option("Selecione um produto",""));
    produtosCatalogo.filter(p=>p.ativo && p.controla_estoque && [p.nome,p.codigo,p.codigo_barras].some(v=>normalizar(v).includes(busca))).slice(0,100)
      .forEach(p=>sel.add(new Option(p.nome+" · "+(p.codigo_barras||p.codigo||"Sem código"),p.id)));
    if ([...sel.options].some(o=>o.value===anterior)) sel.value=anterior;
  }
  function renderItensCotacao() {
    const q = cotacaoEstruturada;
    if (!q) return;
    $("cotacaoAdicionarItens").hidden = q.bloqueado;
    $("cotacaoItensLista").innerHTML = q.i.length ? q.i.map((i,n)=>`<div class="cotacao-item-row" data-index="${n}">
      <strong>${escape(i[1])}</strong>
      <label class="input-group"><span class="input-label">Qtd.</span><input class="input" type="number" min="1" max="999999" step="1" data-qtd value="${i[2]}" ${q.bloqueado?"readonly":""}></label>
      <label class="input-group"><span class="input-label">Preço un. (R$)</span><input class="input" inputmode="decimal" data-preco value="${escape(valorCampo(i[3]))}" placeholder="Aguardando"></label>
      <span data-subtotal>${i[3]==null?"—":dinheiro(i[2]*i[3])}</span>
      ${q.bloqueado?"":'<button class="btn-ghost" type="button" data-remover aria-label="Remover produto">×</button>'}
    </div>`).join(""):'<p class="forn-status">Adicione os produtos que deseja cotar.</p>';
    atualizarTotalCotacao();
  }
  function lerFormularioCotacao() {
    if (!cotacaoEstruturada) return null;
    const q = cotacaoEstruturada;
    const linhas = [...$("cotacaoItensLista").querySelectorAll("[data-index]")];
    q.i = q.i.map((i,n)=>{
      const linha = linhas[n];
      const qtd = Number(linha.querySelector("[data-qtd]").value), preco = api.campoValor(linha.querySelector("[data-preco]").value);
      return [i[0],i[1],qtd,preco];
    });
    q.f = api.campoValor($("cotacaoFrete").value) ?? 0;
    q.d = api.campoValor($("cotacaoDesconto").value) ?? 0;
    q.e = $("cotacaoEntrega").value.trim();
    q.p = $("cotacaoPagamento").value.trim();
    return q;
  }
  function atualizarTotalCotacao() {
    const q = lerFormularioCotacao();
    if (!q) return;
    const total = totalCotacao(q);
    $("cotacaoTotalCalculado").textContent = total==null || !Number.isFinite(total) || total<0 ? "—" : dinheiro(total/100);
    cotacaoForm.elements.valor.value = total==null || !Number.isFinite(total) || total<0 ? "" : valorCampo(total/100);
    $("cotacaoItensLista").querySelectorAll("[data-index]").forEach((linha,n)=>{
      const i=q.i[n]; linha.querySelector("[data-subtotal]").textContent=Number.isFinite(i[3]) && Number.isInteger(i[2]) && i[2]>0 ? dinheiro(i[2]*i[3]) : "—";
    });
  }
  function iniciarCotacaoEstruturada(item, base) {
    const q = lerCotacao(item);
    const legado = Boolean(item && !q);
    $("cotacaoEstruturada").hidden = legado;
    $("cotacaoLegadoItens").hidden = $("cotacaoLegadoValor").hidden = !legado;
    cotacaoForm.elements.itens.required = legado;
    cotacaoForm.elements.titulo.readOnly = Boolean(base || q);
    cotacaoEstruturada = legado ? null : q ? {...q, bloqueado:true} : base ?
      {g:base.g,i:base.i.map(i=>[i[0],i[1],i[2],null]),f:0,d:0,e:"",p:"",bloqueado:true} :
      {g:crypto.randomUUID(),i:[],f:0,d:0,e:"",p:"",bloqueado:false};
    if (legado) return;
    $("cotacaoBuscaProduto").value="";
    preencherProdutosCotacao();
    $("cotacaoFrete").value=valorCampo(cotacaoEstruturada.f);
    $("cotacaoDesconto").value=valorCampo(cotacaoEstruturada.d);
    $("cotacaoEntrega").value=cotacaoEstruturada.e||"";
    $("cotacaoPagamento").value=cotacaoEstruturada.p||"";
    renderItensCotacao();
  }
  $("cotacaoBuscaProduto").addEventListener("input",preencherProdutosCotacao);
  $("cotacaoAddItem").addEventListener("click",()=>{
    const q=lerFormularioCotacao();
    const p=produtosCatalogo.find(p=>p.id===$("cotacaoProduto").value);
    if (!q || q.bloqueado || !p || q.i.some(i=>i[0]===p.id)) return;
    q.i.push([p.id,p.nome,1,null]);
    renderItensCotacao();
  });
  $("cotacaoItensLista").addEventListener("input",atualizarTotalCotacao);
  $("cotacaoItensLista").addEventListener("click",event=>{
    const b=event.target.closest("[data-remover]");
    const q=lerFormularioCotacao();
    if (!b || !q || q.bloqueado) return;
    q.i.splice(Number(b.closest("[data-index]").dataset.index),1);renderItensCotacao();
  });
  ["cotacaoFrete","cotacaoDesconto"].forEach(id=>$(id).addEventListener("input",atualizarTotalCotacao));

  function adicionarProposta(item) {
    const base = lerCotacao(item);
    if (!base || !api.pode("criar")) return;
    const usados = new Set(propostasDaCotacao(item).map(p=>p.fornecedor_id));
    const disponiveis = lista.filter(f=>f.ativo && !usados.has(f.id));
    if (!disponiveis.length) { status.textContent="Não há outro fornecedor ativo disponível para esta cotação."; return; }
    if (comparativo.open) comparativo.close();
    abrir(cotacaoForm,null,"",item);
  }
  function abrirComparativo(item) {
    const base = lerCotacao(item);
    if (!base || !api.pode()) return;
    cotacaoBaseComparativo=item;
    const propostas=propostasDaCotacao(item);
    const elegiveis=propostas.filter(propostaComparavel);
    const menor=elegiveis.length?Math.min(...elegiveis.map(p=>totalCotacao(lerCotacao(p)))):null;
    const maior=elegiveis.length?Math.max(...elegiveis.map(p=>totalCotacao(lerCotacao(p)))):null;
    const fornecedor=p=>lista.find(f=>f.id===p.fornecedor_id)?.nome||"Fornecedor";
    $("cotacaoComparativoTitulo").textContent=item.titulo;
    $("cotacaoComparativoSub").textContent=`${base.i.length} produto(s) · ${propostas.length} proposta(s)`+(elegiveis.length>1?` · Diferença entre maior e menor: ${dinheiro((maior-menor)/100)}`:"");
    const tabela=`<div class="forn-tabela cotacao-comparativo-scroll"><table><thead><tr><th>Produto / condição</th>${propostas.map(p=>`<th>${escape(fornecedor(p))}</th>`).join("")}</tr></thead><tbody>
      ${base.i.map(i=>{
        const precos=elegiveis.map(p=>lerCotacao(p).i.find(r=>r[0]===i[0])?.[3]).filter(v=>v!=null);
        const baixo=precos.length?Math.min(...precos):null;
        return `<tr><th>${escape(i[1])}<br><small>${i[2]} un.</small></th>${propostas.map(p=>{
          const r=lerCotacao(p).i.find(r=>r[0]===i[0]);
          return `<td>${r[3]==null?"—":dinheiro(r[3])+"/un."+" · "+dinheiro(r[3]*r[2])}${precos.length>1 && r[3]===baixo && elegiveis.includes(p)?'<small class="cotacao-melhor">Menor unitário</small>':""}</td>`;
        }).join("")}</tr>`;
      }).join("")}
      ${[["Frete",q=>dinheiro(q.f)],["Desconto",q=>dinheiro(q.d)],["Pagamento",q=>q.p||"—"],["Entrega",q=>q.e||"—"]].map(([nome,fn])=>`<tr><th>${nome}</th>${propostas.map(p=>`<td>${escape(fn(lerCotacao(p)))}</td>`).join("")}</tr>`).join("")}
      <tr><th>Total final</th>${propostas.map(p=>{const total=totalCotacao(lerCotacao(p));return `<td><strong>${total==null?"—":dinheiro(total/100)}</strong>${elegiveis.length>1 && elegiveis.includes(p)&&total===menor?'<small class="cotacao-melhor">Menor total</small>':""}</td>`;}).join("")}</tr>
      <tr><th>Situação / validade</th>${propostas.map(p=>`<td>${escape(situacoes[p.situacao]||p.situacao)}<br><small>${escape(p.validade?.split("-").reverse().join("/")||"Sem validade")}</small></td>`).join("")}</tr>
      <tr><th>Condições adicionais</th>${propostas.map(p=>`<td>${escape(p.condicoes||"—")}</td>`).join("")}</tr>
      <tr><th>Solicitar cotação</th>${propostas.map(p=>{
        const contato=lista.find(f=>f.id===p.fornecedor_id);
        const mensagem="Olá! Gostaria de cotar os seguintes produtos:\n"+base.i.map(i=>i[2]+" × "+i[1]).join("\n")+"\nInforme preço unitário, frete, desconto, prazo e condições de pagamento.";
        return `<td>${contato?.ativo ? vinculosContato(contato,mensagem,p.titulo) || "Sem contato" : "—"}</td>`;
      }).join("")}</tr>
      <tr><th>Receber produtos</th>${propostas.map(p=>{
        const q=lerCotacao(p);
        if(p.situacao!=="aprovado" || !propostaComparavel(p) || !api.pode("editar") || !window.crvOperadorPodeEspecial?.("movimentar_estoque") || !window.crvFeatureAtiva?.("estoque_operacional")) return "<td>—</td>";
        return `<td>${q.i.map(i=>{
          const qs=new URLSearchParams({entradaCompra:i[0],cotacaoFornecedor:p.fornecedor_id,cotacaoQuantidade:String(i[2]),cotacaoCusto:String(i[3]),cotacaoRef:p.id});
          return `<a class="btn-ghost cotacao-receber-link" href="produtos.html?${escape(qs.toString())}">${escape(i[1])}</a>`;
        }).join("")}</td>`;
      }).join("")}</tr>
      <tr><th>Proposta</th>${propostas.map(p=>`<td>${api.pode("editar")?`<button class="btn-ghost" type="button" data-cotacao-editar="${escape(p.id)}">Editar / aprovar</button>`:"—"}</td>`).join("")}</tr>
    </tbody></table></div><p class="forn-status">Menor preço considera somente propostas recebidas ou aprovadas, completas e não vencidas. O recebimento é confirmado em Produtos, item a item; revise o custo efetivo (incluindo frete/desconto, quando aplicável). Aprovar não movimenta estoque nem registra recebimento. Não repita itens já recebidos.</p>`;
    $("cotacaoComparativoBody").innerHTML=tabela;
    $("cotacaoComparativoAdicionar").hidden=!api.pode("criar") || !lista.some(f=>f.ativo&&!propostas.some(p=>p.fornecedor_id===f.id));
    comparativo.showModal();
    window.lucide?.createIcons();
  }
  $("cotacaoComparativoFechar").onclick=()=>comparativo.close();
  $("cotacaoComparativoAdicionar").onclick=()=>cotacaoBaseComparativo&&adicionarProposta(cotacaoBaseComparativo);
  $("cotacaoComparativoBody").addEventListener("click",e=>{
    const id=e.target.closest("[data-cotacao-editar]")?.dataset.cotacaoEditar;
    const p=orcamentos.find(item=>item.id===id);
    if(!p||!api.pode("editar"))return;
    comparativo.close();abrir(cotacaoForm,p);
  });

  function renderCotacoes() {
    if (!dadosProntos) return;
    const fornecedor = $("cotacaoFiltroFornecedor").value;
    const situacao = $("cotacaoFiltroSituacao").value;
    const busca = normalizar($("buscaCotacao").value);
    const contatos = new Map(lista.map(item => [item.id, item]));
    const podeEditar = api.pode("editar");

    const gruposVistos = new Set();
    const linhas = orcamentos.filter(item => {
      if (fornecedor && item.fornecedor_id !== fornecedor) return false;
      if (situacao && item.situacao !== situacao) return false;
      return !busca || [item.titulo, textoItens(item), item.condicoes, contatos.get(item.fornecedor_id)?.nome]
        .some(campo => normalizar(campo).includes(busca));
    }).filter(item => {
      const q=lerCotacao(item);
      if(!q)return true;
      if(gruposVistos.has(q.g))return false;
      gruposVistos.add(q.g);return true;
    }).map(item => {
      const contato = contatos.get(item.fornecedor_id);
      const estruturada = lerCotacao(item);
      const propostas = estruturada ? propostasDaCotacao(item) : [];
      const quantidadePropostas = propostas.length;
      const fornecedorNome = estruturada ? propostas.map(p=>contatos.get(p.fornecedor_id)?.nome||"Fornecedor").join(", ") : contato?.nome || "Fornecedor";
      const validade = estruturada ? "Por proposta" : item.validade ? item.validade.split("-").reverse().join("/") : "";
      const comparaveis=propostas.filter(propostaComparavel);
      const menor=comparaveis.length?Math.min(...comparaveis.map(p=>totalCotacao(lerCotacao(p))))/100:null;
      const valor = estruturada ? (menor==null?"Aguardando preços":"Menor: "+dinheiro(menor)) : dinheiro(item.valor);
      const estado = estruturada ? badge(propostas.some(p=>p.situacao==="aprovado")?"Aprovada":comparaveis.length+" proposta(s) válida(s)", propostas.some(p=>p.situacao==="aprovado")?"success":"info") : badge(situacoes[item.situacao], item.situacao === "aprovado" ? "success" : "info");
      const acoes = botao("verCotacao", item, estruturada ? "Comparar propostas" : "Ver cotação", estruturada ? "chart-no-axes-combined" : "eye") +
        (estruturada && api.pode("criar") ? botao("adicionarProposta",item,"Adicionar proposta de outro fornecedor","plus") : "") +
        (podeEditar && !estruturada ? botao("editarCotacao", item, "Editar cotação", "pencil") : "");
      if (visao === "lista") {
        return `<tr>
          <td class="produto-tabela-nome"><strong>${escape(item.titulo)}</strong><small>${escape(fornecedorNome)}${estruturada ? " · "+quantidadePropostas+" proposta(s)" : " · Registro anterior"}</small></td>
          <td>${estado}</td><td>${escape(validade || "—")}</td>
          <td class="produto-tabela-preco">${valor}</td>
          <td class="col-acoes"><div class="produto-actions">${acoes}</div></td>
        </tr>`;
      }
      const corpo = `<div class="produto-custo-info">${escape(fornecedorNome)}${estruturada ? " · "+quantidadePropostas+" proposta(s)" : " · Registro anterior"}</div>` +
        (estruturada || item.valor != null ? `<div class="produto-preco">${valor}</div>` : "");
      return card(item.titulo, "Cotação", "clipboard-list", "", corpo, estado, acoes);
    });
    renderLista($("cotacoesLista"), [
      ["Cotação", "col-item"], ["Situação", "forn-col-situacao"], ["Validade", ""], ["Valor / menor total", ""], ["Ações", "col-acoes"]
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
    if (lerCotacao(item)) return abrirComparativo(item);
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
    const totalCotacoes = new Set(orcamentos.map(o=>lerCotacao(o)?.g||o.id)).size;
    resumo.textContent = aba === "cadastros"
      ? `${lista.length} ${lista.length === 1 ? "fornecedor cadastrado" : "fornecedores cadastrados"} · ${ativos} ${ativos === 1 ? "ativo" : "ativos"}`
      : `${totalCotacoes} ${totalCotacoes === 1 ? "cotação cadastrada" : "cotações cadastradas"} · ${orcamentos.length} proposta(s)`;
    $("fornTotal").textContent = lista.length;
    $("fornTotalCotacoes").textContent = totalCotacoes;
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

  function abrir(form, item, fornecedorId = "", baseItem = null) {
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
      const usados = baseItem ? new Set(propostasDaCotacao(baseItem).map(p=>p.fornecedor_id)) : new Set();
      const fornecedores = lista.filter(f => (f.ativo && !usados.has(f.id)) || f.id === item?.fornecedor_id);
      form.elements.fornecedor_id.disabled = false;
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
      if (baseItem) form.elements.titulo.value=baseItem.titulo;
      iniciarCotacaoEstruturada(item,lerCotacao(baseItem));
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
      if (cotacaoEstruturada) {
        const q = lerFormularioCotacao();
        if (!q.i.length || q.i.some(i=>!Number.isInteger(i[2])||i[2]<1||i[2]>999999||Number.isNaN(i[3])) || !Number.isFinite(q.f) || !Number.isFinite(q.d)) {
          formStatus.textContent="Adicione produtos e informe quantidades inteiras e preços válidos (ex.: 12,50).";return;
        }
        const total=totalCotacao(q);
        if (total!=null && (!Number.isSafeInteger(total)||total<0||total>999999999999)) {formStatus.textContent="Confira o valor total e o desconto.";return;}
        if (["recebido","aprovado"].includes(dados.situacao) && total==null) {formStatus.textContent="Informe todos os preços para marcar como recebida ou aprovada.";return;}
        const {g,i,f,d,e,p}=q;
        dados.itens=PREFIXO_COTACAO+JSON.stringify({g,i,f,d,e,p});
        if (dados.itens.length>1000) {formStatus.textContent="Esta proposta excede o limite de itens do cadastro atual. Divida a cotação em grupos menores.";return;}
        dados.valor=total==null?null:total/100;
      } else dados.valor = api.campoValor(dados.valor);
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
    if (acao.dataset.acao === "adicionarProposta") adicionarProposta(item);
  });
  document.addEventListener("crv:permissoes-prontas", carregar);
  document.addEventListener("crv:operador-alterado", () => {
    [fornecedorDialog, cotacaoDialog, historico, detalheDialog, comparativo].forEach(dialogo => { if (dialogo.open) dialogo.close(); });
    registro = consultaHistorico = cotacaoEstruturada = cotacaoBaseComparativo = null;
    empresaCatalogo = null; produtosCatalogo = [];
    carregar();
  });
})();
