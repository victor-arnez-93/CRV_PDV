(function () {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  if (!window.isSecureContext) {
    console.warn("[CRV OFFLINE] Service Worker exige HTTPS ou localhost.");
    return;
  }

  // O Caixa costuma ficar aberto por dias: avisa quando há versão nova, sem
  // recarregar sozinho para não perder o carrinho.
  const jaControlada = Boolean(navigator.serviceWorker.controller);
  const UMA_HORA = 60 * 60 * 1000;

  function avisarVersaoNova() {
    if (!jaControlada || document.getElementById("crvVersaoNova")) return;

    const aviso = document.createElement("div");
    aviso.id = "crvVersaoNova";
    aviso.className = "crv-versao-nova";
    aviso.setAttribute("role", "status");

    const texto = document.createElement("span");
    texto.textContent = "Nova versão do sistema. Conclua a venda atual e atualize.";

    const atualizar = document.createElement("button");
    atualizar.type = "button";
    atualizar.textContent = "Atualizar agora";
    atualizar.addEventListener("click", () => location.reload());

    const depois = document.createElement("button");
    depois.type = "button";
    depois.textContent = "Depois";
    depois.addEventListener("click", () => aviso.remove());

    aviso.append(texto, atualizar, depois);
    document.body.appendChild(aviso);
  }

  navigator.serviceWorker.addEventListener("controllerchange", avisarVersaoNova);

  window.addEventListener("load", async () => {
    // Pede ao navegador para não apagar as vendas guardadas neste dispositivo.
    if (/\/caixa(\.html)?$/.test(location.pathname)) {
      navigator.storage?.persist?.().catch(() => {});
    }

    try {
        const registration =
          await navigator.serviceWorker.register(
            "./service-worker.js",
            {
              scope: "./",
              updateViaCache: "none"
            }
          );

        setInterval(() => registration.update().catch(() => {}), UMA_HORA);
        await registration.update();
    } catch (err) {
      console.warn("[CRV OFFLINE] Service Worker não registrado.", err);
    }
  });
})();
