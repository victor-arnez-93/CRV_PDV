const CACHE_PREFIX = "crv-pdv-caixa";
const CACHE_NAME = `${CACHE_PREFIX}-v40-janelas`;

// Ao publicar uma versão nova do sistema, aumente o número acima (v31, v32...).

const APP_SHELL = [
  "./caixa.html",
  "./css/main.css",
  "./css/assistente.css",
  "./js/core/assistente.js",
  "./assets/pdv_assistente.png",
  "./assets/pdv_assistente_repouso.png",
  "./css/theme.css",
  "./assets/ico_dia.png",
  "./assets/ico_noite.png",
  "./assets/ico_nublado.png",
  "./assets/ico_nublado_noite.png",
  "./assets/ico_chuva.png",
  "./assets/ico_tempestade.png",
  "./css/caixa.css",
  "./assets/favicon.png",
  "./assets/logo1.png",
  "./assets/logo2.png",
  "./assets/logo_topo.png",
  "./assets/simbolo_topo.png",
  "./assets/logo_fundo_balcao.png",
  "./js/supabase.js",
  "./js/auth.js",
  "./js/app.js",
  "./js/caixa.js",
  "./js/core/categorias-catalogo.js",
  "./js/core/comandas-caixa.js",
  "./css/comandas-caixa.css",
  "./js/core/preferencias-caixa.js",
  "./js/core/estornos.js",
  "./js/core/pagamentos-venda.js",
  "./js/core/ferramentas-balcao.js",
  "./css/estornos.css",
  "./js/core/boot.js",
  "./js/core/user.js",
  "./js/core/config.js",
  "./js/core/logger.js",
  "./js/core/offline-context.js",
  "./js/core/offline-db.js",
  "./js/core/sync.js",
  "./js/core/caixa-offline.js",
  "./js/core/network.js",
  "./js/core/trava-caixa.js",
  "./js/core/sw-register.js",
  "./js/core/pwa.js",
  "./js/core/carrinho-mobile.js",
  "./css/mobile.css",
  "./css/janelas.css",
  "./manifest.json",
  "./offline.html",
  "./assets/app/icone-192.png",
  "https://unpkg.com/lucide@latest",
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"
];

// Logo da empresa: guardada à parte, para continuar no topo sem internet e
// não se perder quando o sistema ganha versão nova.
const CACHE_LOGO = "crv-pdv-logo";

// Fontes e ícones de texto: guardados quando usados, para o Caixa manter a aparência sem internet.
const HOSTS_DE_FONTES = new Set([
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "cdnjs.cloudflare.com"
]);

const APP_SHELL_URLS = new Set(
  APP_SHELL.map(caminho => {
    const url = new URL(caminho, self.location.href);

    url.search = "";
    url.hash = "";

    return url.href;
  })
);

function normalizarUrlServiceWorker(url) {
  const normalizada = new URL(url.href);

  normalizada.search = "";
  normalizada.hash = "";

  return normalizada.href;
}

const LIMITE_TELA_MS = 5000;
const LIMITE_ARQUIVO_MS = 15000;

function comLimite(promessa, ms) {
  let relogio;

  return Promise.race([
    promessa,
    new Promise((_, rejeitar) => {
      relogio = setTimeout(() => rejeitar(new Error("Conexão sem resposta")), ms);
    })
  ]).finally(() => clearTimeout(relogio));
}

// Uma tela não pode ser aberta com uma resposta que passou por redirecionamento.
async function semRedirecionamento(resposta) {
  if (!resposta.redirected) return resposta;

  return new Response(await resposta.blob(), {
    status: resposta.status,
    headers: resposta.headers
  });
}

// Sem estes arquivos o Caixa não abre. Imagens e bibliotecas externas podem falhar.
function obrigatorio(caminho) {
  return caminho.startsWith("./") && !caminho.endsWith(".png");
}

async function baixarParaCache(cache, caminho) {
  try {
    const resposta = await comLimite(
      fetch(new Request(caminho, { cache: "reload" })),
      LIMITE_ARQUIVO_MS * 2
    );

    if (!resposta.ok) {
      throw new Error(`Falha ao preparar ${caminho}`);
    }

    await cache.put(caminho, await semRedirecionamento(resposta));
  } catch (err) {
    if (obrigatorio(caminho)) throw err;

    // Aproveita a cópia da versão anterior.
    const anterior = await caches.match(caminho);
    if (anterior) await cache.put(caminho, anterior);
  }
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    // Se um arquivo do sistema falhar, a instalação é cancelada e a versão
    // anterior continua inteira. O navegador tenta de novo depois.
    try {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(APP_SHELL.map(caminho => baixarParaCache(cache, caminho)));
    } catch (err) {
      await caches.delete(CACHE_NAME);
      throw err;
    }

    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const nomes = await caches.keys();

    await Promise.all(
      nomes
        .filter(nome => nome.startsWith(CACHE_PREFIX) && nome !== CACHE_NAME)
        .map(nome => caches.delete(nome))
    );

    await self.clients.claim();
  })());
});

function imagemDaEmpresa(request, url) {
  return request.method === "GET" &&
    request.destination === "image" &&
    url.hostname.endsWith("supabase.co") &&
    url.pathname.startsWith("/storage/v1/object/public/logo/");
}

async function responderLogo(request) {
  const cache = await caches.open(CACHE_LOGO);

  try {
    const resposta = await comLimite(
      fetch(request.url, { mode: "cors", credentials: "omit" }),
      LIMITE_TELA_MS
    );
    if (!resposta.ok) throw new Error(`Logo respondeu ${resposta.status}`);

    const conteudo = await resposta.clone().blob();
    // Só a logo atual fica guardada.
    for (const antiga of await cache.keys()) {
      if (antiga.url !== request.url) await cache.delete(antiga);
    }
    await cache.put(request.url, new Response(conteudo, { headers: resposta.headers }));
    return resposta;
  } catch (_) {
    return await cache.match(request.url) || fetch(request);
  }
}

function deveInterceptar(request, url) {
  if (request.method !== "GET") {
    return false;
  }

  if (
    url.protocol !== "http:" &&
    url.protocol !== "https:"
  ) {
    return false;
  }

  if (url.hostname.endsWith("supabase.co")) {
    return false;
  }

  // Telas fora do Caixa não abrem sem internet, mas recebem um aviso claro.
  if (request.mode === "navigate" && url.origin === self.location.origin) {
    return true;
  }

  if (HOSTS_DE_FONTES.has(url.hostname)) {
    return true;
  }

  if (
    url.origin === self.location.origin &&
    /\/assets\/[^/]+\.png$/.test(url.pathname)
  ) {
    return true;
  }

  return APP_SHELL_URLS.has(
    normalizarUrlServiceWorker(url)
  );
}

// Só o próprio Caixa renova seus arquivos guardados. Assim outra tela não mistura
// arquivos novos com um Caixa antigo na cópia usada sem internet.
function devePersistir(request, url) {
  if (url.origin !== self.location.origin || url.pathname.endsWith(".png")) {
    return true;
  }

  if (!APP_SHELL_URLS.has(normalizarUrlServiceWorker(url))) {
    return false;
  }

  return request.mode === "navigate" ||
    /\/caixa(\.html)?([?#]|$)/.test(request.referrer);
}

// Telas abertas pela cópia guardada: seus arquivos vêm da mesma cópia.
const telasPelaCopia = new Set();

function responderNavegacaoOffline(cache, url) {
  // Ao abrir pelo ícone sem internet, o único módulo disponível é o Caixa.
  if (url.searchParams.has("app")) {
    return Response.redirect(new URL("./caixa.html", self.location.href).href, 302);
  }

  return cache.match("./offline.html");
}

async function buscarNaCopia(cache, request, chave) {
  return await cache.match(chave) ||
    await cache.match(request, { ignoreSearch: true }) ||
    // Hospedagens que publicam /caixa em vez de /caixa.html.
    (request.mode === "navigate" ? await cache.match(`${chave}.html`) : undefined);
}

async function responder(event) {
  const { request } = event;
  const cache = await caches.open(CACHE_NAME);
  const url = new URL(request.url);
  const interno = url.origin === self.location.origin;
  const navegacao = request.mode === "navigate";
  // Arquivos do sistema têm uma única cópia, sem "?v=", para o offline usar sempre a mais recente.
  const chave = interno ? normalizarUrlServiceWorker(url) : request;
  const copia = await buscarNaCopia(cache, request, chave);

  if (copia && !navegacao && telasPelaCopia.has(event.clientId)) {
    return copia;
  }

  let desistiu = false;

  async function buscarNaRede() {
    // "no-cache" confirma com o servidor: o navegador nunca entrega arquivo antigo do sistema.
    const resposta = await (interno
      ? fetch(request, { cache: "no-cache" })
      : fetch(request));

    // Servidor fora do ar: usa a cópia, se houver.
    if (interno && copia && resposta.status >= 500) {
      throw new Error(`Servidor respondeu ${resposta.status}`);
    }

    if (resposta.type === "opaque") {
      event.waitUntil(cache.put(chave, resposta.clone()).catch(() => {}));
    } else if (resposta.ok && (copia || devePersistir(request, url))) {
      // Espera o arquivo inteiro: conexão que morre no meio também cai na cópia.
      const conteudo = await resposta.clone().blob();

      if (!desistiu && devePersistir(request, url) && !resposta.redirected) {
        event.waitUntil(
          cache.put(chave, new Response(conteudo, {
            status: resposta.status,
            headers: resposta.headers
          })).catch(err => {
            console.warn("[CRV OFFLINE] Não foi possível atualizar um recurso no cache.", err);
          })
        );
      }
    }

    return resposta;
  }

  try {
    // Sem cópia para usar, espera a rede o tempo que for preciso.
    if (!copia && !(navegacao && url.searchParams.has("app"))) {
      return await buscarNaRede();
    }

    return await comLimite(
      buscarNaRede(),
      navegacao ? LIMITE_TELA_MS : LIMITE_ARQUIVO_MS
    );
  } catch (err) {
    desistiu = true;

    if (copia) {
      if (navegacao && event.resultingClientId) {
        telasPelaCopia.add(event.resultingClientId);
      }

      return copia;
    }

    if (navegacao) {
      const respostaOffline = await responderNavegacaoOffline(cache, url);

      if (respostaOffline) {
        return respostaOffline;
      }
    }

    return new Response(
      "Recurso indisponível enquanto o dispositivo está offline.",
      {
        status: 503,
        statusText: "Offline",
        headers: {
          "Content-Type": "text/plain; charset=utf-8"
        }
      }
    );
  }
}

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);

  if (imagemDaEmpresa(event.request, url)) {
    event.respondWith(responderLogo(event.request));
    return;
  }

  if (!deveInterceptar(event.request, url)) {
    return;
  }

  event.respondWith(responder(event));
});
