// ======================================================
// CRV PDV - CORE USUÁRIO / SESSÃO
// ======================================================

window.CRV_USER = {
  usuario: null,
  perfil: "Operador",
  inicioSessao: new Date()
};

// ======================================================
// OBTER USUÁRIO ATUAL
// ======================================================
async function crvObterUsuarioAtual() {
  try {
    const { data, error } = await sb.auth.getUser();

    if (error) throw error;

    const user = data?.user || null;

    if (!user) return null;

    window.CRV_USER.usuario = user;

    return user;
  } catch (err) {
    console.error("[CRV PDV][USER] Erro ao obter usuário:", err);
    return null;
  }
}

// ======================================================
// TEMPO DE SESSÃO
// ======================================================
function crvTempoSessaoTexto() {
  const inicio = window.CRV_USER?.inicioSessao || new Date();
  const agora = new Date();

  const diffMs = agora - inicio;
  const minutos = Math.max(0, Math.floor(diffMs / 60000));

  if (minutos < 60) return `${minutos} min`;

  const horas = Math.floor(minutos / 60);
  const restoMin = minutos % 60;

  return `${horas}h ${restoMin}min`;
}

// ======================================================
// LOGOUT
// ======================================================
async function crvLogout() {
  try {
    // "local": sair aqui não derruba os outros aparelhos, que usam o mesmo login.
    const { error } = await sb.auth.signOut({ scope: "local" });

    if (error) throw error;

    window.crvLimparOperadorAtual?.();
    window.location.href = "login.html";
  } catch (err) {
    console.error("[CRV PDV][USER] Erro ao sair:", err);
    window.crvAvisoGlobal?.("Não foi possível sair agora. Confira a internet e tente de novo.", "erro");
  }
}

// ======================================================
// ALTERAR SENHA
// ======================================================
async function crvEnviarLinkRedefinicaoSenha(email) {
  try {
    if (!email) {
      return {
        ok: false,
        mensagem: "E-mail do usuário não encontrado."
      };
    }

    const redirectTo = `${window.location.origin}/nova-senha.html`;

    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo
    });

    if (error) throw error;

    return {
      ok: true,
      mensagem: "Enviamos um link de redefinição para seu e-mail."
    };
  } catch (err) {
    console.error("[CRV PDV][USER] Erro ao enviar link:", err);

    return {
      ok: false,
      mensagem: "Não foi possível enviar o link de redefinição."
    };
  }
}

// ======================================================
// FOTO DO PERFIL NESTE NAVEGADOR
// ======================================================
window.crvEnviarLinkRedefinicaoSenha = crvEnviarLinkRedefinicaoSenha;

// ======================================================
// EXPOR FUNÇÕES GLOBALMENTE
// ======================================================
window.crvObterUsuarioAtual = crvObterUsuarioAtual;
window.crvTempoSessaoTexto = crvTempoSessaoTexto;
window.crvLogout = crvLogout;

function crvChaveFotoPerfil() {
  const conta = window.USER?.id || window.CRV_USER.usuario?.id;
  const empresa = window.APP_EMPRESA_ID;
  const operador = sessionStorage.getItem("CRV_OPERADOR_ID") || "principal";
  return conta && empresa ? `crv-foto-perfil:${conta}:${empresa}:${operador}` : null;
}

function crvAtualizarFotoPerfil() {
  const chave = crvChaveFotoPerfil();
  let foto = null;
  try {
    if (chave) foto = localStorage.getItem(chave);
  } catch (err) {
    console.warn("[CRV PDV][PERFIL]", err);
  }
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(foto || "")) foto = null;

  document.querySelectorAll("[data-crv-avatar], .topbar-avatar").forEach(avatar => {
    avatar.querySelector(".crv-avatar-foto")?.remove();
    avatar.classList.toggle("crv-com-foto", Boolean(foto));
    if (!foto) return;
    const imagem = document.createElement("img");
    imagem.src = foto;
    imagem.alt = "";
    imagem.className = "crv-avatar-foto";
    avatar.append(imagem);
  });

  const escolher = document.getElementById("crvEscolherFoto");
  const remover = document.getElementById("crvRemoverFoto");
  if (escolher) escolher.disabled = !chave;
  if (remover) remover.hidden = !foto;
}

async function crvRedimensionarFotoPerfil(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const imagem = new Image();
    imagem.src = url;
    await imagem.decode();
    const lado = Math.min(imagem.naturalWidth, imagem.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const contexto = canvas.getContext("2d");
    contexto.fillStyle = "#fff";
    contexto.fillRect(0, 0, 256, 256);
    contexto.drawImage(imagem, (imagem.naturalWidth - lado) / 2,
      (imagem.naturalHeight - lado) / 2, lado, lado, 0, 0, 256, 256);
    return canvas.toDataURL("image/jpeg", .82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function crvInicializarFotoPerfil() {
  crvAtualizarFotoPerfil();
  document.addEventListener("crv:operador-alterado", crvAtualizarFotoPerfil);

  const input = document.getElementById("crvFotoPerfil");
  if (!input) return;

  const feedback = document.getElementById("crvFotoFeedback");
  const escolher = document.getElementById("crvEscolherFoto");
  const remover = document.getElementById("crvRemoverFoto");

  escolher.onclick = () => input.click();
  input.onchange = async () => {
    const arquivo = input.files[0];
    const chave = crvChaveFotoPerfil();
    input.value = "";
    if (!arquivo || !chave) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(arquivo.type) || arquivo.size > 2 * 1024 * 1024) {
      feedback.textContent = "Escolha uma imagem JPG, PNG ou WebP de até 2 MB.";
      return;
    }

    escolher.disabled = remover.disabled = true;
    feedback.textContent = "Salvando foto…";
    try {
      const foto = await crvRedimensionarFotoPerfil(arquivo);
      if (chave !== crvChaveFotoPerfil()) {
        feedback.textContent = "";
        return;
      }
      localStorage.setItem(chave, foto);
      feedback.textContent = "Foto atualizada.";
    } catch (err) {
      feedback.textContent = "Não foi possível salvar a foto neste navegador.";
    } finally {
      remover.disabled = false;
      crvAtualizarFotoPerfil();
    }
  };

  remover.onclick = () => {
    const chave = crvChaveFotoPerfil();
    if (!chave) return;
    try {
      localStorage.removeItem(chave);
      feedback.textContent = "Foto removida.";
      crvAtualizarFotoPerfil();
    } catch (err) {
      feedback.textContent = "Não foi possível remover a foto.";
    }
  };
}
