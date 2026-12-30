// ======================================================
// CRV PDV — RESUMO DO CARRINHO NO CELULAR
// Mostra itens e total enquanto o carrinho está fora da
// tela. Só lê a interface; não altera regras do Caixa.
// ======================================================

document.addEventListener("DOMContentLoaded", () => {
  const carrinho = document.getElementById("caixaCarrinho");
  const contador = document.getElementById("cartCount");
  const total = document.getElementById("totalGeral");

  if (!carrinho || !contador || !total || !("IntersectionObserver" in window)) return;

  const barra = document.createElement("button");
  barra.type = "button";
  barra.className = "crv-barra-carrinho";
  barra.hidden = true;
  barra.innerHTML = "<span></span><strong></strong>";
  document.body.append(barra);

  let carrinhoVisivel = false;

  function atualizar() {
    const itens = Number.parseInt(contador.textContent, 10) || 0;
    barra.hidden = itens < 1 || carrinhoVisivel;
    barra.firstElementChild.textContent =
      `Ver carrinho · ${itens} ${itens === 1 ? "item" : "itens"}`;
    barra.lastElementChild.textContent = total.textContent;
  }

  new IntersectionObserver(entradas => {
    carrinhoVisivel = entradas[entradas.length - 1].isIntersecting;
    atualizar();
  }, { rootMargin: "0px 0px -80px 0px" }).observe(carrinho);

  const observador = new MutationObserver(atualizar);
  [contador, total].forEach(alvo =>
    observador.observe(alvo, { childList: true, characterData: true, subtree: true })
  );

  barra.addEventListener("click", () => {
    const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const itens = document.getElementById("caixaItensBalcao");
    const alvo = itens && !itens.hidden ? itens : carrinho;
    alvo.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "start" });
  });

  atualizar();
});
