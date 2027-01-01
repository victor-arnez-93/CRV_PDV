// ======================================================
// CRV PDV - PRODUTOS
// Supabase real + empresa_id + produto_rapido
// ======================================================

// ===== ESTADO =====
const fmt = valor => {
  const numero = Number(valor || 0);

  return numero.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
};

let produtos = [];
let filtroAtivo = "todos";
let tipoAbaAtivo = "produto";
let idExcluir = null;
let comboItensTemporarios = [];
let tipoNegocioProdutos = "";
let categoriasPersonalizadasProdutos = [];
let ajustesCategorias = [], ajustesProntos = false, editandoRotulo = null;
function ajusteDe(tipo,chave) {
  return ajustesCategorias.find(a=>a.tipo===tipo && a.chave===chave);
}
function exibirNoCadastro(tipo,chave) {
  return (ajusteDe(tipo,chave)?.estado || "ativa")==="ativa";
}
async function lerAjustesCategorias(){
  ajustesProntos=false;
  try {
    const {data,error}=await sb.from("crv_catalogo_exibicao").select("tipo,chave,rotulo,grupo,estado,pai").eq("empresa_id",obterEmpresaId());
    if(error) throw error;
    ajustesCategorias=data;
    ajustesProntos=true;
  } catch {logProdutos("Preferências de categorias indisponíveis.","warn");}
}
let produtoEstoqueOriginal = null;
let produtoMovimentacaoSelecionado = null;
let movimentacaoEstoqueEmProcessamento = false;
let requisicaoCompraEstoque = null;
const entradaCompraSolicitada = new URLSearchParams(location.search).get("entradaCompra");
const novaCompraSolicitada = new URLSearchParams(location.search).get("novaCompra") === "1";
const permissoesParaEntradaCompra = (entradaCompraSolicitada || novaCompraSolicitada) ? new Promise(resolve => {
  document.addEventListener("crv:permissoes-prontas", resolve, { once: true });
}) : null;
let consultaFornecedorEstoque = 0;
let visualizacaoProdutos = "cards";
const produtosSelecionadosLista = new Set();
try {
  visualizacaoProdutos = localStorage.getItem("crv-produtos-visualizacao") === "lista" ? "lista" : "cards";
} catch (_) {
  // Mantém a visualização padrão quando o armazenamento não está disponível.
}

function setVisualizacaoProdutos(tipo) {
  visualizacaoProdutos = tipo === "lista" ? "lista" : "cards";
  try {
    localStorage.setItem("crv-produtos-visualizacao", visualizacaoProdutos);
  } catch (_) {
    // O alternador continua funcional nesta sessão.
  }
  renderProdutos();
}

function podeEditarProdutosEmMassa() {
  return typeof crvOperadorPodeModulo === "function"
    && typeof crvOperadorPodeEspecial === "function"
    && crvOperadorPodeModulo("produtos", "editar")
    && crvOperadorPodeEspecial("editar_produtos_em_massa");
}

async function confirmarPermissaoAtualProdutos(acao, especiais = []) {
  const operadorId = sessionStorage.getItem("CRV_OPERADOR_ID");
  if (!sistemaOnline()) return false;
  if (!operadorId) return true;

  const empresaId = obterEmpresaId();
  if (!empresaId) return false;

  try {
    const { data: operador, error: erroOperador } = await sb
      .from("operadores_internos")
      .select("id, perfil, ativo")
      .eq("id", operadorId)
      .eq("empresa_id", empresaId)
      .maybeSingle();
    if (erroOperador || !operador?.ativo) return false;
    if (operador.perfil === "admin") return true;

    const { data: modulo, error: erroModulo } = await sb
      .from("operador_permissoes")
      .select("pode_criar, pode_editar, pode_excluir")
      .eq("empresa_id", empresaId)
      .eq("operador_id", operadorId)
      .eq("modulo_codigo", "produtos")
      .maybeSingle();
    if (erroModulo || modulo?.[`pode_${acao}`] !== true) return false;
    if (!especiais.length) return true;

    const { data: permissoes, error: erroEspeciais } = await sb
      .from("operador_permissoes_especiais")
      .select("permissao, permitido")
      .eq("empresa_id", empresaId)
      .eq("operador_id", operadorId)
      .in("permissao", especiais);
    if (erroEspeciais) return false;
    return especiais.every(permissao => permissoes?.some(
      item => item.permissao === permissao && item.permitido === true
    ));
  } catch (erro) {
    console.warn("[PRODUTOS] Não foi possível conferir as permissões.", erro);
    return false;
  }
}

function atualizarControlesEdicaoMassaProdutos() {
  const botao = document.getElementById("btnEdicaoMassa");
  if (botao) {
    botao.hidden = !podeEditarProdutosEmMassa();
    const texto = botao.querySelector("span");
    if (texto) texto.textContent = produtosSelecionadosLista.size
      ? `Edição em massa (${produtosSelecionadosLista.size})`
      : "Edição em massa";
  }
}

function tipoEstoqueEdicaoMassa(tipo) {
  return ["entrada", "saida", "ajuste"].includes(tipo);
}

function resultadoEdicaoMassa(item, tipo, valor) {
  const atual = Number(tipo === "preco" ? item.preco : tipo === "preco_custo" ? item.preco_custo : item.estoque || 0);
  const proximo = tipo === "entrada" ? atual + valor : tipo === "saida" ? atual - valor : valor;
  return { atual, proximo };
}

function confirmarEdicaoMassaProdutos(resumo) {
  return crvConfirmarAcao({
    titulo: "Confirmar edição em massa",
    mensagem: resumo,
    acao: "Confirmar edição"
  });
}

function combinaBuscaMassa(item,busca,sugerir=true){
  const termo=chaveCategoria(busca);
  const nome=chaveCategoria(item.nome);
  if([nome,item.codigo,item.codigo_barras].some(v=>chaveCategoria(v).includes(termo))) return true;
  return sugerir && ["refri","refris","refrigerante","refrigerantes"].includes(termo) &&
    categoriasInteligentesProdutos.refrigerantes.some(v=>nome.includes(chaveCategoria(v)));
}

function mudarCategoriaMassa(item,alvo,empresa){
  let q=sb.from("produtos").update({categoria:alvo,updated_at:new Date().toISOString()})
    .eq("empresa_id",empresa).eq("id",item.id).eq("tipo_item","produto");
  q=item.categoria?q.eq("categoria",item.categoria):q.or('categoria.is.null,categoria.eq.""');
  return q.select("id").maybeSingle();
}

async function abrirEdicaoMassaProdutos() {
  if (!podeEditarProdutosEmMassa()) return;
  if (!sistemaOnline()) {
    await abrirAlertaProduto({ titulo: "Conexão necessária", mensagem: "A edição em massa exige conexão com o Supabase." });
    return;
  }
  await carregarProdutos();
  const idsAtuais = new Set(produtos.map(item => String(item.id)));
  const selecionados = new Set([...produtosSelecionadosLista].filter(id => idsAtuais.has(id)));
  let filtroModal = "todos";
  const categoriasModal = [...new Set(produtos.map(item => String(item.categoria || "").trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  const dialogo = document.createElement("dialog");
  dialogo.className = "modal-edicao-massa-produtos";
  dialogo.setAttribute("aria-labelledby", "edicaoMassaTitulo");
  dialogo.innerHTML = `
    <form id="edicaoMassaForm">
      <header class="edicao-massa-cabecalho">
        <div>
          <h3 id="edicaoMassaTitulo">Edição em massa</h3>
          <p>Escolha os itens e uma alteração para aplicar a todos.</p>
        </div>
        <button type="button" class="edicao-massa-fechar" data-cancelar aria-label="Fechar edição em massa"><i data-lucide="x" width="18" height="18"></i></button>
      </header>
      <div class="edicao-massa-corpo">
        <section class="edicao-massa-secao" aria-label="Selecionar itens">
          <h4>1. Itens</h4>
          <input id="edicaoMassaBusca" class="input" type="search" placeholder="Buscar por nome ou código" autocomplete="off" />
          <div class="edicao-massa-filtros" role="group" aria-label="Filtrar itens">
            <button type="button" class="active" data-filtro-massa="todos">Todos</button>
            <button type="button" data-filtro-massa="ativos">Ativos</button>
            <button type="button" data-filtro-massa="rapidos">Rápidos</button>
            <button type="button" data-filtro-massa="baixo">Baixo estoque</button>
            <button type="button" data-filtro-massa="zerado">Sem estoque</button>
          </div>
          <select id="edicaoMassaCategoria" class="input" aria-label="Filtrar por categoria"><option value="">Todas as categorias</option>${categoriasModal.map(categoria => `<option value="${escaparHTMLProduto(categoria)}">${escaparHTMLProduto(categoriaLabel[categoria] || categoria)}</option>`).join("")}</select>
          <div class="edicao-massa-lista" id="edicaoMassaLista"></div>
          <div class="edicao-massa-selecao"><button type="button" class="btn-ghost" id="edicaoMassaSelecionarVisiveis">Selecionar todos</button><button type="button" class="btn-ghost" id="edicaoMassaLimpar">Limpar seleção</button></div>
        </section>
        <section class="edicao-massa-secao" aria-label="Definir alteração">
          <h4>2. Alteração</h4>
          <label for="edicaoMassaTipo">O que alterar <span class="edicao-massa-obrigatorio">*</span></label>
          <select id="edicaoMassaTipo" class="input" required>
            <option value="preco">Preço de venda</option>
            <option value="categoria">Reclassificar produtos</option>
            <option value="preco_custo">Preço de custo</option>
            <option value="entrada">Entrada manual (sem compra)</option>
            <option value="saida">Saída do estoque</option>
            <option value="ajuste">Definir estoque final</option>
          </select>
          <label for="destinoCategoria" hidden>Categoria de destino *</label>
          <select class="input" id="destinoCategoria" hidden disabled required></select>
          <div id="previaCategoria" hidden></div>
          <label for="edicaoMassaValor" id="edicaoMassaValorLabel">Novo preço de venda <span class="edicao-massa-obrigatorio">*</span></label>
          <input id="edicaoMassaValor" class="input input-money" inputmode="decimal" placeholder="Ex.: 7,00" autocomplete="off" required />
          <label for="edicaoMassaMotivo">Motivo <span class="edicao-massa-obrigatorio">*</span></label>
          <textarea id="edicaoMassaMotivo" class="input" rows="3" minlength="3" maxlength="240" placeholder="Ex.: reajuste do fornecedor" required></textarea>
          <p class="edicao-massa-ajuda" id="edicaoMassaAjuda">O mesmo valor será aplicado aos itens selecionados.</p>
        </section>
      </div>
      <footer class="edicao-massa-rodape">
        <div id="edicaoMassaResumo" aria-live="polite">Nenhum item selecionado.</div>
        <div class="edicao-massa-acoes"><button type="button" class="btn-ghost" data-cancelar>Cancelar</button><button type="submit" class="btn-secondary"><span>Confirmar alterações</span></button></div>
      </footer>
    </form>`;
  document.body.appendChild(dialogo);
  let processando = false;
  dialogo.addEventListener("close", () => dialogo.remove(), { once: true });
  dialogo.addEventListener("cancel", event => {
    if (processando) event.preventDefault();
  });
  const campo = seletor => dialogo.querySelector(seletor);
  const tipoAtual = () => campo("#edicaoMassaTipo").value;
  campo("#edicaoMassaValor").addEventListener("input", event => {
    const input = event.currentTarget;
    if (!tipoEstoqueEdicaoMassa(tipoAtual())) {
      input.value = formatarMoedaInput(input.value);
      return;
    }
    const invalido = /[^0-9.]/.test(input.value) || input.value.replace(/\./g, "").length > LIMITE_DIGITOS_ESTOQUE;
    input.setCustomValidity(invalido ? "Use uma quantidade inteira de até seis dígitos." : "");
    if (!invalido) input.value = formatarEstoqueInput(input.value);
  });
  const destino=campo("#destinoCategoria");
  const ehCategoria=()=>tipoAtual()==="categoria";
  const podeMover=item=>obterTipoItemProduto(item)==="produto" && item.categoria!=="combos";
  const destinos=()=>obterCategoriasDoTipoItem("produto").filter(v=>!["combos","outros"].includes(v)).sort((a,b)=>rotulo(a).localeCompare(rotulo(b),"pt-BR"));
  const rotulo=v=>v?categoriaParaExibir(v,"produto"):"Sem categoria";
  const elegiveis = () => produtos.filter(item => ehCategoria()?podeMover(item):!tipoEstoqueEdicaoMassa(tipoAtual()) || itemControlaEstoque(item));
  const filtrados = () => {
    const busca = campo("#edicaoMassaBusca").value.toLocaleLowerCase("pt-BR").trim();
    const categoria = campo("#edicaoMassaCategoria").value;
    return elegiveis().filter(item => {
      if (categoria && String(item.categoria || "") !== categoria) return false;
      if (!combinaBuscaMassa(item,busca,ehCategoria())) return false;
      if (filtroModal === "ativos") return item.ativo === true;
      if (filtroModal === "rapidos") return item.produto_rapido === true;
      if (filtroModal === "baixo") return itemControlaEstoque(item) && Number(item.estoque || 0) > 0 && Number(item.estoque || 0) <= estoqueMinimoProduto(item);
      if (filtroModal === "zerado") return itemControlaEstoque(item) && Number(item.estoque || 0) === 0;
      return true;
    });
  };
  function renderizarLista() {
    const visiveis = filtrados();
    const topoLista = campo("#edicaoMassaLista").scrollTop;
    const marcados=visiveis.filter(i=>selecionados.has(String(i.id)));
    const ocultos=selecionados.size-marcados.length;
    campo("#edicaoMassaLista").innerHTML = visiveis.map(item => `
      <label class="edicao-massa-item">
        <input type="checkbox" value="${escaparHTMLProduto(item.id)}" ${selecionados.has(String(item.id)) ? "checked" : ""} />
        <span><strong>${escaparHTMLProduto(item.nome)}</strong><small>${ehCategoria()?escaparHTMLProduto(rotulo(item.categoria))+" · ":""}${escaparHTMLProduto(item.codigo || "Sem código")} · Venda ${fmt(item.preco)} · Custo ${fmt(item.preco_custo)}${itemControlaEstoque(item) ? ` · Estoque ${Number(item.estoque || 0)}` : ""}</small></span>
      </label>`).join("") || '<p class="edicao-massa-vazio">Nenhum item encontrado.</p>';
    campo("#edicaoMassaLista").scrollTop = topoLista;
    campo("#edicaoMassaResumo").textContent = `${selecionados.size} item(ns) selecionado(s).`;
    if(ehCategoria()){
      const mudar=marcados.filter(i=>i.categoria!==destino.value);
      campo("#edicaoMassaResumo").textContent=`${marcados.length} de ${visiveis.length} visíveis marcados`+(ocultos?` · ${ocultos} fora do filtro não serão alterados`:"");
      campo("#previaCategoria").textContent=destino.value
        ? `${mudar.length} para alterar · ${marcados.length-mudar.length} já na categoria`
        : "Selecione uma categoria de destino.";
    }
    const todosMarcados = visiveis.length > 0 && visiveis.every(item => selecionados.has(String(item.id)));
    campo("#edicaoMassaSelecionarVisiveis").textContent = todosMarcados ? "Remover todos" : "Selecionar todos";
  }
  campo("#edicaoMassaLista").addEventListener("change", event => {
    const input = event.target.closest('input[type="checkbox"]');
    if (!input) return;
    if (input.checked) selecionados.add(input.value);
    else selecionados.delete(input.value);
    renderizarLista();
  });
  campo("#edicaoMassaBusca").oninput = renderizarLista;
  campo("#edicaoMassaCategoria").onchange = renderizarLista;
  dialogo.querySelectorAll("[data-filtro-massa]").forEach(botao => botao.onclick = () => {
    filtroModal = botao.dataset.filtroMassa;
    dialogo.querySelectorAll("[data-filtro-massa]").forEach(item => item.classList.toggle("active", item === botao));
    renderizarLista();
  });
  campo("#edicaoMassaSelecionarVisiveis").onclick = () => {
    const visiveis = filtrados();
    const todosMarcados = visiveis.length > 0 && visiveis.every(item => selecionados.has(String(item.id)));
    visiveis.forEach(item => {
      if (todosMarcados) selecionados.delete(String(item.id));
      else selecionados.add(String(item.id));
    });
    renderizarLista();
  };
  campo("#edicaoMassaLimpar").onclick = () => {
    selecionados.clear();
    renderizarLista();
  };
  let modoAnteriorCategoria=false;
  destino.onchange=renderizarLista;
  campo("#edicaoMassaTipo").onchange = () => {
    const tipo = tipoAtual();
    const modo=ehCategoria();
    if(modoAnteriorCategoria && !modo) selecionados.clear();
    modoAnteriorCategoria=modo;
    for(const el of dialogo.querySelectorAll("#edicaoMassaValor,#edicaoMassaValorLabel,#edicaoMassaMotivo,label[for=edicaoMassaMotivo]")){
      el.hidden=modo;el.disabled=modo;
    }
    destino.hidden=destino.disabled=!modo;
    campo("label[for=destinoCategoria]").hidden=campo("#previaCategoria").hidden=!modo;
    if(modo){
      destino.replaceChildren(new Option("Escolha a categoria",""),...destinos().map(v=>new Option(rotulo(v),v)));
      campo("#edicaoMassaAjuda").textContent="Só os produtos marcados e visíveis serão alterados. Combos ficam de fora. Busque refri para sugerir refrigerantes pelo nome e confira a lista.";
      renderizarLista();return;
    }
    if (tipoEstoqueEdicaoMassa(tipo)) {
      produtos.filter(item => !itemControlaEstoque(item)).forEach(item => selecionados.delete(String(item.id)));
    }
    campo("#edicaoMassaValor").value = "";
    campo("#edicaoMassaValor").setCustomValidity("");
    campo("#edicaoMassaValor").placeholder = tipoEstoqueEdicaoMassa(tipo) ? "Quantidade inteira" : "Ex.: 7,00";
    campo("#edicaoMassaValor").inputMode = tipoEstoqueEdicaoMassa(tipo) ? "numeric" : "decimal";
    campo("#edicaoMassaValorLabel").firstChild.textContent = ({ preco: "Novo preço de venda ", preco_custo: "Novo preço de custo ", entrada: "Quantidade a acrescentar ", saida: "Quantidade a retirar ", ajuste: "Estoque final de cada item " })[tipo];
    campo("#edicaoMassaAjuda").textContent = tipoEstoqueEdicaoMassa(tipo) ? "O ajuste vale para cada item selecionado e não gera compra. Para registrar uma compra, use Novo produto ou Repor no cadastro do item." : "O preço atual de cada item será conferido antes de salvar. O motivo será registrado no histórico.";
    renderizarLista();
  };
  if (!crvOperadorPodeEspecial("movimentar_estoque")) {
    campo("#edicaoMassaTipo").querySelectorAll('option[value="entrada"], option[value="saida"], option[value="ajuste"]')
      .forEach(option => option.remove());
  }
  dialogo.querySelectorAll("[data-cancelar]").forEach(botao => botao.onclick = () => {
    if (!processando) dialogo.close();
  });
  campo("#edicaoMassaForm").onsubmit = async event => {
    event.preventDefault();
    if (processando) return;
    const tipo = tipoAtual();
    if (!podeEditarProdutosEmMassa() || (tipoEstoqueEdicaoMassa(tipo) && !crvOperadorPodeEspecial("movimentar_estoque"))) {
      campo("#edicaoMassaResumo").textContent = "Este operador não tem permissão para esta alteração.";
      return;
    }
    if(ehCategoria()){
      const alvo=destino.value;
      const lote=filtrados().filter(i=>selecionados.has(String(i.id)) && i.categoria!==alvo);
      const resumo=campo("#edicaoMassaResumo");
      if(!alvo || !destinos().includes(alvo) || !lote.length){
        resumo.textContent="Escolha um destino e marque produtos visíveis de outra categoria.";return;
      }
      const empresa=obterEmpresaId(), operador=obterOperadorAtualIdProdutos();
      const atual=()=>empresa && empresa===obterEmpresaId() && operador===obterOperadorAtualIdProdutos() && sistemaOnline() && podeEditarProdutosEmMassa() && dialogo.open;
      const nomes=lote.slice(0,5).map(i=>i.nome).join(", ");
      const destinoInicial=rotulo(alvo);
      processando=true;
      const confirmar=campo('button[type="submit"]');
      confirmar.disabled=true;
      campo(".edicao-massa-corpo").inert=true;
      let feitos=0;
      const falhas=[];
      try {
        if(!await confirmarEdicaoMassaProdutos(`Mover ${lote.length} produto(s) para ${destinoInicial}? ${nomes}${lote.length>5?" e mais "+(lote.length-5):""}. Preços e estoque permanecem iguais.`))return;
        if(!atual() || !await confirmarPermissaoAtualProdutos("editar",["editar_produtos_em_massa"])) throw new Error("Confira a sessão, a conexão e as permissões.");
        await Promise.all([lerAjustesCategorias(),carregarCategoriasPersonalizadasProdutos()]);
        if(!ajustesProntos || !destinos().includes(alvo) || rotulo(alvo)!==destinoInicial) throw new Error("Destino indisponível ou alterado. Reabra a edição.");
        for(const item of lote){
          if(!atual()) break;
          resumo.textContent=`Reclassificando ${feitos+falhas.length+1} de ${lote.length}…`;
          try {
            const resposta=await mudarCategoriaMassa(item,alvo,empresa);
            if(resposta.error || !resposta.data?.id) falhas.push(item.nome);
            else feitos++;
          } catch {falhas.push(item.nome);}
        }
        produtosSelecionadosLista.clear();
        dialogo.close();
        await carregarProdutos();preencherFiltrosCategoriaProduto();renderProdutos();
        const pendentes=lote.length-feitos;
        await abrirAlertaProduto({titulo:pendentes?"Confira os produtos pendentes":"Reclassificação concluída",
          mensagem:escaparHTMLProduto(`${feitos} de ${lote.length} produto(s) confirmados em ${destinoInicial}.`+(pendentes?` Confira os demais antes de tentar novamente. ${falhas.slice(0,5).join(", ")}`:""))});
      } catch(e){resumo.textContent=e.message;}
      finally {processando=false;confirmar.disabled=false;campo(".edicao-massa-corpo").inert=false;}
      return;
    }
    const textoValor = campo("#edicaoMassaValor").value.trim();
    const valor = tipoEstoqueEdicaoMassa(tipo) ? Number(textoValor.replace(/\./g, "")) : normalizarPreco(textoValor);
    const motivo = campo("#edicaoMassaMotivo").value.trim();
    const itens = produtos.filter(item => selecionados.has(String(item.id)) && (!tipoEstoqueEdicaoMassa(tipo) || itemControlaEstoque(item)));
    if (!itens.length) {
      campo("#edicaoMassaResumo").textContent = "Selecione pelo menos um item.";
      return;
    }
    if (!textoValor || !Number.isFinite(valor) || (tipoEstoqueEdicaoMassa(tipo) && (!Number.isSafeInteger(valor) || valor < 0 || (tipo !== "ajuste" && valor === 0))) || (tipo === "preco" && valor <= 0) || (tipo === "preco_custo" && valor < 0) || (tipo === "saida" && itens.some(item => Number(item.estoque || 0) < valor))) {
      campo("#edicaoMassaResumo").textContent = "Confira o valor e o estoque disponível dos itens selecionados.";
      campo("#edicaoMassaValor").focus();
      return;
    }
    const precosInvalidos = itens.filter(item =>
      (tipo === "preco" && valor < item.preco_custo) ||
      (tipo === "preco_custo" && valor > item.preco)
    );
    if (precosInvalidos.length) {
      const exemplos = precosInvalidos.slice(0, 3).map(item => item.nome).join(", ");
      campo("#edicaoMassaResumo").textContent =
        `O custo ficaria acima da venda em ${precosInvalidos.length} item(ns). Confira ${exemplos}.`;
      campo("#edicaoMassaValor").focus();
      return;
    }
    if (motivo.length < 3) {
      campo("#edicaoMassaMotivo").focus();
      return;
    }
    const rotulo = campo("#edicaoMassaTipo").selectedOptions[0].textContent;
    const antesDepois = itens.slice(0, 4).map(item => {
      const { atual, proximo } = resultadoEdicaoMassa(item, tipo, valor);
      return `${item.nome}: ${tipoEstoqueEdicaoMassa(tipo) ? `${atual} → ${proximo}` : `${fmt(atual)} → ${fmt(proximo)}`}`;
    });
    const confirmado = await confirmarEdicaoMassaProdutos(
      `${rotulo} em ${itens.length} item(ns). ${antesDepois.join(" · ")}${itens.length > 4 ? ` · e mais ${itens.length - 4}` : ""}. Motivo: ${motivo}`
    );
    if (!confirmado) return;
    const especiais = ["editar_produtos_em_massa"];
    if (tipoEstoqueEdicaoMassa(tipo)) especiais.push("movimentar_estoque");
    if (!podeEditarProdutosEmMassa()
        || (tipoEstoqueEdicaoMassa(tipo) && !crvOperadorPodeEspecial("movimentar_estoque"))
        || !await confirmarPermissaoAtualProdutos("editar", especiais)) {
      campo("#edicaoMassaResumo").textContent = "Confira as permissões e a conexão antes de tentar novamente.";
      return;
    }
    const botaoConfirmar = campo('#edicaoMassaForm button[type="submit"]');
    processando = true;
    botaoConfirmar.disabled = true;
    botaoConfirmar.textContent = "Registrando...";
    const falhas = [];
    let alterados = 0;
    if (!tipoEstoqueEdicaoMassa(tipo)) {
      let data;
      let error;
      try {
        ({ data, error } = await sb.rpc("crv_editar_precos_em_massa", {
        p_itens: itens.map(item => ({ id: item.id, anterior: Number(item[tipo] || 0) })),
        p_campo: tipo,
        p_valor: valor,
        p_motivo: motivo
        }));
      } catch (falhaRede) {
        error = falhaRede;
      }
      if (error) {
        processando = false;
        botaoConfirmar.disabled = false;
        botaoConfirmar.textContent = "Confirmar alterações";
        campo("#edicaoMassaResumo").textContent = `Preços não alterados: ${error.message || "Confira se a migração SQL foi aplicada."}`;
        return;
      }
      alterados = Number(data?.alterados ?? itens.length);
    } else {
      for (const item of itens) {
        try {
          if (!sistemaOnline() || !podeEditarProdutosEmMassa() || !crvOperadorPodeEspecial("movimentar_estoque")) throw new Error("Sessão indisponível");
          const parametros = { p_produto_id: item.id, p_motivo: motivo, p_operador_id: obterOperadorAtualIdProdutos() };
          const resposta = tipo === "ajuste"
            ? await sb.rpc("ajustar_estoque_produto", { ...parametros, p_novo_estoque: valor })
            : await sb.rpc("movimentar_estoque_produto", { ...parametros, p_tipo: tipo, p_quantidade: valor, p_referencia_tipo: "manual", p_referencia_id: null, p_venda_id: null, p_caixa_id: null });
          if (resposta.error) throw resposta.error;
          alterados++;
        } catch (_) {
          falhas.push(item.nome);
        }
      }
    }
    produtosSelecionadosLista.clear();
    await carregarProdutos();
    renderProdutos();
    dialogo.close();
    if (typeof crvToast === "function") {
      crvToast({
        titulo: falhas.length ? "Alteração parcialmente confirmada" : "Alterações confirmadas",
        mensagem: falhas.length
          ? `${alterados} item(ns) atualizado(s); ${falhas.length} não atualizado(s). Confira o estoque e tente novamente.`
          : `${alterados} item(ns) atualizado(s) com sucesso.`,
        tipo: falhas.length ? "warn" : "success",
        tempo: 6000
      });
    }
  };
  renderizarLista();
  dialogo.showModal();
  if (window.lucide) lucide.createIcons();
  campo("#edicaoMassaBusca").focus();
}
const LIMITE_DIGITOS_MOEDA = 9;
const LIMITE_DIGITOS_ESTOQUE = 6;
const LIMITE_DIGITOS_CODIGO_BARRAS = 14;

// Preserva o catálogo caso a dependência compartilhada não tenha sido carregada.
const catalogoCategoriasProdutos = window.crvCategoriasCatalogo || {
  rotulos: {
  bebidas: "Bebidas",
  bebidas_alcoolicas: "Bebidas alcoólicas",
  refrigerantes: "Refrigerantes",
  alimentos: "Alimentos",
  lanches: "Lanches",
  salgados: "Salgados",
  doces: "Doces",
  bolos: "Bolos",
  paes: "Pães",
  frios: "Frios",
  laticinios: "Laticínios",
  pratos: "Pratos",
  porcoes: "Porções",
  petiscos: "Petiscos",
  sobremesas: "Sobremesas",
  cafes: "Cafés",
  bebidas_quentes: "Bebidas quentes",
  higiene: "Higiene",
  limpeza: "Limpeza",
  congelados: "Congelados",
  mercearia: "Mercearia",
  tabacaria: "Tabacaria",
  utilidades: "Utilidades",
  combos: "Combos",
  servicos: "Serviços",
  jogos_lazer: "Jogos e lazer",
  locacoes: "Locações",
  taxas: "Taxas",
  multas: "Multas",
  alugueis: "Aluguéis",
  produtos: "Produtos",
  pacotes: "Pacotes",
  mensalidades: "Mensalidades",
  outros: "Outros",
  "": "—",
  null: "—"
},
  porSegmento: {
  comercio_geral: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "produtos", "servicos", "combos", "outros"],

  padaria: ["paes", "salgados", "doces", "bolos", "bebidas", "refrigerantes", "frios", "laticinios", "alimentos", "combos", "outros"],

  padaria_confeitaria: ["paes", "salgados", "doces", "bolos", "bebidas", "refrigerantes", "frios", "laticinios", "alimentos", "combos", "outros"],

  restaurante: ["pratos", "porcoes", "sobremesas", "bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "combos", "outros"],

  bar_adega: ["bebidas_alcoolicas", "bebidas", "refrigerantes", "alimentos", "petiscos", "combos", "outros"],

  lanchonete: ["lanches", "salgados", "porcoes", "bebidas", "refrigerantes", "sobremesas", "alimentos", "combos", "outros"],

  lanchonete_cafeteria: ["cafes", "bebidas_quentes", "lanches", "salgados", "doces", "bolos", "porcoes", "bebidas", "refrigerantes", "sobremesas", "alimentos", "combos", "outros"],

  cafeteria_doceria: ["cafes", "bebidas_quentes", "bebidas", "doces", "bolos", "salgados", "alimentos", "combos", "outros"],

  mercado_mercearia: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "higiene", "limpeza", "congelados", "frios", "mercearia", "combos", "outros"],

  mercado_conveniencia: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "higiene", "limpeza", "congelados", "laticinios", "mercearia", "salgados", "doces", "utilidades", "combos", "outros"],

  loja_conveniencia: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "salgados", "doces", "tabacaria", "utilidades", "combos", "outros"],

  conveniencia: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "salgados", "doces", "tabacaria", "utilidades", "combos", "outros"],

  arena_esportiva: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "lanches", "salgados", "combos", "outros"],

  arena_beach: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "lanches", "salgados", "combos", "outros"],

  quadras_esportivas: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "lanches", "salgados", "combos", "outros"],

  arena_quadras: ["bebidas", "bebidas_alcoolicas", "refrigerantes", "alimentos", "lanches", "salgados", "combos", "outros"],

  servicos: ["servicos", "pacotes", "mensalidades", "produtos", "outros"],

  servicos_gerais: ["servicos", "pacotes", "produtos", "outros"],

  servicos_agendados: ["servicos", "pacotes", "mensalidades", "produtos", "outros"],

  assistencia_tecnica: ["servicos", "produtos", "outros"]
}
};
const categoriaLabel = catalogoCategoriasProdutos.rotulos;

const categoriasInteligentesProdutos = {
  bebidas: [
    "bebida", "agua", "água", "mineral", "gatorade", "guaravita",
    "energetico", "energético", "red bull", "monster", "suco"
  ],

  bebidas_alcoolicas: [
    "cerveja", "skol", "brahma", "brhama", "antarctica", "heineken",
    "amstel", "original", "corona", "vinho", "vodka", "whisky", "gin",
    "destilado"
  ],

  refrigerantes: [
    "refrigerante", "coca", "coca-cola", "pepsi", "guarana", "guaraná",
    "fanta", "sprite"
  ],

  alimentos: [
    "alimento", "salgadinho", "salgado", "lanche", "doce", "petisco",
    "porcao", "porção", "bolo", "pao", "pão"
  ],

  salgados: ["salgado", "coxinha", "pastel", "risoles", "kibe", "esfiha"],
  doces: ["doce", "brigadeiro", "beijinho", "chocolate", "trufa", "bombom"],
  lanches: ["lanche", "hamburguer", "hambúrguer", "x-burger", "x-salada"],
  porcoes: ["porcao", "porção", "batata", "frango", "calabresa", "mandioca"],
  petiscos: ["petisco", "amendoim", "torresmo", "batata", "isca"]
};

const categoriasPorSegmento = catalogoCategoriasProdutos.porSegmento;

const tiposItemCatalogo = {
  produto: {
    singular: "produto",
    plural: "produtos",
    tituloNovo: "Novo Produto",
    tituloEditar: "Editar Produto",
    tituloDuplicar: "Duplicar Produto",
    icone: "package",
    placeholder: "Ex.: Água mineral 500 ml"
  },
  servico: {
    singular: "serviço",
    plural: "serviços",
    tituloNovo: "Novo Serviço",
    tituloEditar: "Editar Serviço",
    tituloDuplicar: "Duplicar Serviço",
    icone: "wrench",
    placeholder: "Ex.: Bilhar por ficha"
  },
  taxa: {
    singular: "taxa",
    plural: "taxas",
    tituloNovo: "Nova Taxa",
    tituloEditar: "Editar Taxa",
    tituloDuplicar: "Duplicar Taxa",
    icone: "badge-dollar-sign",
    placeholder: "Ex.: Taxa de locação"
  },
  outro: {
    singular: "item",
    plural: "outros itens",
    tituloNovo: "Novo Item",
    tituloEditar: "Editar Item",
    tituloDuplicar: "Duplicar Item",
    icone: "shapes",
    placeholder: "Ex.: Vale-presente"
  }
};

const categoriasPorTipoItem = {
  servico: ["jogos_lazer", "locacoes", "servicos", "pacotes", "mensalidades", "outros"],
  taxa: ["taxas", "multas", "alugueis", "outros"],
  outro: ["outros"]
};

// ======================================================
// HELPERS
// ======================================================
function logProdutos(mensagem, tipo = "info") {
  if (typeof logSistema === "function") {
    logSistema("PRODUTOS", mensagem, tipo);
  } else {
    console.log(`[CRV PDV][PRODUTOS] ${mensagem}`);
  }
}

function abrirAlertaProduto({
  titulo = "Aviso",
  mensagem = "Verifique as informações.",
  textoConfirmar = "OK",
  mostrarCancelar = false
}) {
  return new Promise(resolve => {
    let modal = document.getElementById("modalAlertaProduto");

    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modalAlertaProduto";
      modal.className = "modal-overlay";

      modal.innerHTML = `
        <div class="modal card modal-alerta-produto">
          <div class="modal-header">
            <h3 id="alertaProdutoTitulo">Aviso</h3>

            <button class="btn-ghost" id="btnFecharAlertaProduto" type="button" style="padding:6px;">
              <i data-lucide="x" width="16" height="16"></i>
            </button>
          </div>

          <div class="modal-body">
            <p id="alertaProdutoMensagem" class="alerta-produto-texto"></p>
          </div>

          <div class="modal-footer">
            <button class="btn-ghost" id="btnCancelarAlertaProduto" type="button">
              Cancelar
            </button>

            <button class="btn-secondary" id="btnOkAlertaProduto" type="button">
              OK
            </button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
    }

    const tituloEl = document.getElementById("alertaProdutoTitulo");
    const mensagemEl = document.getElementById("alertaProdutoMensagem");
    const btnFechar = document.getElementById("btnFecharAlertaProduto");
    const btnCancelar = document.getElementById("btnCancelarAlertaProduto");
    const btnOk = document.getElementById("btnOkAlertaProduto");

    if (tituloEl) tituloEl.textContent = titulo;
    if (mensagemEl) mensagemEl.innerHTML = mensagem;
    if (btnOk) btnOk.textContent = textoConfirmar;

    if (btnCancelar) {
      btnCancelar.style.display = mostrarCancelar ? "inline-flex" : "none";
    }

    modal.style.display = "flex";

    const fechar = resposta => {
      modal.style.display = "none";

      if (btnOk) btnOk.onclick = null;
      if (btnCancelar) btnCancelar.onclick = null;
      if (btnFechar) btnFechar.onclick = null;

      resolve(resposta);
    };

    if (btnOk) btnOk.onclick = () => fechar(true);
    if (btnCancelar) btnCancelar.onclick = () => fechar(false);
    if (btnFechar) btnFechar.onclick = () => fechar(false);

    if (window.lucide) {
      lucide.createIcons();
    }
  });
}

function obterEmpresaId() {
  return window.APP_EMPRESA_ID || APP_EMPRESA_ID || null;
}

function sistemaOnline() {
  return Boolean(
    window.APP_STATUS &&
    APP_STATUS.online &&
    APP_STATUS.supabase_ok &&
    window.sb &&
    obterEmpresaId()
  );
}

function formatarNomeProduto(valor) {
  const texto = String(valor || "").replace(/\s+/g, " ");

  if (!texto.trim()) return "";

  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function normalizarPreco(valor) {
  let texto = String(valor || "")
    .trim()
    .replace(/[^\d,.-]/g, "")
    .replace(/\./g, "")
    .replace(",", ".");

  const numero = Number(texto);

  if (Number.isNaN(numero) || numero < 0) {
    return 0;
  }

  return Number(numero.toFixed(2));
}

function formatarMoedaInput(valor) {
  let somenteNumeros = String(valor || "").replace(/\D/g, "");

  if (!somenteNumeros) {
    return "";
  }

  somenteNumeros = somenteNumeros.slice(0, LIMITE_DIGITOS_MOEDA);

  while (somenteNumeros.length < 3) {
    somenteNumeros = "0" + somenteNumeros;
  }

  const centavos = somenteNumeros.slice(-2);
  const reais = somenteNumeros.slice(0, -2);

  const reaisFormatado = Number(reais).toLocaleString("pt-BR");

  return `${reaisFormatado},${centavos}`;
}

function aplicarMascaraMoedaInput(input) {
  if (!input) return;

  input.addEventListener("input", () => {
    input.value = formatarMoedaInput(input.value);
    atualizarPreviewMargemProduto();
  });

  input.addEventListener("blur", () => {
    input.value = formatarMoedaInput(input.value);
    atualizarPreviewMargemProduto();
  });
}

function formatarEstoqueInput(valor) {
  let numeros = String(valor || "")
    .replace(/\D/g, "")
    .slice(0, LIMITE_DIGITOS_ESTOQUE);

  if (!numeros) {
    return "";
  }

  return Number(numeros).toLocaleString("pt-BR");
}

function aplicarMascaraEstoqueInput(input) {
  if (!input) return;
  // Campos numéricos não aceitam o separador de milhar da máscara pt-BR.
  if (input.type === "number") {
    input.inputMode = "numeric";
    input.max = String(10 ** LIMITE_DIGITOS_ESTOQUE - 1);
    return;
  }

  input.addEventListener("input", () => {
    input.value = formatarEstoqueInput(input.value);
  });

  input.addEventListener("blur", () => {
    input.value = formatarEstoqueInput(input.value);
  });
}

function aplicarMascaraCodigoBarrasInput(input) {
  if (!input) return;

  input.addEventListener("input", () => {
    input.value = String(input.value || "")
      .replace(/\D/g, "")
      .slice(0, LIMITE_DIGITOS_CODIGO_BARRAS);
  });
}

function valorParaInputMoeda(valor) {
  const numero = Number(valor || 0);

  if (Number.isNaN(numero) || numero <= 0) {
    return "";
  }

  return numero.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function quantidadeValidaProduto(id, obrigatoria = false) {
  const campo = document.getElementById(id);
  return campo.validity.valid && ((!obrigatoria && !campo.value) || /^\d+$/.test(campo.value));
}

function normalizarEstoque(valor) {
  const numero = parseInt(
    String(valor || "").replace(/\D/g, ""),
    10
  );

  if (Number.isNaN(numero) || numero < 0) {
    return 0;
  }

  return numero;
}

function normalizarTipoItemCatalogo(valor) {
  const tipo = String(valor || "produto")
    .toLowerCase()
    .trim();

  return tiposItemCatalogo[tipo]
    ? tipo
    : "produto";
}

function obterTipoItemProduto(produto) {
  return normalizarTipoItemCatalogo(produto?.tipo_item);
}

function itemControlaEstoque(produto) {
  if (typeof produto?.controla_estoque === "boolean") {
    return produto.controla_estoque;
  }

  return obterTipoItemProduto(produto) === "produto";
}

function escaparHTMLProduto(valor) {
  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function obterOperadorAtualIdProdutos() {
  return sessionStorage.getItem("CRV_OPERADOR_ID") || null;
}

function estoqueMinimoProduto(produto) {
  const valor = Number(produto?.estoque_minimo);
  return Number.isFinite(valor) && valor >= 0 ? valor : 5;
}

function unidadeVendaProduto(produto) {
  return String(produto?.unidade_venda || "un").trim() || "un";
}

function labelUnidadeVendaProduto(unidade, quantidade = 1) {
  const codigo = String(unidade || "un").trim().toLowerCase();
  const plural = Number(quantidade) !== 1;
  const labels = {
    un: plural ? "unidades" : "unidade",
    garrafa: plural ? "garrafas" : "garrafa",
    lata: plural ? "latas" : "lata",
    pacote: plural ? "pacotes" : "pacote",
    caixa: plural ? "caixas" : "caixa",
    fardo: plural ? "fardos" : "fardo",
    kit: plural ? "kits" : "kit",
    porcao: plural ? "porções" : "porção"
  };

  return labels[codigo] || codigo;
}

function featureProdutosAtiva(codigo) {
  return typeof window.crvFeatureAtiva === "function" &&
    window.crvFeatureAtiva(codigo) === true;
}

function itemVisivelNoCaixa(produto) {
  return produto?.ativo !== false;
}

function tiposDaAbaCatalogo(aba = tipoAbaAtivo) {
  if (aba === "taxa_outro") {
    return ["taxa", "outro"];
  }

  return [normalizarTipoItemCatalogo(aba)];
}

function itemPertenceAbaCatalogo(produto, aba = tipoAbaAtivo) {
  return tiposDaAbaCatalogo(aba).includes(obterTipoItemProduto(produto));
}

function obterCategoriasDoTipoItem(tipo) {
  const tipoNormalizado = normalizarTipoItemCatalogo(tipo);
  const categoriasBase = tipoNormalizado === "produto"
    ? obterCategoriasDoSegmento()
    : categoriasPorTipoItem[tipoNormalizado] || ["outros"];
  const personalizadas = categoriasPersonalizadasProdutos
    .filter(categoria => {
      return categoria.ativo !== false && categoria.tipo_item === tipoNormalizado;
    })
    .map(categoria => String(categoria.nome || "").trim())
    .filter(Boolean);

  return [...new Set([
    ...categoriasBase.filter(categoria => categoria !== "outros"),
    ...personalizadas,
    ...ajustesCategorias.filter(a=>a.tipo===tipoNormalizado && a.estado==="ativa" && ajustesCategorias.some(f=>f.tipo===a.tipo && f.pai===a.chave)).map(a=>a.chave),
    "outros"
  ])].filter(v=>v==="outros" || (exibirNoCadastro(tipoNormalizado,v) && (!paiDe(v,tipoNormalizado) || exibirNoCadastro(tipoNormalizado,paiDe(v,tipoNormalizado)))));
}

function atualizarContadoresTiposCatalogo() {
  const totalProdutos = produtos.filter(produto => {
    return obterTipoItemProduto(produto) === "produto";
  }).length;

  const totalServicos = produtos.filter(produto => {
    return obterTipoItemProduto(produto) === "servico";
  }).length;

  const totalTaxasOutros = produtos.filter(produto => {
    return ["taxa", "outro"].includes(obterTipoItemProduto(produto));
  }).length;

  const contadorProduto = document.getElementById("contadorTipoProduto");
  const contadorServico = document.getElementById("contadorTipoServico");
  const contadorTaxaOutro = document.getElementById("contadorTipoTaxaOutro");

  if (contadorProduto) contadorProduto.textContent = totalProdutos;
  if (contadorServico) contadorServico.textContent = totalServicos;
  if (contadorTaxaOutro) contadorTaxaOutro.textContent = totalTaxasOutros;
}

function atualizarCabecalhoCatalogo() {
  const btnTexto = document.getElementById("btnNovoItemCatalogoTexto");
  const filtroTexto = document.getElementById("filtroTexto");
  const ordenar = document.getElementById("ordenarProdutos");

  const configuracao = tipoAbaAtivo === "taxa_outro"
    ? tiposItemCatalogo.taxa
    : tiposItemCatalogo[normalizarTipoItemCatalogo(tipoAbaAtivo)];

  if (btnTexto) {
    btnTexto.textContent = configuracao.tituloNovo;
  }

  if (filtroTexto) {
    filtroTexto.placeholder = tipoAbaAtivo === "taxa_outro"
      ? "Buscar taxa ou outro item..."
      : `Buscar ${configuracao.singular} ou código...`;
  }

  if (ordenar) {
    [...ordenar.options].forEach(option => {
      if (["menor_estoque", "maior_estoque"].includes(option.value)) {
        option.hidden = false;
      }
    });
  }
}

function ajustarAbasCatalogo(salvar=false) {
  const empresa = obterEmpresaId();
  if (!empresa) return;
  const chave = "crv-pdv-abas-"+empresa;
  const servicos = document.getElementById("mostrarServicos");
  const taxas = document.getElementById("mostrarTaxas");
  try {
    if (salvar) localStorage.setItem(chave,JSON.stringify([servicos.checked,taxas.checked]));
    else {
      const escolhas = JSON.parse(localStorage.getItem(chave)||"[]");
      servicos.checked = escolhas[0] !== false;
      taxas.checked = escolhas[1] !== false;
    }
  } catch { if (!salvar) servicos.checked=taxas.checked=true; }
  const barra = document.querySelector(".catalogo-tabs");
  const botao = tipo=>barra.querySelector('[data-tipo-catalogo="'+tipo+'"]');
  botao("servico").hidden=!servicos.checked;
  botao("taxa_outro").hidden=!taxas.checked;
  barra.style.setProperty("--abas",String(1+Number(servicos.checked)+Number(taxas.checked)));
  if (botao(tipoAbaAtivo)?.hidden) setTipoCatalogo(botao("produto"),"produto");
}

function setTipoCatalogo(botao, tipo) {
  tipoAbaAtivo = tipo === "taxa_outro"
    ? "taxa_outro"
    : normalizarTipoItemCatalogo(tipo);

  document.querySelectorAll(".catalogo-tab").forEach(item => {
    const ativo = item === botao;
    item.classList.toggle("active", ativo);
    item.setAttribute("aria-selected", ativo ? "true" : "false");
  });

  filtroAtivo = "todos";

  document.querySelectorAll(".filtro-btn").forEach(item => {
    item.classList.toggle("active", item.dataset.filter === "todos");
  });

  const filtroTexto = document.getElementById("filtroTexto");
  if (filtroTexto) filtroTexto.value = "";

  atualizarCabecalhoCatalogo();
  preencherFiltrosCategoriaProduto();
  renderProdutos();
}

function preencherCategoriasModalProduto(tipo, valorAtual="") {
  const valor=String(valorAtual||"");
  const opcoes=obterCategoriasDoTipoItem(tipo);
  const original=produtos.find(p=>String(p.id)===document.getElementById("produtoId").value);
  const manter=original && original.categoria===valor && obterTipoItemProduto(original)===tipo;
  const folha=opcoes.includes(valor)||manter?valor:"";
  const raiz=document.getElementById("categoriaRaiz");
  const pai=paiDe(folha,tipo);
  const raizes=opcoes.filter(c=>c!=="outros" && !paiDe(c,tipo));
  if(folha && folha!=="outros" && !raizes.includes(pai||folha)) raizes.push(pai||folha);
  raiz.replaceChildren(new Option("Sem categoria",""),...raizes.map(c=>new Option(nomeExibido(c,tipo),c)),new Option("Outros","outros"));
  raiz.value=pai||folha;
  alterarTrilha(true,pai?folha:"");
}
function alterarTrilha(reiniciar,anterior=""){
  const tipo=document.getElementById("produtoTipoItem").value;
  const raiz=document.getElementById("categoriaRaiz");
  const sub=document.getElementById("categoriaFilha");
  if(reiniciar){
    const filhas=raiz.value && !["outros","combos"].includes(raiz.value)
      ? obterCategoriasDoTipoItem(tipo).filter(v=>paiDe(v,tipo)===raiz.value):[];
    if(anterior && !filhas.includes(anterior)) filhas.push(anterior);
    sub.replaceChildren(new Option(filhas.length?"Nenhuma":"—",""),...filhas.map(c=>new Option(nomeExibido(c,tipo),c)));
    sub.value=anterior;
    sub.disabled=!filhas.length;
  }
  const valor=sub.value||raiz.value;
  document.getElementById("produtoCategoria").value=valor;
  raiz.title=nomeExibido(raiz.value,tipo)||"Sem categoria";
  sub.title=nomeExibido(sub.value,tipo)||"Opcional";
  document.getElementById("resumoTrilha").textContent=valor && valor!=="outros"?categoriaParaExibir(valor,tipo):"";
  toggleCategoriaOutros();
  toggleComboProdutos();
}

function atualizarFormularioPorTipoItem({
  categoriaAtual = null,
  aplicarPadraoEstoque = false
} = {}) {
  const selectTipo = document.getElementById("produtoTipoItem");
  const tipo = normalizarTipoItemCatalogo(selectTipo?.value);
  const configuracao = tiposItemCatalogo[tipo];
  const nomeLabel = document.getElementById("produtoNomeLabel");
  const nomeInput = document.getElementById("produtoNome");
  const controlaEstoqueInput = document.getElementById("produtoControlaEstoque");
  const detalhesEstoque = document.getElementById("produtoControleEstoqueDetalhes");

  if (aplicarPadraoEstoque && controlaEstoqueInput) {
    controlaEstoqueInput.checked = tipo === "produto";
  }

  const controlaEstoque = controlaEstoqueInput
    ? controlaEstoqueInput.checked
    : tipo === "produto";

  if (selectTipo) selectTipo.value = tipo;
  if (nomeLabel) nomeLabel.textContent = `Nome do ${configuracao.singular} *`;
  if (nomeInput) nomeInput.placeholder = configuracao.placeholder;

  if (detalhesEstoque) detalhesEstoque.hidden = !controlaEstoque;

  const categoriaAnterior = categoriaAtual === null
    ? document.getElementById("produtoCategoria")?.value || ""
    : categoriaAtual;

  preencherCategoriasModalProduto(tipo, categoriaAnterior);
  toggleComboProdutos();
  atualizarMotivoAjusteProduto();
  limparConsultaProdutoEan();
  atualizarCompraInicial();
}

function atualizarMotivoAjusteProduto() {
  const grupo = document.getElementById("produtoMotivoAjusteGrupo");
  const id = String(document.getElementById("produtoId")?.value || "").trim();
  const controlaEstoque = document.getElementById("produtoControlaEstoque")?.checked === true;
  const inputEstoque = document.getElementById("produtoEstoque");
  if (inputEstoque) inputEstoque.readOnly = Boolean(id);
  const dicaEstoque = document.getElementById("produtoEstoqueEdicaoAjuda");
  if (dicaEstoque) dicaEstoque.hidden = !id;
  const estoqueInformado = normalizarEstoque(
    document.getElementById("produtoEstoque")?.value
  );
  const alterouEstoque = id && controlaEstoque && produtoEstoqueOriginal !== null &&
    estoqueInformado !== Number(produtoEstoqueOriginal);

  const botaoCompra = document.getElementById("btnCompraEditarProduto");
  const produto = produtos.find(item => String(item.id) === id);
  const disponivel = Boolean(produto && itemControlaEstoque(produto) && controlaEstoque && podeRegistrarCompraEstoque());
  if (botaoCompra) {
    botaoCompra.hidden = !disponivel;
    botaoCompra.style.display = disponivel ? "inline-flex" : "none";
  }
  if (grupo) {
    grupo.style.display = alterouEstoque ? "flex" : "none";
  }

  if (!alterouEstoque) {
    const motivo = document.getElementById("produtoMotivoAjuste");
    if (motivo) motivo.value = "";
  }
}

function sincronizarTogglesCatalogo() {
  const ativo = document.getElementById("produtoAtivo");
  const rapido = document.getElementById("produtoRapido");

  if (!ativo || !rapido) return;

  if (!ativo.checked) {
    rapido.checked = false;
  }

  rapido.disabled = !ativo.checked;
  atualizarCompraInicial();
}

function toggleCategoriaOutros() {
  const categoria = document.getElementById("produtoCategoria");
  const wrap = document.getElementById("categoriaOutrosWrap");
  const input = document.getElementById("produtoCategoriaOutros");

  if (!categoria || !wrap) return;

  if (categoria.value === "outros") {
    wrap.style.display = "flex";
    setTimeout(() => input?.focus(), 60);
  } else {
    wrap.style.display = "none";
    if (input) input.value = "";
  }
}

function obterCategoriaProduto() {
  const categoria = String(document.getElementById("produtoCategoria")?.value || "").trim();
  const categoriaOutros = String(document.getElementById("produtoCategoriaOutros")?.value || "").trim();

  if (categoria === "outros" && categoriaOutros) {
    return categoriaOutros;
  }

  return categoria;
}

async function aguardarContextoSistema() {
  const limite = 40;
  let tentativa = 0;

  while (tentativa < limite) {
    if (sistemaOnline()) {
      return true;
    }

    await new Promise(resolve => setTimeout(resolve, 150));
    tentativa++;
  }

  return false;
}

// ======================================================
// INIT
// ======================================================
document.addEventListener("DOMContentLoaded", async () => {
  logProdutos("Inicializando...");

  setupMascarasProdutos();

  atualizarCabecalhoCatalogo();

  const pronto = await aguardarContextoSistema();

  if (!pronto) {
  if (entradaCompraSolicitada || novaCompraSolicitada) {
    abrirAlertaProduto({ titulo: "Operação online", mensagem: "Conecte-se à internet para registrar uma compra." });
  }
  logProdutos("Modo offline/cache ativado para produtos.", "warn");

  produtos =
    await crvOfflineDB.obterCache(
      "produtos_lista"
    ) || [];

  preencherFiltrosCategoriaProduto();
  renderProdutos();
  atualizarStatusCaixa();

  return;
}

  ajustarAbasCatalogo();
  await carregarTipoNegocioProdutos();
  await Promise.all([carregarCategoriasPersonalizadasProdutos(),lerAjustesCategorias()]);
  await carregarProdutos();

  preencherFiltrosCategoriaProduto();
  renderProdutos();
  verificarEstoqueBaixo();
  atualizarStatusCaixa();
  aplicarFeaturesProdutosInterface();

  if (window.lucide) {
    lucide.createIcons();
  }

  if (entradaCompraSolicitada || novaCompraSolicitada) {
    await permissoesParaEntradaCompra;
    if (!podeRegistrarCompraEstoque()) {
      abrirAlertaProduto({ titulo: "Entrada indisponível", mensagem: "Este perfil ou segmento não pode registrar compras pelo estoque." });
      return;
    }
    if (novaCompraSolicitada) {
      if (podeCriarCompraInicial()) abrirModalNovo(true);
      else abrirSeletorCompraEstoque();
    }
    else await abrirModalMovimentacaoEstoque(entradaCompraSolicitada, true);
    history.replaceState(null, "", location.pathname);
  }
});

document.addEventListener("crv:config-pronta", () => {
  aplicarFeaturesProdutosInterface();
  renderProdutos();
});

document.addEventListener("crv:operador-alterado", () => {
  fecharModalCategoriasProduto();
  document.getElementById("seletorCompraEstoque")?.close();
  document.getElementById("fornecedorRapidoDialog")?.close();
  fecharModal();
  fecharModalMovimentacaoEstoque();
  renderProdutos();
});

// ======================================================
// CARREGAR TIPO NEGÓCIO PRODUTO
// ======================================================
async function carregarTipoNegocioProdutos() {
  try {
    if (!sistemaOnline()) return;

    const { data, error } = await sb
      .from("empresas")
      .select("tipo_negocio")
      .eq("id", obterEmpresaId())
      .maybeSingle();

    if (error) throw error;

    tipoNegocioProdutos = String(data?.tipo_negocio || "comercio_geral");

  } catch (err) {
    tipoNegocioProdutos = "comercio_geral";
    logProdutos("Erro ao carregar segmento: " + err.message, "warn");
  }
}

function obterCategoriasDoSegmento() {
  return categoriasPorSegmento[tipoNegocioProdutos] ||
    categoriasPorSegmento.comercio_geral;
}

function categoriaDisponivelNoSegmento(categoria) {
  const valor = String(categoria || "");

  return (
    valor === "" ||
    valor === "outros" ||
    obterCategoriasDoSegmento().includes(valor)
  );
}

function preencherFiltrosCategoriaProduto() {
  const filtroCategoria = document.getElementById("filtroCategoriaProduto");

  const categoriasPadrao = tiposDaAbaCatalogo().flatMap(tipo => {
    return obterCategoriasDoTipoItem(tipo);
  });

  const categoriasCadastradas = produtos
    .filter(produto => itemPertenceAbaCatalogo(produto))
    .filter(produto => exibirNoCadastro(obterTipoItemProduto(produto),produto.categoria))
    .filter(produto => !categoriasPersonalizadasProdutos.some(c =>
      !c.ativo && c.tipo_item === obterTipoItemProduto(produto) && c.nome === produto.categoria))
    .map(produto => String(produto.categoria || "").trim())
    .filter(Boolean);

  const categorias = [...new Set([
    ...categoriasPadrao,
    ...categoriasCadastradas
  ])];

  if (filtroCategoria) {
    const grupos = [...new Set(categorias.map(v=>grupoExibido(v,tipoAbaAtivo)).filter(Boolean))].filter(g=>!categorias.some(v=>chaveCategoria(nomeExibido(v,tipoAbaAtivo))===chaveCategoria(g)));
    filtroCategoria.innerHTML = `
      <option value="todas">Todas as categorias</option>
      ${grupos.map(g=>`<option value="grupo:${escaparHTMLProduto(g)}">Grupo · ${escaparHTMLProduto(g)}</option>`).join("")}
      ${categorias.map(categoria => `
        <option value="${escaparHTMLProduto(categoria)}">
          ${escaparHTMLProduto(categoriaParaExibir(categoria,tipoAbaAtivo))}
        </option>
      `).join("")}
    `;
  }
}

function aplicarFeaturesProdutosInterface() {
  const botaoCategorias = document.getElementById("btnGerenciarCategoriasProduto");

  if (botaoCategorias) {
    botaoCategorias.style.display = featureProdutosAtiva("categorias_personalizadas")
      ? "inline-flex"
      : "none";
  }
}

async function carregarCategoriasPersonalizadasProdutos() {
  if (!sistemaOnline()) return;

  try {
    const { data, error } = await sb
      .from("categorias_catalogo_personalizadas")
      .select("id, empresa_id, tipo_item, nome, ativo, criado_em, atualizado_em")
      .eq("empresa_id", obterEmpresaId())
      .order("nome", { ascending: true });

    if (error) throw error;

    categoriasPersonalizadasProdutos = Array.isArray(data) ? data : [];
  } catch (err) {
    categoriasPersonalizadasProdutos = [];
    logProdutos("Categorias personalizadas indisponíveis: " + err.message, "warn");
  }
}

async function salvarCategoriaPersonalizadaProduto(nome, tipoItem) {
  const nomeLimpo = String(nome || "").trim();

  if (!nomeLimpo || !sistemaOnline()) return nomeLimpo;

  const { data, error } = await sb.rpc("salvar_categoria_catalogo", {
    p_nome: nomeLimpo,
    p_tipo_item: normalizarTipoItemCatalogo(tipoItem),
    p_operador_id: obterOperadorAtualIdProdutos()
  });

  if (error) throw error;

  const categoriaSalva = data || null;

  if (categoriaSalva?.id) {
    const indice = categoriasPersonalizadasProdutos.findIndex(item => {
      return String(item.id) === String(categoriaSalva.id);
    });

    if (indice >= 0) {
      categoriasPersonalizadasProdutos[indice] = categoriaSalva;
    } else {
      categoriasPersonalizadasProdutos.push(categoriaSalva);
    }
  }

  return String(categoriaSalva?.nome || nomeLimpo).trim();
}

function abrirModalCategoriasProduto() {
  const modal = document.getElementById("modalCategoriasProduto");
  if (!modal) return;

  document.getElementById("filtroTipoCategoriaProduto").value = tiposDaAbaCatalogo()[0];
  trocarTipoPainel();
  modal.style.display = "flex";

  if (window.lucide) lucide.createIcons();
}

function fecharModalCategoriasProduto() {
  const modal = document.getElementById("modalCategoriasProduto");
  if (modal) modal.style.display = "none";
}

const chaveCategoria = valor => String(valor || "").trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu,"").replace(/[_ ]+/g," ");
function grupoProduto(valor) {
  const chave = chaveCategoria(valor);
  if (["lanches","salgados","salgadinhos","salgadinho","petiscos","porcoes","doces","bolos","paes","pratos","sobremesas","frios","laticinios","congelados"].includes(chave)) return "alimentos";
  if (["bebidas alcoolicas","refrigerantes","cafes","bebidas quentes"].includes(chave)) return "bebidas";
  return "";
}
function nomeExibido(valor,tipo){
  return ajusteDe(tipo,valor)?.rotulo || (Object.hasOwn(categoriaLabel,valor)?categoriaLabel[valor]:valor);
}
function paiDe(valor,tipo){
  if(!valor || valor==="combos" || valor==="outros") return "";
  const ajuste=ajusteDe(tipo,valor);
  if(ajuste?.pai) return ajuste.pai;
  const base=tipo==="produto"?obterCategoriasDoSegmento():categoriasPorTipoItem[tipo]||[];
  if(ajuste?.grupo!=null){
    if(!ajuste.grupo) return "";
    const chaves=[...base,...categoriasPersonalizadasProdutos.filter(c=>c.tipo_item===tipo).map(c=>c.nome)];
    return chaves.find(c=>c!==valor && chaveCategoria(nomeExibido(c,tipo))===chaveCategoria(ajuste.grupo))||"";
  }
  const pai=tipo==="produto" && grupoProduto(valor);
  return base.includes(pai) && (base.includes(valor)||!ajuste)?pai:"";
}
function grupoExibido(valor,tipo){
  const pai=paiDe(valor,tipo);
  return pai?nomeExibido(pai,tipo):ajusteDe(tipo,valor)?.grupo||"";
}
function preencherPais(campo,tipo,atual="",editando=""){
  const pais=obterCategoriasDoTipoItem(tipo).filter(v=>v!==editando && !["combos","outros"].includes(v) && !paiDe(v,tipo));
  campo.replaceChildren(new Option(editando?"Sem categoria principal":"Selecione…",""),...pais.map(v=>new Option(nomeExibido(v,tipo),v)));
  campo.value=pais.includes(atual)?atual:"";
}
function nivelCadastro(){
  const filha=document.getElementById("nivelNovo").value==="filha";
  document.getElementById("caixaPai").hidden=!filha;
  const pai=document.getElementById("novoPai");
  pai.disabled=!filha;pai.required=filha;
  document.getElementById("nomeCategoriaPainel").placeholder=filha?"Ex. Salgadinhos":"Ex. Alimentos";
}
function categoriaParaExibir(valor,tipo) {
  return [grupoExibido(valor,tipo),nomeExibido(valor,tipo)].filter(Boolean).join(" › ");
}
function abrirRotulo(item,tipo,linhas) {
  editandoRotulo={item,tipo,linhas};
  const form=document.getElementById("editarRotulo");
  form.hidden=false;
  const campo=document.getElementById("rotuloEscolhido");
  campo.value=nomeExibido(item.nome,tipo);
  const pai=document.getElementById("grupoEscolhido");
  preencherPais(pai,tipo,paiDe(item.nome,tipo),item.nome);
  pai.disabled=item.nome==="combos" || linhas.some(v=>paiDe(v.nome,tipo)===item.nome);
  campo.focus();campo.select();
}
function confirmarRotulo(){
  const {item,tipo,linhas}=editandoRotulo;
  const nome=document.getElementById("rotuloEscolhido").value.trim();
  const grupo=document.getElementById("grupoEscolhido").value.trim();
  if(nome.length<2 || /[<>&›]/.test(nome+grupo) || (grupo && chaveCategoria(nomeExibido(grupo,tipo))===chaveCategoria(nome)) ||
    linhas.some(l=>l!==item && chaveCategoria(nomeExibido(l.nome,tipo))===chaveCategoria(nome))){
    document.getElementById("avisoCategoria").textContent="Confira o nome, o grupo e possíveis duplicidades.";return;
  }
  salvarExibicao(item,tipo,"ativa",nome,grupo);
}
async function salvarExibicao(item,tipo,estado,rotulo,grupo){
  if(categoriaOcupada || !ajustesProntos) return;
  const acao=estado==="excluida"?"excluir":"editar";
  const aviso=document.getElementById("avisoCategoria");
  const operador=obterOperadorAtualIdProdutos();
  const antigo=ajusteDe(tipo,item.nome);
  categoriaOcupada=true;
  try {
    if(!window.crvOperadorPodeModulo("produtos",acao) || !await confirmarPermissaoAtualProdutos(acao)) throw new Error("Sem permissão para essa alteração.");
    if(estado==="excluida" && !await abrirAlertaProduto({titulo:"Excluir categoria?",mensagem:"A categoria ficará em Excluídas e poderá ser restaurada.",textoConfirmar:"Excluir",mostrarCancelar:true})) return;
    if(operador!==obterOperadorAtualIdProdutos()) return;
    const {error}=await sb.rpc("crv_hierarquia_categoria",{p_tipo:tipo,p_chave:item.nome,p_estado:estado,p_rotulo:rotulo??antigo?.rotulo??null,p_pai:grupo??paiDe(item.nome,tipo),p_operador:operador,p_nova:false});
    if(error) throw error;
    await lerAjustesCategorias();
    if(ajusteDe(tipo,item.nome)?.estado!==estado || !ajustesProntos) throw new Error("Recarregue a página para conferir a alteração.");
    document.getElementById("editarRotulo").hidden=true;
    aviso.textContent=estado==="inativa"?"Categoria desativada. Consulte Inativas para reativar.":estado==="excluida"?"Categoria excluída. Consulte Excluídas para restaurar.":"Alteração salva. Consulte Ativas.";
    preencherFiltrosCategoriaProduto();renderProdutos();
  } catch(e){aviso.textContent=e.message;}
  finally {categoriaOcupada=false;renderCategoriasPersonalizadasProduto();}
}
let categoriaOcupada = false;
function trocarTipoPainel() {
  document.getElementById("nivelNovo").value="raiz";
  document.getElementById("novoPai").value="";
  nivelCadastro();
  document.getElementById("editarRotulo").hidden=true;
  filtroSituacaoCategoria="ativa";
  document.getElementById("nomeCategoriaPainel").value = "";
  document.getElementById("avisoCategoria").textContent = "";
  renderCategoriasPersonalizadasProduto();
}
let filtroSituacaoCategoria="ativa";
function filtrarSituacaoCategoria(botao) {
  filtroSituacaoCategoria=botao.dataset.status;
  document.getElementById("editarRotulo").hidden=true;
  document.getElementById("avisoCategoria").textContent="";
  renderCategoriasPersonalizadasProduto();
}
function situacaoCategoria(tipo,item) {
  const estado=ajusteDe(tipo,item.nome)?.estado;
  return estado==="excluida" ? estado : item.ativo && estado!=="inativa" ? "ativa" : "inativa";
}
function renderCategoriasPersonalizadasProduto() {
  const tipo = document.getElementById("filtroTipoCategoriaProduto").value;
  const lista = document.getElementById("listaCategoriasPersonalizadasProduto");
  const paiNovo=document.getElementById("novoPai");
  preencherPais(paiNovo,tipo,paiNovo.value);
  const padrao = (tipo === "produto" ? obterCategoriasDoSegmento() : categoriasPorTipoItem[tipo] || []).filter(v=>v!=="outros");
  const extras = categoriasPersonalizadasProdutos.filter(c=>c.tipo_item===tipo);
  const linhas = [...padrao.map(nome=>({nome,ativo:true})),...extras.filter(c=>!padrao.includes(c.nome))];
  for(const a of ajustesCategorias.filter(a=>a.tipo===tipo)){
    if(!linhas.some(l=>l.nome===a.chave) && (a.pai || ajustesCategorias.some(f=>f.tipo===tipo && f.pai===a.chave))) linhas.push({nome:a.chave,ativo:true});
  }
  for(const p of produtos) {
    if(obterTipoItemProduto(p)===tipo && p.categoria && p.categoria!=="outros" && !linhas.some(l=>l.nome===p.categoria)) linhas.push({nome:p.categoria,ativo:true});
  }
  document.getElementById("estadoPreferencias").textContent=ajustesProntos?"":"Preferências indisponíveis. Confira a instalação do SQL e a conexão.";
  linhas.sort((a,b)=>Number(b.ativo)-Number(a.ativo)||categoriaParaExibir(a.nome,tipo).localeCompare(categoriaParaExibir(b.nome,tipo),"pt-BR"));
  lista.replaceChildren();
  document.querySelector("#formCategoriaCatalogo button").disabled = categoriaOcupada || !window.crvOperadorPodeModulo?.("produtos","criar");
  const nomes={ativa:"Ativas",inativa:"Inativas",excluida:"Excluídas"};
  for(const botao of document.querySelectorAll("#statusCategorias button")){
    const chave=botao.dataset.status;
    botao.setAttribute("aria-pressed",String(chave===filtroSituacaoCategoria));
    botao.textContent=nomes[chave]+" ("+linhas.filter(l=>situacaoCategoria(tipo,l)===chave).length+")";
  }
  const blocos=new Map();
  const visiveis=linhas.filter(i=>situacaoCategoria(tipo,i)===filtroSituacaoCategoria);
  visiveis.sort((a,b)=>Number(!!paiDe(a.nome,tipo))-Number(!!paiDe(b.nome,tipo)));
  for (const item of visiveis) {
    if(situacaoCategoria(tipo,item)!==filtroSituacaoCategoria) continue;
    const linha = document.createElement("div");
    linha.className = "categoria-produto-item";
    const pai=paiDe(item.nome,tipo);
    const filhas=linhas.filter(l=>paiDe(l.nome,tipo)===item.nome && situacaoCategoria(tipo,l)!=="excluida");
    const vinculados = produtos.filter(p=>obterTipoItemProduto(p)===tipo && (p.categoria===item.nome || paiDe(p.categoria,tipo)===item.nome));
    const diretos=vinculados.filter(p=>p.categoria===item.nome).length;
    const total=vinculados.length;
    const estado=ajusteDe(tipo,item.nome)?.estado || "ativa";
    const ativa=filtroSituacaoCategoria==="ativa";
    const situacao=estado==="excluida"?"Excluída":ativa?"Ativa":"Inativa";
    linha.innerHTML = `<div><strong>${escaparHTMLProduto(blocos.has(pai)?nomeExibido(item.nome,tipo):categoriaParaExibir(item.nome,tipo))}</strong><span>${situacao} · ${total} ${total===1?"item":"itens"}${filhas.length?" · "+diretos+" diretos":""}</span></div>`;
    const botoes=document.createElement("nav");
    function botao(texto,fn,permissao="editar"){
      if(!window.crvOperadorPodeModulo?.("produtos",permissao))return;
      const el=document.createElement("button");
      el.type="button";el.className="btn-ghost";el.textContent=texto;
      el.dataset.acao=texto.toLowerCase();
      el.disabled=categoriaOcupada || !ajustesProntos;
      el.onclick=fn;botoes.append(el);
    }
    if(ativa) botao("Editar",()=>abrirRotulo(item,tipo,linhas));
    if(ativa && filhas.some(f=>situacaoCategoria(tipo,f)==="ativa")) linha.title="Desative ou mova as subcategorias primeiro.";
    else botao(estado==="excluida"?"Restaurar":ativa?"Desativar":"Ativar",()=>!item.ativo && estado==="ativa"?gravarCategoriaPainel(item):salvarExibicao(item,tipo,ativa?"inativa":"ativa"));
    if(!total && !filhas.length && estado!=="excluida") botao("Excluir",()=>salvarExibicao(item,tipo,"excluida"),"excluir");
    linha.append(botoes);
    if(total){
      const detalhes=document.createElement("details");
      detalhes.className="itens-vinculados";
      const resumo=document.createElement("summary");
      resumo.textContent="Ver "+(total===1?"item vinculado":"itens vinculados");
      detalhes.append(resumo);
      detalhes.ontoggle=()=>{
        if(!detalhes.open || detalhes.querySelector(".vinculados-scroll")) return;
        const corpo=document.createElement("section");
        corpo.className="vinculados-scroll";
        corpo.tabIndex=0;
        corpo.setAttribute("aria-label","Itens vinculados a "+nomeExibido(item.nome,tipo));
        detalhes.append(corpo);
        for(const produto of vinculados.sort((a,b)=>String(a.nome).localeCompare(b.nome,"pt-BR"))){
          const registro=document.createElement("div");
          const nome=document.createElement("span");
          nome.textContent=produto.nome+(filhas.length?" · "+nomeExibido(produto.categoria,tipo):"")+(produto.ativo===false?" (inativo)":"");
          registro.append(nome);
          if(window.crvOperadorPodeModulo?.("produtos","editar")){
            const editar=document.createElement("button");
            editar.type="button";editar.className="btn-ghost";editar.dataset.acao="editar";editar.textContent="Editar item";
            editar.onclick=()=>{
              if(categoriaOcupada || !window.crvOperadorPodeModulo?.("produtos","editar")) return;
              fecharModalCategoriasProduto();
              abrirModalEditar(produto.id);
            };
            registro.append(editar);
          }
          corpo.append(registro);
        }
      };
      linha.append(detalhes);
    }
    if(blocos.has(pai)){blocos.get(pai).append(linha);continue;}
    if(filhas.some(f=>situacaoCategoria(tipo,f)==="ativa") && ativa) {
      const detalhe=document.createElement("details");
      detalhe.className="subcategorias-painel";
      const titulo=document.createElement("summary");
      titulo.textContent=filhas.filter(f=>situacaoCategoria(tipo,f)==="ativa").length+" subcategoria(s) ativa(s)";
      detalhe.append(titulo);linha.append(detalhe);blocos.set(item.nome,detalhe);
    }
    lista.append(linha);
  }
  if (!lista.childElementCount) lista.textContent="Nenhuma categoria "+({ativa:"ativa",inativa:"inativa",excluida:"excluída"})[filtroSituacaoCategoria]+" para este tipo.";
}

async function gravarCategoriaPainel(item=null) {
  if (categoriaOcupada) return;
  const campo = document.getElementById("nomeCategoriaPainel");
  const seletor = document.getElementById("filtroTipoCategoriaProduto");
  const aviso = document.getElementById("avisoCategoria");
  const tipo = seletor.value;
  const nome = item ? item.nome : campo.value.trim().replace(/\s+/g," ");
  const acao = item ? "editar" : "criar";
  const filha=document.getElementById("nivelNovo").value==="filha";
  const pai=filha?document.getElementById("novoPai").value:"";
  if(!item && filha && (!pai || paiDe(pai,tipo) || !obterCategoriasDoTipoItem(tipo).includes(pai))){
    aviso.textContent="Escolha uma categoria principal ativa.";return;
  }
  if (!window.crvOperadorPodeModulo?.("produtos",acao)) return;
  if (!item && (nome.length<2 || /[<>&›]/.test(nome))) {
    aviso.textContent="Use de 2 a 40 caracteres, sem os sinais <, > ou &."; return;
  }
  if (!item && (ajustesCategorias.some(a=>a.tipo===tipo && [a.chave,a.rotulo,categoriaLabel[a.chave]].some(v=>chaveCategoria(v)===chaveCategoria(nome))) || [...obterCategoriasDoTipoItem(tipo),"todas","Sem categoria"].some(v=>[v,categoriaLabel[v]].some(x=>chaveCategoria(x)===chaveCategoria(nome))) ||
      categoriasPersonalizadasProdutos.some(c=>c.tipo_item===tipo && chaveCategoria(c.nome)===chaveCategoria(nome)))) {
    aviso.textContent="Essa categoria já existe. Se estiver inativa, use Reativar.";return;
  }
  categoriaOcupada=true;
  campo.disabled=seletor.disabled=true;
  aviso.textContent="Aguarde…";
  renderCategoriasPersonalizadasProduto();
  try {
    if (!sistemaOnline() || !featureProdutosAtiva("categorias_personalizadas") || !await confirmarPermissaoAtualProdutos(acao)) throw new Error("Confira a conexão e a permissão para gerenciar categorias.");
    if (item?.ativo) {
      aviso.textContent="";
      await desativarCategoriaPersonalizadaProduto(item.id);
      if (!item.ativo) aviso.textContent="Categoria desativada.";
    } else {
      let salvo=nome;
      if(item) salvo=await salvarCategoriaPersonalizadaProduto(nome,tipo);
      else {
        const {error}=await sb.rpc("crv_hierarquia_categoria",{p_tipo:tipo,p_chave:nome,p_pai:pai,p_rotulo:null,p_estado:"ativa",p_operador:obterOperadorAtualIdProdutos(),p_nova:true});
        if(error)throw error;
        await lerAjustesCategorias();
      }
      await carregarCategoriasPersonalizadasProdutos();
      if (!categoriasPersonalizadasProdutos.some(c=>c.tipo_item===tipo && c.ativo && chaveCategoria(c.nome)===chaveCategoria(salvo))) throw new Error("O banco não confirmou a ativação. Confira a lista antes de tentar novamente.");
      if (!item) campo.value="";
      filtroSituacaoCategoria="ativa";
      aviso.textContent=categoriaParaExibir(salvo,tipo)+" disponível no cadastro.";
    }
    preencherFiltrosCategoriaProduto();
    renderProdutos();
  } catch (erro) {
    aviso.textContent=erro.message || "Não foi possível atualizar a categoria.";
  } finally {
    categoriaOcupada=false;
    campo.disabled=seletor.disabled=false;
    renderCategoriasPersonalizadasProduto();
  }
}

async function desativarCategoriaPersonalizadaProduto(id) {
  const categoria = categoriasPersonalizadasProdutos.find(item => {
    return String(item.id) === String(id);
  });

  if (!categoria) return;

  const confirmar = await abrirAlertaProduto({
    titulo: "Desativar categoria",
    mensagem: `Desativar a categoria <strong>${escaparHTMLProduto(categoria.nome)}</strong>? Os itens já cadastrados manterão essa identificação.`,
    textoConfirmar: "Desativar",
    mostrarCancelar: true
  });

  if (!confirmar) return;

  try {
    const { error } = await sb.rpc("desativar_categoria_catalogo", {
      p_categoria_id: categoria.id,
      p_operador_id: obterOperadorAtualIdProdutos()
    });

    if (error) throw error;

    categoria.ativo = false;
    preencherCategoriasModalProduto(
      document.getElementById("produtoTipoItem")?.value || "produto",
      document.getElementById("produtoCategoria")?.value || ""
    );
    preencherFiltrosCategoriaProduto();
    renderCategoriasPersonalizadasProduto();
    logProdutos("Categoria personalizada desativada.", "success");
  } catch (err) {
    await abrirAlertaProduto({
      titulo: "Categoria não alterada",
      mensagem: escaparHTMLProduto(err.message)
    });
  }
}

// ======================================================
// CARREGAR PRODUTOS
// ======================================================
async function carregarProdutos() {
  try {
    if (!sistemaOnline()) {
      throw new Error("Sistema sem conexão com Supabase.");
    }

    const empresaId = obterEmpresaId();

    logProdutos("Buscando produtos do Supabase...");

    const data = await window.crvFornecedores.todas(() => sb
      .from("produtos")
      .select("*")
      .eq("empresa_id", empresaId)
      .order("created_at", { ascending: false }).order("id", { ascending: false }));
    if (obterEmpresaId() !== empresaId) return;

    produtos = Array.isArray(data)
      ? data.map(produto => ({
          id: produto.id,
          empresa_id: produto.empresa_id,
          nome: produto.nome || "",
          preco: Number(produto.preco || 0),
          preco_custo: Number(produto.preco_custo || 0),
          estoque: Number(produto.estoque || 0),
          estoque_minimo: Number(produto.estoque_minimo ?? 5),
          unidade_venda: produto.unidade_venda || "un",
          codigo: produto.codigo || "",
          codigo_barras: produto.codigo_barras || produto.codigo || "",
          categoria: produto.categoria || "",
          ativo: produto.ativo !== false,
          produto_rapido: produto.produto_rapido === true,
          tipo_item: normalizarTipoItemCatalogo(produto.tipo_item),
          controla_estoque: typeof produto.controla_estoque === "boolean"
            ? produto.controla_estoque
            : normalizarTipoItemCatalogo(produto.tipo_item) === "produto",
          exibir_caixa: produto.exibir_caixa !== false,
          created_at: produto.created_at || null,
          updated_at: produto.updated_at || null
        }))
      : [];

    const itensAtivos = produtos.filter(produto => produto.ativo === true);

    await crvOfflineDB.salvarCache(
      "caixa_catalogo_itens",
      produtos
    );

    await crvOfflineDB.salvarCache(
      "caixa_produtos",
      itensAtivos
    );

await crvOfflineDB.salvarCache(
  "produtos_lista",
  produtos
);

    logProdutos(`${produtos.length} item(ns) carregado(s).`, "success");

  } catch (err) {
    produtos =
  await crvOfflineDB.obterCache(
    "produtos_lista"
  ) || [];

logProdutos(
  produtos.length
    ? "Itens carregados do cache offline."
    : "Erro ao carregar itens: " + err.message,
  produtos.length ? "warn" : "error"
);
  }
}

// ======================================================
// FILTROS
// ======================================================
function setFiltro(btn, filtro) {
  document
    .querySelectorAll(".filtro-btn")
    .forEach(botao => botao.classList.remove("active"));

  if (btn) {
    btn.classList.add("active");
  }

  filtroAtivo = filtro;
  renderProdutos();
}

function produtoCombinaComCategoria(produto, categoriaFiltro) {
  if (categoriaFiltro === "todas") return true;
  if (categoriaFiltro.startsWith("grupo:")) return grupoExibido(produto.categoria,obterTipoItemProduto(produto))===categoriaFiltro.slice(6);

  const categoria = String(produto.categoria || "").toLowerCase();

  if (categoria === categoriaFiltro.toLowerCase()) return true;
  const tipo=obterTipoItemProduto(produto);
  const grupo=grupoExibido(produto.categoria,tipo);
  if(grupo && chaveCategoria(grupo)===chaveCategoria(nomeExibido(categoriaFiltro,tipo))) return true;
  if(categoria || ajusteDe(tipo,produto.categoria)?.grupo!=null) return false;

  const nome = String(produto.nome || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const termos = Object.hasOwn(categoriasInteligentesProdutos,categoriaFiltro) ? categoriasInteligentesProdutos[categoriaFiltro] : [];

  return termos.some(termo => {
    const termoNormalizado = String(termo || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    return nome.includes(termoNormalizado);
  });
}

function getProdutosFiltrados() {
  const texto = String(
    document.getElementById("filtroTexto")?.value || ""
  )
    .toLowerCase()
    .trim();

  const categoriaFiltro = String(
    document.getElementById("filtroCategoriaProduto")?.value || "todas"
  );

  const ordenacao = String(
    document.getElementById("ordenarProdutos")?.value || "az"
  );

  let lista = produtos.filter(produto => {
    const passaTipo = itemPertenceAbaCatalogo(produto);

    const passaFiltro =
      filtroAtivo === "todos" ||
      (filtroAtivo === "ativos" && produto.ativo) ||
      (filtroAtivo === "inativos" && !produto.ativo) ||
      (
        filtroAtivo === "baixo_estoque" &&
        produto.ativo &&
        itemControlaEstoque(produto) &&
        Number(produto.estoque || 0) > 0 &&
        Number(produto.estoque || 0) <= estoqueMinimoProduto(produto)
      ) ||
      (
        filtroAtivo === "sem_estoque" &&
        produto.ativo &&
        itemControlaEstoque(produto) &&
        Number(produto.estoque || 0) <= 0
      ) ||
      (
        filtroAtivo === "rapidos" &&
        produto.ativo &&
        produto.produto_rapido === true
      );

    const categoria = String(produto.categoria || "");

    const passaCategoria =
      produtoCombinaComCategoria(produto, categoriaFiltro);

    const nome = String(produto.nome || "").toLowerCase();
    const codigo = String(produto.codigo || "").toLowerCase();
    const codigoBarras = String(produto.codigo_barras || "").toLowerCase();

    const passaTexto =
      !texto ||
      nome.includes(texto) ||
      codigo.includes(texto) ||
      codigoBarras.includes(texto) ||
      categoriaParaExibir(categoria,obterTipoItemProduto(produto)).toLowerCase().includes(texto);

    return passaTipo && passaFiltro && passaCategoria && passaTexto;
  });

  lista.sort((a, b) => {
    const nomeA = String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR");
    const nomeB = String(b.nome || "").localeCompare(String(a.nome || ""), "pt-BR");

    if (ordenacao === "az") return nomeA;
    if (ordenacao === "za") return nomeB;

    if (ordenacao === "menor_preco") {
      return Number(a.preco || 0) - Number(b.preco || 0);
    }

    if (ordenacao === "maior_preco") {
      return Number(b.preco || 0) - Number(a.preco || 0);
    }

    if (ordenacao === "menor_estoque") {
      if (itemControlaEstoque(a) !== itemControlaEstoque(b)) {
        return itemControlaEstoque(a) ? -1 : 1;
      }

      return Number(a.estoque || 0) - Number(b.estoque || 0);
    }

    if (ordenacao === "maior_estoque") {
      if (itemControlaEstoque(a) !== itemControlaEstoque(b)) {
        return itemControlaEstoque(a) ? -1 : 1;
      }

      return Number(b.estoque || 0) - Number(a.estoque || 0);
    }

    if (ordenacao === "recentes") {
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    }

    if (ordenacao === "antigos") {
      return new Date(a.created_at || 0) - new Date(b.created_at || 0);
    }

    return nomeA;
  });

  return lista;
}

// ======================================================
// RENDER
// ======================================================
function alternarSelecaoProdutosLista(id, marcado) {
  if (!podeEditarProdutosEmMassa()) return;
  if (marcado) produtosSelecionadosLista.add(String(id));
  else produtosSelecionadosLista.delete(String(id));
  renderizarTabelaProdutosPreservandoScroll();
}

function alternarSelecaoTodosProdutosLista(marcado) {
  if (!podeEditarProdutosEmMassa()) return;
  getProdutosFiltrados().forEach(item => {
    if (marcado) produtosSelecionadosLista.add(String(item.id));
    else produtosSelecionadosLista.delete(String(item.id));
  });
  renderizarTabelaProdutosPreservandoScroll();
}

function renderizarTabelaProdutosPreservandoScroll() {
  const anterior = document.querySelector(".produtos-tabela-wrap");
  const topo = anterior?.scrollTop || 0;
  const esquerda = anterior?.scrollLeft || 0;
  renderProdutos();
  const atual = document.querySelector(".produtos-tabela-wrap");
  if (atual) {
    atual.scrollTop = topo;
    atual.scrollLeft = esquerda;
  }
}

function renderizarTabelaProdutos(lista, { podeCriar, podeEditar, podeExcluir }) {
  const podeSelecionar = podeEditarProdutosEmMassa();
  const todosSelecionados = lista.every(item => produtosSelecionadosLista.has(String(item.id)));
  return `
    <div class="produtos-tabela-wrap">
      <table class="produtos-tabela">
        <thead><tr>
          ${podeSelecionar ? `<th class="col-selecao"><input type="checkbox" aria-label="Selecionar todos os itens filtrados" title="Selecionar todos os itens filtrados" onchange="alternarSelecaoTodosProdutosLista(this.checked)" ${todosSelecionados ? "checked" : ""}></th>` : ""}
          <th class="col-item">Item</th><th>Código</th><th>Venda</th><th>Custo / lucro</th><th>Estoque</th><th class="col-acoes">Ações</th>
        </tr></thead>
        <tbody>${lista.map(produto => {
          const tipo = obterTipoItemProduto(produto);
          const controlaEstoque = itemControlaEstoque(produto);
          const quantidade = Number(produto.estoque || 0);
          const estoqueZerado = produto.ativo && controlaEstoque && quantidade <= 0;
          const estoqueBaixo = produto.ativo && controlaEstoque && quantidade > 0 && quantidade <= estoqueMinimoProduto(produto);
          return `<tr class="${produto.ativo ? "" : "produto-linha-inativa"} ${estoqueZerado ? "produto-linha-zerada" : estoqueBaixo ? "produto-linha-baixa" : ""} ${produtosSelecionadosLista.has(String(produto.id)) ? "produto-linha-selecionada" : ""}">
            ${podeSelecionar ? `<td class="col-selecao"><input type="checkbox" aria-label="Selecionar ${escaparHTMLProduto(produto.nome)}" onchange="alternarSelecaoProdutosLista(this.value, this.checked)" value="${escaparHTMLProduto(produto.id)}" ${produtosSelecionadosLista.has(String(produto.id)) ? "checked" : ""}></td>` : ""}
            <td class="produto-tabela-nome"><strong>${escaparHTMLProduto(produto.nome)}</strong><small>${escaparHTMLProduto(tiposItemCatalogo[tipo].singular)} · ${escaparHTMLProduto(nomeExibido(produto.categoria,tipo) || "Sem categoria")}${produto.produto_rapido ? " · Rápido" : ""}${!produto.ativo ? " · Inativo" : ""}</small></td>
            <td><span class="produto-tabela-codigo">${escaparHTMLProduto(produto.codigo_barras || produto.codigo || "—")}</span></td>
            <td class="produto-tabela-preco">${fmt(produto.preco)}</td>
            <td><span class="produto-tabela-custo">${fmt(produto.preco_custo || 0)}</span><small>Lucro: ${fmt(Number(produto.preco || 0) - Number(produto.preco_custo || 0))}</small></td>
            <td>${controlaEstoque ? `<span class="produto-tabela-estoque ${estoqueZerado ? "zerado" : estoqueBaixo ? "baixo" : ""}">${quantidade} ${escaparHTMLProduto(labelUnidadeVendaProduto(unidadeVendaProduto(produto), quantidade))}</span>${estoqueZerado ? '<strong class="produto-estoque-alerta zerado">SEM ESTOQUE · URGENTE</strong>' : estoqueBaixo ? '<strong class="produto-estoque-alerta baixo">ESTOQUE BAIXO</strong>' : ''}<small>Mín. ${estoqueMinimoProduto(produto)}</small>` : `<span class="produto-tabela-custo">Sem controle</span>`}</td>
            <td class="col-acoes"><div class="produto-actions">
              ${controlaEstoque && featureProdutosAtiva("estoque_operacional") && podeEditar && operadorPodeMovimentarEstoqueProduto() ? `<button type="button" class="produto-btn estoque" onclick="abrirModalMovimentacaoEstoque('${produto.id}')" title="Repor / movimentar estoque" aria-label="Movimentar estoque de ${escaparHTMLProduto(produto.nome)}"><i data-lucide="package-open" width="15" height="15"></i></button>` : ""}
              ${controlaEstoque ? botaoComprasProduto(produto) : ""}
              ${podeEditar ? `<button type="button" class="produto-btn" onclick="abrirModalEditar('${produto.id}')" title="Editar" aria-label="Editar ${escaparHTMLProduto(produto.nome)}"><i data-lucide="pencil" width="15" height="15"></i></button>` : ""}
              ${podeCriar ? `<button type="button" class="produto-btn" onclick="duplicarProduto('${produto.id}')" title="Duplicar" aria-label="Duplicar ${escaparHTMLProduto(produto.nome)}"><i data-lucide="copy" width="15" height="15"></i></button>` : ""}
              ${podeExcluir ? `<button type="button" class="produto-btn danger" onclick="confirmarExcluir('${produto.id}')" title="Excluir" aria-label="Excluir ${escaparHTMLProduto(produto.nome)}"><i data-lucide="trash-2" width="15" height="15"></i></button>` : ""}
            </div></td>
          </tr>`;
        }).join("")}</tbody>
      </table>
    </div>`;
}

function renderProdutos() {
  const grid = document.getElementById("produtosGrid");
  const subtitle = document.getElementById("subtitleProdutos");

  if (!grid) return;
  grid.classList.toggle("modo-lista", visualizacaoProdutos === "lista");
  ["cards", "lista"].forEach(tipo => {
    const botao = document.getElementById(tipo === "lista" ? "btnProdutosLista" : "btnProdutosCards");
    botao?.classList.toggle("active", visualizacaoProdutos === tipo);
    botao?.setAttribute("aria-pressed", String(visualizacaoProdutos === tipo));
  });
  atualizarControlesEdicaoMassaProdutos();
  const podeCriar = typeof crvOperadorPodeModulo === "function"
    && crvOperadorPodeModulo("produtos", "criar");
  const podeEditar = typeof crvOperadorPodeModulo === "function"
    && crvOperadorPodeModulo("produtos", "editar");
  const podeExcluir = typeof crvOperadorPodeModulo === "function"
    && crvOperadorPodeModulo("produtos", "excluir");
  const botaoNovo = document.getElementById("btnNovoItemCatalogo");
  if (botaoNovo) {
    botaoNovo.hidden = !podeCriar;
    botaoNovo.style.display = podeCriar ? "" : "none";
  }

  const lista = getProdutosFiltrados();

  const itensDaAba = produtos.filter(produto => {
    return itemPertenceAbaCatalogo(produto);
  });

  const total = itensDaAba.length;
  const ativos = itensDaAba.filter(produto => produto.ativo).length;
  const rapidos = itensDaAba.filter(produto => produto.produto_rapido).length;
  const rotuloAba = tipoAbaAtivo === "taxa_outro"
    ? "taxa(s) e outro(s) item(ns)"
    : `${tiposItemCatalogo[normalizarTipoItemCatalogo(tipoAbaAtivo)].singular}(s)`;

  atualizarContadoresTiposCatalogo();

  if (subtitle) {
    subtitle.textContent =
      `${total} ${rotuloAba} cadastrado(s) · ${ativos} ativo(s) · ${rapidos} rápido(s)`;
  }

  if (!lista.length) {
    const tipoNovo = tipoAbaAtivo === "taxa_outro"
      ? "taxa"
      : normalizarTipoItemCatalogo(tipoAbaAtivo);
    const configuracao = tiposItemCatalogo[tipoNovo];

    grid.innerHTML = `
      <div class="produtos-empty">
        <i data-lucide="${configuracao.icone}" width="40" height="40" style="opacity:0.3;"></i>
        <p>Nenhum ${configuracao.singular} encontrado</p>
        <small>Cadastre apenas o que o estabelecimento realmente vende.</small>
        ${podeCriar ? `<button class="btn-ghost" onclick="abrirModalNovo()">
          <i data-lucide="plus" width="14" height="14"></i>
          Adicionar ${configuracao.singular}
        </button>` : ""}
      </div>
    `;

    if (window.lucide) {
      lucide.createIcons();
    }

    return;
  }

  if (visualizacaoProdutos === "lista") {
    grid.innerHTML = renderizarTabelaProdutos(lista, { podeCriar, podeEditar, podeExcluir });
    if (window.lucide) lucide.createIcons();
    return;
  }

  grid.innerHTML = lista.map(produto => {
    const estoque = Number(produto.estoque || 0);
    const tipoItem = obterTipoItemProduto(produto);
    const configuracaoTipo = tiposItemCatalogo[tipoItem];
    const controlaEstoque = itemControlaEstoque(produto);
    const estoqueMinimo = estoqueMinimoProduto(produto);
    const unidadeVenda = unidadeVendaProduto(produto);

    const estoqueClass =
      estoque <= 0
        ? "estoque-zero"
        : estoque <= estoqueMinimo
          ? "estoque-low"
          : "estoque-ok";

    const estoqueIcon =
      estoque <= 0
        ? "alert-circle"
        : estoque <= estoqueMinimo
          ? "alert-triangle"
          : "check-circle";

    const categoria = produto.categoria || "";

    return `
      <div class="produto-card tipo-${tipoItem} ${produto.ativo ? "" : "inativo"} ${produto.ativo && controlaEstoque ? (estoque <= 0 ? "produto-alerta-zerado" : estoque <= estoqueMinimo ? "produto-alerta-baixo" : "") : ""}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div class="produto-badges">
            <span class="produto-tipo-badge tipo-${tipoItem}">
              <i data-lucide="${configuracaoTipo.icone}" width="11" height="11"></i>
              ${configuracaoTipo.singular}
            </span>

            ${
              produto.produto_rapido
                ? `<span class="badge-rapido">
                     <i data-lucide="zap" width="11" height="11"></i>
                     Rápido
                   </span>`
                : ""
            }

            ${
              categoria
                ? `<span class="produto-categoria" title="${escaparHTMLProduto(nomeExibido(categoria,tipoItem))}">${escaparHTMLProduto(nomeExibido(categoria,tipoItem))}</span>`
                : `<span class="sem-rotulo"></span>`
            }

          </div>

          ${!produto.ativo ? `<span class="badge badge-danger">Inativo</span>` : ""}
        </div>

        <div class="produto-nome">${escaparHTMLProduto(produto.nome)}</div>

        ${
          `<span class="produto-codigo">${escaparHTMLProduto(produto.codigo_barras || produto.codigo || "Sem código")}</span>`
        }

        <div class="produto-preco">${fmt(produto.preco)}</div>

        <div class="produto-custo-info">
          Custo: ${fmt(produto.preco_custo || 0)}
          · Lucro un.: ${fmt(Number(produto.preco || 0) - Number(produto.preco_custo || 0))}
        </div>

        <div class="produto-footer">
          ${
            controlaEstoque
              ? `<div class="produto-estoque ${estoqueClass}">
                   <i data-lucide="${estoqueIcon}" width="13" height="13"></i>
                   <span>${estoque} ${escaparHTMLProduto(labelUnidadeVendaProduto(unidadeVenda, estoque))}</span>
                   <small>Mín. ${estoqueMinimo}</small>
                   ${produto.ativo && estoque <= 0 ? '<strong class="produto-estoque-alerta zerado">SEM ESTOQUE · URGENTE</strong>' : produto.ativo && estoque <= estoqueMinimo ? '<strong class="produto-estoque-alerta baixo">ESTOQUE BAIXO</strong>' : ''}
                 </div>`
              : `<div class="produto-sem-estoque">
                   <i data-lucide="infinity" width="13" height="13"></i>
                   Sem controle de estoque
                 </div>`
          }

<div class="produto-actions">

  ${controlaEstoque && featureProdutosAtiva("estoque_operacional") && podeEditar && operadorPodeMovimentarEstoqueProduto() ? `
  <button
    class="produto-btn estoque"
    onclick="abrirModalMovimentacaoEstoque('${produto.id}')"
    title="Repor / movimentar estoque"
  >
    <i data-lucide="package-open" width="13" height="13"></i>
  </button>
  ` : ""}

  ${controlaEstoque ? botaoComprasProduto(produto) : ""}

  ${podeEditar ? `<button
    class="produto-btn"
    onclick="abrirModalEditar('${produto.id}')"
    title="Editar"
  >
    <i data-lucide="pencil" width="13" height="13"></i>
  </button>` : ""}

  ${podeCriar ? `<button
    class="produto-btn"
    onclick="duplicarProduto('${produto.id}')"
    title="Duplicar"
  >
    <i data-lucide="copy" width="13" height="13"></i>
  </button>` : ""}

  ${podeExcluir ? `<button
    class="produto-btn danger"
    onclick="confirmarExcluir('${produto.id}')"
    title="Excluir"
  >
    <i data-lucide="trash-2" width="13" height="13"></i>
  </button>` : ""}

</div>
        </div>
      </div>
    `;
  }).join("");

  if (window.lucide) {
    lucide.createIcons();
  }
}

// ======================================================
// MODAL NOVO
// ======================================================
function abrirModalNovo(modoCompra = false) {
  if (typeof crvOperadorPodeModulo !== "function"
      || !crvOperadorPodeModulo("produtos", "criar")) return;
  codigoConsultadoEan = "";
  const titulo = document.getElementById("modalProdutoTitulo");
  const tipoInicial = modoCompra ? "produto" : tipoAbaAtivo === "taxa_outro"
    ? "taxa"
    : normalizarTipoItemCatalogo(tipoAbaAtivo);

  if (titulo) {
    titulo.textContent = tiposItemCatalogo[tipoInicial].tituloNovo;
  }

  resetCompraInicial();
  origemEstoquePendente = tipoInicial === "produto" && !modoCompra;
  document.getElementById("produtoId").value = "";
  document.getElementById("produtoTipoItem").value = tipoInicial;
  document.getElementById("produtoNome").value = "";
  document.getElementById("produtoPreco").value = "";
  document.getElementById("produtoPrecoCusto").value = "";
  document.getElementById("produtoEstoque").value = "";
  document.getElementById("produtoEstoqueMinimo").value = "5";
  document.getElementById("produtoUnidadeVenda").value = "un";
  document.getElementById("produtoMotivoAjuste").value = "";
  produtoEstoqueOriginal = null;
  document.getElementById("produtoControlaEstoque").checked = tipoInicial === "produto";
  atualizarPreviewMargemProduto();
  document.getElementById("produtoCodigo").value = "";
  document.getElementById("produtoCategoriaOutros").value = "";
  atualizarFormularioPorTipoItem({ categoriaAtual: "" });
  document.getElementById("produtoAtivo").checked = true;

  const produtoRapido = document.getElementById("produtoRapido");

  if (produtoRapido) {
    produtoRapido.checked = false;
  }

  sincronizarTogglesCatalogo();

  comboItensTemporarios = [];
  renderComboProdutos();
  toggleComboProdutos();

  const modal = document.getElementById("modalProduto");

  if (modal) {
    modal.style.display = "flex";
  }

  if (modoCompra && podeCriarCompraInicial()) {
    document.getElementById("compraInicialAtiva").checked = true;
    atualizarCompraInicial();
  }
  modal.querySelector(".modal-body").scrollTop = 0;
  const focoInicial = escolhendoOrigemEstoque() ? "compraInicialGrupo"
    : tipoInicial === "produto" ? "produtoCodigo" : "produtoNome";
  document.getElementById(focoInicial)?.focus({ preventScroll: true });

  if (window.lucide) {
    lucide.createIcons();
  }
}

// ======================================================
// MODAL EDITAR
// ======================================================
async function abrirModalEditar(id) {
  if (typeof crvOperadorPodeModulo !== "function"
      || !crvOperadorPodeModulo("produtos", "editar")) return;
  codigoConsultadoEan = "";
  const produto = produtos.find(item => item.id === id);

  if (!produto) {
    abrirAlertaProduto({
      titulo: "Produto não encontrado",
      mensagem: "Não foi possível localizar este produto.",
      textoConfirmar: "Fechar"
    });
    return;
  }

  const tipoItem = obterTipoItemProduto(produto);

  document.getElementById("modalProdutoTitulo").textContent =
    tiposItemCatalogo[tipoItem].tituloEditar;

  resetCompraInicial();
  document.getElementById("produtoId").value = produto.id;
  document.getElementById("produtoTipoItem").value = tipoItem;
  document.getElementById("produtoNome").value = produto.nome;
  document.getElementById("produtoPreco").value = valorParaInputMoeda(produto.preco);
  document.getElementById("produtoPrecoCusto").value = valorParaInputMoeda(produto.preco_custo || 0);
  document.getElementById("produtoEstoque").value = itemControlaEstoque(produto)
    ? produto.estoque
    : 0;
  document.getElementById("produtoEstoqueMinimo").value = estoqueMinimoProduto(produto);
  document.getElementById("produtoUnidadeVenda").value = unidadeVendaProduto(produto);
  document.getElementById("produtoMotivoAjuste").value = "";
  produtoEstoqueOriginal = Number(produto.estoque || 0);
  document.getElementById("produtoControlaEstoque").checked =
    itemControlaEstoque(produto);
  atualizarPreviewMargemProduto();
  document.getElementById("produtoCodigo").value = produto.codigo_barras || produto.codigo || "";
  atualizarFormularioPorTipoItem({ categoriaAtual: produto.categoria || "" });
  document.getElementById("produtoAtivo").checked = produto.ativo === true;

  const produtoRapido = document.getElementById("produtoRapido");

  if (produtoRapido) {
    produtoRapido.checked = produto.produto_rapido === true;
  }

  sincronizarTogglesCatalogo();

  await carregarItensComboProduto(produto.id);
  toggleComboProdutos();

  document.getElementById("modalProduto").style.display = "flex";

  if (window.lucide) {
    lucide.createIcons();
  }
}

async function duplicarProduto(id) {
  if (typeof crvOperadorPodeModulo !== "function"
      || !crvOperadorPodeModulo("produtos", "criar")) return;
  const produto = produtos.find(item => item.id === id);

  if (!produto) {
    return;
  }

  const tipoItem = obterTipoItemProduto(produto);

  document.getElementById("modalProdutoTitulo").textContent =
    tiposItemCatalogo[tipoItem].tituloDuplicar;

  resetCompraInicial();
  origemEstoquePendente = tipoItem === "produto";
  document.getElementById("produtoId").value = "";
  document.getElementById("produtoTipoItem").value = tipoItem;

  document.getElementById("produtoNome").value =
    `${produto.nome} (Cópia)`;

  document.getElementById("produtoPreco").value =
    valorParaInputMoeda(produto.preco);

  document.getElementById("produtoPrecoCusto").value =
    valorParaInputMoeda(produto.preco_custo || 0);

  document.getElementById("produtoEstoque").value = 0; // Uma cópia não representa outra entrada física.

  document.getElementById("produtoEstoqueMinimo").value = estoqueMinimoProduto(produto);
  document.getElementById("produtoUnidadeVenda").value = unidadeVendaProduto(produto);
  document.getElementById("produtoMotivoAjuste").value = "";
  produtoEstoqueOriginal = null;

  document.getElementById("produtoControlaEstoque").checked =
    itemControlaEstoque(produto);

  atualizarPreviewMargemProduto();

  document.getElementById("produtoCodigo").value = "";

  atualizarFormularioPorTipoItem({ categoriaAtual: produto.categoria || "" });

  document.getElementById("produtoAtivo").checked =
    produto.ativo === true;

  document.getElementById("produtoRapido").checked =
    produto.produto_rapido === true;

  sincronizarTogglesCatalogo();

  await carregarItensComboProduto(produto.id);
  toggleComboProdutos();

  document.getElementById("modalProduto").style.display = "flex";

  setTimeout(() => {
    document.getElementById(escolhendoOrigemEstoque() ? "compraInicialGrupo" : "produtoNome")?.focus();
  }, 100);

  if (window.lucide) {
    lucide.createIcons();
  }
}

function toggleComboProdutos() {
  const categoria = document.getElementById("produtoCategoria");
  const tipoItem = normalizarTipoItemCatalogo(
    document.getElementById("produtoTipoItem")?.value
  );
  const wrap = document.getElementById("comboProdutosWrap");

  if (!categoria || !wrap) return;
  atualizarCompraInicial();

  if (tipoItem === "produto" && categoria.value === "combos") {
    wrap.style.display = "block";

    if (!comboItensTemporarios.length) {
      adicionarLinhaComboProduto();
    } else {
      renderComboProdutos();
    }
  } else {
    wrap.style.display = "none";
  }
}

function obterProdutosDisponiveisParaCombo() {
  const idAtual = String(document.getElementById("produtoId")?.value || "");

  return produtos.filter(produto => {
    return (
      produto.ativo === true &&
      obterTipoItemProduto(produto) === "produto" &&
      produto.categoria !== "combos" &&
      String(produto.id) !== idAtual
    );
  });
}

function adicionarLinhaComboProduto(item = null) {
  comboItensTemporarios.push({
    produto_id: item?.produto_id || "",
    quantidade: Number(item?.quantidade || 1)
  });

  renderComboProdutos();
}

function removerLinhaComboProduto(index) {
  comboItensTemporarios.splice(index, 1);
  renderComboProdutos();
}

function atualizarLinhaComboProduto(index, campo, valor) {
  if (!comboItensTemporarios[index]) return;

  if (campo === "quantidade") {
    comboItensTemporarios[index][campo] = Math.max(1, Number(valor || 1));
  } else {
    comboItensTemporarios[index][campo] = valor;
  }
}

function renderComboProdutos() {
  const lista = document.getElementById("comboProdutosLista");

  if (!lista) return;

  const produtosDisponiveis = obterProdutosDisponiveisParaCombo();

  if (!produtosDisponiveis.length) {
    lista.innerHTML = `
      <div class="combo-produtos-empty">
        Cadastre produtos comuns antes de montar um combo.
      </div>
    `;
    return;
  }

  lista.innerHTML = comboItensTemporarios.map((item, index) => {
    return `
      <div class="combo-produto-row">
        <select
          class="input"
          onchange="atualizarLinhaComboProduto(${index}, 'produto_id', this.value)"
        >
          <option value="">Selecione um produto</option>

          ${produtosDisponiveis.map(produto => `
            <option value="${produto.id}" ${String(item.produto_id) === String(produto.id) ? "selected" : ""}>
              ${escaparHTMLProduto(produto.nome)} · ${fmt(produto.preco)}
            </option>
          `).join("")}
        </select>

        <input
          class="input"
          type="number"
          min="1"
          step="1"
          value="${item.quantidade || 1}"
          onchange="atualizarLinhaComboProduto(${index}, 'quantidade', this.value)"
        >

        <button
          class="produto-btn danger"
          type="button"
          onclick="removerLinhaComboProduto(${index})"
        >
          <i data-lucide="trash-2" width="13" height="13"></i>
        </button>
      </div>
    `;
  }).join("");

  if (window.lucide) {
    lucide.createIcons();
  }
}

async function carregarItensComboProduto(comboId) {
  comboItensTemporarios = [];

  if (!comboId || !sistemaOnline()) return;

  const { data, error } = await sb
    .from("produto_combo_itens")
    .select("*")
    .eq("empresa_id", obterEmpresaId())
    .eq("combo_id", comboId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error(error);
    return;
  }

  comboItensTemporarios = (data || []).map(item => ({
    produto_id: item.produto_id,
    quantidade: Number(item.quantidade || 1)
  }));
}

async function salvarItensComboProduto(comboId) {
  const categoria = obterCategoriaProduto();
  const tipoItem = normalizarTipoItemCatalogo(
    document.getElementById("produtoTipoItem")?.value
  );

  await sb
    .from("produto_combo_itens")
    .delete()
    .eq("empresa_id", obterEmpresaId())
    .eq("combo_id", comboId);

  if (tipoItem !== "produto" || categoria !== "combos") return;

  const itensValidos = comboItensTemporarios.filter(item => {
    return item.produto_id && Number(item.quantidade || 0) > 0;
  });

  if (!itensValidos.length) {
    throw new Error("Combo precisa ter pelo menos um produto cadastrado selecionado.");
  }

  const idsUnicos = new Set();

  for (const item of itensValidos) {
    if (idsUnicos.has(item.produto_id)) {
      throw new Error("O mesmo produto não pode aparecer duas vezes no combo.");
    }

    idsUnicos.add(item.produto_id);
  }

  const payload = itensValidos.map(item => ({
    empresa_id: obterEmpresaId(),
    combo_id: comboId,
    produto_id: item.produto_id,
    quantidade: Number(item.quantidade || 1)
  }));

  const { error } = await sb
    .from("produto_combo_itens")
    .insert(payload);

  if (error) throw error;
}

async function validarProdutoDuplicadoBanco({ id, nome, codigo }) {
  const empresaId = obterEmpresaId();
  const nomeNormalizado = String(nome || "").trim().toLowerCase();
  const codigoNormalizado = String(codigo || "").trim();

  if (!empresaId || !nomeNormalizado) {
    return true;
  }

  const { data: produtosMesmoNome, error: erroNome } = await sb
    .from("produtos")
    .select("id,nome")
    .eq("empresa_id", empresaId)
    .ilike("nome", nome.trim());

  if (erroNome) throw erroNome;

  const nomeDuplicado = (produtosMesmoNome || []).find(produto => {
    return (
      String(produto.id) !== String(id || "") &&
      String(produto.nome || "").trim().toLowerCase() === nomeNormalizado
    );
  });

  if (nomeDuplicado) {
    await abrirAlertaProduto({
      titulo: "Item duplicado",
      mensagem: `Já existe um item com este nome: <strong>${escaparHTMLProduto(nome)}</strong>.`
    });

    return false;
  }

  if (codigoNormalizado) {
    const { data: produtosMesmoCodigo, error: erroCodigo } = await sb
      .from("produtos")
      .select("id,nome,codigo_barras,codigo")
      .eq("empresa_id", empresaId)
      .or(`codigo_barras.eq.${codigoNormalizado},codigo.eq.${codigoNormalizado}`);

    if (erroCodigo) throw erroCodigo;

    const codigoDuplicado = (produtosMesmoCodigo || []).find(produto => {
      return String(produto.id) !== String(id || "");
    });

    if (codigoDuplicado) {
      await abrirAlertaProduto({
        titulo: "Código duplicado",
        mensagem: `Já existe um item com este código: <strong>${codigoNormalizado}</strong>.`
      });

      return false;
    }
  }

  return true;
}

// ======================================================
// SALVAR
// ======================================================
async function salvarProduto() {
  const botao = document.getElementById("btnSalvarProduto");
  if (botao.disabled) return;
  botao.disabled = true;
  try {
    await persistirProduto();
  } finally {
    botao.disabled = Boolean(consultaProdutoEan);
  }
}

async function persistirProduto() {
  const id = String(document.getElementById("produtoId")?.value || "").trim();
  const acao = id ? "editar" : "criar";
  if (typeof crvOperadorPodeModulo !== "function"
      || !crvOperadorPodeModulo("produtos", acao)
      || !await confirmarPermissaoAtualProdutos(acao)) {
    await abrirAlertaProduto({
      titulo: "Acesso não permitido",
      mensagem: "Este operador não possui permissão para salvar este item."
    });
    return;
  }
  const nome = formatarNomeProduto(
    document.getElementById("produtoNome")?.value
  );
  const tipoItem = normalizarTipoItemCatalogo(
    document.getElementById("produtoTipoItem")?.value
  );
  const configuracaoTipo = tiposItemCatalogo[tipoItem];
  const controlaEstoque =
    document.getElementById("produtoControlaEstoque")?.checked === true;
  const preco = normalizarPreco(document.getElementById("produtoPreco")?.value);
  const precoCusto = normalizarPreco(document.getElementById("produtoPrecoCusto")?.value);
  if (controlaEstoque && [!id && "produtoEstoque", "produtoEstoqueMinimo"].some(chave => chave && !quantidadeValidaProduto(chave))) {
    return abrirAlertaProduto({titulo:"Quantidade inválida", mensagem:"Use números inteiros de 0 a 999999 no saldo e no estoque mínimo."});
  }
  const estoque = controlaEstoque
    ? normalizarEstoque(document.getElementById("produtoEstoque")?.value)
    : 0;
  const estoqueMinimo = controlaEstoque
    ? normalizarEstoque(document.getElementById("produtoEstoqueMinimo")?.value)
    : 0;
  const unidadeVenda = controlaEstoque
    ? String(document.getElementById("produtoUnidadeVenda")?.value || "un").trim()
    : "un";
  const codigo = String(document.getElementById("produtoCodigo")?.value || "").trim();
  let categoria = obterCategoriaProduto();
  const categoriaSelecionada = String(
    document.getElementById("produtoCategoria")?.value || ""
  ).trim();
  const motivoAjuste = String(
    document.getElementById("produtoMotivoAjuste")?.value || ""
  ).trim();
  const estoqueFoiAlterado = Boolean(
    id && controlaEstoque && produtoEstoqueOriginal !== null &&
    estoque !== Number(produtoEstoqueOriginal)
  );
  if (estoqueFoiAlterado && (!operadorPodeMovimentarEstoqueProduto()
      || !await confirmarPermissaoAtualProdutos("editar", ["movimentar_estoque"]))) {
    await abrirAlertaProduto({
      titulo: "Acesso não permitido",
      mensagem: "Este operador não possui permissão para ajustar o estoque."
    });
    return;
  }
  const categoriaSalva=produtos.find(p=>String(p.id)===id)?.categoria;
  if(categoriaSelecionada && categoriaSelecionada!=="outros" && categoriaSalva!==categoriaSelecionada &&
     (!obterCategoriasDoTipoItem(tipoItem).includes(categoriaSelecionada) ||
      (paiDe(categoriaSelecionada,tipoItem)||categoriaSelecionada)!==document.getElementById("categoriaRaiz").value)){
    return abrirAlertaProduto({titulo:"Confira a categoria",mensagem:"Selecione uma categoria e uma subcategoria compatíveis."});
  }
  const ativo = document.getElementById("produtoAtivo")?.checked === true;
  const produtoRapido = ativo && document.getElementById("produtoRapido")?.checked === true;
  const compraInicial = !id && document.getElementById("compraInicialAtiva").checked;
  if (!id && !compraInicial && document.getElementById("compraInicialGrupo").hidden && document.getElementById("compraInicialGrupo").dataset.compraInterrompida === "1") {
    const continuar = await abrirAlertaProduto({titulo:"Salvar sem registrar compra?", mensagem:"A configuração do item mudou. Este cadastro não vai gerar uma compra. Para registrar a compra, volte e selecione um produto ativo com controle de estoque fora da categoria Combos.", textoConfirmar:"Salvar sem compra", mostrarCancelar:true});
    if (!continuar) return;
  }
  if (!id && estoque > 0 && !document.getElementById("compraInicialGrupo").hidden &&
      !compraInicial && !document.getElementById("saldoAnterior").checked) {
    await abrirAlertaProduto({titulo:"Qual é a situação deste produto?", mensagem:"Escolha se você já tem esse estoque ou se comprou agora. Só a segunda opção registra uma compra."});
    document.getElementById("saldoAnterior").focus();
    return;
  }
  const fornecedorInicial = compraInicial ? document.getElementById("compraInicialFornecedor").value : "";
  const operadorCompraInicial = obterOperadorAtualIdProdutos();
  const empresaCompraInicial = obterEmpresaId();
  if (compraInicial && (!podeCriarCompraInicial() || !ativo || !controlaEstoque || tipoItem !== "produto" || categoria === "combos"
      || !await confirmarPermissaoAtualProdutos("editar", ["movimentar_estoque"])
      || operadorCompraInicial !== obterOperadorAtualIdProdutos())) {
    return abrirAlertaProduto({titulo:"Compra inicial indisponível", mensagem:"A compra inicial exige produto ativo com estoque controlado e permissão de movimentação."});
  }
  if (compraInicial && (!Number.isSafeInteger(estoque) || estoque < 1 || estoque > 2147483647
      || !document.getElementById("produtoPrecoCusto").value.trim() || !Number.isFinite(precoCusto))) {
    return abrirAlertaProduto({titulo:"Dados da compra", mensagem:"Informe a quantidade adquirida e o custo unitário da compra."});
  }
  if (compraInicial && document.getElementById("compraInicialFornecedor").dataset.carregando === "1") {
    return abrirAlertaProduto({titulo:"Aguarde", mensagem:"Aguarde o carregamento dos fornecedores."});
  }
  const idDuplicidade = id || (compraInicial ? (idCompraInicial ||= crypto.randomUUID()) : "");

  if (!nome) {
    await abrirAlertaProduto({
      titulo: "Nome obrigatório",
      mensagem: `Informe o nome do ${configuracaoTipo.singular}.`
    });
    return;
  }

  if (preco <= 0) {
    await abrirAlertaProduto({
      titulo: "Preço inválido",
      mensagem: "Informe um preço maior que zero."
    });
    return;
  }

  if (precoCusto > preco) {
    await abrirAlertaProduto({
      titulo: "Preço de custo inválido",
      mensagem: "O preço de custo deve ser menor ou igual ao preço de venda."
    });
    document.getElementById("produtoPrecoCusto").focus();
    return;
  }

  if (categoriaSelecionada==="outros" && ajustesCategorias.some(a=>a.tipo===tipoItem && a.estado!=="ativa" && [a.chave,a.rotulo,categoriaLabel[a.chave]].some(v=>chaveCategoria(v)===chaveCategoria(categoria)))) return abrirAlertaProduto({titulo:"Categoria indisponível",mensagem:"Ative a categoria em Gerenciar categorias."});
  if (categoriaSelecionada === "outros" && /[<>&›]/.test(categoria)) {
    return abrirAlertaProduto({titulo:"Categoria inválida",mensagem:"Informe um nome sem os sinais <, > ou &."});
  }
  if (categoriaSelecionada === "outros" && categoriasPersonalizadasProdutos.some(c=>c.tipo_item===tipoItem && !c.ativo && chaveCategoria(c.nome)===chaveCategoria(categoria))) {
    return abrirAlertaProduto({titulo:"Categoria inativa",mensagem:"Reative a categoria em Gerenciar categorias antes de usá-la."});
  }
  if (categoriaSelecionada === "outros" && (!categoria || categoria === "outros")) {
    await abrirAlertaProduto({
      titulo: "Informe a categoria",
      mensagem: "Digite o nome da categoria que deseja cadastrar."
    });
    return;
  }

  if (estoqueFoiAlterado && motivoAjuste.length < 3) {
    await abrirAlertaProduto({
      titulo: "Motivo obrigatório",
      mensagem: "Informe o motivo da alteração do estoque para manter o histórico correto."
    });
    return;
  }

  const nomeExistente = produtos.find(produto => {
    return (
      String(produto.nome || "").trim().toLowerCase() === nome.trim().toLowerCase() &&
      String(produto.id) !== String(idDuplicidade)
    );
  });

  if (nomeExistente) {
    if (!id && podeAtualizarEstoqueExistente(nomeExistente)) {
      const comoCompra = !document.getElementById("saldoAnterior").checked;
      const seguir = await abrirAlertaProduto({
        titulo: "Este produto já está cadastrado",
        mensagem: `<strong>${escaparHTMLProduto(nomeExistente.nome)}</strong> já existe, com saldo de ${Number(nomeExistente.estoque || 0)}. ${comoCompra
          ? "Para somar a quantidade que chegou, use a reposição."
          : "Para informar quantos você tem, corrija o saldo dele."} Não é preciso cadastrar de novo.`,
        textoConfirmar: comoCompra ? "Repor este produto" : "Corrigir o saldo",
        mostrarCancelar: true
      });
      if (seguir) await abrirEstoqueProdutoExistente(nomeExistente.id, comoCompra);
      return;
    }
    await abrirAlertaProduto({
      titulo: "Item duplicado",
      mensagem: "Já existe um item com este nome cadastrado."
    });
    return;
  }

  if (!sistemaOnline()) {
    await abrirAlertaProduto({
      titulo: "Sistema offline",
      mensagem: "Sistema sem conexão com Supabase. Aguarde e tente novamente."
    });
    return;
  }

  try {
    const produtoValido = await validarProdutoDuplicadoBanco({
      id: idDuplicidade,
      nome,
      codigo
    });

    if (!produtoValido) return;

    const empresaId = obterEmpresaId();

    if (categoriaSelecionada === "outros") {
      categoria = await salvarCategoriaPersonalizadaProduto(categoria, tipoItem);
    }

    const payload = {
      empresa_id: empresaId,
      nome: nome,
      preco: preco,
      preco_custo: precoCusto,
      estoque: estoqueFoiAlterado ? Number(produtoEstoqueOriginal) : estoque,
      estoque_minimo: estoqueMinimo,
      unidade_venda: unidadeVenda,
      codigo: codigo || null,
      codigo_barras: codigo || null,
      categoria: categoria || null,
      ativo: ativo,
      produto_rapido: produtoRapido,
      tipo_item: tipoItem,
      controla_estoque: controlaEstoque,
      // Compatibilidade com a coluna antiga: item ativo é sempre pesquisável.
      exibir_caixa: ativo,
      updated_at: new Date().toISOString()
    };

    if (id) {
      // A edição cadastral não deve sobrescrever estoque alterado no Caixa ou por compra.
      if (controlaEstoque && produtoEstoqueOriginal !== null) delete payload.estoque;
      const { error } = await sb
        .from("produtos")
        .update(payload)
        .eq("id", id)
        .eq("empresa_id", empresaId);

      if (error) throw error;

      if (estoqueFoiAlterado) {
        const { error: ajusteError } = await sb.rpc("ajustar_estoque_produto", {
          p_produto_id: id,
          p_novo_estoque: estoque,
          p_motivo: motivoAjuste,
          p_operador_id: obterOperadorAtualIdProdutos()
        });

        if (ajusteError) throw ajusteError;
      }

      await salvarItensComboProduto(id);

      logProdutos(`${configuracaoTipo.singular} atualizado.`, "success");

      window.crvRegistrarAuditoria?.({
        modulo: "produtos",
        acao: "editar_produto",
        tabela: "produtos",
        registroId: id,
        descricao: `${payload.nome} alterado (venda ${Number(payload.preco || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })})`
      });

    } else if (compraInicial) {
      if (operadorCompraInicial !== obterOperadorAtualIdProdutos() || empresaCompraInicial !== obterEmpresaId() || idCompraInicial !== idDuplicidade) throw new Error("O contexto do cadastro mudou. Reabra o formulário.");
      const compraNova = {
        p_produto_id: idDuplicidade, p_produto: payload, p_fornecedor_id: fornecedorInicial || null,
        p_quantidade: estoque, p_operador_id: operadorCompraInicial
      };
      const caixaPagador = document.getElementById("compraInicialPagoCaixa").checked ? caixaParaCompra : null;
      if (caixaPagador && !(Number(payload.preco_custo) > 0)) throw new Error("Informe um custo maior que zero para retirar o valor do caixa.");
      const { error } = caixaPagador
        ? await sb.rpc("crv_cadastrar_produto_com_compra_caixa", { ...compraNova, p_caixa_id: caixaPagador })
        : await sb.rpc("crv_cadastrar_produto_com_compra", compraNova);
      if (caixaPagador && error?.code === "PGRST202") throw new Error(AVISO_SQL_COMPRA_CAIXA);
      if (error?.code === "PGRST202") throw new Error("A atualização SQL da compra inicial ainda não foi aplicada ao Supabase.");
      if (error) throw error;
      logProdutos("Produto criado e compra inicial registrada.", "success");
    } else {
      // O saldo que a pessoa já tinha entra como carga inicial, para ficar no histórico com o operador.
      const cargaInicial = document.getElementById("saldoAnterior").checked ? estoque : 0;
      const { data: produtoCriado, error } = await sb
        .from("produtos")
        .insert([cargaInicial ? { ...payload, estoque: 0 } : payload])
        .select("id")
        .single();

      if (error) throw error;

      await salvarItensComboProduto(produtoCriado.id);

      if (cargaInicial) {
        let erroCarga = null;
        try {
          ({ error: erroCarga } = await sb.rpc("movimentar_estoque_produto", {
            p_produto_id: produtoCriado.id, p_tipo: "carga_inicial", p_quantidade: cargaInicial,
            p_motivo: "Estoque existente no cadastro", p_operador_id: operadorCompraInicial,
            p_referencia_tipo: "manual", p_referencia_id: null, p_venda_id: null, p_caixa_id: null
          }));
        } catch (falha) {
          erroCarga = falha;
        }
        if (erroCarga) {
          logProdutos("Carga inicial sem confirmação: " + erroCarga.message, "error");
          fecharModal();
          await carregarProdutos();
          preencherFiltrosCategoriaProduto();
          renderProdutos();
          await abrirAlertaProduto({
            titulo: "Produto salvo, confira o saldo",
            mensagem: `O produto foi cadastrado, mas a quantidade (${cargaInicial}) não foi confirmada. Confira o saldo na lista e, se precisar, use Ajustar inventário em Repor / movimentar estoque.`
          });
          return;
        }
      }

      logProdutos(`${configuracaoTipo.singular} criado.`, "success");
    }

    fecharModal();

    await carregarProdutos();
    preencherFiltrosCategoriaProduto();
    renderProdutos();

  } catch (err) {
    logProdutos("Erro ao salvar: " + err.message, "error");
    await abrirAlertaProduto({
      titulo: "Erro ao salvar item",
      mensagem:
        err.code === "23505" ||
        err.message?.includes("duplicate") ||
        err.message?.includes("unique")
          ? "Já existe um item com este nome ou código cadastrado."
          : escaparHTMLProduto(err.message || "Não foi possível salvar o item.")
    });
  }
}

// ======================================================
// MOVIMENTAÇÃO E HISTÓRICO DE ESTOQUE
// ======================================================
function operadorPodeMovimentarEstoqueProduto() {
  return typeof window.crvOperadorPodeEspecial === "function" &&
    window.crvOperadorPodeEspecial("movimentar_estoque") === true;
}

function podeRegistrarCompraEstoque() {
  return typeof window.crvOperadorPodeModulo === "function"
    && window.crvOperadorPodeModulo("produtos", "editar")
    && operadorPodeMovimentarEstoqueProduto()
    && featureProdutosAtiva("estoque_operacional");
}

let idCompraInicial = null;
let consultaCompraInicial = 0;
let fornecedorRapidoContexto = null;
let origemEstoquePendente = false; // Novo produto: a situação ainda não foi escolhida.

function podeCriarCompraInicial() {
  return podeRegistrarCompraEstoque() && window.crvOperadorPodeModulo("produtos","criar");
}

function escolhendoOrigemEstoque() {
  return origemEstoquePendente && !document.getElementById("compraInicialGrupo").hidden;
}

function podeAtualizarEstoqueExistente(produto) {
  return Boolean(produto) && podeRegistrarCompraEstoque() && produto.ativo === true
    && obterTipoItemProduto(produto) === "produto" && itemControlaEstoque(produto);
}

// Leva do cadastro repetido para o produto certo: soma uma compra ou corrige a contagem.
async function abrirEstoqueProdutoExistente(id, comoCompra) {
  fecharModal();
  await abrirModalMovimentacaoEstoque(id, comoCompra);
  if (comoCompra || String(produtoMovimentacaoSelecionado?.id) !== String(id)) return;
  document.getElementById("movEstoqueTipo").value = "ajuste";
  document.getElementById("movEstoqueMotivo").value = "Contagem do estoque existente";
  atualizarFormularioMovimentacaoEstoque();
  setTimeout(() => document.getElementById("movEstoqueNovoTotal")?.focus(), 100);
}

function resetCompraInicial() {
  idCompraInicial = null;
  origemEstoquePendente = false;
  delete document.getElementById("compraInicialGrupo").dataset.compraInterrompida;
  delete document.getElementById("compraInicialGrupo").dataset.origem;
  consultaCompraInicial++;
  const campo = document.getElementById("compraInicialAtiva");
  campo.checked = false;
  document.getElementById("saldoAnterior").checked = false;
  const seletor = document.getElementById("compraInicialFornecedor");
  seletor.replaceChildren(new Option("Sem fornecedor",""));
  seletor.dataset.carregando = "0";
  seletor.dataset.carregado = "0";
  document.getElementById("compraInicialStatus").textContent = "";
  document.getElementById("compraInicialDetalhes").hidden = true;
  document.getElementById("compraInicialPagoCaixa").checked = false;
  delete document.getElementById("compraInicialPagoCaixaGrupo").dataset.pronto;
}
function atualizarCompraInicial() {
  const grupo = document.getElementById("compraInicialGrupo");
  const campo = document.getElementById("compraInicialAtiva");
  const detalhes = document.getElementById("compraInicialDetalhes");
  const disponivel = !document.getElementById("produtoId").value && podeCriarCompraInicial() &&
    document.getElementById("produtoTipoItem").value === "produto" &&
    document.getElementById("produtoCategoria").value !== "combos" &&
    document.getElementById("produtoControlaEstoque").checked &&
    document.getElementById("produtoAtivo").checked;
  grupo.hidden = !disponivel;
  const saldo = document.getElementById("saldoAnterior");
  const novo = !document.getElementById("produtoId").value;
  const orientacao = document.getElementById("orientacaoSaldo");
  orientacao.hidden = !novo || document.getElementById("produtoTipoItem").value !== "produto";
  if (!disponivel) {
    if (campo.checked) grupo.dataset.compraInterrompida = "1";
    campo.checked = saldo.checked = false;
  } else {
    // Ao religar o controle de estoque, mantém a situação que a pessoa já havia escolhido.
    if (!campo.checked && !saldo.checked) {
      campo.checked = grupo.dataset.origem === "compra";
      saldo.checked = grupo.dataset.origem === "saldo";
    }
    if (campo.checked || saldo.checked) {
      grupo.dataset.origem = campo.checked ? "compra" : "saldo";
      delete grupo.dataset.compraInterrompida;
    }
  }
  const escolheuAgora = origemEstoquePendente && (campo.checked || saldo.checked);
  if (escolheuAgora) origemEstoquePendente = false;
  document.querySelector("#modalProduto .modal-item-catalogo").classList.toggle("escolhendo-origem", escolhendoOrigemEstoque());
  if (escolheuAgora && !window.matchMedia("(pointer:coarse)").matches) {
    document.getElementById("produtoCodigo").focus({ preventScroll: true });
  }
  orientacao.textContent = !disponivel ? "Este cadastro não registra compra. Verifique o tipo de item, o controle de estoque, o status e as permissões."
    : campo.checked ? "Informe apenas a quantidade comprada agora."
    : saldo.checked ? "Conte quantos você tem agora. Se não tiver nenhum, deixe 0. Quando chegar mais, use Repor cadastrado."
    : "Para cadastrar sem estoque, deixe o saldo em zero. Se houver quantidade, escolha a situação no início do formulário.";
  document.getElementById("novoFornecedorInicial").hidden = !campo.checked || !window.crvFornecedores.pode("criar");
  document.getElementById("btnSalvarProduto").querySelector("span").textContent = campo.checked ? "Salvar e registrar compra" : saldo.checked ? "Salvar produto" : "Salvar";
  document.getElementById("produtoCustoAjuda").textContent = campo.checked ? "Informe o custo de uma unidade." : "Custo unitário opcional.";
  detalhes.hidden = !campo.checked;
  const labelQtd = document.querySelector('label[for="produtoEstoque"]');
  const labelCusto = document.querySelector('label[for="produtoPrecoCusto"]');
  if (labelQtd) labelQtd.textContent = campo.checked ? "Quantidade *" : saldo.checked ? "Quantos tem" : novo ? "Saldo inicial" : "Saldo atual";
  if (labelCusto) labelCusto.textContent = campo.checked ? "Preço de custo (R$) *" : "Preço de custo (R$)";
  if (!campo.checked) {
    document.getElementById("compraInicialPagoCaixa").checked = false;
    document.getElementById("compraInicialFornecedor").value = "";
    return;
  }
  const seletor = document.getElementById("compraInicialFornecedor");
  if (seletor.dataset.carregado !== "1" && seletor.dataset.carregando !== "1") carregarFornecedoresCompraInicial();
  const custo = document.getElementById("produtoPrecoCusto").value;
  const qtd = normalizarEstoque(document.getElementById("produtoEstoque").value);
  const total = custo.trim() && qtd && quantidadeValidaProduto("produtoEstoque") ? normalizarPreco(custo) * qtd : null;
  document.getElementById("compraInicialTotal").textContent = total == null ? "—" : fmt(total);
  const pagoCaixa = document.getElementById("compraInicialPagoCaixaGrupo");
  if (!pagoCaixa.dataset.pronto) {
    pagoCaixa.dataset.pronto = "1";
    prepararPagoCaixa("compraInicialPagoCaixa");
  }
  atualizarTextoPagoCaixa("compraInicialPagoCaixa", total);
}

async function carregarFornecedoresCompraInicial(preferido = "") {
  const token = ++consultaCompraInicial;
  const seletor = document.getElementById("compraInicialFornecedor");
  const status = document.getElementById("compraInicialStatus");
  seletor.dataset.carregando = "1";
  seletor.disabled = true;
  status.textContent = "Carregando fornecedores…";
  try {
    const lista = await window.crvFornecedores.listar(true);
    if (token !== consultaCompraInicial) return;
    seletor.replaceChildren(new Option("Sem fornecedor",""), ...lista.map(f=>new Option(f.nome,f.id)));
    seletor.value = lista.some(f=>f.id===preferido) ? preferido : "";
    status.textContent = lista.length ? "" : "Nenhum fornecedor ativo cadastrado.";
  } catch {
    if (token !== consultaCompraInicial) return;
    status.textContent = "Não foi possível consultar fornecedores. Você pode registrar sem fornecedor.";
  } finally {
    if (token === consultaCompraInicial) {
      seletor.dataset.carregando = "0";
      seletor.dataset.carregado = "1";
      seletor.disabled = false;
    }
  }
}

function abrirFornecedorRapido(alvo) {
  if (!["compraInicialFornecedor","movEstoqueFornecedor"].includes(alvo) || !window.crvFornecedores.pode("criar") || !sistemaOnline()) return;
  const dialogo = document.getElementById("fornecedorRapidoDialog");
  const form = document.getElementById("fornecedorRapidoForm");
  if (form.querySelector('[type="submit"]').disabled) return;
  fornecedorRapidoContexto = { alvo, id: crypto.randomUUID(), empresa: obterEmpresaId(), operador: obterOperadorAtualIdProdutos() };
  form.reset();
  document.getElementById("fornecedorRapidoStatus").textContent = "";
  dialogo.showModal();
  form.elements.nome.focus();
  window.lucide?.createIcons();
}

async function salvarFornecedorRapido(event) {
  event.preventDefault();
  const ctx = fornecedorRapidoContexto, form = event.currentTarget;
  const dialogo = document.getElementById("fornecedorRapidoDialog");
  const status = document.getElementById("fornecedorRapidoStatus");
  const botao = form.querySelector('[type="submit"]');
  const nome = form.elements.nome.value.trim();
  const atual = () => fornecedorRapidoContexto === ctx && dialogo.open &&
    ctx.empresa === obterEmpresaId() && ctx.operador === obterOperadorAtualIdProdutos();
  if (!ctx || !atual() || botao.disabled) return;
  if (nome.length < 2) {status.textContent = "Informe o nome do fornecedor."; return;}
  botao.disabled = true;
  status.textContent = "Salvando…";
  try {
    if (!await confirmarPermissaoAtualProdutos("criar") || !atual()) throw new Error("Acesso não permitido.");
    const lista = await window.crvFornecedores.listar();
    if (!atual()) return;
    const existente = lista.find(f=>f.nome.trim().toLocaleLowerCase("pt-BR") === nome.toLocaleLowerCase("pt-BR"));
    if (existente && !existente.ativo) throw new Error("Este fornecedor está inativo. Reative-o no cadastro de Fornecedores.");
    let id = existente?.id;
    if (!id) {
      id = ctx.id;
      const {error} = await sb.rpc("crv_salvar_cadastro_fornecedor", {
        p_id:id,p_operador_id:ctx.operador,p_edicao:false,
        p_dados:{nome,categoria:"",cnpj:"",cpf:"",rg:"",contato:"",whatsapp:"",email:"",observacoes:"",ativo:true}
      });
      if (error) throw error;
    }
    if (!atual()) return;
    dialogo.close();
    if (ctx.alvo === "compraInicialFornecedor") await carregarFornecedoresCompraInicial(id);
    else await carregarFornecedoresMovimentacao(id);
  } catch (erro) {
    if (atual()) status.textContent = erro.message || "Não foi possível salvar o fornecedor.";
  } finally {botao.disabled = false;}
}

async function reporDoNovoProduto() {
  if (!podeRegistrarCompraEstoque() || document.getElementById("btnSalvarProduto").disabled) return;
  if (!sistemaOnline()) return abrirAlertaProduto({titulo:"Operação online", mensagem:"Conecte-se para registrar compras."});
  const preenchido = ["produtoNome","produtoCodigo","produtoPreco","produtoPrecoCusto","produtoEstoque","produtoCategoria","compraInicialFornecedor"]
    .some(id => document.getElementById(id).value.trim());
  if ((preenchido || document.getElementById("produtoEstoqueMinimo").value !== "5" || document.getElementById("produtoUnidadeVenda").value !== "un" || document.getElementById("produtoRapido").checked) && !await abrirAlertaProduto({titulo:"Ir para reposição?", mensagem:"Os dados não salvos deste novo produto serão descartados.", textoConfirmar:"Continuar", mostrarCancelar:true})) return;
  fecharModal();
  abrirSeletorCompraEstoque();
}

function abrirSeletorCompraEstoque() {
  if (!podeRegistrarCompraEstoque()) return;
  if (!sistemaOnline()) return abrirAlertaProduto({titulo:"Operação online", mensagem:"Conecte-se para registrar compras."});
  document.getElementById("buscaCompraEstoque").value = "";
  document.getElementById("seletorCompraNovo").hidden = !podeCriarCompraInicial();
  renderSeletorCompraEstoque();
  document.getElementById("seletorCompraEstoque").showModal();
  document.getElementById("buscaCompraEstoque").focus();
}

function abrirNovoProdutoCompra() {
  if (!podeCriarCompraInicial()) return;
  const busca = document.getElementById("buscaCompraEstoque").value.trim();
  document.getElementById("seletorCompraEstoque").close();
  abrirModalNovo(true);
  if (/^(?:\d{8}|\d{12,14})$/.test(busca)) document.getElementById("produtoCodigo").value = busca;
}

function renderSeletorCompraEstoque() {
  const normalizar = v => String(v ?? "").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();
  const busca = normalizar(document.getElementById("buscaCompraEstoque").value);
  const encontrados = produtos.filter(p => p.ativo && itemControlaEstoque(p) && obterTipoItemProduto(p) === "produto" && [p.nome,p.codigo_barras,p.codigo,p.categoria].some(v => normalizar(v).includes(busca))).sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR"));
  const lista = document.getElementById("listaSeletorCompra");
  lista.replaceChildren();
  document.getElementById("statusSeletorCompra").textContent = encontrados.length ? `${encontrados.length} produto(s)${encontrados.length > 100 ? " · refine a busca para ver os demais" : ""}` : busca ? "Nenhum produto encontrado. Confira a busca ou cadastre um novo produto." : "Nenhum produto ativo com estoque controlado.";
  encontrados.slice(0,100).forEach(p => {
    const botao = document.createElement("button");
    botao.className = "btn-ghost seletor-compra-item";
    botao.type = "button";
    botao.innerHTML = `<strong>${escaparHTMLProduto(p.nome)}</strong><small>${escaparHTMLProduto(p.codigo_barras || p.codigo || "Sem código")} · Estoque: ${escaparHTMLProduto(p.estoque ?? 0)}</small>`;
    botao.onclick = () => { document.getElementById("seletorCompraEstoque").close(); abrirModalMovimentacaoEstoque(p.id, true); };
    lista.append(botao);
  });
}

async function abrirCompraDoCadastroProduto() {
  const id = document.getElementById("produtoId").value;
  if (!id || !podeRegistrarCompraEstoque()) return;
  const confirmado = await abrirAlertaProduto({titulo:"Registrar compra", mensagem:"A compra usa os dados já salvos. Alterações não salvas no cadastro serão descartadas. Continuar?", textoConfirmar:"Continuar", mostrarCancelar:true});
  if (!confirmado) return;
  fecharModal();
  abrirModalMovimentacaoEstoque(id, Boolean(produtos.find(p=>String(p.id)===id)?.ativo));
}

function atualizarPrevisaoCompraEstoque() {
  const tipo = document.getElementById("movEstoqueTipo").value;
  document.querySelectorAll(".movEstoquePrevisao").forEach(item => { item.hidden = tipo !== "compra"; });
  if (tipo !== "compra") return;
  if (!quantidadeValidaProduto("movEstoqueQuantidade", true)) {
    document.getElementById("movEstoquePrevisaoEstoque").textContent = "—";
    document.getElementById("movEstoquePrevisaoTotal").textContent = "—";
    atualizarTextoPagoCaixa("movEstoquePagoCaixa", null);
    return;
  }
  const qtd = normalizarEstoque(document.getElementById("movEstoqueQuantidade").value);
  const custo = window.crvFornecedores.campoValor(document.getElementById("movEstoqueCustoCompra").value);
  const total = custo == null || Number.isNaN(custo) || !qtd ? null : custo * qtd;
  document.getElementById("movEstoquePrevisaoEstoque").textContent = Number(produtoMovimentacaoSelecionado?.estoque || 0) + qtd;
  document.getElementById("movEstoquePrevisaoTotal").textContent = total == null ? "—" : fmt(total);
  atualizarTextoPagoCaixa("movEstoquePagoCaixa", total);
}

// ===== COMPRA PAGA COM DINHEIRO DO CAIXA =====
// Sempre começa desmarcado. A compra e a sangria são gravadas juntas pelo banco.
const AVISO_SQL_COMPRA_CAIXA = "A atualização do banco para compra paga com dinheiro do caixa ainda não foi aplicada. Nada foi registrado.";
let caixaParaCompra = null;
let consultaCaixaCompra = 0;

function podePagarCompraNoCaixa() {
  return featureProdutosAtiva("movimentacoes_caixa") &&
    typeof window.crvOperadorPodeEspecial === "function" &&
    window.crvOperadorPodeEspecial("sangria") === true;
}

async function prepararPagoCaixa(id) {
  const grupo = document.getElementById(`${id}Grupo`);
  const campo = document.getElementById(id);
  const ajuda = document.getElementById(`${id}Ajuda`);
  const consulta = ++consultaCaixaCompra;
  campo.checked = false;
  campo.disabled = true;
  caixaParaCompra = null;
  grupo.hidden = !podePagarCompraNoCaixa();
  if (grupo.hidden) return;

  ajuda.textContent = "Conferindo o caixa…";
  try {
    const { data, error } = await sb.from("caixa").select("id")
      .eq("empresa_id", obterEmpresaId()).eq("status", "aberto")
      .order("data_abertura", { ascending: false }).limit(1);
    if (error) throw error;
    if (consulta !== consultaCaixaCompra) return;
    caixaParaCompra = data?.[0]?.id || null;
    campo.disabled = !caixaParaCompra;
    ajuda.textContent = caixaParaCompra ? "" : "O caixa está fechado. Abra o caixa para usar esta opção.";
  } catch {
    if (consulta !== consultaCaixaCompra) return;
    ajuda.textContent = "Não foi possível conferir o caixa agora.";
  }
  if (id === "movEstoquePagoCaixa") atualizarPrevisaoCompraEstoque();
  else atualizarCompraInicial();
}

function atualizarTextoPagoCaixa(id, total) {
  if (!caixaParaCompra) return;
  const valor = total > 0 ? ` de ${fmt(total)}` : "";
  document.getElementById(`${id}Ajuda`).textContent = document.getElementById(id).checked
    ? `A sangria${valor} entra no caixa junto com a compra.`
    : "Marque só se o dinheiro saiu da gaveta. A sangria é lançada sozinha.";
}

async function abrirModalMovimentacaoEstoque(id, modoCompra = false) {
  const produto = produtos.find(item => String(item.id) === String(id));

  if (!produto || !itemControlaEstoque(produto) || (modoCompra && !produto.ativo)) {
    if (modoCompra) {
      await abrirAlertaProduto({ titulo: "Produto indisponível", mensagem: "Escolha um produto ativo com estoque controlado." });
    }
    return;
  }

  if (!podeRegistrarCompraEstoque()) {
    await abrirAlertaProduto({
      titulo: "Acesso não permitido",
      mensagem: "Este operador não possui permissão para movimentar estoque."
    });
    return;
  }

  if (!sistemaOnline()) {
    await abrirAlertaProduto({
      titulo: "Operação online",
      mensagem: "Movimentações administrativas de estoque exigem conexão com o Supabase."
    });
    return;
  }

  if (movimentacaoEstoqueEmProcessamento) return;
  produtoMovimentacaoSelecionado = produto;
  requisicaoCompraEstoque = null;
  document.getElementById("movEstoqueTipo").disabled = false;
  document.getElementById("movEstoqueTitulo").textContent = modoCompra ? "Registrar compra" : "Movimentar estoque";
  document.getElementById("movEstoqueAcao").textContent = modoCompra ? "Registrar compra" : "Registrar movimentação";
  document.getElementById("movEstoqueVoltarCompras").hidden = !modoCompra;
  document.getElementById("movEstoqueCustoCompra").value = "";
  document.getElementById("movEstoqueNovoFornecedor").hidden = !window.crvFornecedores.pode("criar");
  carregarFornecedoresMovimentacao();
  prepararPagoCaixa("movEstoquePagoCaixa");

  document.getElementById("movEstoqueProdutoId").value = produto.id;
  document.getElementById("movEstoqueProdutoNome").textContent = produto.nome;
  document.getElementById("movEstoqueTipo").value = produto.ativo ? "compra" : "entrada";
  document.getElementById("movEstoqueQuantidade").value = "";
  document.getElementById("movEstoqueNovoTotal").value = "";
  document.getElementById("movEstoqueMotivo").value = produto.ativo ? "Compra para reposição" : "";

  atualizarResumoMovimentacaoEstoque();
  atualizarFormularioMovimentacaoEstoque();

  const modal = document.getElementById("modalMovimentacaoEstoque");
  if (modal) modal.style.display = "flex";

  await carregarHistoricoEstoqueProduto();

  setTimeout(() => document.getElementById("movEstoqueQuantidade")?.focus(), 80);
  if (window.lucide) lucide.createIcons();
}

function fecharModalMovimentacaoEstoque() {
  if (movimentacaoEstoqueEmProcessamento) return;
  consultaFornecedorEstoque++;
  const modal = document.getElementById("modalMovimentacaoEstoque");
  if (modal) modal.style.display = "none";

  produtoMovimentacaoSelecionado = null;
  movimentacaoEstoqueEmProcessamento = false;
}

function atualizarResumoMovimentacaoEstoque() {
  const produto = produtoMovimentacaoSelecionado;
  const resumo = document.getElementById("movEstoqueAtual");

  if (!produto || !resumo) return;

  const quantidade = Number(produto.estoque || 0);
  resumo.textContent = `${quantidade} ${labelUnidadeVendaProduto(
    unidadeVendaProduto(produto),
    quantidade
  )}`;
}

function atualizarFormularioMovimentacaoEstoque() {
  const tipo = String(document.getElementById("movEstoqueTipo")?.value || "entrada");
  const grupoQuantidade = document.getElementById("movEstoqueQuantidadeGrupo");
  const grupoNovoTotal = document.getElementById("movEstoqueNovoTotalGrupo");

  if (grupoQuantidade) grupoQuantidade.style.display = tipo === "ajuste" ? "none" : "flex";
  if (grupoNovoTotal) grupoNovoTotal.style.display = tipo === "ajuste" ? "flex" : "none";
  const ocultarCompra = tipo !== "compra";
  document.getElementById("efeitoMovimentacao").textContent = ({
    compra: "Soma ao estoque e registra em Compras, mesmo sem fornecedor. Se você não comprou agora, troque para Entrada manual.",
    entrada: "Soma ao estoque sem registrar compra. Use para brindes ou saldo anterior.",
    ajuste: "Substitui o saldo atual pela quantidade contada. Não registra compra."
  })[tipo] || "Retira a quantidade informada do estoque. Não registra compra.";
  document.getElementById("movEstoqueTitulo").textContent = ocultarCompra ? "Movimentar estoque" : "Registrar compra";
  document.getElementById("movEstoqueAcao").textContent = ocultarCompra ? "Registrar movimentação" : "Registrar compra";
  document.getElementById("movEstoqueVoltarCompras").hidden = ocultarCompra;
  if (!ocultarCompra && !document.getElementById("movEstoqueMotivo").value.trim()) document.getElementById("movEstoqueMotivo").value = "Compra para reposição";
  if (ocultarCompra && document.getElementById("movEstoqueMotivo").value === "Compra para reposição") document.getElementById("movEstoqueMotivo").value = "";
  atualizarPrevisaoCompraEstoque();
  document.getElementById("movEstoqueCompraGrupo").hidden = ocultarCompra;
  document.getElementById("movEstoqueCompraGrupo").style.display = ocultarCompra ? "none" : "";
  document.getElementById("movEstoqueCompraStatus").hidden = ocultarCompra;
  document.getElementById("movEstoqueUltimaCompra").hidden = ocultarCompra;
  document.getElementById("movEstoquePagoCaixaGrupo").hidden = ocultarCompra || !podePagarCompraNoCaixa();
  if (ocultarCompra) document.getElementById("movEstoquePagoCaixa").checked = false;
}

function labelTipoMovimentacaoEstoque(tipo) {
  const labels = {
    entrada: "Entrada",
    saida: "Saída manual",
    ajuste: "Ajuste",
    perda: "Perda",
    vencimento: "Vencimento",
    devolucao: "Devolução",
    venda: "Venda",
    cancelamento_venda: "Cancelamento de venda",
    carga_inicial: "Carga inicial"
  };

  return labels[String(tipo || "")] || String(tipo || "Movimentação");
}

function formatarDataHoraEstoqueProduto(valor) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "—";

  return data.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short"
  });
}

function renderizarLinhaHistoricoEstoqueProduto(item) {
  const variacao = Number(item.variacao || 0);
  const anterior = Number(item.estoque_anterior || 0);
  const posterior = Number(item.estoque_posterior || 0);
  const sinal = variacao > 0 ? "+" : variacao < 0 ? "−" : "";
  const compra = item.compra;
  const custo = compra?.custo_unitario;
  const detalheCompra = compra
    ? `<span class="mov-estoque-item-compra">${escaparHTMLProduto(compra.fornecedor?.nome || "Sem fornecedor")}${
        custo == null ? "" : ` · ${fmt(custo)} cada · ${fmt(custo * Number(compra.quantidade || 0))}`}</span>`
    : "";
  return `
    <div class="mov-estoque-item ${variacao > 0 ? "entrada" : variacao < 0 ? "saida" : ""}">
      <div class="mov-estoque-item-main">
        <strong>${compra ? "Compra" : escaparHTMLProduto(labelTipoMovimentacaoEstoque(item.tipo))}</strong>
        ${detalheCompra}
        <span>${escaparHTMLProduto(item.motivo || "Sem motivo registrado")}</span>
      </div>
      <div class="mov-estoque-item-valores">
        <strong>${sinal}${Math.abs(variacao)}</strong>
        <span>${anterior} → ${posterior}</span>
        <small>${escaparHTMLProduto(formatarDataHoraEstoqueProduto(item.criado_em))}</small>
      </div>
    </div>`;
}

// Fornecedor e custo ficam em Compras. Se a consulta falhar, o histórico aparece sem eles.
async function anexarComprasAoHistorico(movimentacoes) {
  const ids = movimentacoes.filter(item => item.tipo === "entrada").map(item => item.id);
  if (!ids.length || !window.crvFornecedores?.pode()) return movimentacoes;
  try {
    const { data, error } = await sb.from("compras_fornecedor")
      .select("movimentacao_id, quantidade, custo_unitario, fornecedor:fornecedores(nome)")
      .eq("empresa_id", obterEmpresaId())
      .in("movimentacao_id", ids);
    if (error) throw error;
    const compras = new Map((data || []).map(compra => [compra.movimentacao_id, compra]));
    return movimentacoes.map(item => ({ ...item, compra: compras.get(item.id) }));
  } catch {
    return movimentacoes;
  }
}

async function carregarHistoricoEstoqueProduto() {
  const lista = document.getElementById("movEstoqueHistoricoLista");
  const produtoId = produtoMovimentacaoSelecionado?.id;

  if (!lista || !produtoId) return;

  lista.innerHTML = `<div class="mov-estoque-carregando">Carregando histórico...</div>`;

  try {
    const { data, error } = await sb
      .from("estoque_movimentacoes")
      .select("id, tipo, quantidade, variacao, estoque_anterior, estoque_posterior, motivo, criado_em")
      .eq("empresa_id", obterEmpresaId())
      .eq("produto_id", produtoId)
      .order("criado_em", { ascending: false })
      .limit(20);

    if (error) throw error;

    const movimentacoes = await anexarComprasAoHistorico(Array.isArray(data) ? data : []);
    if (produtoId !== produtoMovimentacaoSelecionado?.id) return;

    if (!movimentacoes.length) {
      lista.innerHTML = `
        <div class="mov-estoque-vazio">
          Nenhuma movimentação registrada ainda.
        </div>
      `;
      return;
    }

    lista.innerHTML = movimentacoes.map(renderizarLinhaHistoricoEstoqueProduto).join("");
  } catch (err) {
    lista.innerHTML = `
      <div class="mov-estoque-vazio erro">
        Não foi possível carregar o histórico: ${escaparHTMLProduto(err.message)}
      </div>
    `;
  }
}

async function abrirHistoricoCompletoEstoqueProduto() {
  const produto = produtoMovimentacaoSelecionado;
  if (!produto || !sistemaOnline()) return;
  const dialogo = document.createElement("dialog");
  dialogo.className = "card forn-dialog modal-historico-estoque-completo";
  dialogo.setAttribute("aria-labelledby", "historicoEstoqueCompletoTitulo");
  dialogo.innerHTML = `
    <header>
      <div><h3 id="historicoEstoqueCompletoTitulo">Todas as movimentações</h3><p>${escaparHTMLProduto(produto.nome)}</p></div>
      <button type="button" class="btn-ghost" data-fechar aria-label="Fechar"><i data-lucide="x" width="16" height="16"></i></button>
    </header>
    <div class="historico-estoque-completo-lista" id="historicoEstoqueCompletoLista"></div>
    <footer>
      <button type="button" class="btn-ghost janela-esquerda" id="historicoEstoqueMais" hidden>Carregar mais</button>
      <button type="button" class="btn-ghost" data-fechar>Fechar</button>
    </footer>`;
  document.body.appendChild(dialogo);
  dialogo.addEventListener("close", () => dialogo.remove(), { once: true });
  dialogo.querySelectorAll("[data-fechar]").forEach(botao => botao.onclick = () => dialogo.close());
  const lista = dialogo.querySelector("#historicoEstoqueCompletoLista");
  const mais = dialogo.querySelector("#historicoEstoqueMais");
  let pagina = 0;
  async function carregarPagina() {
    mais.disabled = true;
    if (pagina === 0) lista.innerHTML = '<p class="edicao-massa-vazio">Carregando histórico...</p>';
    try {
      const inicio = pagina * 100;
      const { data, error } = await sb.from("estoque_movimentacoes")
        .select("id, tipo, quantidade, variacao, estoque_anterior, estoque_posterior, motivo, criado_em")
        .eq("empresa_id", obterEmpresaId())
        .eq("produto_id", produto.id)
        .order("criado_em", { ascending: false })
        .order("id", { ascending: false })
        .range(inicio, inicio + 99);
      if (error) throw error;
      const linhas = await anexarComprasAoHistorico(Array.isArray(data) ? data : []);
      if (pagina === 0) lista.innerHTML = "";
      lista.insertAdjacentHTML("beforeend", linhas.map(renderizarLinhaHistoricoEstoqueProduto).join(""));
      if (!linhas.length && pagina === 0) lista.innerHTML = '<p class="janela-vazia">Nenhuma movimentação registrada ainda.</p>';
      pagina++;
      mais.hidden = linhas.length < 100;
    } catch (erro) {
      if (pagina === 0) lista.textContent = `Não foi possível carregar o histórico: ${erro.message}`;
      mais.hidden = true;
    } finally {
      mais.disabled = false;
    }
  }
  mais.onclick = carregarPagina;
  window.lucide?.createIcons();
  dialogo.showModal();
  await carregarPagina();
}

async function carregarFornecedoresMovimentacao(preferido = "") {
  const consulta = ++consultaFornecedorEstoque;
  const seletor = document.getElementById("movEstoqueFornecedor");
  const mensagem = document.getElementById("movEstoqueCompraStatus");
  seletor.replaceChildren(new Option("Sem fornecedor", ""));
  seletor.disabled = true;
  seletor.dataset.carregando = "1";
  mensagem.textContent = "Carregando fornecedores…";
  const ultimaCompra = document.getElementById("movEstoqueUltimaCompra");
  ultimaCompra.textContent = "";
  const produtoId = produtoMovimentacaoSelecionado?.id;
  try {
    const fornecedores = await window.crvFornecedores.listar(true);
    if (consulta !== consultaFornecedorEstoque) return;
    fornecedores.forEach(item => seletor.add(new Option(item.nome, item.id)));
    seletor.disabled = false;
    seletor.dataset.carregando = "0";
    if (preferido && fornecedores.some(f=>f.id===preferido)) seletor.value=preferido;
    mensagem.textContent = preferido && !seletor.value ? "Fornecedor indisponível. Confira antes de registrar." : fornecedores.length ? "" : "Nenhum fornecedor ativo cadastrado.";
    if (produtoId) {
      const {data,error}=await window.crvFornecedores.consultaCompras().eq("produto_id",produtoId)
        .not("custo_unitario","is",null).limit(1);
      if (!error && consulta===consultaFornecedorEstoque && data?.length) {
        const item=data[0];
        ultimaCompra.textContent = "Último custo registrado: "+fmt(item.custo_unitario)+" · "+(item.fornecedor?.nome||"Sem fornecedor")+" · "+window.crvFornecedores.dia.format(new Date(item.criado_em));
      }
    }
  } catch {
    if (consulta === consultaFornecedorEstoque) {
      seletor.dataset.carregando = "0";
      mensagem.textContent = "Fornecedores indisponíveis. Você ainda pode movimentar o estoque sem fornecedor.";
    }
  }
}

function botaoComprasProduto(produto) {
  return `<button type="button" class="produto-btn" title="Histórico de compras"
    aria-label="Histórico de compras de ${escaparHTMLProduto(produto.nome)}"
    onclick="abrirComprasProduto('${produto.id}')"><i data-lucide="truck" width="15" height="15"></i></button>`;
}

function abrirComprasProduto(id) {
  const api = window.crvFornecedores;
  if (!api.pode() || !/^[a-f0-9-]{36}$/i.test(id)) return;
  const dialogo = document.createElement("dialog");
  dialogo.className = "card forn-dialog";
  dialogo.setAttribute("aria-labelledby", "comprasProdutoTitulo");
  const produto = produtos.find(item => item.id === id);
  dialogo.innerHTML = `<header><div><h3 id="comprasProdutoTitulo">Histórico de compras</h3>
    <p>${escaparHTMLProduto(produto?.nome || "")}</p></div><button class="btn-ghost" type="button" data-fechar aria-label="Fechar"><i data-lucide="x" width="16" height="16"></i></button></header>
    <div class="forn-tabela"></div><p class="forn-status" role="status"></p>
    <footer><button class="btn-ghost janela-esquerda" type="button" data-mais hidden>Carregar mais</button>
    <button class="btn-ghost" type="button" data-fechar>Fechar</button></footer>`;
  const tabela = dialogo.querySelector(".forn-tabela");
  const status = dialogo.querySelector("[role=status]");
  const mais = dialogo.querySelector("[data-mais]");
  const linhas = [];
  dialogo.querySelectorAll("[data-fechar]").forEach(botao => botao.onclick = () => dialogo.close());
  const fecharNaTroca = () => dialogo.close();
  document.addEventListener("crv:operador-alterado", fecharNaTroca);
  dialogo.addEventListener("close", () => {
    document.removeEventListener("crv:operador-alterado", fecharNaTroca);
    dialogo.remove();
  }, { once: true });

  async function carregar() {
    mais.disabled = true;
    status.textContent = "Carregando compras…";
    try {
      const { data, error } = await api.consultaCompras().eq("produto_id", id).range(linhas.length, linhas.length + 49);
      if (error) throw error;
      if (!dialogo.open || !api.pode()) return;
      linhas.push(...data);
      tabela.innerHTML = linhas.length ? api.tabelaCompras(linhas, { semProduto: true }) : "";
      status.textContent = linhas.length ? "" : "Nenhuma compra registrada para este produto.";
      mais.hidden = data.length < 50;
    } catch {
      status.textContent = "Não foi possível consultar as compras. Confira a conexão e tente novamente.";
    } finally {
      mais.disabled = false;
    }
  }
  mais.onclick = carregar;
  document.body.append(dialogo);
  window.lucide?.createIcons();
  dialogo.showModal();
  carregar();
}

document.addEventListener("crv:permissoes-prontas", () => {
  renderProdutos();
  const id = new URLSearchParams(location.search).get("historicoCompra");
  if (id) abrirComprasProduto(id);
});

async function salvarMovimentacaoEstoqueProduto() {
  if (movimentacaoEstoqueEmProcessamento || !produtoMovimentacaoSelecionado) return;
  const produto = produtoMovimentacaoSelecionado;
  const botao = document.getElementById("btnConfirmarMovimentacaoEstoque");
  const tipo = document.getElementById("movEstoqueTipo").value;
  if (!quantidadeValidaProduto(tipo === "ajuste" ? "movEstoqueNovoTotal" : "movEstoqueQuantidade", true)) {
    return abrirAlertaProduto({titulo:"Quantidade inválida", mensagem:"Informe uma quantidade inteira de até seis dígitos. Para zerar o saldo no inventário, digite 0."});
  }
  const quantidade = normalizarEstoque(document.getElementById("movEstoqueQuantidade").value);
  const novoEstoque = normalizarEstoque(document.getElementById("movEstoqueNovoTotal").value);
  const motivo = document.getElementById("movEstoqueMotivo").value.trim();
  const fornecedor = tipo === "compra" ? document.getElementById("movEstoqueFornecedor").value : "";
  const custo = tipo === "compra"
    ? window.crvFornecedores.campoValor(document.getElementById("movEstoqueCustoCompra").value) : null;
  const operador = obterOperadorAtualIdProdutos();
  const caixaPagador = tipo === "compra" && document.getElementById("movEstoquePagoCaixa").checked ? caixaParaCompra : null;
  if (tipo === "compra" && document.getElementById("movEstoqueFornecedor").dataset.carregando === "1") return abrirAlertaProduto({titulo:"Aguarde", mensagem:"Aguarde o carregamento dos fornecedores."});

  movimentacaoEstoqueEmProcessamento = true;
  botao.disabled = true;
  try {
    if (!podeRegistrarCompraEstoque() ||
        !await confirmarPermissaoAtualProdutos("editar", ["movimentar_estoque", ...(caixaPagador ? ["sangria"] : [])]) ||
        operador !== obterOperadorAtualIdProdutos()) {
      await abrirAlertaProduto({ titulo: "Acesso não permitido", mensagem: caixaPagador
        ? "Este operador não possui permissão para movimentar estoque e registrar sangria."
        : "Este operador não possui permissão para movimentar estoque." });
      return;
    }
    if (tipo !== "ajuste" && quantidade <= 0) {
      await abrirAlertaProduto({ titulo: "Quantidade inválida", mensagem: "Informe uma quantidade maior que zero." });
      return;
    }
    if (motivo.length < 3) {
      await abrirAlertaProduto({ titulo: "Motivo obrigatório", mensagem: "Informe o motivo da movimentação de estoque." });
      return;
    }
    if (Number.isNaN(custo)) {
      await abrirAlertaProduto({ titulo: "Custo inválido", mensagem: "Use o formato 12,50 para informar o custo unitário." });
      return;
    }

    if (tipo === "compra" && (!produto.ativo || custo == null)) {
      await abrirAlertaProduto({
        titulo: "Dados da compra",
        mensagem: "Selecione um produto ativo e informe o custo unitário real da compra. Para uma entrada sem compra, escolha Entrada manual (sem compra)."
      });
      return;
    }

    if (caixaPagador && !(custo > 0)) {
      await abrirAlertaProduto({ titulo: "Custo da compra", mensagem: "Informe um custo maior que zero para retirar o valor do caixa." });
      return;
    }

    const parametrosComuns = { p_produto_id: produto.id, p_motivo: motivo, p_operador_id: operador };
    let resposta;
    if (tipo === "compra") {
      const dados = { ...parametrosComuns, p_fornecedor_id: fornecedor || null, p_quantidade: quantidade, p_custo: custo };
      const assinatura = JSON.stringify(dados);
      if (requisicaoCompraEstoque?.assinatura !== assinatura) {
        requisicaoCompraEstoque = { assinatura, id: crypto.randomUUID() };
      }
      // Mesmo identificador ao repetir: nem a compra nem a sangria entram duas vezes.
      resposta = caixaPagador
        ? await sb.rpc("crv_entrada_compra_caixa", { ...dados, p_operacao: requisicaoCompraEstoque.id, p_caixa_id: caixaPagador })
        : await sb.rpc("crv_entrada_compra", { ...dados, p_operacao: requisicaoCompraEstoque.id });
      if (caixaPagador && resposta.error?.code === "PGRST202") throw new Error(AVISO_SQL_COMPRA_CAIXA);
    } else if (tipo === "ajuste") {
      resposta = await sb.rpc("ajustar_estoque_produto", { ...parametrosComuns, p_novo_estoque: novoEstoque });
    } else {
      resposta = await sb.rpc("movimentar_estoque_produto", {
        ...parametrosComuns, p_tipo: tipo, p_quantidade: quantidade,
        p_referencia_tipo: "manual", p_referencia_id: null, p_venda_id: null, p_caixa_id: null
      });
    }

    if (resposta.error) throw resposta.error;
    requisicaoCompraEstoque = null;
    // Não substitua o estoque por zero se a RPC retornar sem estoque_posterior.
    const estoqueRetornado = resposta.data?.estoque_posterior;
    if (estoqueRetornado != null) produto.estoque = Number(estoqueRetornado);
    else if (tipo === "ajuste") produto.estoque = novoEstoque;
    else produto.estoque = Number(produto.estoque || 0) + (["compra", "entrada"].includes(tipo) ? quantidade : -quantidade);
    ["movEstoqueQuantidade", "movEstoqueNovoTotal", "movEstoqueMotivo", "movEstoqueCustoCompra", "movEstoqueFornecedor"]
      .forEach(id => { document.getElementById(id).value = ""; });

    atualizarResumoMovimentacaoEstoque();
    try {
      await carregarHistoricoEstoqueProduto();
      await carregarProdutos();
      produtoMovimentacaoSelecionado = produtos.find(item => String(item.id) === String(produto.id)) || produto;
      atualizarResumoMovimentacaoEstoque();
      atualizarPrevisaoCompraEstoque();
      preencherFiltrosCategoriaProduto();
      renderProdutos();
    } catch {
      logProdutos("Movimentação registrada. Recarregue a página para atualizar a lista.", "warn");
      return;
    }
    logProdutos("Movimentação de estoque registrada.", "success");
    if (tipo === "compra") {
      document.getElementById("movEstoqueMotivo").value = "Compra para reposição";
      prepararPagoCaixa("movEstoquePagoCaixa");
      await abrirAlertaProduto({titulo:"Compra registrada", mensagem: caixaPagador
        ? `Estoque atualizado e sangria de ${fmt(custo * quantidade)} lançada no caixa.`
        : "Estoque atualizado. Consulte o histórico em Compras."});
    }
  } catch (err) {
    await abrirAlertaProduto({
      titulo: "Movimentação sem confirmação",
      mensagem: escaparHTMLProduto(err.message || "Confira o histórico antes de registrar a mesma entrada novamente.")
    });
  } finally {
    movimentacaoEstoqueEmProcessamento = false;
    botao.disabled = false;
  }
}

// ======================================================
// EXCLUIR
// ======================================================
async function confirmarExcluir(id) {
  const produto = produtos.find(item => item.id === id);

  if (!produto) {
    await abrirAlertaProduto({
      titulo: "Item não encontrado",
      mensagem: "Não foi possível localizar este item.",
      textoConfirmar: "Fechar"
    });

    return;
  }

  idExcluir = id;

  const tipoItem = obterTipoItemProduto(produto);
  const tituloExcluir = document.getElementById("tituloExcluirItem");

  if (tituloExcluir) {
    tituloExcluir.textContent = `Excluir ${tiposItemCatalogo[tipoItem].singular}?`;
  }

  const msg = document.getElementById("msgExcluir");

  if (msg) {
    msg.textContent = `"${produto.nome}" será removido permanentemente.`;
  }

  const btn = document.getElementById("btnConfirmarExcluir");

  if (btn) {
    btn.onclick = () => excluirProduto(id);
  }

  const modal = document.getElementById("modalExcluir");

  if (modal) {
    modal.style.display = "flex";
  }

  if (window.lucide) {
    lucide.createIcons();
  }
}

async function excluirProduto(id) {
  if (typeof crvOperadorPodeModulo !== "function"
      || !crvOperadorPodeModulo("produtos", "excluir")
      || !await confirmarPermissaoAtualProdutos("excluir")) {
    await abrirAlertaProduto({
      titulo: "Acesso não permitido",
      mensagem: "Este operador não possui permissão para excluir este item."
    });
    return;
  }
  if (!sistemaOnline()) {
    await abrirAlertaProduto({
      titulo: "Sistema offline",
      mensagem: "Sistema sem conexão com Supabase. Aguarde e tente novamente.",
      textoConfirmar: "Fechar"
    });

    return;
  }

  try {
    const empresaId = obterEmpresaId();
    const removido = produtos.find(item => item.id === id);

    const { error } = await sb
      .from("produtos")
      .delete()
      .eq("id", id)
      .eq("empresa_id", empresaId);

    if (error) throw error;

    window.crvRegistrarAuditoria?.({
      modulo: "produtos",
      acao: "excluir_produto",
      tabela: "produtos",
      registroId: id,
      descricao: `${removido?.nome || "Item"} excluído`
    });

    logProdutos("Item excluído.", "success");

    idExcluir = null;

    fecharModal();

    await carregarProdutos();
    preencherFiltrosCategoriaProduto();
    renderProdutos();

  } catch (err) {
    logProdutos("Erro ao excluir: " + err.message, "error");

    await abrirAlertaProduto({
      titulo: "Erro ao excluir item",
      mensagem: err.message || "Não foi possível excluir o item.",
      textoConfirmar: "Fechar"
    });
  }
}

// ======================================================
// MODAL
// ======================================================
function fecharModal() {
  const modalProduto = document.getElementById("modalProduto");
  const modalExcluir = document.getElementById("modalExcluir");

  if (modalProduto) {
    modalProduto.style.display = "none";
    codigoConsultadoEan = "";
    limparConsultaProdutoEan();
  }

  if (modalExcluir) {
    modalExcluir.style.display = "none";
  }

  produtoEstoqueOriginal = null;
  resetCompraInicial();
}

// ======================================================
// STATUS CAIXA NO TOPO
// ======================================================
async function atualizarStatusCaixa() {
  const dot = document.getElementById("statusDot");
  const text = document.getElementById("statusText");

  if (!dot || !text || !sistemaOnline()) return;

  try {
    const { data, error } = await sb
      .from("caixa")
      .select("id,status,data_abertura")
      .eq("empresa_id", obterEmpresaId())
      .eq("status", "aberto")
      .limit(1);

    if (error) throw error;

    if (data && data.length > 0) {
      dot.classList.remove("closed");
      dot.classList.add("open");
      crvAplicarStatusCaixa(true, data[0]);
    } else {
      dot.classList.remove("open");
      dot.classList.add("closed");
      crvAplicarStatusCaixa(false);
    }

  } catch (err) {
    logProdutos("Erro ao atualizar status do caixa: " + err.message, "error");
  }
}

// ======================================================
// PREVIEW DE MARGEM / LUCRO
// ======================================================

function atualizarPreviewMargemProduto() {
  const precoVenda = normalizarPreco(
    document.getElementById("produtoPreco")?.value
  );

  const precoCusto = normalizarPreco(
    document.getElementById("produtoPrecoCusto")?.value
  );

  const preview = document.getElementById("produtoMargemPreview");

  if (!preview) return;
  document.getElementById("produtoPrecoCusto").setAttribute(
    "aria-invalid", String(precoVenda > 0 && precoCusto > precoVenda)
  );

  if (precoVenda <= 0) {
    preview.textContent = "Informe venda e custo";
    preview.classList.remove("lucro-negativo", "lucro-positivo");
    return;
  }

  const lucro = precoVenda - precoCusto;
  const margem = (lucro / precoVenda) * 100;
  preview.textContent = lucro < 0
    ? "O preço de custo está acima do preço de venda."
    : `Lucro un.: ${fmt(lucro)} · Margem: ${margem.toFixed(1)}%`;
  preview.classList.toggle("lucro-negativo", lucro < 0);
  preview.classList.toggle("lucro-positivo", lucro >= 0);
}

document.addEventListener("input", event => {
  if (
    event.target &&
    (
      event.target.id === "produtoPreco" ||
      event.target.id === "produtoPrecoCusto"
    )
  ) {
    atualizarPreviewMargemProduto();
  }

  if (event.target?.id === "produtoEstoque") {
    atualizarMotivoAjusteProduto();
  }
});

// ======================================================
// MÁSCARAS DO FORMULÁRIO DE PRODUTOS
// ======================================================
let consultaProdutoEan = null;
let inicioAutomaticoEan = null;
let ultimaRespostaEan = null;
let codigoConsultadoEan = "";

function podeConsultarProdutoEan() {
  return document.getElementById("produtoTipoItem").value === "produto"
    && !document.getElementById("produtoId").value;
}

function gtinValidoProduto(ean) {
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(ean) || /^0+$/.test(ean)) return false;
  const gtin14 = ean.padStart(14, "0");
  let soma = 0;
  let peso = 3;
  for (let indice = 12; indice >= 0; indice--) {
    soma += Number(gtin14[indice]) * peso;
    peso = peso === 3 ? 1 : 3;
  }
  return (10 - (soma % 10)) % 10 === Number(gtin14[13]);
}

function limparConsultaProdutoEan() {
  clearTimeout(inicioAutomaticoEan);
  if (consultaProdutoEan) {
    consultaProdutoEan.abort();
    consultaProdutoEan = null;
    document.getElementById("btnSalvarProduto").disabled = false;
  }

  const disponivel = podeConsultarProdutoEan();
  const botao = document.getElementById("btnConsultarProdutoEan");
  botao.hidden = !disponivel;
  botao.disabled = false;
  for (const idAcao of ["btnAcaoProdutoEan", "btnReporProdutoEan"]) {
    const acao = document.getElementById(idAcao);
    acao.hidden = true;
    acao.onclick = null;
  }
  document.getElementById("linkConsultaSiteGs1").hidden = true;
  document.getElementById("produtoEanCreditos").hidden = true;
  const botaoCopiar = document.getElementById("btnCopiarProdutoEan");
  botaoCopiar.hidden = true;
  botaoCopiar.textContent = "Copiar EAN";
  const status = document.getElementById("produtoEanStatus");
  status.hidden = !disponivel;
  status.textContent = disponivel ? "GTIN/EAN de 8, 12, 13 ou 14 dígitos." : "";
}

function configurarConsultaProdutoEan() {
  const input = document.getElementById("produtoCodigo");
  input.addEventListener("input", () => {
    if (codigoConsultadoEan
        && input.value !== codigoConsultadoEan
        && podeConsultarProdutoEan()) {
      document.getElementById("produtoNome").value = "";
      codigoConsultadoEan = "";
    }
    limparConsultaProdutoEan();
    if (podeConsultarProdutoEan() && gtinValidoProduto(input.value)) {
      inicioAutomaticoEan = setTimeout(consultarProdutoEan, 450);
    }
  });
  input.addEventListener("keydown", event => {
    if (event.key !== "Enter" || !podeConsultarProdutoEan()) return;
    event.preventDefault();
    consultarProdutoEan();
  });
  document.getElementById("btnConsultarProdutoEan").onclick = consultarProdutoEan;
  const copiar = document.getElementById("btnCopiarProdutoEan");
  copiar.onclick = async () => {
    const ean = input.value;
    if (!gtinValidoProduto(ean)) return;
    try {
      await navigator.clipboard.writeText(ean);
      if (input.value === ean && !copiar.hidden) copiar.textContent = "EAN copiado";
    } catch {
      if (input.value !== ean || copiar.hidden) return;
      input.focus();
      input.select();
      copiar.textContent = "EAN selecionado · use Ctrl+C";
    }
  };
}

async function consultarProdutoEan() {
  const salvar = document.getElementById("btnSalvarProduto");
  if (!podeConsultarProdutoEan() || salvar.disabled) return;
  limparConsultaProdutoEan();

  const ean = document.getElementById("produtoCodigo").value;
  if (codigoConsultadoEan && codigoConsultadoEan !== ean) {
    document.getElementById("produtoNome").value = "";
  }
  const status = document.getElementById("produtoEanStatus");
  const botao = document.getElementById("btnConsultarProdutoEan");
  const acao = document.getElementById("btnAcaoProdutoEan");
  const siteGs1 = document.getElementById("linkConsultaSiteGs1");
  const mensagens = {
    funcao_nao_publicada: "A função consultar-ean13 ainda não foi publicada no Supabase.",
    nao_encontrado_off: "Este EAN ainda não está no Open Food Facts. Confira a embalagem.",
    nao_encontrado_catalogos: "Este EAN não foi encontrado nos catálogos disponíveis. Confira a embalagem.",
    limite_off: "O Open Food Facts limitou as consultas. Tente mais tarde.",
    limite_catalogos: "Os catálogos limitaram as consultas. Tente mais tarde.",
    sem_descricao_off: "O Open Food Facts encontrou o código, mas o produto está sem descrição.",
    sem_descricao_catalogos: "Um catálogo encontrou o código, mas o produto está sem descrição.",
    gtin_divergente_off: "O código retornado está diferente do informado. Confira a embalagem.",
    gtin_divergente_catalogos: "O código retornado está diferente do informado. Confira a embalagem.",
    indisponivel_off: "Não foi possível consultar o Open Food Facts neste momento.",
    indisponivel_catalogos: "Não foi possível consultar os catálogos neste momento.",
    sessao: "Entre novamente no PDV para consultar a GS1.",
    acesso: "Este usuário não tem permissão para consultar o catálogo.",
    sem_resposta: "Sem resposta da consulta. Confira a conexão e a publicação da função no Supabase."
  };
  const exibirAlternativa = codigo => {
    status.textContent = `${mensagens[codigo] || "A consulta do EAN está indisponível."} Você pode completar o cadastro manualmente.`;
    siteGs1.hidden = false;
    document.getElementById("btnCopiarProdutoEan").hidden = false;
  };

  if (!gtinValidoProduto(ean)) {
    status.textContent = "Confira os dígitos do código GTIN/EAN. Para código interno, preencha o cadastro manualmente.";
    return;
  }
  codigoConsultadoEan = ean;

  const empresaId = obterEmpresaId();
  const itemLocal = produtos.find(item => item.empresa_id === empresaId
    && (String(item.codigo_barras || "") === ean || String(item.codigo || "") === ean));
  const exibirDuplicado = item => {
    status.textContent = `Código já cadastrado para ${item.nome || "outro item"}.`;
    const existente = produtos.find(produto => produto.id === item.id);
    if (podeAtualizarEstoqueExistente(existente)) {
      const comoCompra = !document.getElementById("saldoAnterior").checked;
      const repor = document.getElementById("btnReporProdutoEan");
      status.textContent += ` Saldo atual: ${Number(existente.estoque || 0)}. Não é preciso cadastrar de novo.`;
      repor.hidden = false;
      repor.textContent = comoCompra ? "Repor este produto" : "Corrigir o saldo";
      repor.onclick = () => abrirEstoqueProdutoExistente(existente.id, comoCompra);
    }
    if (produtos.some(produto => produto.id === item.id) && crvOperadorPodeModulo("produtos", "editar")) {
      acao.hidden = false;
      acao.textContent = "Abrir produto existente";
      acao.onclick = () => abrirModalEditar(item.id);
    }
  };
  if (itemLocal) {
    exibirDuplicado(itemLocal);
    return;
  }
  if (!sistemaOnline()) {
    status.textContent = "Conecte-se para consultar o EAN. Você pode revisar o formulário enquanto isso.";
    return;
  }

  const controle = new AbortController();
  const timeout = setTimeout(() => controle.abort(), 23000);
  consultaProdutoEan = controle;
  salvar.disabled = true;
  botao.disabled = true;
  status.textContent = "Consultando código de barras…";

  try {
    const operadorId = sessionStorage.getItem("CRV_OPERADOR_ID") || null;
    const chaveConsulta = JSON.stringify([empresaId, operadorId, ean]);
    const recente = ultimaRespostaEan?.chave === chaveConsulta && ultimaRespostaEan.expiraEm > Date.now();
    const { data, error } = recente ? { data: ultimaRespostaEan.data } : await sb.functions.invoke("consultar-ean13", {
      body: { ean, empresaId, operadorId },
      signal: controle.signal
    });
    const codigoErro = error ? await crvEstadoErroEdge(error) : null;
    if (consultaProdutoEan !== controle || obterEmpresaId() !== empresaId) return;
    if (!recente && [
      "encontrado",
      "nao_encontrado_off",
      "nao_encontrado_catalogos",
      "sem_descricao_off",
      "sem_descricao_catalogos",
    ].includes(data?.codigo)) {
      ultimaRespostaEan = { chave: chaveConsulta, data, expiraEm: Date.now() + 60000 };
    }

    if (data?.codigo === "duplicado") {
      exibirDuplicado(data.produto);
      return;
    }
    if (data?.codigo !== "encontrado") {
      exibirAlternativa(codigoErro || data?.codigo);
      return;
    }

    const { nome, marca, conteudo, fonte, link } = data.produto;
    const creditoFonte = document.getElementById("produtoEanFonte");
    creditoFonte.textContent = fonte;
    creditoFonte.href = link || "#";
    document.getElementById("produtoEanCreditos").hidden = false;
    const inputNome = document.getElementById("produtoNome");
    if (!inputNome.value.trim()) inputNome.value = nome;
    else if (inputNome.value !== nome) {
      acao.hidden = false;
      acao.textContent = "Usar nome encontrado";
      acao.onclick = () => {
        inputNome.value = nome;
        acao.hidden = true;
        inputNome.focus();
      };
    }

    const detalhes = [fonte, nome, marca && `Marca ${marca}`, conteudo].filter(Boolean).join(" · ");
    status.textContent = `${detalhes}. Revise os campos, informe o preço e clique em Salvar.`;
  } catch {
    if (consultaProdutoEan === controle && obterEmpresaId() === empresaId) exibirAlternativa("sem_resposta");
  } finally {
    clearTimeout(timeout);
    if (consultaProdutoEan === controle) {
      consultaProdutoEan = null;
      salvar.disabled = false;
      botao.disabled = false;
    }
  }
}


function setupMascarasProdutos() {
  aplicarMascaraMoedaInput(document.getElementById("produtoPreco"));
  aplicarMascaraMoedaInput(document.getElementById("produtoPrecoCusto"));
  ["produtoPrecoCusto","produtoEstoque"].forEach(id=>document.getElementById(id).addEventListener("input", atualizarCompraInicial));
  document.querySelectorAll('[name="origemEstoque"]').forEach(opcao => opcao.addEventListener("change", atualizarCompraInicial));
  document.getElementById("fornecedorRapidoForm").addEventListener("submit", salvarFornecedorRapido);
  aplicarMascaraEstoqueInput(document.getElementById("produtoEstoque"));
  aplicarMascaraEstoqueInput(document.getElementById("produtoEstoqueMinimo"));
  aplicarMascaraEstoqueInput(document.getElementById("movEstoqueQuantidade"));
  aplicarMascaraEstoqueInput(document.getElementById("movEstoqueNovoTotal"));
  aplicarMascaraMoedaInput(document.getElementById("movEstoqueCustoCompra"));
  document.getElementById("movEstoquePagoCaixa").addEventListener("change", atualizarPrevisaoCompraEstoque);
  document.getElementById("compraInicialPagoCaixa").addEventListener("change", atualizarCompraInicial);
  ["movEstoqueQuantidade","movEstoqueCustoCompra"].forEach(id => document.getElementById(id).addEventListener("input", atualizarPrevisaoCompraEstoque));
  aplicarMascaraCodigoBarrasInput(document.getElementById("produtoCodigo"));
  configurarConsultaProdutoEan();

const produtoNome = document.getElementById("produtoNome");

if (produtoNome) {
  produtoNome.addEventListener("input", () => {
    const cursor = produtoNome.selectionStart;

    produtoNome.value = formatarNomeProduto(produtoNome.value);

    produtoNome.setSelectionRange(cursor, cursor);
  });

  produtoNome.addEventListener("blur", () => {
    produtoNome.value = formatarNomeProduto(produtoNome.value).trim();
  });
}

  document
    .getElementById("produtoAtivo")
    ?.addEventListener("change", sincronizarTogglesCatalogo);

  document.getElementById("produtoControlaEstoque")?.addEventListener("change", () => {
    atualizarFormularioPorTipoItem();
  });
}

setTimeout(() => {
  crvCarregarConfiguracoesEmpresa();
}, 900);

// ======================================================
// ALERTA ESTOQUE BAIXO
// ======================================================
function verificarEstoqueBaixo() {
  if (!Array.isArray(produtos) || !produtos.length) return;

  const controlados = produtos.filter(produto => itemControlaEstoque(produto) && produto.ativo !== false);
  const zerados = controlados.filter(produto => Number(produto.estoque || 0) <= 0);
  const baixos = controlados.filter(produto => {
    const estoque = Number(produto.estoque || 0);
    return estoque > 0 && estoque <= estoqueMinimoProduto(produto);
  });

  for (const [itens, titulo, tipo] of [
    [zerados, "SEM ESTOQUE · URGENTE", "error"],
    [baixos, "Estoque baixo", "warn"]
  ]) {
    if (!itens.length) continue;
    const nomes = itens.slice(0, 3).map(produto => `${produto.nome} (${produto.estoque})`).join(", ");
    const mensagem = nomes + (itens.length > 3 ? ` e mais ${itens.length - 3}` : "");
    if (typeof crvToast === "function") crvToast({titulo, mensagem, tipo, tempo: 8000});
    else if (typeof mostrarToast === "function") mostrarToast({titulo, mensagem, tipo});
    else console.warn(`[CRV PDV] ${titulo}: ${mensagem}`);
  }
}
