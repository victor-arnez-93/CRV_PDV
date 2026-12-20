(() => {
  const campo = id => document.getElementById(id);
  const dialogo = campo("campanhasWhatsApp");
  const botaoAbrir = campo("btnCampanhasWhatsApp");
  const limiteAutomaticoMeta = 50;
  const limiteAutomaticoEvolution = 500;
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
    aceita: "Aceita pela Meta",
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
    campo("campanhasUltimo").hidden = processando || etapa === "revisao" || !sessionStorage.getItem(chaveCampanha());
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
        [cliente.telefone, contatosStatus[cliente.estado]].filter(Boolean).join(" · ")));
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
    if (etapa === "revisao" && !processando) atualizarCanal();
  }

  async function abrir() {
    if (!contaPrincipal() || dialogo.open) return;
    if (!sistemaOnlineClientes()) {
      alert("Conecte-se ao PDV para carregar seus clientes.");
      return;
    }

    empresa = window.APP_EMPRESA_ID;
    const versao = ++abertura;
    const empresaAberta = empresa;
    integracao = { codigo: "consultando" };
    destinos = [];
    selecionados.clear();
    rascunho = null;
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
    const limite = integracao.provider === "evolution" ? limiteAutomaticoEvolution : limiteAutomaticoMeta;
    if (rascunho.clientes.length > limite) return `O envio automático aceita até ${limite} contatos por disparo.`;
    if (integracao.codigo !== "habilitado") return motivoIntegracao();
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

  function atualizarCanal() {
    const motivo = indisponibilidadeAutomatica();
    const canal = campo("campanhasCanal");
    const opcaoAutomatica = canal.querySelector('[value="automatico"]');
    if (opcaoAutomatica) {
      opcaoAutomatica.textContent = integracao.provider === "evolution"
        ? "Enviar em massa no PDV pela Evolution API"
        : "Enviar em massa no PDV pela API da Meta";
    }
    canal.querySelector('[value="automatico"]').disabled = Boolean(motivo);
    if (motivo && canal.value === "automatico") canal.value = "guiado";
    const automatico = canal.value === "automatico";
    campo("campanhasGrupoSenha").hidden = !automatico;
    if (!automatico) campo("campanhasSenha").value = "";
    const usaModeloMeta = automatico && integracao.provider !== "evolution";
    campo("campanhasEditarMensagem").hidden = usaModeloMeta;
    campo("campanhasModoAjuda").textContent = automatico
      ? (integracao.provider === "evolution"
        ? "O PDV envia pela instância Evolution conectada ao WhatsApp. Disparos não autorizados podem bloquear o número."
        : "O disparo usa o modelo aprovado na Meta. A Meta cobra pelas mensagens de campanha entregues.")
      : "O PDV prepara os textos para você enviar nas conversas do WhatsApp.";
    campo("campanhasEnviar").textContent = automatico ? "Confirmar disparo" : "Preparar conversas";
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
      new Option(`${cliente.nome} · ${cliente.telefone}`, cliente.id)));
    campo("campanhasResumo").textContent = `${contatos.length} destinatário(s) selecionado(s)`;

    const pendentes = contatos.filter(cliente => cliente.estado === "pendente");
    campo("campanhasAutorizar").checked = false;
    campo("campanhasGrupoAutorizacao").hidden = !pendentes.length;
    campo("campanhasPendentes").hidden = !pendentes.length;
    campo("campanhasPendentes").textContent = pendentes.map(cliente => `${cliente.nome} · ${cliente.telefone}`).join(" | ");
    campo("campanhasCanal").value = "guiado";
    campo("campanhasSenha").value = "";
    mostrarEditor(false, false);
    atualizarCanal();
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
    mudarEtapa("resultado");
    const contar = status => resultados.filter(item => status.includes(item.status)).length;
    campo("campanhasResumoResultado").textContent = resultados.length
      ? `${contar(["aceita"])} aceita(s) pela Meta · ${contar(["recusada"])} recusada(s) · ${contar(["ignorada"])} ignorada(s) · ${contar(["pendente", "enviando", "incerta"])} sem confirmação`
      : "Aguardando o registro dos destinatários.";
    const lista = campo("campanhasListaResultado");
    lista.replaceChildren();
    for (const resultado of resultados) {
      const cliente = clientes.find(item => item.id === resultado.id);
      const linha = document.createElement("div");
      linha.className = "campanhas-destinatario";
      linha.append(detalheContato(cliente, resultado.motivo || situacoes[resultado.status] || "Estado desconhecido"));
      lista.append(linha);
    }
    aviso(concluido
      ? "A Meta processou o disparo. O WhatsApp confirma a entrega aos clientes."
      : "Disparo sem confirmação final. Consulte o último disparo para atualizar o status.");
  }

  async function consultarUltimo() {
    const id = sessionStorage.getItem(chaveCampanha());
    if (!contextoAtual() || !id || processando) return;
    const versao = abertura;
    aviso("Consultando o último disparo…");
    try {
      const { data, error } = await sb.from("clientes_campanhas_whatsapp")
        .select("resultados,concluido_em").eq("empresa_id", empresa).eq("id", id).maybeSingle();
      if (!contextoAtual(versao)) return;
      if (error || !data) {
        aviso("O último disparo ainda não apareceu. Aguarde e consulte novamente.");
        return;
      }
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
        .select("id,nome,telefone,whatsapp_marketing_em").eq("empresa_id", empresa).eq("id", cliente.id).maybeSingle();
      if (error || !contextoAtual(versao) || etapa !== "guiado" || !data?.whatsapp_marketing_em
        || normalizarWhatsAppCliente(data.telefone) !== cliente.numero) {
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
    aviso("");
    campo("campanhasResumoResultado").textContent = `${rascunho.clientes.length} conversa(s) pronta(s). Abra cada uma e envie a mensagem no WhatsApp.`;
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
      linha.append(detalheContato(cliente, cliente.telefone), botao);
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
          acao: "enviar", id: rascunho.id, empresaId: empresa, senha, tipo: rascunho.tipo,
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
      } else if (codigo === "confirmacao_invalida") {
        restaurarUltimo();
        aviso("A senha da conta principal não foi confirmada. Tente novamente.");
        campo("campanhasSenha").focus();
      } else if (["funcao_nao_publicada", "nao_configurado", "modelo_nao_configurado", "sessao", "acesso"].includes(codigo)) {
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
    if (!contextoAtual() || etapa !== "revisao" || processando || !campo("campanhasEditorMensagem").hidden) return;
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
  campo("campanhasCanal").addEventListener("change", atualizarCanal);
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
  dialogo.addEventListener("close", () => { campo("campanhasSenha").value = ""; });
  document.addEventListener("crv:operador-alterado", atualizarAcesso);
  document.addEventListener("crv:supabase-status", atualizarAcesso);
  aguardarContextoClientes().then(atualizarAcesso);
})();
