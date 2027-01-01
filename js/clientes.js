// ======================================================
// CRV PDV - CLIENTES
// Supabase real + empresa_id + RLS por empresa
// ======================================================

// ===== ESTADO =====
let clientes = [];
let filtroAtivo = "todos";
let idExcluirCliente = null;
let clientesCarregados = false;
let clienteTelefoneOriginalMarketing = "";

// ======================================================
// HELPERS
// ======================================================

function logClientes(mensagem, tipo = "info") {
  if (typeof logSistema === "function") {
    logSistema("CLIENTES", mensagem, tipo);
  } else {
    console.log(`[CRV PDV][CLIENTES] ${mensagem}`);
  }
}

function obterEmpresaIdClientes() {
  return window.APP_EMPRESA_ID || null;
}

function sistemaOnlineClientes() {
  return Boolean(
    window.APP_STATUS &&
    APP_STATUS.online &&
    APP_STATUS.supabase_ok &&
    window.sb &&
    obterEmpresaIdClientes()
  );
}

async function aguardarContextoClientes() {
  let tentativas = 0;

  while (tentativas < 40) {
    if (sistemaOnlineClientes()) {
      return true;
    }

    await new Promise(resolve => setTimeout(resolve, 150));
    tentativas++;
  }

  return false;
}

function formatarDataCliente(valor) {
  if (!valor) return "—";

  const data = new Date(valor);

  if (Number.isNaN(data.getTime())) {
    return "—";
  }

  return data.toLocaleDateString("pt-BR");
}

function normalizarTelefone(valor) {
  return String(valor || "").trim();
}

function normalizarWhatsAppCliente(telefone) {
  const numero = String(telefone || "").replace(/\D/g, "");
  const completo = numero.length <= 11 ? `55${numero}` : numero;
  return /^55[1-9][0-9](?:[2-5][0-9]{7}|9[0-9]{8})$/.test(completo) ? completo : "";
}

function escaparHtmlCliente(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, caractere => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[caractere]);
}

function formatarNomeCliente(nome, finalizar = false) {
  const excecoes = ["da", "das", "de", "do", "dos", "e"];

  let texto = String(nome || "").toLowerCase();

  if (finalizar) {
    texto = texto.trim().replace(/\s+/g, " ");
  }

  return texto
    .split(" ")
    .map((parte, indice) => {
      if (!parte) return parte;

      if (
        indice > 0 &&
        excecoes.includes(parte)
      ) {
        return parte;
      }

      return parte.charAt(0).toUpperCase() + parte.slice(1);
    })
    .join(" ");
}

// ======================================================
// INIT
// ======================================================

document.addEventListener("DOMContentLoaded", async () => {
  const campoTelefone = document.getElementById("clienteTelefone");
  campoTelefone.addEventListener("input", () => {
    const numero = normalizarWhatsAppCliente(campoTelefone.value);
    if (numero !== clienteTelefoneOriginalMarketing) {
      document.getElementById("clienteWhatsAppMarketing").checked = false;
      clienteTelefoneOriginalMarketing = numero;
    }
  });

  logClientes("Inicializando...");

  const pronto = await aguardarContextoClientes();

  if (!pronto) {
    logClientes("Supabase/Auth não ficou pronto a tempo.", "error");
    renderClientes();

    if (typeof crvAtualizarStatusCaixaGlobal === "function") {
      crvAtualizarStatusCaixaGlobal();
    }

    return;
  }

  await carregarClientes();

  renderClientes();

  if (typeof crvAtualizarStatusCaixaGlobal === "function") {
    crvAtualizarStatusCaixaGlobal();
  }

  if (window.lucide) {
    lucide.createIcons();
  }
});

// ======================================================
// SUPABASE - CARREGAR
// ======================================================

async function carregarClientes() {
  try {
    if (!sistemaOnlineClientes()) {
      throw new Error("Você está sem internet. Tente de novo quando a conexão voltar.");
    }

    const empresaId = obterEmpresaIdClientes();

    logClientes("Buscando clientes do Supabase...");

    const registros = [];
    const tamanhoPagina = 500;
    for (let inicio = 0; ; inicio += tamanhoPagina) {
      const { data, error } = await sb
        .from("clientes")
        .select("*")
        .eq("empresa_id", empresaId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(inicio, inicio + tamanhoPagina - 1);
      if (error) throw error;
      registros.push(...(data || []));
      if (!data || data.length < tamanhoPagina) break;
    }

    clientes = registros.map(cliente => ({
          id: cliente.id,
          empresa_id: cliente.empresa_id,
          nome: cliente.nome || "",
          telefone: cliente.telefone || "",
          obs: cliente.obs || "",
          whatsapp_marketing_em: cliente.whatsapp_marketing_em || null,
          whatsapp_marketing_revogado_em: cliente.whatsapp_marketing_revogado_em || null,
          created_at: cliente.created_at || null,
          data: cliente.created_at
            ? String(cliente.created_at).slice(0, 10)
            : ""
        }));
    clientesCarregados = true;

    logClientes(`${clientes.length} cliente(s) carregado(s).`, "success");

  } catch (err) {
    clientes = [];
    clientesCarregados = false;
    logClientes("Erro ao carregar clientes: " + err.message, "error");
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
  renderClientes();
}

function getClientesFiltrados() {
  const texto = String(
    document.getElementById("filtroTexto")?.value || ""
  )
    .toLowerCase()
    .trim();

  let lista = [...clientes];

  if (filtroAtivo === "recentes") {
    const hoje = new Date().toISOString().slice(0, 10);

    lista = lista.filter(cliente => {
      const dataCliente = cliente.created_at
        ? String(cliente.created_at).slice(0, 10)
        : cliente.data;

      return dataCliente === hoje;
    });
  }

  if (texto) {
    const textoNumerico = texto.replace(/\D/g, "");

    lista = lista.filter(cliente => {
      const nome = String(cliente.nome || "").toLowerCase();
      const telefone = String(cliente.telefone || "").replace(/\D/g, "");

      return (
        nome.includes(texto) ||
        (textoNumerico && telefone.includes(textoNumerico))
      );
    });
  }

  return lista;
}

// ======================================================
// RENDER
// ======================================================

function renderClientes() {
  const container = document.getElementById("clientesLista");
  const subtitle = document.getElementById("subtitleClientes");

  if (!container) return;

  const lista = getClientesFiltrados();

  if (subtitle) {
    subtitle.textContent = `${clientes.length} cliente(s) cadastrado(s)`;
  }

  if (!lista.length) {
    container.innerHTML = `
      <div class="clientes-empty">
        <i data-lucide="users" width="40" height="40" style="opacity:0.3;"></i>
        <p>Nenhum cliente encontrado</p>

        <button class="btn-ghost" onclick="abrirModalNovo()">
          <i data-lucide="user-plus" width="14" height="14"></i>
          Adicionar cliente
        </button>
      </div>
    `;

    if (window.lucide) {
      lucide.createIcons();
    }

    return;
  }

  container.innerHTML = lista.map(cliente => {
    const nome = cliente.nome || "Cliente";
    const iniciais = nome
      .split(" ")
      .filter(Boolean)
      .map(parte => parte[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

    const dataFmt = formatarDataCliente(cliente.created_at || cliente.data);

    return `
      <div class="cliente-card">

        <div class="cliente-avatar">
          ${escaparHtmlCliente(iniciais || "CL")}
        </div>

        <div class="cliente-info">
          <span class="cliente-nome">${escaparHtmlCliente(nome)}</span>

          ${
            cliente.telefone
              ? `
                <span class="cliente-telefone">
                  <i data-lucide="phone" width="11" height="11"></i>
                  ${escaparHtmlCliente(exibirTelefoneCliente(cliente.telefone))}
                </span>
              `
              : ""
          }

          ${
            cliente.obs
              ? `<span class="cliente-obs">${escaparHtmlCliente(cliente.obs)}</span>`
              : ""
          }

          <span class="cliente-data">
            Cadastrado em ${dataFmt}
          </span>
        </div>

        <div class="cliente-actions">
          ${
            cliente.telefone
              ? `
                <button
                  class="cliente-btn whatsapp"
                  data-telefone="${escaparHtmlCliente(cliente.telefone)}"
                  onclick="abrirWhatsApp(this.dataset.telefone)"
                  title="WhatsApp"
                >
                  <i data-lucide="message-circle" width="13" height="13"></i>
                </button>
              `
              : ""
          }

          <button
            class="cliente-btn"
            onclick="abrirModalEditar('${cliente.id}')"
            title="Editar"
          >
            <i data-lucide="pencil" width="13" height="13"></i>
          </button>

          <button
            class="cliente-btn danger"
            onclick="confirmarExcluir('${cliente.id}')"
            title="Remover"
          >
            <i data-lucide="trash-2" width="13" height="13"></i>
          </button>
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

function abrirModalNovo() {
  const titulo = document.getElementById("modalClienteTitulo");

  if (titulo) {
    titulo.textContent = "Novo Cliente";
  }

  document.getElementById("clienteId").value = "";
  document.getElementById("clienteNome").value = "";
  document.getElementById("clienteTelefone").value = "";
  document.getElementById("clienteWhatsAppMarketing").checked = false;
  clienteTelefoneOriginalMarketing = "";
  document.getElementById("clienteObs").value = "";

  const modal = document.getElementById("modalCliente");

  if (modal) {
    modal.style.display = "flex";
  }

  if (window.lucide) {
    lucide.createIcons();
  }

setTimeout(() => {

  const campoNome =
    document.getElementById("clienteNome");

  if (campoNome) {

    campoNome.addEventListener("input", () => {

      const cursor = campoNome.selectionStart;

    campoNome.value =
      formatarNomeCliente(campoNome.value, false);

      campoNome.setSelectionRange(
        cursor,
        cursor
      );
    });

    campoNome.focus();
  }

}, 100);
}

// ======================================================
// MODAL EDITAR
// ======================================================

function abrirModalEditar(id) {
  const cliente = clientes.find(item => item.id === id);

  if (!cliente) {
    crvMostrarAviso({ mensagem: "Cliente não encontrado." });
    return;
  }

  document.getElementById("modalClienteTitulo").textContent = "Editar Cliente";
  document.getElementById("clienteId").value = cliente.id;
  document.getElementById("clienteNome").value = cliente.nome || "";
  document.getElementById("clienteTelefone").value = exibirTelefoneCliente(cliente.telefone);
  document.getElementById("clienteWhatsAppMarketing").checked = Boolean(cliente.whatsapp_marketing_em);
  clienteTelefoneOriginalMarketing = normalizarWhatsAppCliente(cliente.telefone);
  document.getElementById("clienteObs").value = cliente.obs || "";

  const modal = document.getElementById("modalCliente");

  if (modal) {
    modal.style.display = "flex";
  }

  if (window.lucide) {
    lucide.createIcons();
  }
}

// ======================================================
// SALVAR
// ======================================================

async function salvarCliente() {
  const nome = formatarNomeCliente(
    document.getElementById("clienteNome")?.value,
    true
  );

  const telefone = normalizarTelefone(
    document.getElementById("clienteTelefone")?.value
  );

  const obs = String(
    document.getElementById("clienteObs")?.value || ""
  ).trim();

  const id = String(
    document.getElementById("clienteId")?.value || ""
  ).trim();

  const marketing = document.getElementById("clienteWhatsAppMarketing").checked;
  const whatsapp = normalizarWhatsAppCliente(telefone);
  if (marketing && !whatsapp) {
    await crvMostrarAviso({ mensagem: "Informe um telefone brasileiro válido com DDD para autorizar mensagens." });
    document.getElementById("clienteTelefone").focus();
    return;
  }

  if (!nome) {
    await crvMostrarAviso({ mensagem: "Informe o nome do cliente." });
    document.getElementById("clienteNome")?.focus();
    return;
  }

  if (!sistemaOnlineClientes()) {
    crvMostrarAviso({ mensagem: "Você está sem internet. O cliente pode ser salvo quando a conexão voltar." });
    return;
  }

  try {
    const empresaId = obterEmpresaIdClientes();

    const payload = {
      empresa_id: empresaId,
      nome: nome,
      telefone: telefone || null,
      obs: obs || null
    };

    const original = clientes.find(cliente => cliente.id === id);
    if (marketing && (!original?.whatsapp_marketing_em || whatsapp !== normalizarWhatsAppCliente(original.telefone))) {
      payload.whatsapp_marketing_em = new Date().toISOString();
    } else if (!marketing && original?.whatsapp_marketing_em) {
      payload.whatsapp_marketing_em = null;
    }

    if (id) {
      const { error } = await sb
        .from("clientes")
        .update(payload)
        .eq("id", id)
        .eq("empresa_id", empresaId);

      if (error) throw error;

      logClientes("Cliente atualizado.", "success");

    } else {
      const { error } = await sb
        .from("clientes")
        .insert([payload]);

      if (error) throw error;

      logClientes("Cliente criado.", "success");
    }

    window.crvRegistrarAuditoria?.({
      modulo: "clientes",
      acao: id ? "editar_cliente" : "criar_cliente",
      tabela: "clientes",
      registroId: id || null,
      descricao: `Cliente ${nome} ${id ? "alterado" : "cadastrado"}`
    });

    fecharModal();

    await carregarClientes();
    renderClientes();

  } catch (err) {
    logClientes("Erro ao salvar cliente: " + err.message, "error");
    crvMostrarAviso({ mensagem: "Erro ao salvar cliente: " + err.message });
  }
}

// ======================================================
// EXCLUIR
// ======================================================

function confirmarExcluir(id) {
  const cliente = clientes.find(item => item.id === id);

  if (!cliente) {
    crvMostrarAviso({ mensagem: "Cliente não encontrado." });
    return;
  }

  idExcluirCliente = id;

  const msg = document.getElementById("msgExcluir");

  if (msg) {
    msg.textContent = `"${cliente.nome}" será removido da lista de clientes.`;
  }

  const btn = document.getElementById("btnConfirmarExcluir");

  if (btn) {
    btn.onclick = () => excluirCliente(id);
  }

  const modal = document.getElementById("modalExcluir");

  if (modal) {
    modal.style.display = "flex";
  }

  if (window.lucide) {
    lucide.createIcons();
  }
}

async function excluirCliente(id) {
  const removido = clientes.find(item => item.id === id);

  if (!sistemaOnlineClientes()) {
    crvMostrarAviso({ mensagem: "Você está sem internet. Tente de novo quando a conexão voltar." });
    return;
  }

  try {
    const empresaId = obterEmpresaIdClientes();

    const { error } = await sb
      .from("clientes")
      .delete()
      .eq("id", id)
      .eq("empresa_id", empresaId);

    if (error) throw error;

    window.crvRegistrarAuditoria?.({
      modulo: "clientes",
      acao: "excluir_cliente",
      tabela: "clientes",
      registroId: id,
      descricao: `Cliente ${removido?.nome || ""} excluído`
    });

    logClientes("Cliente removido.", "success");

    idExcluirCliente = null;

    fecharModal();

    await carregarClientes();
    renderClientes();

  } catch (err) {
    logClientes("Erro ao excluir cliente: " + err.message, "error");
    crvMostrarAviso({ mensagem: "Erro ao excluir cliente: " + err.message });
  }
}

// ======================================================
// WHATSAPP
// ======================================================

function abrirWhatsApp(telefone) {
  const numero = String(telefone || "").replace(/\D/g, "");

  if (!numero) return;

  const completo = normalizarWhatsAppCliente(telefone)
    || (numero.startsWith("55") ? numero : "55" + numero);

  window.open(`https://wa.me/${completo}`, "_blank", "noopener");
}

// ======================================================
// MÁSCARA TELEFONE
// ======================================================

function formatarTelefoneCliente(valor) {
  let numeros = String(valor || "").replace(/\D/g, "");
  if (numeros.length >= 12 && numeros.startsWith("55")) numeros = numeros.slice(2);
  numeros = numeros.slice(0, 11);
  if (numeros.length <= 2) return numeros ? `(${numeros}` : "";
  const linha = numeros.slice(2);
  const meio = linha.length === 9 ? 5 : 4;
  return `(${numeros.slice(0, 2)}) ${linha.slice(0, meio)}${linha.length > meio ? `-${linha.slice(meio)}` : ""}`;
}

function mascaraTelefone(input) {
  input.value = formatarTelefoneCliente(input.value);
}

// Número já gravado: só reformata quando é um telefone brasileiro completo.
function exibirTelefoneCliente(valor) {
  const numeros = String(valor || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  return /^\d{10,11}$/.test(numeros) ? formatarTelefoneCliente(numeros) : String(valor || "");
}

// ======================================================
// STATUS CAIXA
// ======================================================

function atualizarStatusCaixa() {
  if (typeof crvAtualizarStatusCaixaGlobal === "function") {
    crvAtualizarStatusCaixaGlobal();
  }
}

// ======================================================
// MODAIS
// ======================================================

function fecharModal() {
  const modalCliente = document.getElementById("modalCliente");
  const modalExcluir = document.getElementById("modalExcluir");

  if (modalCliente) {
    modalCliente.style.display = "none";
  }

  if (modalExcluir) {
    modalExcluir.style.display = "none";
  }
}

// ======================================================
// CONFIG GLOBAL
// ======================================================

setTimeout(() => {
  if (typeof crvCarregarConfiguracoesEmpresa === "function") {
    crvCarregarConfiguracoesEmpresa();
  }
}, 900);