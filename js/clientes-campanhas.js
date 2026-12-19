(() => {
  const campo = id => document.getElementById(id);
  const dialogo = campo("campanhasWhatsApp");
  const botaoAbrir = campo("btnCampanhasWhatsApp");
  const limite = 50;
  const tipos = {
    promocao: { chamada: "Temos uma promoção para você.", assunto: "Oferta", detalhes: "Condições" },
    campeonato: { chamada: "As inscrições para o nosso campeonato estão abertas.", assunto: "Campeonato", detalhes: "Data e inscrição" },
    evento: { chamada: "Você é nosso convidado para o próximo evento.", assunto: "Evento", detalhes: "Data e local" },
    show: { chamada: "Tem show na nossa programação.", assunto: "Atração", detalhes: "Data e local" }
  };
  const situacoes = {
    pendente: "Aguarda processamento",
    enviando: "Envio ainda sem confirmação",
    aceita: "Aceita pela Meta",
    recusada: "Recusada",
    incerta: "Sem confirmação",
    ignorada: "Ignorada"
  };
  const selecionados = new Map();
  let empresa = null;
  let etapa = "edicao";
  let abertura = 0;
  let enviando = false;
  let ligado = false;
  let destinatarios = [];
  let rascunho = null;

  function contaPrincipal() {
    return Boolean(window.APP_EMPRESA_ID && window.APP_USER && !crvObterOperadorAtual().id
      && crvOperadorPodeModulo("clientes", "editar"));
  }

  function contextoAtual() {
    return dialogo.open && contaPrincipal() && empresa === window.APP_EMPRESA_ID;
  }

  function atualizarAcesso() {
    botaoAbrir.hidden = !contaPrincipal();
    if (!contaPrincipal() && dialogo.open && !enviando) dialogo.close();
  }

  function aviso(texto) {
    campo("campanhasAviso").textContent = texto;
  }

  function mudarEtapa(destino) {
    etapa = destino;
    campo("campanhasEdicao").hidden = destino !== "edicao";
    campo("campanhasRevisao").hidden = destino !== "revisao";
    campo("campanhasResultado").hidden = destino !== "resultado";
    campo("campanhasRevisar").hidden = destino !== "edicao";
    campo("campanhasVoltar").hidden = destino !== "revisao";
    campo("campanhasEnviar").hidden = destino !== "revisao";
    dialogo.querySelector(".campanhas-corpo").scrollTop = 0;
    atualizarUltimo();
  }

  function ultimoId() {
    return sessionStorage.getItem(`crv-ultima-campanha-${empresa}`);
  }

  function atualizarUltimo() {
    campo("campanhasUltimo").hidden = enviando || etapa === "revisao" || !ultimoId();
  }

  function filtrarDestinatarios() {
    const busca = campo("campanhasBusca").value.trim().toLocaleLowerCase("pt-BR");
    const digitos = busca.replace(/\D/g, "");
    return destinatarios.filter(cliente => cliente.nome.toLocaleLowerCase("pt-BR").includes(busca)
      || (digitos && cliente.numero.includes(digitos)));
  }

  function atualizarSelecao() {
    campo("campanhasContagem").textContent = `${selecionados.size} de até ${limite} por disparo · ${destinatarios.length} clientes autorizados`;
    campo("campanhasLimpar").disabled = selecionados.size === 0;
    campo("campanhasRevisar").disabled = !ligado || selecionados.size === 0;
    campo("campanhasSelecionar").disabled = selecionados.size >= limite || !filtrarDestinatarios().length;
    campo("campanhasDestinatarios").querySelectorAll("input").forEach(input => {
      const numero = input.dataset.numero;
      input.checked = selecionados.get(numero)?.id === input.value;
      input.disabled = !input.checked && (selecionados.has(numero) || selecionados.size >= limite);
    });
  }

  function renderizarDestinatarios() {
    const lista = campo("campanhasDestinatarios");
    const visiveis = filtrarDestinatarios();
    const elementos = visiveis.map(cliente => {
      const linha = document.createElement("label");
      const input = document.createElement("input");
      const texto = document.createElement("span");
      input.type = "checkbox";
      input.value = cliente.id;
      input.dataset.numero = cliente.numero;
      linha.className = "campanhas-destinatario";
      texto.textContent = `${cliente.nome} · ${cliente.telefone}`;
      linha.append(input, texto);
      return linha;
    });
    lista.replaceChildren(...elementos);
    if (!visiveis.length) {
      lista.textContent = destinatarios.length
        ? "Nenhum contato corresponde à busca."
        : "Nenhum cliente com WhatsApp válido e autorização registrada.";
    }
    atualizarSelecao();
  }

  function atualizarTipo() {
    const tipo = tipos[campo("campanhasTipo").value];
    campo("campanhasRotuloAssunto").textContent = tipo.assunto;
    campo("campanhasRotuloDetalhes").textContent = tipo.detalhes;
  }

  async function abrir() {
    if (!contaPrincipal() || !sistemaOnlineClientes() || dialogo.open) {
      if (contaPrincipal() && !sistemaOnlineClientes()) alert("Conecte-se ao PDV para abrir as campanhas.");
      return;
    }
    empresa = window.APP_EMPRESA_ID;
    const empresaAberta = empresa;
    const versao = ++abertura;
    ligado = false;
    destinatarios = [];
    selecionados.clear();
    rascunho = null;
    campo("campanhasTipo").value = "promocao";
    for (const id of ["campanhasAssunto", "campanhasDetalhes", "campanhasBusca", "campanhasSenha"]) {
      campo(id).value = "";
    }
    atualizarTipo();
    mudarEtapa("edicao");
    campo("campanhasDestinatarios").replaceChildren();
    atualizarSelecao();
    aviso("Carregando clientes e integração…");
    dialogo.showModal();

    try {
      const [{ data, error }] = await Promise.all([
        sb.functions.invoke("campanhas-whatsapp", { body: { acao: "config", empresaId: empresaAberta } }),
        carregarClientes()
      ]);
      if (!contextoAtual() || abertura !== versao || etapa !== "edicao") return;
      renderClientes();
      destinatarios = clientes
        .filter(cliente => cliente.empresa_id === empresa && cliente.whatsapp_marketing_em)
        .map(cliente => ({ ...cliente, numero: normalizarWhatsAppCliente(cliente.telefone) }))
        .filter(cliente => cliente.numero);

      ligado = !error && data?.codigo === "habilitado" && clientesCarregados;
      aviso(!clientesCarregados
        ? "Não foi possível carregar a lista de clientes. Feche e tente novamente."
        : ({
            habilitado: "Selecione os clientes e confira as mensagens antes do disparo.",
            nao_configurado: "O WhatsApp Business ainda não foi habilitado para esta empresa.",
            migracao_pendente: "A configuração do banco de dados de campanhas está pendente."
          })[data?.codigo] || "O serviço de campanhas está indisponível. Tente novamente mais tarde.");
      renderizarDestinatarios();
    } catch {
      if (contextoAtual() && abertura === versao) aviso("Não foi possível abrir o serviço de campanhas.");
    }
  }

  function atualizarPrevia() {
    const cliente = rascunho.clientes.find(item => item.id === campo("campanhasClientePrevia").value);
    const nome = cliente?.nome.trim().split(/\s+/)[0].slice(0, 60) || "cliente";
    const tipo = tipos[rascunho.tipo];
    campo("campanhasMensagem").textContent =
      `Olá, ${nome}! ${tipo.chamada}\n\n${tipo.assunto}: ${rascunho.titulo}\n${tipo.detalhes}: ${rascunho.detalhes}\n\nResponda SAIR se não quiser mais receber nossas novidades.`;
  }

  function revisar() {
    if (!contextoAtual() || !ligado || !selecionados.size) return;
    const texto = id => campo(id).value.trim().replace(/\s+/g, " ");
    const titulo = texto("campanhasAssunto");
    const detalhes = texto("campanhasDetalhes");
    if (!titulo || !detalhes) {
      aviso("Preencha os dois campos da campanha para revisar a mensagem.");
      campo(!titulo ? "campanhasAssunto" : "campanhasDetalhes").focus();
      return;
    }

    rascunho = { id: crypto.randomUUID(), tipo: campo("campanhasTipo").value, titulo, detalhes,
      clientes: [...selecionados.values()] };
    campo("campanhasClientePrevia").replaceChildren(...rascunho.clientes.map(cliente => {
      return new Option(`${cliente.nome} · ${cliente.telefone}`, cliente.id);
    }));
    campo("campanhasResumo").textContent = `${rascunho.clientes.length} destinatário(s) selecionado(s)`;
    campo("campanhasSenha").value = "";
    atualizarPrevia();
    aviso("Confira os destinatários e confirme o disparo pelo WhatsApp Business.");
    mudarEtapa("revisao");
    campo("campanhasClientePrevia").focus();
  }

  function mostrarResultados(resultados, concluido) {
    mudarEtapa("resultado");
    const contar = status => resultados.filter(item => status.includes(item.status)).length;
    const computado = `${contar(["aceita"])} aceita(s) pela Meta · ${contar(["recusada"])} recusada(s) · ${contar(["ignorada"])} ignorada(s) · ${contar(["pendente", "enviando", "incerta"])} sem confirmação`;
    campo("campanhasResumoResultado").textContent = computado;
    campo("campanhasListaResultado").replaceChildren(...resultados.map(resultado => {
      const cliente = clientes.find(item => item.id === resultado.id);
      const linha = document.createElement("div");
      const nome = document.createElement("strong");
      const estado = document.createElement("span");
      linha.className = "campanhas-destinatario";
      nome.textContent = cliente?.nome || "Cliente indisponível";
      estado.textContent = resultado.motivo || situacoes[resultado.status] || "Estado desconhecido";
      linha.append(nome, estado);
      return linha;
    }));

    aviso(concluido
      ? "Processamento concluído. A aceitação pela Meta ainda depende da entrega ao cliente."
      : "Disparo sem confirmação final. Consulte o último disparo para atualizar o status.");
  }

  async function consultarUltimo() {
    if (!contextoAtual() || !ultimoId() || enviando) return;
    const empresaConsultada = empresa;
    const versao = abertura;
    const id = ultimoId();
    aviso("Consultando o último disparo…");
    try {
      const { data, error } = await sb.from("clientes_campanhas_whatsapp")
        .select("id,resultados,concluido_em").eq("empresa_id", empresaConsultada).eq("id", id).maybeSingle();
      if (!contextoAtual() || abertura !== versao) return;
      if (error || !data) {
        aviso("O último disparo ainda não apareceu. Aguarde e consulte novamente.");
        return;
      }
      mostrarResultados(data.resultados, Boolean(data.concluido_em));
    } catch {
      if (contextoAtual()) aviso("Não foi possível consultar o último disparo.");
    }
  }

  async function enviar() {
    if (!contextoAtual() || etapa !== "revisao" || enviando || !rascunho) return;
    if (!campo("campanhasSenha").value) {
      aviso("Digite a senha da conta principal para confirmar.");
      campo("campanhasSenha").focus();
      return;
    }

    const botao = campo("campanhasEnviar");
    const id = rascunho.id;
    const senha = campo("campanhasSenha").value;
    campo("campanhasSenha").value = "";
    const chaveCampanha = `crv-ultima-campanha-${empresa}`;
    const anterior = ultimoId();
    sessionStorage.setItem(chaveCampanha, id);
    enviando = true;
    const bloquear = [botao, campo("campanhasVoltar"), ...dialogo.querySelectorAll("[data-campanhas-fechar]")];
    bloquear.forEach(elemento => { elemento.disabled = true; });
    aviso("Processando o disparo. Aguarde a confirmação…");

    try {
      const { data, error } = await sb.functions.invoke("campanhas-whatsapp", {
        body: {
          acao: "enviar", id, empresaId: empresa, senha, tipo: rascunho.tipo,
          titulo: rascunho.titulo, detalhes: rascunho.detalhes,
          contatos: rascunho.clientes.map(cliente => ({ id: cliente.id, telefone: cliente.numero }))
        },
        signal: AbortSignal.timeout(90000)
      });
      if (!contextoAtual()) return;

      if (!error && data?.codigo === "concluida") {
        mostrarResultados(data.resultados, true);
      } else if (["confirmacao_invalida", "nao_configurado"].includes(data?.codigo)) {
        if (anterior) sessionStorage.setItem(chaveCampanha, anterior);
        else sessionStorage.removeItem(chaveCampanha);
        aviso(data.codigo === "confirmacao_invalida"
          ? "A senha da conta principal não foi confirmada. Tente novamente."
          : "O WhatsApp Business está desabilitado para a empresa.");
        campo("campanhasSenha").focus();
      } else {
        mostrarResultados([], false);
        campo("campanhasResumoResultado").textContent = "Aguardando o registro dos destinatários.";
      }
    } catch {
      if (contextoAtual()) {
        mostrarResultados([], false);
        campo("campanhasResumoResultado").textContent = "Aguardando o registro dos destinatários.";
      }
    } finally {
      enviando = false;
      bloquear.forEach(elemento => { elemento.disabled = false; });
      atualizarUltimo();
      atualizarAcesso();
    }
  }

  botaoAbrir.addEventListener("click", abrir);
  campo("campanhasTipo").addEventListener("change", atualizarTipo);
  campo("campanhasBusca").addEventListener("input", renderizarDestinatarios);
  campo("campanhasDestinatarios").addEventListener("change", event => {
    const numero = event.target.dataset.numero;
    const cliente = destinatarios.find(item => item.id === event.target.value);
    if (!cliente || !numero) return;
    if (event.target.checked) selecionados.set(numero, cliente);
    else selecionados.delete(numero);
    atualizarSelecao();
  });
  campo("campanhasSelecionar").addEventListener("click", () => {
    for (const cliente of filtrarDestinatarios()) {
      if (selecionados.size >= limite) break;
      if (!selecionados.has(cliente.numero)) selecionados.set(cliente.numero, cliente);
    }
    atualizarSelecao();
  });
  campo("campanhasLimpar").addEventListener("click", () => {
    selecionados.clear();
    atualizarSelecao();
  });
  campo("campanhasRevisar").addEventListener("click", revisar);
  campo("campanhasClientePrevia").addEventListener("change", atualizarPrevia);
  campo("campanhasEnviar").addEventListener("click", enviar);
  campo("campanhasUltimo").addEventListener("click", consultarUltimo);
  campo("campanhasVoltar").addEventListener("click", () => {
    campo("campanhasSenha").value = "";
    aviso("");
    mudarEtapa("edicao");
  });
  dialogo.querySelectorAll("[data-campanhas-fechar]").forEach(botao => {
    botao.addEventListener("click", () => { if (!enviando) dialogo.close(); });
  });
  dialogo.addEventListener("cancel", event => { if (enviando) event.preventDefault(); });
  dialogo.addEventListener("close", () => { campo("campanhasSenha").value = ""; });
  document.addEventListener("crv:operador-alterado", atualizarAcesso);
  document.addEventListener("crv:supabase-status", atualizarAcesso);
  aguardarContextoClientes().then(atualizarAcesso);
})();
