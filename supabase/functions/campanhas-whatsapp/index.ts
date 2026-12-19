import { chavePublica, clienteSupabase, resposta, servir, uuid } from "../_shared/pdv.ts";

const modelos = {
  promocao: "crv_promocao_v1",
  campeonato: "crv_campeonato_v1",
  evento: "crv_evento_v1",
  show: "crv_show_v1",
  outro: "crv_outro_v1",
} as const;

type Tipo = keyof typeof modelos;
type Contato = { id: string; telefone: string };
type Resultado = {
  id: string;
  status: "pendente" | "enviando" | "aceita" | "recusada" | "incerta" | "ignorada";
  motivo?: string;
};

function telefoneWhatsapp(valor: unknown) {
  const numero = String(valor || "").replace(/\D/g, "");
  const completo = numero.length <= 11 ? `55${numero}` : numero;
  return /^55[1-9][0-9](?:[2-5][0-9]{7}|9[0-9]{8})$/.test(completo) ? completo : "";
}

function texto(valor: unknown, limite: number) {
  if (typeof valor !== "string") return "";
  const normalizado = valor.trim().replace(/\s+/g, " ");
  return normalizado.length <= limite ? normalizado : "";
}

function configuracao(empresa: string) {
  const versao = Deno.env.get("CRV_WHATSAPP_GRAPH_VERSION");
  const contas = JSON.parse(Deno.env.get("CRV_WHATSAPP_EMPRESAS") || "{}");
  const conta = contas[empresa];
  if (conta?.provider === "evolution") {
    if (typeof conta.base_url !== "string" || !/^https?:\/\//.test(conta.base_url)
      || typeof conta.api_key !== "string" || !conta.api_key.trim()
      || typeof conta.instance !== "string" || !conta.instance.trim()) return null;
    return {
      provider: "evolution" as const,
      baseUrl: conta.base_url.replace(/\/+$/, ""),
      apiKey: conta.api_key,
      instance: conta.instance,
      delay: Number.isInteger(conta.delay_ms) ? Math.min(Math.max(conta.delay_ms, 0), 10000) : 1200,
      outroHabilitado: false,
    };
  }
  if (!versao || !/^v\d+\.\d+$/.test(versao) || !conta
    || !/^\d+$/.test(conta.phone_number_id) || typeof conta.token !== "string" || !conta.token.trim()) {
    return null;
  }
  return {
    provider: "meta" as const,
    url: `https://graph.facebook.com/${versao}/${conta.phone_number_id}/messages`,
    token: conta.token as string,
    outroHabilitado: conta.outro_habilitado === true,
  };
}

async function enviarMensagem(
  config: NonNullable<ReturnType<typeof configuracao>>,
  modelo: string,
  numero: string,
  parametros: string[],
  textoLivre?: string,
): Promise<Omit<Resultado, "id">> {
  try {
    if (config.provider === "evolution") {
      const retorno = await fetch(`${config.baseUrl}/message/sendText/${encodeURIComponent(config.instance)}`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(6500),
        headers: { apikey: config.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          number: numero,
          text: textoLivre || "",
          delay: config.delay,
        }),
      });
      if (retorno.ok) {
        const dados = await retorno.json().catch(() => null);
        if (dados?.key?.id || dados?.message || dados?.status) return { status: "aceita" };
        return { status: "incerta", motivo: "A Evolution API respondeu, mas não confirmou o envio." };
      }
      if (retorno.status >= 400 && retorno.status < 500) {
        return { status: "recusada", motivo: "A Evolution API recusou a solicitação." };
      }
      return { status: "incerta", motivo: "A Evolution API não confirmou a solicitação." };
    }

    const retorno = await fetch(config.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(6500),
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: numero,
        type: "template",
        template: {
          name: modelo,
          language: { code: "pt_BR" },
          components: [{
            type: "body",
            parameters: parametros.map(text => ({ type: "text", text })),
          }],
        },
      }),
    });

    const dados = await retorno.json().catch(() => null);
    if (retorno.ok && typeof dados?.messages?.[0]?.id === "string") {
      return { status: "aceita" };
    }
    if (retorno.status >= 400 && retorno.status < 500) {
      const codigo = Number.isInteger(dados?.error?.code) ? ` (código ${dados.error.code})` : "";
      return { status: "recusada", motivo: `A Meta recusou a solicitação${codigo}.` };
    }
    return { status: "incerta", motivo: "A Meta não confirmou a solicitação." };
  } catch {
    return { status: "incerta", motivo: "A resposta da Meta não chegou a tempo." };
  }
}

servir(async ({ sb, usuario, empresa, body }) => {
  const config = configuracao(empresa);
  if (body.acao === "config") {
    const { error } = await sb.from("clientes_campanhas_whatsapp").select("id").limit(1);
    return resposta({
      codigo: error ? "migracao_pendente" : config ? "habilitado" : "nao_configurado",
      outroHabilitado: config?.outroHabilitado === true,
      provider: config?.provider || null,
    });
  }

  const tipo = body.tipo as Tipo;
  const id = body.id;
  const titulo = texto(body.titulo, 100);
  const detalhes = texto(body.detalhes, 300);
  const senha = body.senha;
  if (body.acao !== "enviar" || !uuid(id) || typeof tipo !== "string" || !Object.hasOwn(modelos, tipo)
    || !titulo || !detalhes || typeof senha !== "string" || !senha || senha.length > 512
    || !Array.isArray(body.contatos) || body.contatos.length < 1 || body.contatos.length > 500) {
    return resposta({ codigo: "dados" }, 400);
  }

  const contatos: Contato[] = [];
  for (const contato of body.contatos) {
    if (!uuid(contato?.id) || typeof contato.telefone !== "string"
      || telefoneWhatsapp(contato.telefone) !== contato.telefone) return resposta({ codigo: "dados" }, 400);
    contatos.push({ id: contato.id, telefone: contato.telefone });
  }
  if (new Set(contatos.map(item => item.id)).size !== contatos.length
    || new Set(contatos.map(item => item.telefone)).size !== contatos.length) {
    return resposta({ codigo: "dados" }, 400);
  }
  if (!config) return resposta({ codigo: "nao_configurado" });
  if (tipo === "outro" && !config.outroHabilitado) return resposta({ codigo: "modelo_nao_configurado" });
  if (!usuario.email) return resposta({ codigo: "confirmacao_invalida" });

  const confirmacao = clienteSupabase(chavePublica());
  const { data, error } = await confirmacao.auth.signInWithPassword({ email: usuario.email, password: senha });
  if (error || !data.session || data.user?.id !== usuario.id) {
    return resposta({ codigo: "confirmacao_invalida" });
  }
  await confirmacao.auth.signOut({ scope: "local" });

  // A reserva é feita antes de chamar a Meta. Repetir o ID apenas consulta o processamento original.
  const admin = clienteSupabase(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const resultados: Resultado[] = contatos.map(contato => ({ id: contato.id, status: "pendente" }));
  const { error: erroReserva } = await admin.from("clientes_campanhas_whatsapp")
    .insert({ empresa_id: empresa, id, usuario_id: usuario.id, tipo, total: contatos.length, resultados });
  if (erroReserva?.code === "23505") return resposta({ codigo: "campanha_existente" });
  if (erroReserva) return resposta({ codigo: "indisponivel" }, 503);

  const atualizarCampanha = async (concluir = false) => {
    const { error: erroGravacao } = await admin.from("clientes_campanhas_whatsapp")
      .update({ resultados, concluido_em: concluir ? new Date().toISOString() : null })
      .eq("id", id).eq("empresa_id", empresa).eq("usuario_id", usuario.id);
    if (erroGravacao) throw new Error("Falha no registro da campanha");
  };

  for (let inicio = 0; inicio < contatos.length; inicio += 5) {
    const lote = contatos.slice(inicio, inicio + 5);
    const { data: clientes, error: erroLeitura } = await sb.from("clientes")
      .select("id,nome,telefone,whatsapp_marketing_em").eq("empresa_id", empresa)
      .in("id", lote.map(contato => contato.id));
    if (erroLeitura) return resposta({ codigo: "parcial" });

    const envios = lote.flatMap((contato, indice) => {
      const cliente = clientes?.find(item => item.id === contato.id);
      const posicao = inicio + indice;
      if (!cliente?.whatsapp_marketing_em || telefoneWhatsapp(cliente.telefone) !== contato.telefone) {
        resultados[posicao] = { id: contato.id, status: "ignorada", motivo: "Telefone ou autorização mudou." };
        return [];
      }
      const nome = String(cliente.nome || "").trim().split(/\s+/)[0].slice(0, 60) || "cliente";
      resultados[posicao] = { id: contato.id, status: "enviando" };
      return [{ contato, posicao, nome }];
    });
    await atualizarCampanha();

    await Promise.all(envios.map(async ({ contato, posicao, nome }) => {
      let textoLivre: string | undefined;
      if (config.provider === "evolution") {
        const mensagens = {
          promocao: "Temos uma promoção para você.",
          campeonato: "As inscrições para o nosso campeonato estão abertas.",
          evento: "Você é nosso convidado para o próximo evento.",
          show: "Tem show na nossa programação.",
          outro: "Temos uma novidade para compartilhar.",
        };
        const personalizado = typeof body.textoPersonalizado === "string"
          ? body.textoPersonalizado
          : `Olá, {nome}! ${mensagens[tipo]}\n\nAssunto: ${titulo}\nDetalhes: ${detalhes}\n\nResponda SAIR se não quiser mais receber nossas novidades.`;
        textoLivre = personalizado.replace(/\{nome\}/gi, nome);
      }
      const resultado = await enviarMensagem(
        config,
        modelos[tipo],
        contato.telefone,
        [nome, titulo, detalhes],
        textoLivre,
      );
      resultados[posicao] = { id: contato.id, ...resultado };
    }));
    await atualizarCampanha(inicio + lote.length === contatos.length);
  }

  return resposta({ codigo: "concluida", resultados });
});
