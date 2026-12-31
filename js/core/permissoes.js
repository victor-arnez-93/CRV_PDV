window.crvPermissoes = (() => {

  let operadorSelecionado = null;
  let operadoresCache = [];
  const semPermissoesGeradas = new Set();

  function escapar(valor) {
    const el = document.createElement("span");
    el.textContent = String(valor ?? "");
    return el.innerHTML.replace(/"/g, "&quot;");
  }

  // Só a conta principal e operadores Admin mexem em acesso de Admin.
  // Um operador comum também não altera o próprio acesso.
  function podeAlterarOperador(operador, perfilNovo = "") {
    if (!podeGerenciarOperadores()) return false;
    const atual = window.crvObterOperadorAtual();
    if (!atual.id || atual.perfil === "admin") return true;
    return operador?.perfil !== "admin" &&
      perfilNovo !== "admin" &&
      String(operador?.id || "") !== String(atual.id);
  }

  function auditar(acao, operadorId, descricao, dadosDepois = null) {
    window.crvRegistrarAuditoria?.({
      modulo: "operadores",
      acao,
      tabela: "operadores_internos",
      registroId: operadorId,
      descricao,
      dadosDepois
    });
  }

  function valorCampo(id) {
    return String(document.getElementById(id)?.value || "").trim();
  }

  function normalizarUsuarioOperador(usuario) {
    return String(usuario || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/[^a-z0-9._-]/g, "");
  }

  function labelModulo(codigo) {
    const labels = {
      dashboard: "Dashboard",
      caixa: "Caixa / PDV",
      comandas: "Comandas",
      agenda: "Agenda",
      vendas: "Vendas",
      produtos: "Produtos",
      clientes: "Clientes",
      relatorios: "Relatórios",
      configuracoes: "Configurações"
    };

    return labels[codigo] || codigo;
  }

  function labelPermissaoEspecial(codigo) {
    const labels = {
      desconto: "Aplicar desconto",
      cancelar_venda: "Cancelar venda",
      abrir_caixa: "Abrir caixa",
      fechar_caixa: "Fechar caixa",
      editar_produtos_em_massa: "Editar produtos em massa",
      movimentar_estoque: "Movimentar estoque",
      sangria: "Registrar sangria",
      suprimento: "Registrar suprimento",
      configurar_empresa: "Configurar empresa e operadores"
    };

    return labels[codigo] || codigo;
  }

  function podeGerenciarOperadores() {
    return typeof window.crvOperadorPodeModulo === "function"
      && typeof window.crvOperadorPodeEspecial === "function"
      && window.crvOperadorPodeModulo("configuracoes", "editar")
      && window.crvOperadorPodeEspecial("configurar_empresa");
  }

  function labelPerfil(perfil) {
    const labels = {
      admin: "Admin",
      gerente: "Gerente",
      operador: "Operador",
      caixa: "Caixa",
      agenda: "Agenda",
      relatorios: "Relatórios"
    };

    return labels[String(perfil || "").toLowerCase()] || perfil || "Operador";
  }

  function perfilPadraoPermissoes(perfil) {
    const permissoes = {
      admin: [
        "dashboard",
        "caixa",
        "comandas",
        "agenda",
        "vendas",
        "produtos",
        "clientes",
        "relatorios",
        "configuracoes"
      ],

      gerente: [
        "dashboard",
        "caixa",
        "comandas",
        "agenda",
        "vendas",
        "produtos",
        "clientes",
        "relatorios"
      ],

      caixa: [
        "dashboard",
        "caixa",
        "comandas",
        "agenda",
        "vendas"
      ],

      agenda: [
        "dashboard",
        "agenda",
        "clientes"
      ],

      relatorios: [
        "dashboard",
        "vendas",
        "relatorios"
      ],

      operador: [
        "dashboard",
        "caixa",
        "comandas",
        "vendas"
      ]
    };

    return permissoes[perfil] || permissoes.operador;
  }

  function permissoesEspeciaisPorPerfil(perfil) {
    const perfilNormalizado = String(perfil || "operador").toLowerCase();
    const podeGerenciarOperacao = ["admin", "gerente"].includes(perfilNormalizado);

    return {
      desconto: true,
      cancelar_venda: true,
      abrir_caixa: true,
      fechar_caixa: true,
      editar_produtos_em_massa: perfilNormalizado === "admin",
      movimentar_estoque: podeGerenciarOperacao,
      sangria: podeGerenciarOperacao,
      suprimento: podeGerenciarOperacao,
      configurar_empresa: perfilNormalizado === "admin"
    };
  }

  async function carregarOperadores() {
    try {
      const empresaId = window.APP_EMPRESA_ID;

      if (!empresaId) return;

      const { data, error } = await sb
        .from("operadores_internos")
        .select("id, empresa_id, nome, usuario, perfil, ativo, criado_em, atualizado_em, ultimo_login_em")
        .eq("empresa_id", empresaId)
        .order("nome");

      if (error) throw error;

      operadoresCache = data || [];

      renderOperadores(operadoresCache);
      prepararFiltroHistorico();

    } catch (err) {
      console.error("[OPERADORES]", err);
      cfgFeedback("Erro ao carregar operadores.", "erro");
    }
  }

  function renderOperadores(lista) {
    const container = document.getElementById("listaOperadores");

    if (!container) return;

    if (!lista.length) {
      container.innerHTML = `
        <div class="operadores-empty">
          Nenhum operador cadastrado.
        </div>
      `;
      return;
    }

    const botao = (op, funcao, icone, nome, classe = "") => `
      <button type="button" class="operador-btn ${classe}" onclick="crvPermissoes.${funcao}('${op.id}')" aria-label="${nome} ${escapar(op.nome)}">
        <i class="fa-solid ${icone}" aria-hidden="true"></i>
        <span>${nome}</span>
      </button>`;

    container.innerHTML = lista.map(op => `
      <div class="operador-card ${op.ativo === false ? "operador-inativo" : ""}">

        <div class="operador-inicial" aria-hidden="true">${escapar(String(op.nome || "?").trim().charAt(0).toUpperCase())}</div>

        <div class="operador-info">
          <div class="operador-linha">
            <span class="operador-nome">${escapar(op.nome)}</span>
            <span class="operador-perfil">${escapar(labelPerfil(op.perfil))}</span>
            ${op.ativo === false ? '<span class="operador-perfil operador-selo-inativo">Inativo</span>' : ""}
          </div>

          <div class="operador-usuario">
            @${escapar(op.usuario)} · ${op.ultimo_login_em
              ? `Último acesso: ${new Date(op.ultimo_login_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
              : "Ainda não acessou"}
          </div>
        </div>

        <div class="operador-acoes">
          ${botao(op, "selecionarOperador", "fa-shield-halved", "Permissões")}
          ${botao(op, "editarOperador", "fa-pen", "Editar")}
          ${op.ativo === false
            ? botao(op, "alternarAtivoOperador", "fa-circle-check", "Ativar")
            : botao(op, "alternarAtivoOperador", "fa-circle-pause", "Inativar")}
          ${botao(op, "confirmarExcluirOperador", "fa-trash", "Excluir", "operador-btn-excluir")}
        </div>

      </div>
    `).join("");
  }

  function abrirModalNovo() {
    const modal = document.getElementById("modalOperador");

    if (modal) {
      modal.style.display = "flex";
    }

    document.getElementById("modalOperadorTitulo").textContent = "Novo operador";
    document.getElementById("operadorIdEdicao").value = "";
    document.getElementById("operadorNome").value = "";
    document.getElementById("operadorUsuario").value = "";
    document.getElementById("operadorPerfil").value = "operador";
    configurarModalOperadorModoEdicao();
    document.getElementById("operadorNome").focus();
  }

  function fecharModal() {
    const modal = document.getElementById("modalOperador");

    if (modal) {
      modal.style.display = "none";
    }
  }

  async function aplicarPermissoesPadrao(operadorId, perfil) {
    const empresaId = window.APP_EMPRESA_ID;

    if (!empresaId || !operadorId) return;

    const padrao = perfilPadraoPermissoes(perfil);

    const { data: modulos, error: erroModulos } = await sb
      .from("modulos_sistema")
      .select("codigo")
      .eq("ativo", true);

    if (erroModulos) throw erroModulos;

    const payloadModulos = (modulos || []).map(modulo => {
      const liberado = padrao.includes(modulo.codigo);

      return {
        empresa_id: empresaId,
        operador_id: operadorId,
        modulo_codigo: modulo.codigo,
        pode_visualizar: liberado,
        pode_criar: liberado,
        pode_editar: liberado,
        pode_excluir: liberado
      };
    });

    if (payloadModulos.length) {
      const { error } = await sb
        .from("operador_permissoes")
        .upsert(payloadModulos, {
          onConflict: "empresa_id,operador_id,modulo_codigo"
        });

      if (error) throw error;
    }

    const especiais = permissoesEspeciaisPorPerfil(perfil);

    const payloadEspeciais = Object.entries(especiais).map(([permissao, permitido]) => ({
      empresa_id: empresaId,
      operador_id: operadorId,
      permissao,
      permitido
    }));

    const { error: erroEspeciais } = await sb
      .from("operador_permissoes_especiais")
      .upsert(payloadEspeciais, {
        onConflict: "empresa_id,operador_id,permissao"
      });

    if (erroEspeciais) throw erroEspeciais;
  }

  async function salvarOperador() {
    if (!podeGerenciarOperadores()) {
      cfgFeedback("Este operador não pode alterar outros operadores.", "erro");
      return;
    }
    try {
      const empresaId = window.APP_EMPRESA_ID;

      if (!empresaId) {
        cfgFeedback("Empresa não encontrada.", "erro");
        return;
      }

      const id = valorCampo("operadorIdEdicao");
      const nome = valorCampo("operadorNome");
      const usuario = normalizarUsuarioOperador(valorCampo("operadorUsuario"));
      const senha = valorCampo("operadorSenha");
      const perfil = valorCampo("operadorPerfil") || "operador";
      const anterior = operadoresCache.find(op => String(op.id) === String(id));

      if (!podeAlterarOperador(anterior, perfil)) {
        cfgFeedback("Somente a conta principal ou um operador Admin pode fazer esta alteração.", "erro");
        return;
      }

      if (!nome) {
        cfgFeedback("Informe o nome do operador.", "erro");
        return;
      }

      if (!usuario) {
        cfgFeedback("Informe o usuário do operador.", "erro");
        return;
      }

      if (!id && !senha) {
        cfgFeedback("Informe uma senha para o operador.", "erro");
        return;
      }

      const { data: operadorId, error } = await sb.rpc(
        "salvar_operador_interno",
        {
          p_id: id || null,
          p_nome: nome,
          p_usuario: usuario,
          p_senha: senha || null,
          p_perfil: perfil
        }
      );

      if (error) throw error;
      if (!operadorId) throw new Error("O operador não foi salvo.");

      // Trocar só o nome ou a senha não pode apagar as permissões ajustadas.
      const mudouPerfil = Boolean(anterior) && anterior.perfil !== perfil;
      if (!id || mudouPerfil || semPermissoesGeradas.has(operadorId)) {
        // Se falhar aqui, salvar de novo atualiza este cadastro em vez de duplicar.
        semPermissoesGeradas.add(operadorId);
        document.getElementById("operadorIdEdicao").value = operadorId;
        await aplicarPermissoesPadrao(operadorId, perfil);
        semPermissoesGeradas.delete(operadorId);
      }

      auditar(
        id ? "editar_operador" : "criar_operador",
        operadorId,
        `${nome} (${labelPerfil(perfil)})${id && senha ? ", senha alterada" : ""}`
      );

      fecharModal();

      await carregarOperadores();

      if (operadorSelecionado === operadorId) {
        operadorSelecionado = null;
      }

      if (String(window.crvObterOperadorAtual().id || "") === String(operadorId)) {
        await window.crvCarregarPermissoesOperadorAtual();
        window.crvAplicarPermissoesInterface();
      }

      cfgFeedback(
        mudouPerfil
          ? "Perfil alterado. As permissões voltaram ao padrão do novo perfil."
          : id
          ? "Operador atualizado com sucesso."
          : "Operador cadastrado com sucesso.",
        "sucesso"
      );

    } catch (err) {
      console.error("[OPERADORES]", err);

      if (
        String(err?.message || "").includes("duplicate") ||
        String(err?.message || "").includes("unique")
      ) {
        cfgFeedback("Já existe operador com este usuário.", "erro");
        return;
      }

      cfgFeedback("Erro ao salvar operador. Verifique os dados e tente novamente.", "erro");
    }
  }

  function bloquearCamposOperador(bloquear) {
    [
      "operadorNome",
      "operadorUsuario",
      "operadorSenha",
      "operadorPerfil"
    ].forEach(id => {
      const campo = document.getElementById(id);
      if (campo) campo.disabled = bloquear;
    });
  }

  function configurarModalOperadorModoEdicao(existente = false) {
    const btnSalvar = document.getElementById("btnSalvarOperador");
    const senha = document.getElementById("operadorSenha");

    bloquearCamposOperador(false);
    senha.value = "";
    senha.placeholder = existente ? "Em branco, mantém a atual" : "Crie uma senha";
    btnSalvar.innerHTML = `
      <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
      <span>${existente ? "Salvar" : "Cadastrar"}</span>
    `;
    btnSalvar.onclick = salvarOperador;
    atualizarAjudaPerfil();
  }

  const AJUDA_PERFIL = {
    admin: "Acesso completo ao sistema, com menu e todas as ações.",
    gerente: "Cuida da gestão do dia a dia. Usa o Caixa no modo balcão.",
    operador: "Faz a operação básica. Usa o Caixa no modo balcão.",
    caixa: "Registra vendas e comandas no modo balcão.",
    agenda: "Cuida dos horários e dos clientes.",
    relatorios: "Consulta os números, sem fazer lançamentos."
  };

  function atualizarAjudaPerfil() {
    const ajuda = document.getElementById("operadorPerfilAjuda");
    if (ajuda) ajuda.textContent = AJUDA_PERFIL[document.getElementById("operadorPerfil").value] || "";
  }

  async function editarOperador(id) {
    const operador = operadoresCache.find(op => String(op.id) === String(id));

    if (!operador) {
      cfgFeedback("Operador não encontrado.", "erro");
      return;
    }

    document.getElementById("modalOperadorTitulo").textContent = "Editar operador";
    document.getElementById("operadorIdEdicao").value = operador.id;
    document.getElementById("operadorNome").value = operador.nome || "";
    document.getElementById("operadorUsuario").value = operador.usuario || "";
    document.getElementById("operadorPerfil").value = operador.perfil || "operador";
    configurarModalOperadorModoEdicao(true);

    const modal = document.getElementById("modalOperador");

    if (modal) {
      modal.style.display = "flex";
    }
  }

  async function alternarAtivoOperador(id) {
    if (!podeGerenciarOperadores()) {
      cfgFeedback("Este operador não pode alterar outros operadores.", "erro");
      return;
    }
    try {
      const empresaId = window.APP_EMPRESA_ID;
      const operador = operadoresCache.find(op => String(op.id) === String(id));

      if (!empresaId || !operador) return;

      if (!podeAlterarOperador(operador)) {
        cfgFeedback("Somente a conta principal ou um operador Admin pode fazer esta alteração.", "erro");
        return;
      }

      if (String(window.crvObterOperadorAtual().id || "") === String(id)) {
        cfgFeedback("Troque de operador antes de inativar o que está em uso.", "erro");
        return;
      }

      const novoStatus = operador.ativo === false;

      const { data: alterados, error } = await sb
        .from("operadores_internos")
        .update({
          ativo: novoStatus,
          atualizado_em: new Date().toISOString()
        })
        .eq("id", id)
        .eq("empresa_id", empresaId)
        .select("id");

      if (error) throw error;
      if (!alterados?.length) throw new Error("Nenhum operador foi alterado.");

      auditar(novoStatus ? "ativar_operador" : "inativar_operador", id, operador.nome);

      await carregarOperadores();

      cfgFeedback(
        novoStatus
          ? "Operador ativado com sucesso."
          : "Operador inativado com sucesso.",
        "sucesso"
      );

    } catch (err) {
      console.error("[OPERADORES]", err);
      cfgFeedback("Erro ao alterar status do operador.", "erro");
    }
  }

  async function confirmarExcluirOperador(id) {
    const operador = operadoresCache.find(op => String(op.id) === String(id));

    if (!operador) {
      cfgFeedback("Operador não encontrado.", "erro");
      return;
    }

    const operadorAtualId =
      sessionStorage.getItem("CRV_OPERADOR_ID");

    if (operadorAtualId && String(operadorAtualId) === String(id)) {
      cfgFeedback("Não é possível excluir o operador ativo nesta sessão.", "erro");
      return;
    }

    // Excluir apaga o nome de quem fez cada venda. Quem já usou o sistema só é inativado.
    if (operador.ultimo_login_em) {
      if (operador.ativo === false) {
        cfgFeedback("Este operador já usou o sistema. Ele fica inativo para preservar o histórico de quem fez cada venda.");
        return;
      }

      if (await crvConfirmarAcao({
        titulo: "Inativar operador?",
        mensagem: `${operador.nome} já usou o sistema, então o cadastro é mantido para o histórico mostrar quem fez cada venda. O acesso será bloqueado.`,
        acao: "Inativar operador",
        perigo: true
      })) {
        await alternarAtivoOperador(id);
      }
      return;
    }

    if (await crvConfirmarAcao({
      titulo: "Excluir operador?",
      mensagem: `${operador.nome} nunca acessou o sistema. O cadastro será removido.`,
      acao: "Excluir operador",
      perigo: true
    })) {
      await excluirOperador(id);
    }
  }

  async function excluirOperador(id) {
    if (!podeGerenciarOperadores()) {
      cfgFeedback("Este operador não pode excluir outros operadores.", "erro");
      return;
    }
    try {
      const empresaId = window.APP_EMPRESA_ID;

      if (!empresaId) {
        cfgFeedback("Empresa não encontrada.", "erro");
        return;
      }

      const operadorAtualId =
        sessionStorage.getItem("CRV_OPERADOR_ID");

      if (operadorAtualId && String(operadorAtualId) === String(id)) {
        cfgFeedback("Não é possível excluir o operador ativo nesta sessão.", "erro");
        return;
      }

      const operador = operadoresCache.find(op => String(op.id) === String(id));
      if (!podeAlterarOperador(operador)) {
        cfgFeedback("Somente a conta principal ou um operador Admin pode fazer esta alteração.", "erro");
        return;
      }

      const { error } = await sb
        .from("operadores_internos")
        .delete()
        .eq("id", id)
        .eq("empresa_id", empresaId);

      if (error) throw error;

      window.crvRegistrarAuditoria?.({
        modulo: "operadores",
        acao: "excluir_operador",
        descricao: operador?.nome || null
      });

      if (operadorSelecionado === id) {
        operadorSelecionado = null;

        const modalPermissoes =
          document.getElementById("modalPermissoesOperador");

        if (modalPermissoes) {
          modalPermissoes.style.display = "none";
        }
      }

      await carregarOperadores();

      cfgFeedback("Operador excluído com sucesso.", "sucesso");

    } catch (err) {
      console.error("[OPERADORES][EXCLUIR]", err);
      cfgFeedback("Erro ao excluir operador.", "erro");
    }
  }

  async function selecionarOperador(id) {
    operadorSelecionado = id;

    const modalPermissoes =
  document.getElementById("modalPermissoesOperador");

if (modalPermissoes) {
  modalPermissoes.style.display = "flex";
}

    const operador = operadoresCache.find(op => String(op.id) === String(id));
    const texto = document.getElementById("permissoesOperadorTexto");
    const box = document.getElementById("boxPermissoesOperador");

    if (!box) return;

    if (texto && operador) {
      texto.textContent = `Configurando permissões de ${operador.nome}.`;
    }

    if (operador?.perfil === "admin") {
      box.innerHTML = `
        <div class="operadores-empty">
          O perfil Admin sempre tem acesso completo. Para limitar este operador, escolha outro perfil no cadastro dele.
        </div>
      `;
      return;
    }

    box.innerHTML = `
      <div class="operadores-empty">
        Carregando permissões...
      </div>
    `;

    try {
      const empresaId = window.APP_EMPRESA_ID;

      const { data: permissoes, error } = await sb
        .from("operador_permissoes")
        .select("*")
        .eq("empresa_id", empresaId)
        .eq("operador_id", id)
        .order("modulo_codigo");

      if (error) throw error;

      const { data: especiais, error: erroEspeciais } = await sb
        .from("operador_permissoes_especiais")
        .select("*")
        .eq("empresa_id", empresaId)
        .eq("operador_id", id)
        .order("permissao");

      if (erroEspeciais) throw erroEspeciais;

      renderPermissoes(permissoes || [], especiais || []);

    } catch (err) {
      console.error("[PERMISSÕES]", err);

      box.innerHTML = `
        <div class="operadores-empty">
          Erro ao carregar permissões.
        </div>
      `;

      cfgFeedback("Erro ao carregar permissões.", "erro");
    }
  }

function renderPermissoes(permissoes, especiais = []) {
  const box = document.getElementById("boxPermissoesOperador");
  const acoesAtivas = new Set([
    "abrir_caixa",
    "fechar_caixa",
    "desconto",
    "cancelar_venda",
    "sangria",
    "suprimento",
    "movimentar_estoque",
    "editar_produtos_em_massa",
    "configurar_empresa"
  ]);
  especiais = especiais.filter(item => acoesAtivas.has(item.permissao));

  if (!box) return;

  if (!permissoes.length) {
    box.innerHTML = `
      <div class="operadores-empty">
        Este operador ainda não possui permissões geradas.
        <button class="btn-secondary" type="button" onclick="crvPermissoes.gerarPermissoes()">
          <span>Gerar permissões do perfil</span>
        </button>
      </div>
    `;
    return;
  }

  box.innerHTML = `
    <div class="permissoes-grupo permissoes-grupo-simples">
      <h3>Telas liberadas</h3>

      ${permissoes.map(p => `
        <label class="permissao-tela-card">
          <div>
            <strong>${labelModulo(p.modulo_codigo)}</strong>
            <span>Permitir acesso à tela</span>
          </div>

          <input
            type="checkbox"
            data-permissao-id="${p.id}"
            data-modulo="${p.modulo_codigo}"
            ${p.pode_visualizar ? "checked" : ""}
          >
        </label>
      `).join("")}
    </div>

    ${especiais.length ? `
      <div class="permissoes-grupo permissoes-grupo-simples permissoes-especiais-grupo">
        <h3>Ações operacionais</h3>

        ${especiais.map(p => `
          <label class="permissao-tela-card">
            <div>
              <strong>${labelPermissaoEspecial(p.permissao)}</strong>
              <span>Permissão específica deste operador</span>
            </div>

            <input
              type="checkbox"
              data-permissao-especial-id="${p.id}"
              data-especial="${p.permissao}"
              ${p.permitido ? "checked" : ""}
            >
          </label>
        `).join("")}
      </div>
    ` : ""}

    <button
      class="btn-secondary btn-salvar-permissoes"
      type="button"
      onclick="crvPermissoes.salvarPermissoes()"
    >
      <i class="fa-solid fa-floppy-disk"></i>
      <span>Salvar permissões</span>
    </button>
  `;
}

  async function gerarPermissoes() {
    const operador = operadoresCache.find(op => String(op.id) === String(operadorSelecionado));

    if (!operador || !podeAlterarOperador(operador)) {
      cfgFeedback("Somente a conta principal ou um operador Admin pode fazer esta alteração.", "erro");
      return;
    }

    try {
      await aplicarPermissoesPadrao(operador.id, operador.perfil);
      await selecionarOperador(operador.id);
    } catch (err) {
      console.error("[PERMISSÕES]", err);
      cfgFeedback("Erro ao gerar permissões.", "erro");
    }
  }

  // ======================================================
  // HISTÓRICO DE AÇÕES
  // ======================================================
  const HISTORICO_POR_PAGINA = 30;
  let historicoCarregado = 0;
  let historicoConsulta = 0;

  const ACOES_HISTORICO = {
    abrir_caixa: "Abriu o caixa",
    fechar_caixa: "Fechou o caixa",
    cancelar_movimentacao: "Cancelou sangria ou suprimento",
    ajustar_estoque: "Ajustou estoque",
    movimentar_estoque: "Movimentou estoque",
    sangria: "Registrou sangria",
    suprimento: "Registrou suprimento",
    cancelar_venda: "Cancelou venda",
    estorno_integral: "Estornou venda",
    estorno_parcial_comanda: "Estornou pagamento de comanda",
    parcial_comanda: "Recebeu parte de uma comanda",
    fechamento_comanda: "Fechou comanda",
    entrada_operador: "Entrou no sistema",
    retorno_conta_principal: "Retomou a conta principal",
    criar_operador: "Cadastrou operador",
    editar_operador: "Alterou operador",
    ativar_operador: "Ativou operador",
    inativar_operador: "Inativou operador",
    excluir_operador: "Excluiu operador",
    alterar_permissoes: "Alterou permissões",
    alterar_empresa: "Alterou dados da empresa",
    remover_item_comanda: "Removeu item de comanda",
    reduzir_item_comanda: "Reduziu item de comanda",
    liberar_comanda: "Liberou comanda",
    cancelar_comanda: "Cancelou comanda",
    excluir_comanda: "Excluiu comanda",
    criar_cliente: "Cadastrou cliente",
    editar_cliente: "Alterou cliente",
    excluir_cliente: "Excluiu cliente",
    criar_jogo: "Marcou jogo",
    editar_jogo: "Alterou jogo",
    cancelar_jogo: "Cancelou jogo",
    cancelar_ciclo_mensal: "Cancelou ciclo mensal",
    editar_produto: "Alterou produto",
    excluir_produto: "Excluiu produto"
  };

  const GRUPOS_HISTORICO = {
    caixa: ["fa-cash-register", ["abrir_caixa", "fechar_caixa", "sangria", "suprimento", "cancelar_movimentacao"]],
    vendas: ["fa-receipt", ["cancelar_venda", "estorno_integral", "estorno_parcial_comanda"]],
    comandas: ["fa-clipboard-list", ["parcial_comanda", "fechamento_comanda", "remover_item_comanda", "reduzir_item_comanda", "liberar_comanda", "cancelar_comanda", "excluir_comanda"]],
    produtos: ["fa-box", ["ajustar_estoque", "movimentar_estoque", "editar_produto", "excluir_produto"]],
    clientes: ["fa-user-group", ["criar_cliente", "editar_cliente", "excluir_cliente"]],
    agenda: ["fa-calendar-days", ["criar_jogo", "editar_jogo", "cancelar_jogo", "cancelar_ciclo_mensal"]],
    acessos: ["fa-user-shield", ["entrada_operador", "retorno_conta_principal", "criar_operador", "editar_operador", "ativar_operador", "inativar_operador", "excluir_operador", "alterar_permissoes"]],
    empresa: ["fa-building", ["alterar_empresa"]]
  };

  function iconeAcao(acao) {
    return Object.values(GRUPOS_HISTORICO).find(([, acoes]) => acoes.includes(acao))?.[0] || "fa-circle-info";
  }

  function labelAcao(acao) {
    const texto = String(acao || "Ação").replace(/_/g, " ");
    return ACOES_HISTORICO[acao] || texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  function prepararFiltroHistorico() {
    const select = document.getElementById("historicoOperador");
    if (!select) return;

    const escolhido = select.value;
    [...select.options].slice(2).forEach(option => option.remove());
    operadoresCache.forEach(op => select.append(new Option(op.nome, op.id)));
    select.value = [...select.options].some(o => o.value === escolhido) ? escolhido : "";
  }

  // Início e fim no horário do aparelho; fim nulo vai até agora.
  function periodoHistorico() {
    const hoje = new Date();
    const dia = recuo => new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - recuo);
    const campo = (id, soma) => {
      const [ano, mes, data] = (document.getElementById(id).value || "").split("-").map(Number);
      return ano ? new Date(ano, mes - 1, data + soma) : null;
    };
    switch (document.getElementById("historicoPeriodo").value) {
      case "hoje": return [dia(0), null];
      case "ontem": return [dia(1), dia(0)];
      case "7": return [dia(6), null];
      case "30": return [dia(29), null];
      case "datas": return [campo("historicoDe", 0), campo("historicoAte", 1)];
      default: return [null, null];
    }
  }

  function lerFiltroHistorico() {
    const [inicio, fim] = periodoHistorico();
    return {
      pessoa: document.getElementById("historicoOperador").value,
      tipo: document.getElementById("historicoTipo").value,
      inicio,
      fim
    };
  }

  function descreverFiltroHistorico() {
    const texto = id => document.getElementById(id).selectedOptions[0]?.textContent.trim() || "";
    const { inicio, fim } = lerFiltroHistorico();
    const data = valor => valor.toLocaleDateString("pt-BR");
    const ultimo = fim ? new Date(fim.getFullYear(), fim.getMonth(), fim.getDate() - 1) : null;
    const periodo = !inicio && !ultimo ? "todo o período"
      : inicio && ultimo ? (data(inicio) === data(ultimo) ? data(inicio) : `${data(inicio)} a ${data(ultimo)}`)
      : inicio ? `desde ${data(inicio)}` : `até ${data(ultimo)}`;
    return `Ações de: ${texto("historicoOperador")} | Período: ${periodo} | Tipo: ${texto("historicoTipo")}`;
  }

  async function abrirHistorico() {
    if (!operadoresCache.length) await carregarOperadores();
    await carregarHistorico();
  }

  function consultarHistorico({ pessoa, tipo, inicio, fim }) {
    let consulta = sb
      .from("auditoria_sistema")
      .select("id, criado_em, operador_id, acao, descricao")
      .eq("empresa_id", window.APP_EMPRESA_ID)
      // A baixa de cada item vendido já aparece na venda e no estoque.
      .or('descricao.is.null,descricao.not.in.("Baixa automática por venda","Fechamento de comanda")');

    if (GRUPOS_HISTORICO[tipo]) consulta = consulta.in("acao", GRUPOS_HISTORICO[tipo][1]);
    if (inicio) consulta = consulta.gte("criado_em", inicio.toISOString());
    if (fim) consulta = consulta.lt("criado_em", fim.toISOString());
    if (pessoa === "principal") return consulta.is("operador_id", null);
    return pessoa ? consulta.eq("operador_id", pessoa) : consulta;
  }

  function autorHistorico(item) {
    if (!item.operador_id) return "Conta principal";
    return operadoresCache.find(op => String(op.id) === String(item.operador_id))?.nome
      || "Operador não identificado";
  }

  function dataHistorico(item) {
    return new Date(item.criado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  }

  // Leva para o PDF todas as ações do filtro, não só as que já estão na tela.
  async function salvarHistoricoPDF() {
    const LIMITE = 5000;
    const PAGINA = 1000;
    const botao = document.getElementById("btnHistoricoPDF");
    const filtro = lerFiltroHistorico();
    const descricaoFiltro = descreverFiltroHistorico();
    // A janela abre no clique; depois da consulta o navegador bloquearia.
    const janela = window.open("", "_blank");
    if (!janela) return cfgFeedback("O navegador bloqueou a janela de impressão.", "erro");
    janela.document.body.textContent = "Carregando histórico…";
    botao.disabled = true;

    try {
      const linhas = [];
      while (linhas.length < LIMITE) {
        const { data, error } = await consultarHistorico(filtro)
          .order("criado_em", { ascending: false })
          .order("id", { ascending: false })
          .range(linhas.length, linhas.length + PAGINA - 1);
        if (error) throw error;
        linhas.push(...(data || []));
        if ((data?.length || 0) < PAGINA) break;
      }
      if (janela.closed) return;

      const empresa = window.CRV_CONFIG?.empresa;
      window.crvImprimirRelatorio({
        titulo: "Histórico de ações",
        filtros: descricaoFiltro,
        empresa: empresa?.nome_fantasia || empresa?.nome || "",
        janela,
        conteudo: `
          <h2>Ações registradas</h2>
          <p>${linhas.length >= LIMITE ? `As ${LIMITE} ações mais recentes` : `Total de ações: ${linhas.length}`}.</p>
          <table><thead><tr><th>Data e hora</th><th>Ação</th><th>Detalhes</th><th>Feita por</th></tr></thead><tbody>
            ${linhas.map(item => `<tr>
              <td style="white-space:nowrap">${escapar(dataHistorico(item))}</td>
              <td>${escapar(labelAcao(item.acao))}</td>
              <td>${escapar(item.descricao || "—")}</td>
              <td>${escapar(autorHistorico(item))}</td>
            </tr>`).join("")}
          </tbody></table>`
      });
    } catch (err) {
      console.error("[HISTÓRICO PDF]", err);
      janela.close();
      cfgFeedback("Não foi possível gerar o PDF do histórico.", "erro");
    } finally {
      botao.disabled = false;
    }
  }

  async function carregarHistorico(continuar = false) {
    const lista = document.getElementById("listaHistoricoAcoes");
    const botaoMais = document.getElementById("btnHistoricoMais");
    if (!lista || !botaoMais) return;

    const consultaAtual = ++historicoConsulta;
    const inicio = continuar ? historicoCarregado : 0;
    const filtro = lerFiltroHistorico();
    const filtrado = Object.values(filtro).some(Boolean);

    const { data, error } = await consultarHistorico(filtro)
      .order("criado_em", { ascending: false })
      .range(inicio, inicio + HISTORICO_POR_PAGINA - 1);

    if (consultaAtual !== historicoConsulta) return;

    if (error) {
      console.error("[HISTÓRICO]", error);
      if (!continuar) {
        lista.innerHTML = `<div class="operadores-empty">Não foi possível carregar o histórico.</div>`;
        botaoMais.hidden = true;
      } else {
        cfgFeedback("Não foi possível carregar mais ações.", "erro");
      }
      return;
    }

    const html = (data || []).map(item => `
      <div class="historico-item">
        <i class="fa-solid ${iconeAcao(item.acao)}" aria-hidden="true"></i>
        <strong>${escapar(labelAcao(item.acao))}</strong>
        <time datetime="${escapar(item.criado_em)}">${dataHistorico(item)}</time>
        <span>${escapar(item.descricao || "")}</span>
        <span class="historico-autor">${escapar(autorHistorico(item))}</span>
      </div>
    `).join("");

    if (continuar) lista.insertAdjacentHTML("beforeend", html);
    else {
      lista.innerHTML = html || `<div class="operadores-empty">${filtrado ? "Nenhuma ação com esses filtros." : "Nenhuma ação registrada ainda."}</div>`;
      lista.scrollTop = 0;
      document.getElementById("btnHistoricoPDF").hidden = !html;
    }

    historicoCarregado = inicio + (data?.length || 0);
    botaoMais.hidden = (data?.length || 0) < HISTORICO_POR_PAGINA;
  }

  async function salvarPermissoes() {
    if (!podeGerenciarOperadores()) {
      cfgFeedback("Este operador não pode alterar permissões.", "erro");
      return;
    }
    const operador = operadoresCache.find(op => String(op.id) === String(operadorSelecionado));

    if (!operador || !podeAlterarOperador(operador)) {
      cfgFeedback("Somente a conta principal ou um operador Admin pode fazer esta alteração.", "erro");
      return;
    }

    try {
      const checksModulos = document.querySelectorAll("[data-permissao-id]");

      for (const input of checksModulos) {
        const liberado = input.checked === true;

        const { data, error } = await sb
          .from("operador_permissoes")
          .update({
            pode_visualizar: liberado,
            pode_criar: liberado,
            pode_editar: liberado,
            pode_excluir: liberado,
            atualizado_em: new Date().toISOString()
          })
          .eq("id", input.dataset.permissaoId)
          .eq("empresa_id", window.APP_EMPRESA_ID)
          .eq("operador_id", operadorSelecionado)
          .select("id");

        if (error) throw error;
        if (!data?.length) throw new Error("Permissão não encontrada.");
      }

      const checksEspeciais = document.querySelectorAll("[data-permissao-especial-id]");

      for (const input of checksEspeciais) {
        const { error } = await sb
          .from("operador_permissoes_especiais")
          .update({ permitido: input.checked === true })
          .eq("id", input.dataset.permissaoEspecialId)
          .eq("empresa_id", window.APP_EMPRESA_ID)
          .eq("operador_id", operadorSelecionado);

        if (error) throw error;
      }

      const modalPermissoes = document.getElementById("modalPermissoesOperador");

      if (modalPermissoes) {
        modalPermissoes.style.display = "none";
      }

      const marcados = seletor =>
        [...document.querySelectorAll(seletor)].filter(item => item.checked);

      auditar("alterar_permissoes", operadorSelecionado, `Permissões de ${operador.nome} alteradas`, {
        telas: marcados("[data-permissao-id]").map(item => item.dataset.modulo),
        acoes: marcados("[data-permissao-especial-id]").map(item => item.dataset.especial)
      });

      cfgFeedback("Permissões salvas com sucesso.", "sucesso");

      const operadorAtualId = sessionStorage.getItem("CRV_OPERADOR_ID");

      if (
        operadorAtualId &&
        String(operadorAtualId) === String(operadorSelecionado)
      ) {
        if (typeof crvCarregarPermissoesOperadorAtual === "function") {
          await crvCarregarPermissoesOperadorAtual();
        }

        if (typeof crvAplicarPermissoesInterface === "function") {
          crvAplicarPermissoesInterface();
        }
      }

    } catch (err) {
      console.error("[PERMISSÕES]", err);
      cfgFeedback("Erro ao salvar permissões.", "erro");
    }
  }

  function init() {
    const btnNovo = document.getElementById("btnNovoOperador");
    const btnFechar = document.getElementById("btnFecharOperador");
    const btnCancelar = document.getElementById("btnCancelarOperador");
    const btnSalvar = document.getElementById("btnSalvarOperador");
    const btnFecharPermissoes =
  document.getElementById("btnFecharPermissoesOperador");

    document.getElementById("operadorPerfil")?.addEventListener("change", atualizarAjudaPerfil);
    ["historicoOperador", "historicoPeriodo", "historicoTipo", "historicoDe", "historicoAte"].forEach(id =>
      document.getElementById(id)?.addEventListener("change", () => {
        document.getElementById("historicoDatas").hidden = document.getElementById("historicoPeriodo").value !== "datas";
        carregarHistorico();
      }));
    document.getElementById("btnHistoricoMais")?.addEventListener("click", () => carregarHistorico(true));
    document.getElementById("btnHistoricoPDF")?.addEventListener("click", salvarHistoricoPDF);

    if (btnNovo) {
      btnNovo.addEventListener("click", abrirModalNovo);
    }

    if (btnFechar) {
      btnFechar.addEventListener("click", fecharModal);
    }

    if (btnCancelar) {
      btnCancelar.addEventListener("click", fecharModal);
    }

    if (btnFecharPermissoes) {
  btnFecharPermissoes.addEventListener("click", () => {

    const modal =
      document.getElementById("modalPermissoesOperador");

    if (modal) {
      modal.style.display = "none";
    }
  });
}
  }

  return {
    init,
    carregarOperadores,
    abrirHistorico,
    selecionarOperador,
    editarOperador,
    alternarAtivoOperador,
    confirmarExcluirOperador,
    excluirOperador,
    salvarOperador,
    gerarPermissoes,
    salvarPermissoes
  };

})();

document.addEventListener("DOMContentLoaded", () => {
  window.crvPermissoes.init();
});
