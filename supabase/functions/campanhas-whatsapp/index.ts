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
type Config = NonNullable<ReturnType<typeof configuracao>>;
type Banco = ReturnType<typeof clienteSupabase>;
type Conteudo = { provider: Config["provider"]; tipo: Tipo; titulo: string; detalhes: string; textoPersonalizado: string; contatos: Contato[] };
const limiteLote = 10;
const limiteLegado = 50;
const limiteFila = 500;
const tempoReserva = 60000;
const campanhasTabela = "clientes_campanhas_whatsapp";
const filaTabela = "clientes_campanhas_whatsapp_fila";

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
  config: Config,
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
    return { status: "incerta", motivo: "O provedor não confirmou este envio a tempo." };
  }
}

async function lerLote(sb: Banco, empresa: string, contatos: Contato[]) {
  const { data: clientes, error } = await sb.from("clientes")
    .select("id,nome,telefone,whatsapp_marketing_em,whatsapp_marketing_revogado_em").eq("empresa_id", empresa)
    .in("id", contatos.map(contato => contato.id)).abortSignal(AbortSignal.timeout(6500));
  if (error) throw error;
  return new Map((clientes || []).map(item => [item.id, item]));
}

async function processarLote(
  sb: Banco, empresa: string, config: Config, conteudo: Conteudo, resultados: Resultado[],
  gravar: (resultados: Resultado[], concluiu: boolean) => Promise<void>,
) {
  const lote = resultados.flatMap((item, indice) => item.status === "pendente" ? [indice] : []).slice(0, limiteLote);
  const clientes = lote.length ? await lerLote(sb, empresa, lote.map(indice => conteudo.contatos[indice])) : new Map();
  const envios = lote.flatMap(indice => {
    const contato = conteudo.contatos[indice];
    const cliente = clientes.get(contato.id);
    if (!cliente?.whatsapp_marketing_em || cliente.whatsapp_marketing_revogado_em
        || telefoneWhatsapp(cliente.telefone) !== contato.telefone) {
      resultados[indice] = { id: contato.id, status: "ignorada", motivo: "Telefone ou autorização mudou." };
      return [];
    }
    resultados[indice] = { id: contato.id, status: "enviando" };
    const nome = String(cliente.nome || "").trim().split(/\s+/)[0].slice(0, 60) || "cliente";
    return [{ contato, nome, indice }];
  });
  if (envios.length) await gravar(resultados, false);

  await Promise.all(envios.map(async ({ contato, nome, indice }) => {
    const textoLivre = config.provider === "evolution"
      ? conteudo.textoPersonalizado.replace(/\{nome\}/gi, () => nome) : undefined;
    const resultado = await enviarMensagem(config, modelos[conteudo.tipo], contato.telefone,
      [nome, conteudo.titulo, conteudo.detalhes], textoLivre);
    resultados[indice] = { id: contato.id, ...resultado };
  }));

  const concluiu = resultados.every(item => !["pendente", "enviando"].includes(item.status));
  await gravar(resultados, concluiu);
  return concluiu;
}

function progresso(resultados: Resultado[], concluiu: boolean, ocupado = false) {
  return resposta({ codigo: concluiu ? "concluida" : "processando", resultados, ocupado });
}

async function proximoLote(sb: Banco, admin: Banco, config: Config | null, empresa: string, usuario: string, id: string) {
  const consulta = sb.from(campanhasTabela).select("resultados,concluido_em")
    .eq("empresa_id", empresa).eq("usuario_id", usuario).eq("id", id);
  const { data: campanha, error } = await consulta.maybeSingle();
  if (error) return resposta({ codigo: "indisponivel" }, 503);
  if (!campanha) return resposta({ codigo: "campanha_nao_encontrada" }, 404);
  if (campanha.concluido_em) return progresso(campanha.resultados, true);
  if (!config) return resposta({ codigo: "nao_configurado" });

  const reserva = crypto.randomUUID();
  const agora = new Date();
  const prazo = new Date(agora.getTime() + tempoReserva).toISOString();
  const escopoFila = () => admin.from(filaTabela);
  const { data: fila, error: erroFila } = await escopoFila()
    .update({ reserva, reserva_ate: prazo }).eq("empresa_id", empresa).eq("campanha_id", id)
    .or(`reserva_ate.is.null,reserva_ate.lt.${agora.toISOString()}`).select("payload")
    .abortSignal(AbortSignal.timeout(6500)).maybeSingle();
  if (erroFila) return resposta({ codigo: "indisponivel" }, 503);
  if (!fila) {
    const { data: ativa } = await escopoFila().select("campanha_id")
      .eq("empresa_id", empresa).eq("campanha_id", id).maybeSingle();
    if (ativa) return progresso(campanha.resultados, false, true);
    const { data: atual } = await consulta.maybeSingle();
    return atual?.concluido_em ? progresso(atual.resultados, true)
      : resposta({ codigo: "fila_indisponivel", resultados: campanha.resultados });
  }
  const liberar = async () => {
    await escopoFila().update({ reserva: null, reserva_ate: null }).eq("empresa_id", empresa)
      .eq("campanha_id", id).eq("reserva", reserva).abortSignal(AbortSignal.timeout(6500));
  };
  try {
    const { data: atualizada, error: erroAtualizada } = await consulta.abortSignal(AbortSignal.timeout(6500)).single();
    if (erroAtualizada || !atualizada) throw erroAtualizada || new Error("Campanha não encontrada.");
    const conteudo = fila.payload as Conteudo;
    if (conteudo.provider !== config.provider) {
      return resposta({ codigo: "provedor_alterado" });
    }
    if (!Object.hasOwn(modelos, conteudo.tipo) || (conteudo.tipo === "outro" && !config.outroHabilitado)) {
      return resposta({ codigo: "modelo_nao_configurado" });
    }
    const resultados: Resultado[] = atualizada.resultados.map((item: Resultado) => item.status === "enviando"
      ? { ...item, status: "incerta", motivo: "O envio anterior não foi confirmado." }
      : item);
    const gravar = async (dados: Resultado[], concluiu: boolean) => {
      const { error: falha } = await admin.from(campanhasTabela)
        .update({ resultados: dados, concluido_em: concluiu ? new Date().toISOString() : null })
        .eq("empresa_id", empresa).eq("id", id).eq("usuario_id", usuario)
        .abortSignal(AbortSignal.timeout(6500));
      if (falha) throw falha;
    };
    const concluiu = await processarLote(sb, empresa, config, conteudo, resultados, gravar);
    if (concluiu) {
      await escopoFila().delete().eq("empresa_id", empresa).eq("campanha_id", id).eq("reserva", reserva)
        .abortSignal(AbortSignal.timeout(6500));
    }
    return progresso(resultados, concluiu);
  } finally {
    await liberar();
  }
}

servir(async ({ sb, usuario, empresa, body }) => {
  const config = configuracao(empresa);
  const admin = clienteSupabase(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (body.acao === "config") {
    const { error } = await sb.from(campanhasTabela).select("id").limit(1);
    const { error: erroFila } = await admin.from(filaTabela).select("campanha_id").limit(1);
    return resposta({
      codigo: error ? "migracao_pendente" : config ? "habilitado" : "nao_configurado",
      outroHabilitado: config?.outroHabilitado === true,
      provider: config?.provider || null,
      fila: !erroFila,
      limite: erroFila ? limiteLegado : limiteFila,
    });
  }

  const id = body.id;
  if (body.acao === "processar") {
    return uuid(id) ? proximoLote(sb, admin, config, empresa, usuario.id, id) : resposta({ codigo: "dados" }, 400);
  }

  const tipo = body.tipo as Tipo;
  const titulo = texto(body.titulo, 100);
  const detalhes = texto(body.detalhes, 300);
  const senha = body.senha;
  const usaFila = body.acao === "enfileirar";
  if ((!usaFila && body.acao !== "enviar") || !uuid(id) || typeof tipo !== "string" || !Object.hasOwn(modelos, tipo)
    || !titulo || !detalhes || typeof senha !== "string" || !senha || senha.length > 512
    || !Array.isArray(body.contatos) || body.contatos.length < 1
    || body.contatos.length > (usaFila ? limiteFila : limiteLegado)) {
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

  const textoInformado = typeof body.textoPersonalizado === "string" ? body.textoPersonalizado.trim() : "";
  const textoPadrao = `Olá, {nome}!\n\n${titulo}\n${detalhes}\n\nResponda SAIR se não quiser mais receber nossas novidades.`;
  const conteudo = {
    provider: config.provider, tipo, titulo, detalhes, contatos,
    textoPersonalizado: config.provider === "evolution" && textoInformado.length <= 1000 && textoInformado
      ? textoInformado : textoPadrao,
  };
  const resultados: Resultado[] = contatos.map(contato => ({ id: contato.id, status: "pendente" }));
  if (usaFila) {
    const { data: criada, error: erroFila } = await admin.rpc("crv_enfileirar_campanha_whatsapp", {
      p_empresa: empresa, p_campanha: id, p_usuario: usuario.id, p_tipo: tipo,
      p_payload: conteudo, p_resultados: resultados,
    });
    if (erroFila?.code === "PGRST202") return resposta({ codigo: "migracao_pendente" });
    if (erroFila) return resposta({ codigo: "indisponivel" }, 503);
    return criada ? resposta({ codigo: "fila_criada", resultados }) : resposta({ codigo: "campanha_existente" });
  }

  const { error: erroReserva } = await admin.from(campanhasTabela)
    .insert({ empresa_id: empresa, id, usuario_id: usuario.id, tipo, total: contatos.length, resultados });
  if (erroReserva?.code === "23505") return resposta({ codigo: "campanha_existente" });
  if (erroReserva) return resposta({ codigo: "indisponivel" }, 503);
  const gravar = async (dados: Resultado[], concluiu: boolean) => {
    const { error: erro } = await admin.from(campanhasTabela)
      .update({ resultados: dados, concluido_em: concluiu ? new Date().toISOString() : null })
      .eq("empresa_id", empresa).eq("id", id).eq("usuario_id", usuario.id);
    if (erro) throw erro;
  };
  while (!await processarLote(sb, empresa, config, conteudo, resultados, gravar)) {
    // O fluxo legado completa a campanha na requisição original.
  }
  return progresso(resultados, true);
});
