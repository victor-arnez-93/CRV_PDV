(() => {
  const campo = id => document.getElementById(id);
  const dialogo = campo("campanhasWhatsApp");
  const botaoAbrir = campo("btnCampanhasWhatsApp");
  const saudacao = "Olá, {nome}!";
  const tipos = {
    promocao: {
      chamada: "Temos uma promoção para você.",
      assunto: "Oferta",
      detalhes: "Condições",
      exemploAssunto: "Cerveja 300 ml",
      exemploDetalhes: "De R$ 8,00 por R$ 6,00, até domingo."
    },
    campeonato: {
      chamada: "As inscrições para o nosso campeonato estão abertas.",
      assunto: "Campeonato",
      detalhes: "Data e inscrição",
      exemploAssunto: "Copa Society",
      exemploDetalhes: "Jogos em 24/01. Inscrições até 20/01 pelo WhatsApp."
    },
    evento: {
      chamada: "Você é nosso convidado para o próximo evento.",
      assunto: "Evento",
      detalhes: "Data e local",
      exemploAssunto: "Inauguração da nova unidade",
      exemploDetalhes: "24/01, às 10h, na loja do Centro. Entrada gratuita."
    },
    show: {
      chamada: "Tem show na nossa programação.",
      assunto: "Atração",
      detalhes: "Data e local",
      exemploAssunto: "Noite de rock ao vivo",
      exemploDetalhes: "24/01, às 20h, na Arena. Reserve pelo WhatsApp."
    },
    outro: {
      chamada: "Temos uma novidade para compartilhar.",
      assunto: "Assunto",
      detalhes: "Mensagem personalizada",
      exemploAssunto: "Novo horário de atendimento",
      exemploDetalhes: "A partir de segunda, abrimos das 9h às 19h."
    }
  };
  const situacoes = {
    pendente: "Aguarda processamento",
    enviando: "Envio ainda sem confirmação",
    aceita: "Aceita pelo provedor",
    recusada: "Recusada",
    incerta: "Sem confirmação",
    ignorada: "Ignorada"
  };
  const contatosStatus = {
    autorizado: "Autorizado",
    pendente: "Autorização a confirmar",
    revogado: "Descadastrado",
    sem_whatsapp: "Sem WhatsApp válido"
  };
  const selecionados = new Map();
  let empresa = null;
  let etapa = "edicao";
  let abertura = 0;
  let processando = false;
  let acompanhando = false;
  let timerFila;
  let rodadaFila = 0;
  let destinos = [];
  let rascunho = null;
  let integracao = { codigo: "consultando" };

  const buscaNormalizada = valor => String(valor || "").trim().normalize("NFD")
    .replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
  const textoNormalizado = valor => valor.trim().replace(/\s+/g, " ");
  const chaveCampanha = () => `crv-ultima-campanha-${empresa}`;

  function contaPrincipal() {
    return Boolean(window.APP_EMPRESA_ID && window.APP_USER && !crvObterOperadorAtual().id
      && crvOperadorPodeModulo("clientes", "editar"));
  }

  function contextoAtual(versao = abertura) {
    return versao === abertura && dialogo.open && contaPrincipal() && empresa === window.APP_EMPRESA_ID;
  }

  function atualizarAcesso() {
    botaoAbrir.hidden = !contaPrincipal();
    if (!contaPrincipal() && dialogo.open && !processando) dialogo.close();
  }

  function aviso(texto) {
    campo("campanhasAviso").textContent = texto;
  }

  function atualizarUltimo() {
    campo("campanhasUltimo").hidden = processando || acompanhando || etapa === "revisao" || !sessionStorage.getItem(chaveCampanha());
  }

  function mudarEtapa(destino) {
    etapa = destino;
    campo("campanhasEdicao").hidden = destino !== "edicao";
    campo("campanhasRevisao").hidden = destino !== "revisao";
    campo("campanhasResultado").hidden = destino !== "resultado";
    campo("campanhasRevisar").hidden = destino !== "edicao";
    campo("campanhasVoltar").hidden = !["revisao", "guiado"].includes(destino);
    campo("campanhasEnviar").hidden = destino !== "revisao";
    campo("campanhasFecharResultado").hidden = !["resultado", "guiado"].includes(destino);
    if (destino === "guiado") campo("campanhasResultado").hidden = false;
    dialogo.querySelector(".campanhas-corpo").scrollTop = 0;
    atualizarUltimo();
  }

  function contatosDaEmpresa() {
    const contatos = clientes.filter(cliente => cliente.empresa_id === empresa)
      .map(cliente => ({ ...cliente, numero: normalizarWhatsAppCliente(cliente.telefone) }));
    const revogados = new Set(contatos.filter(cliente => cliente.whatsapp_marketing_revogado_em)
      .map(cliente => cliente.numero).filter(Boolean));
    return contatos.map(cliente => ({
      ...cliente,
      estado: !cliente.numero ? "sem_whatsapp" : revogados.has(cliente.numero) ? "revogado"
        : cliente.whatsapp_marketing_em ? "autorizado" : "pendente"
    })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
  }

  function filtrados() {
    const busca = buscaNormalizada(campo("campanhasBusca").value);
    const telefone = /^[\d+()\s.-]+$/.test(busca) ? busca.replace(/\D/g, "") : "";
    const filtro = campo("campanhasFiltro").value;
    return destinos.filter(cliente => {
      const marcado = selecionados.get(cliente.numero)?.id === cliente.id;
      return (filtro === "todos" || filtro === cliente.estado || (filtro === "selecionados" && marcado))
        && (!busca || buscaNormalizada(`${cliente.nome} ${cliente.obs || ""}`).includes(busca)
          || (telefone && cliente.numero.includes(telefone)));
    });
  }

  function selecionavel(cliente) {
    return ["autorizado", "pendente"].includes(cliente.estado);
  }

  function atualizarSelecao(visiveis = filtrados()) {
    const pendentes = [...selecionados.values()].filter(cliente => cliente.estado === "pendente").length;
    campo("campanhasContagem").textContent = `${selecionados.size} selecionado(s) · ${pendentes} a confirmar · ${visiveis.length} no filtro`;
    campo("campanhasLimpar").disabled = selecionados.size === 0;
    campo("campanhasRevisar").disabled = selecionados.size === 0;
    const faltaAutorizado = destinos.some(cliente =>
      cliente.estado === "autorizado" && selecionados.get(cliente.numero)?.estado !== "autorizado");
    campo("campanhasSelecionarAutorizados").disabled = !faltaAutorizado &&
      ![...selecionados.values()].some(cliente => cliente.estado === "pendente");
    campo("campanhasSelecionar").disabled = !visiveis.some(cliente => selecionavel(cliente) && !selecionados.has(cliente.numero));
    campo("campanhasDestinatarios").querySelectorAll("input").forEach(input => {
      const numero = input.dataset.numero;
      input.checked = selecionados.get(numero)?.id === input.value;
      input.disabled = input.dataset.selecionavel !== "true" || (!input.checked && selecionados.has(numero));
    });
  }

  function detalheContato(destino, complemento) {
    const detalhe = document.createElement("div");
    const nome = document.createElement("strong");
    const info = document.createElement("small");
    nome.textContent = destino?.nome || "Cliente indisponível";
    info.textContent = complemento;
    detalhe.append(nome, info);
    return detalhe;
  }

  function renderizarDestinatarios() {
    const lista = campo("campanhasDestinatarios");
    const visiveis = filtrados();
    lista.replaceChildren();
    const fragmento = document.createDocumentFragment();
    for (const cliente of visiveis) {
      const linha = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = cliente.id;
      input.dataset.numero = cliente.numero;
      input.dataset.selecionavel = String(selecionavel(cliente));
      linha.className = "campanhas-destinatario";
      linha.append(input, detalheContato(cliente,
        [exibirTelefoneCliente(cliente.telefone), contatosStatus[cliente.estado]].filter(Boolean).join(" · ")));
      fragmento.append(linha);
    }
    lista.append(fragmento);
    if (!visiveis.length) lista.textContent = destinos.length ? "Nenhum cliente neste filtro." : "Nenhum cliente cadastrado.";
    atualizarSelecao(visiveis);
  }

  function atualizarTipo() {
    const tipo = tipos[campo("campanhasTipo").value];
    campo("campanhasRotuloAssunto").textContent = tipo.assunto;
    campo("campanhasRotuloDetalhes").textContent = tipo.detalhes;
    campo("campanhasExemploAssunto").textContent = `Ex.: ${tipo.exemploAssunto}`;
    campo("campanhasExemploDetalhes").textContent = `Ex.: ${tipo.exemploDetalhes}`;
  }

  function motivoIntegracao() {
    return ({
      consultando: "Verificando o envio automático.",
      funcao_nao_publicada: "A função de disparo ainda não foi publicada no Supabase.",
      nao_configurado: "O WhatsApp Business ainda não foi configurado para esta empresa.",
      migracao_pendente: "Execute a migração de campanhas no Supabase.",
      sessao: "Entre novamente no PDV para liberar o envio automático.",
      acesso: "Esta conta não tem acesso ao envio automático.",
      sem_resposta: "Envio automático sem resposta. Confira a publicação da função no Supabase.",
      indisponivel: "O envio automático está indisponível."
    })[integracao.codigo] || "";
  }

  async function consultarIntegracao(versao, empresaAberta) {
    try {
      const { data, error } = await sb.functions.invoke("campanhas-whatsapp", {
        body: { acao: "config", empresaId: empresaAberta },
        signal: AbortSignal.timeout(6000)
      });
      const resposta = error ? { codigo: await crvEstadoErroEdge(error) } : data;
      if (!contextoAtual(versao)) return;
      integracao = resposta || { codigo: "indisponivel" };
    } catch {
      if (!contextoAtual(versao)) return;
      integracao = { codigo: "sem_resposta" };
    }
    if (etapa === "revisao" && !processando) atualizarCanal({ escolherAutomatico: true });
  }

  async function localizarUltimo(versao, empresaAberta) {
    if (sessionStorage.getItem(chaveCampanha())) return;
    try {
      const { data } = await sb.from("clientes_campanhas_whatsapp").select("id")
        .eq("empresa_id", empresaAberta).order("criado_em", { ascending: false }).limit(1).maybeSingle();
      if (!contextoAtual(versao) || !data?.id || sessionStorage.getItem(chaveCampanha())) return;
      sessionStorage.setItem(chaveCampanha(), data.id);
      atualizarUltimo();
    } catch {
      // A campanha atual pode ser criada mesmo sem o histórico dos disparos.
    }
  }

  async function abrir() {
    if (!contaPrincipal() || dialogo.open) return;
    if (!sistemaOnlineClientes()) {
      crvMostrarAviso({ mensagem: "Você está sem internet. As campanhas precisam de conexão para carregar seus clientes." });
      return;
    }

    empresa = window.APP_EMPRESA_ID;
    const versao = ++abertura;
    const empresaAberta = empresa;
    integracao = { codigo: "consultando" };
    destinos = [];
    selecionados.clear();
    rascunho = null;
    campo("campanhasUltimo").textContent = "Consultar último disparo";
    campo("campanhasTipo").value = "promocao";
    campo("campanhasFiltro").value = "todos";
    for (const id of ["campanhasAssunto", "campanhasDetalhes", "campanhasBusca", "campanhasSenha"]) campo(id).value = "";
    atualizarTipo();
    mostrarEditor(false, false);
    mudarEtapa("edicao");
    campo("campanhasDestinatarios").replaceChildren();
    atualizarSelecao();
    aviso("Carregando clientes…");
    dialogo.showModal();
    void consultarIntegracao(versao, empresaAberta);
    void localizarUltimo(versao, empresaAberta);

    await carregarClientes();
    if (!contextoAtual(versao)) return;
    if (!clientesCarregados) {
      aviso("Não foi possível carregar os clientes. Feche e tente novamente.");
      return;
    }
    renderClientes();
    destinos = contatosDaEmpresa();
    aviso("");
    renderizarDestinatarios();
  }

  function indisponibilidadeAutomatica() {
    if (integracao.codigo !== "habilitado") return motivoIntegracao();
    const limite = integracao.limite || 50;
    if (rascunho.clientes.length > limite) {
      return integracao.fila
        ? `O envio em massa aceita até ${limite} contatos por campanha.`
        : `Esta instalação aceita ${limite} contatos por campanha. A atualização do envio em lotes amplia esse limite.`;
    }
    if (rascunho.tipo === "outro" && !integracao.outroHabilitado) {
      return "Para envio em lote de Outro, habilite o modelo personalizado na Meta.";
    }
    return "";
  }

  function corpoSugerido(automatico = false) {
    const tipo = tipos[rascunho.tipo];
    const detalhes = automatico ? textoNormalizado(rascunho.detalhes) : rascunho.detalhes.trim();
    return `${tipo.chamada}\n\n${tipo.assunto}: ${rascunho.titulo}\n${tipo.detalhes}: ${detalhes}\n\nResponda SAIR se não quiser mais receber nossas novidades.`;
  }

  function nomeParaMensagem(cliente, automatico) {
    const nome = String(cliente?.nome || "").trim() || "cliente";
    return automatico ? nome.split(/\s+/)[0].slice(0, 60) : nome;
  }

  function mensagemPara(cliente, automatico = false) {
    const nome = nomeParaMensagem(cliente, automatico);
    return textoDaCampanha(automatico).replace(/\{nome\}/gi, () => nome);
  }

  function atualizarPrevia() {
    const cliente = rascunho.clientes.find(item => item.id === campo("campanhasClientePrevia").value);
    const automatico = campo("campanhasCanal").value === "automatico";
    campo("campanhasMensagem").textContent = mensagemPara(cliente, automatico);
    campo("campanhasSaudacaoFixa").textContent = saudacao.replace("{nome}", () => nomeParaMensagem(cliente, automatico));
  }

  function textoDaCampanha(automatico) {
    const usaModeloMeta = automatico && integracao.provider !== "evolution";
    const corpo = (usaModeloMeta ? null : rascunho.corpoPersonalizado) ?? corpoSugerido(automatico);
    const separador = usaModeloMeta ? " " : "\n\n";
    return saudacao + separador + corpo;
  }

  function sugestaoDoCanal() {
    return corpoSugerido(campo("campanhasCanal").value === "automatico");
  }

  function mostrarErroEdicao(mensagem = "") {
    const erro = campo("campanhasTextoErro");
    erro.textContent = mensagem;
    erro.hidden = !mensagem;
    const input = campo("campanhasTextoPersonalizado");
    if (mensagem) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }

  function atualizarSugestaoEdicao() {
    campo("campanhasUsarSugestao").hidden = campo("campanhasTextoPersonalizado").value === sugestaoDoCanal();
  }

  function mostrarEditor(aberto, focar = true) {
    campo("campanhasEditorMensagem").hidden = !aberto;
    campo("campanhasPrevia").hidden = aberto;
    campo("campanhasCancelarEdicao").hidden = !aberto;
    campo("campanhasSalvarEdicao").hidden = !aberto;
    campo("campanhasVoltar").hidden = aberto || etapa !== "revisao";
    campo("campanhasEnviar").hidden = aberto || etapa !== "revisao";
    mostrarErroEdicao();

    const input = campo("campanhasTextoPersonalizado");
    input.value = aberto ? rascunho.corpoPersonalizado ?? sugestaoDoCanal() : "";
    if (aberto) atualizarSugestaoEdicao();
    if (focar) (aberto ? input : campo("campanhasEditarMensagem")).focus();
  }

  function salvarEdicao() {
    const input = campo("campanhasTextoPersonalizado");
    const texto = input.value.trim();
    if (!texto) {
      mostrarErroEdicao("Escreva o texto que acompanha a saudação.");
      input.focus();
      return;
    }
    rascunho.corpoPersonalizado = texto === sugestaoDoCanal() ? null : texto;
    atualizarPrevia();
    mostrarEditor(false);
  }

  function atualizarCanal({ escolherAutomatico = false } = {}) {
    const motivo = indisponibilidadeAutomatica();
    const canal = campo("campanhasCanal");
    canal.querySelector('[value="automatico"]').disabled = Boolean(motivo);
    if (motivo && canal.value === "automatico") canal.value = "";
    if (escolherAutomatico && !motivo && !canal.value) canal.value = "automatico";
    const automatico = canal.value === "automatico";
    const manual = canal.value === "guiado";
    campo("campanhasGrupoSenha").hidden = !automatico;
    if (!automatico) campo("campanhasSenha").value = "";
    campo("campanhasEditarMensagem").hidden = automatico && integracao.provider !== "evolution";
    campo("campanhasModoAjuda").textContent = automatico
      ? (integracao.provider === "evolution"
        ? "O PDV envia a mensagem para os contatos selecionados pela instância conectada."
        : "O PDV usa o modelo aprovado na Meta e envia para os selecionados. A Meta cobra por mensagens de campanha entregues.")
      : manual
        ? "Você vai abrir e enviar cada conversa individualmente."
        : motivo || "Escolha como você quer enviar a campanha.";
    campo("campanhasEnviar").disabled = !canal.value;
    campo("campanhasEnviar").textContent = manual ? "Preparar envio manual" : "Enviar para todos os selecionados";
    atualizarPrevia();
  }

  function revisar() {
    if (!contextoAtual() || !selecionados.size) return;
    const titulo = textoNormalizado(campo("campanhasAssunto").value);
    const detalhes = campo("campanhasDetalhes").value.trim();
    const tipo = campo("campanhasTipo").value;
    if (!titulo || !detalhes) {
      const rotulo = !titulo ? tipos[tipo].assunto : tipos[tipo].detalhes;
      aviso(`Preencha o campo “${rotulo}” para revisar a campanha.`);
      campo(!titulo ? "campanhasAssunto" : "campanhasDetalhes").focus();
      return;
    }

    const contatos = [...selecionados.values()];
    const mesmoConteudo = rascunho?.tipo === tipo && rascunho.titulo === titulo && rascunho.detalhes === detalhes;
    const corpoPersonalizado = mesmoConteudo ? rascunho.corpoPersonalizado : null;
    rascunho = { id: crypto.randomUUID(), tipo, titulo, detalhes, clientes: contatos, corpoPersonalizado };
    campo("campanhasClientePrevia").replaceChildren(...contatos.map(cliente =>
      new Option(`${cliente.nome} · ${exibirTelefoneCliente(cliente.telefone)}`, cliente.id)));
    campo("campanhasResumo").textContent = `${contatos.length} destinatário(s) selecionado(s)`;

    const pendentes = contatos.filter(cliente => cliente.estado === "pendente");
    campo("campanhasAutorizar").checked = false;
    campo("campanhasGrupoAutorizacao").hidden = !pendentes.length;
    campo("campanhasPendentes").hidden = !pendentes.length;
    campo("campanhasPendentes").textContent = pendentes.map(cliente => `${cliente.nome} · ${exibirTelefoneCliente(cliente.telefone)}`).join(" | ");
    campo("campanhasCanal").value = "";
    campo("campanhasSenha").value = "";
    mostrarEditor(false, false);
    atualizarCanal({ escolherAutomatico: true });
    aviso("");
    mudarEtapa("revisao");
    campo("campanhasClientePrevia").focus();
  }

  async function atualizarAutorizacoes(versao) {
    const pendentes = rascunho.clientes.filter(cliente => cliente.estado === "pendente");
    if (pendentes.length) {
      const { error } = await sb.rpc("crv_confirmar_whatsapp_campanha", {
        p_contatos: pendentes.map(cliente => ({ id: cliente.id, telefone: cliente.telefone }))
      });
      if (error) {
        aviso(error.code === "PGRST202"
          ? "Execute o SQL da revisão para registrar autorizações pela campanha."
          : "Algum contato mudou ou foi descadastrado. Volte aos dados e atualize a seleção.");
        return false;
      }
    }
    if (!contextoAtual(versao)) return false;

    await carregarClientes();
    if (!contextoAtual(versao)) return false;
    if (!clientesCarregados) {
      aviso("Não foi possível conferir as autorizações antes do envio.");
      return false;
    }
    destinos = contatosDaEmpresa();
    const atuais = new Map(destinos.map(cliente => [cliente.id, cliente]));
    const atualizados = rascunho.clientes.map(cliente => atuais.get(cliente.id));
    const mudou = rascunho.clientes.some((cliente, indice) => {
      const atual = atualizados[indice];
      return atual?.estado !== "autorizado" || atual.numero !== cliente.numero;
    });

    selecionados.clear();
    for (const cliente of atualizados) {
      if (cliente && selecionavel(cliente)) selecionados.set(cliente.numero, cliente);
    }
    renderizarDestinatarios();
    if (mudou) {
      aviso("Um contato mudou durante a revisão. Volte aos dados e confira a lista atualizada.");
      return false;
    }
    rascunho.clientes = atualizados;
    campo("campanhasGrupoAutorizacao").hidden = true;
    campo("campanhasPendentes").hidden = true;
    return true;
  }

  function mostrarResultados(resultados, concluido) {
    const rolando = etapa === "resultado";
    const corpo = dialogo.querySelector(".campanhas-corpo");
    const rolagem = rolando ? corpo.scrollTop : 0;
    if (!rolando) mudarEtapa("resultado");
    const contar = status => resultados.filter(item => status.includes(item.status)).length;
    const pendentes = contar(["pendente", "enviando"]);
    campo("campanhasResumoResultado").textContent = resultados.length
      ? `${contar(["aceita"])} aceitas pelo provedor · ${contar(["recusada"])} recusadas · ${contar(["ignorada"])} ignoradas · ${pendentes} pendentes · ${contar(["incerta"])} sem confirmação`
      : "Aguardando o registro dos destinatários.";
    const lista = campo("campanhasListaResultado");
    const posicao = lista.scrollTop;
    lista.replaceChildren();
    for (const resultado of resultados) {
      const cliente = clientes.find(item => item.id === resultado.id);
      const linha = document.createElement("div");
      linha.className = "campanhas-destinatario";
      linha.append(detalheContato(cliente, resultado.motivo || situacoes[resultado.status] || "Estado desconhecido"));
      lista.append(linha);
    }
    corpo.scrollTop = rolagem;
    lista.scrollTop = posicao;
    aviso(concluido
      ? "A campanha foi processada. O aceite do provedor ainda não confirma a entrega."
      : acompanhando
        ? "Enviando em lotes. Se você fechar, poderá retomar pelo último disparo."
        : "Consulte o último disparo para verificar o andamento.");
  }

  function pararFila() {
    clearTimeout(timerFila);
    rodadaFila++;
    acompanhando = false;
    atualizarUltimo();
  }

  function acompanharFila(versao, id) {
    pararFila();
    acompanhando = true;
    atualizarUltimo();
    const rodada = rodadaFila;

    async function processar() {
      if (!contextoAtual(versao) || rodada !== rodadaFila) return;
      try {
        const { data, error } = await sb.functions.invoke("campanhas-whatsapp", {
          body: { acao: "processar", id, empresaId: empresa },
          signal: AbortSignal.timeout(40000)
        });
        if (!contextoAtual(versao) || rodada !== rodadaFila) return;
        if (error) throw error;
        if (data?.codigo === "concluida") {
          pararFila();
          mostrarResultados(data.resultados, true);
          campo("campanhasUltimo").textContent = "Consultar último disparo";
          return;
        }
        if (data?.codigo === "fila_indisponivel") {
          pararFila();
          mostrarResultados(data.resultados || [], false);
          aviso("Esse disparo não está na fila. Confira os resultados antes de criar outro.");
          return;
        }
        if (data?.codigo !== "processando") {
          pararFila();
          const motivos = {
            modelo_nao_configurado: "Habilite o modelo desta campanha para retomar o disparo.",
            provedor_alterado: "O provedor desta campanha mudou. Restaure a configuração do envio original para retomar."
          };
          aviso(motivos[data?.codigo] || "O envio está pausado. Revise a integração e tente retomar.");
          campo("campanhasUltimo").textContent = "Retomar último disparo";
          return;
        }
        mostrarResultados(data.resultados || [], false);
        timerFila = setTimeout(processar, data.ocupado ? 2500 : 400);
      } catch {
        if (!contextoAtual(versao) || rodada !== rodadaFila) return;
        pararFila();
        campo("campanhasUltimo").textContent = "Retomar último disparo";
        aviso("A conexão foi interrompida. Retome o último disparo para continuar com os pendentes.");
      }
    }
    timerFila = setTimeout(processar, 0);
  }

  async function consultarUltimo() {
    const id = sessionStorage.getItem(chaveCampanha());
    if (!contextoAtual() || !id || processando || acompanhando) return;
    const versao = abertura;
    aviso("Consultando o último disparo…");
    try {
      const { data, error } = await sb.from("clientes_campanhas_whatsapp")
        .select("resultados,concluido_em").eq("empresa_id", empresa).eq("id", id).maybeSingle();
      if (!contextoAtual(versao)) return;
      if (error || !data) {
        aviso("Não foi possível localizar o último disparo.");
        return;
      }
      if (!data.concluido_em && integracao.fila) acompanharFila(versao, id);
      mostrarResultados(data.resultados, Boolean(data.concluido_em));
    } catch {
      if (contextoAtual(versao)) aviso("Não foi possível consultar o último disparo.");
    }
  }

  async function abrirConversa(cliente, botao) {
    if (!contextoAtual() || etapa !== "guiado") return;
    const aba = window.open("about:blank", "_blank");
    if (!aba) {
      aviso("Permita que o navegador abra a conversa do WhatsApp e tente novamente.");
      return;
    }
    aba.opener = null;
    botao.disabled = true;
    const versao = abertura;
    try {
      const { data, error } = await sb.from("clientes")
        .select("id,nome,telefone,whatsapp_marketing_em,whatsapp_marketing_revogado_em")
        .eq("empresa_id", empresa).eq("id", cliente.id).maybeSingle();
      if (error || !contextoAtual(versao) || etapa !== "guiado" || !data?.whatsapp_marketing_em
        || data.whatsapp_marketing_revogado_em || normalizarWhatsAppCliente(data.telefone) !== cliente.numero) {
        aba.close();
        if (contextoAtual(versao)) aviso("O telefone ou a autorização deste cliente mudou. Confira o cadastro.");
        return;
      }
      const mensagem = mensagemPara(data);
      aba.location.replace(`https://wa.me/${cliente.numero}?text=${encodeURIComponent(mensagem)}`);
      botao.textContent = "Reabrir conversa";
    } catch {
      aba.close();
      if (contextoAtual(versao)) aviso("Não foi possível conferir o contato. Tente novamente.");
    } finally {
      botao.disabled = false;
    }
  }

  function mostrarConversas() {
    mudarEtapa("guiado");
    aviso("Modo manual. Para disparar a campanha inteira, use Envio em massa na revisão.");
    campo("campanhasResumoResultado").textContent = `${rascunho.clientes.length} conversa(s) pronta(s) para envio individual.`;
    const lista = campo("campanhasListaResultado");
    lista.replaceChildren();
    for (const cliente of rascunho.clientes) {
      const linha = document.createElement("div");
      linha.className = "campanhas-destinatario";
      const botao = document.createElement("button");
      botao.className = "btn-ghost";
      botao.type = "button";
      botao.textContent = "Abrir WhatsApp";
      botao.onclick = () => abrirConversa(cliente, botao);
      linha.append(detalheContato(cliente, exibirTelefoneCliente(cliente.telefone)), botao);
      lista.append(linha);
    }
  }

  async function dispararAutomatico(versao, senha) {
    const chave = chaveCampanha();
    const anterior = sessionStorage.getItem(chave);
    const restaurarUltimo = () => {
      if (anterior) sessionStorage.setItem(chave, anterior);
      else sessionStorage.removeItem(chave);
    };
    sessionStorage.setItem(chave, rascunho.id);

    try {
      const { data, error } = await sb.functions.invoke("campanhas-whatsapp", {
        body: {
          acao: integracao.fila ? "enfileirar" : "enviar", id: rascunho.id, empresaId: empresa, senha, tipo: rascunho.tipo,
          titulo: rascunho.titulo, detalhes: textoNormalizado(rascunho.detalhes),
          textoPersonalizado: integracao.provider === "evolution" ? textoDaCampanha(true) : null,
          contatos: rascunho.clientes.map(cliente => ({ id: cliente.id, telefone: cliente.numero }))
        },
        signal: AbortSignal.timeout(90000)
      });
      const codigo = error ? await crvEstadoErroEdge(error) : data?.codigo;
      if (!contextoAtual(versao)) return;
      if (codigo === "concluida") {
        mostrarResultados(data.resultados, true);
      } else if (integracao.fila && ["fila_criada", "campanha_existente"].includes(codigo)) {
        acompanharFila(versao, rascunho.id);
        mostrarResultados(data.resultados || [], false);
      } else if (codigo === "confirmacao_invalida") {
        restaurarUltimo();
        aviso("A senha da conta principal não foi confirmada. Tente novamente.");
        campo("campanhasSenha").focus();
      } else if (["funcao_nao_publicada", "nao_configurado", "migracao_pendente", "modelo_nao_configurado", "sessao", "acesso"].includes(codigo)) {
        restaurarUltimo();
        if (codigo === "modelo_nao_configurado") integracao.outroHabilitado = false;
        else integracao = { codigo };
        atualizarCanal();
        aviso("O disparo automático está indisponível. Revise a forma de envio.");
      } else {
        mostrarResultados([], false);
      }
    } catch {
      if (contextoAtual(versao)) mostrarResultados([], false);
    }
  }

  async function confirmar() {
    if (!contextoAtual() || etapa !== "revisao" || processando || !campo("campanhasEditorMensagem").hidden
        || !campo("campanhasCanal").value) return;
    if (rascunho.clientes.some(cliente => cliente.estado === "pendente") && !campo("campanhasAutorizar").checked) {
      aviso("Confirme a autorização dos contatos indicados ou volte aos dados para retirar esses clientes da seleção.");
      campo("campanhasAutorizar").focus();
      return;
    }

    const versao = abertura;
    const automatico = campo("campanhasCanal").value === "automatico";
    const senha = campo("campanhasSenha").value;
    if (automatico && (!senha || indisponibilidadeAutomatica())) {
      aviso("Confira a forma de envio e confirme a senha da conta principal.");
      campo("campanhasSenha").focus();
      return;
    }

    const travar = [campo("campanhasEnviar"), campo("campanhasVoltar"), campo("campanhasCanal"),
      campo("campanhasAutorizar"), campo("campanhasEditarMensagem"),
      ...dialogo.querySelectorAll("[data-campanhas-fechar]")];
    processando = true;
    campo("campanhasSenha").value = "";
    travar.forEach(item => { item.disabled = true; });
    aviso("Conferindo os destinatários…");

    try {
      if (!await atualizarAutorizacoes(versao)) return;
      if (automatico) {
        aviso("Processando o disparo…");
        await dispararAutomatico(versao, senha);
      } else {
        mostrarConversas();
      }
    } catch {
      if (contextoAtual(versao)) aviso("Não foi possível confirmar os destinatários. Tente novamente.");
    } finally {
      processando = false;
      travar.forEach(item => { item.disabled = false; });
      if (etapa === "revisao") atualizarCanal();
      atualizarUltimo();
      atualizarAcesso();
    }
  }

  botaoAbrir.addEventListener("click", abrir);
  campo("campanhasTipo").addEventListener("change", atualizarTipo);
  campo("campanhasBusca").addEventListener("input", renderizarDestinatarios);
  campo("campanhasFiltro").addEventListener("change", renderizarDestinatarios);
  campo("campanhasDestinatarios").addEventListener("change", event => {
    const cliente = destinos.find(item => item.id === event.target.value);
    if (!cliente || !selecionavel(cliente)) return;
    if (event.target.checked) selecionados.set(cliente.numero, cliente);
    else selecionados.delete(cliente.numero);
    if (campo("campanhasFiltro").value === "selecionados") renderizarDestinatarios();
    else atualizarSelecao();
  });
  campo("campanhasSelecionarAutorizados").addEventListener("click", () => {
    selecionados.clear();
    for (const cliente of destinos) {
      if (cliente.estado === "autorizado" && !selecionados.has(cliente.numero)) {
        selecionados.set(cliente.numero, cliente);
      }
    }
    if (campo("campanhasFiltro").value === "selecionados") renderizarDestinatarios();
    else atualizarSelecao();
  });
  campo("campanhasSelecionar").addEventListener("click", () => {
    const elegiveis = filtrados().filter(selecionavel)
      .sort((a, b) => Number(b.estado === "autorizado") - Number(a.estado === "autorizado"));
    for (const cliente of elegiveis) {
      if (!selecionados.has(cliente.numero)) selecionados.set(cliente.numero, cliente);
    }
    atualizarSelecao();
  });
  campo("campanhasLimpar").addEventListener("click", () => {
    selecionados.clear();
    renderizarDestinatarios();
  });
  campo("campanhasRevisar").addEventListener("click", revisar);
  campo("campanhasClientePrevia").addEventListener("change", atualizarPrevia);
  campo("campanhasCanal").addEventListener("change", () => atualizarCanal());
  campo("campanhasEditarMensagem").addEventListener("click", () => {
    aviso("");
    mostrarEditor(true);
  });
  campo("campanhasCancelarEdicao").addEventListener("click", () => mostrarEditor(false));
  campo("campanhasSalvarEdicao").addEventListener("click", salvarEdicao);
  campo("campanhasTextoPersonalizado").addEventListener("input", () => {
    mostrarErroEdicao();
    atualizarSugestaoEdicao();
  });
  campo("campanhasUsarSugestao").addEventListener("click", () => {
    const input = campo("campanhasTextoPersonalizado");
    input.value = sugestaoDoCanal();
    mostrarErroEdicao();
    atualizarSugestaoEdicao();
    input.focus();
  });
  campo("campanhasEnviar").addEventListener("click", confirmar);
  campo("campanhasUltimo").addEventListener("click", consultarUltimo);
  campo("campanhasVoltar").addEventListener("click", () => {
    campo("campanhasSenha").value = "";
    aviso("");
    mudarEtapa("edicao");
    campo("campanhasTipo").focus();
  });
  dialogo.querySelectorAll("[data-campanhas-fechar]").forEach(botao => {
    botao.addEventListener("click", () => { if (!processando) dialogo.close(); });
  });
  dialogo.addEventListener("cancel", event => {
    if (processando) event.preventDefault();
    else if (etapa === "revisao" && !campo("campanhasEditorMensagem").hidden) {
      event.preventDefault();
      mostrarEditor(false);
    }
  });
  dialogo.addEventListener("close", () => {
    pararFila();
    campo("campanhasSenha").value = "";
  });
  document.addEventListener("crv:operador-alterado", atualizarAcesso);
  document.addEventListener("crv:supabase-status", atualizarAcesso);
  aguardarContextoClientes().then(atualizarAcesso);
})();
