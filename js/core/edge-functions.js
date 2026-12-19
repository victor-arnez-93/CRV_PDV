async function crvEstadoErroEdge(error) {
  const contexto = error?.context;
  const dados = typeof contexto?.json === "function"
    ? await contexto.json().catch(() => null)
    : null;
  if (contexto?.status === 404) return "funcao_nao_publicada";
  if (contexto?.status === 401) return "sessao";
  if (contexto?.status === 403) return "acesso";
  if (dados?.codigo) return dados.codigo;
  return contexto?.status ? "indisponivel" : "sem_resposta";
}
