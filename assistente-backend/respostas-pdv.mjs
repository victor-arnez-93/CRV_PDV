// Cada texto deste catálogo precisa descrever a versão do PDV em uso.
// O modelo pode selecionar um código. O operador recebe apenas o texto cadastrado.
const respostas = [
  {
    id: "fiscal",
    area: /\bfiscal\b|\bnfc[\s-]?e\b|\bnfs?[\s-]?e\b|\bnota[s]? fisca(?:l|is)\b|\bsefaz\b|\bcupom fiscal\b|\bcertificado digital\b/,
    texto: "O CRV PDV ainda não tem integração fiscal. A venda gera **comprovante de venda sem valor fiscal**. O PDV não emite NFC-e nem NF-e e não possui um módulo de emissão fiscal em Configurações."
  },
  {
    id: "tef",
    area: /\btef\b|maquininha integrad|integrac[aã]o (com |da )?maquininha/,
    texto: "O CRV PDV ainda não tem TEF ou integração com a maquininha. Receba pelo terminal, confira o pagamento e registre no Caixa como **Débito** ou **Crédito**, conforme a operação."
  },
  {
    id: "pix_automatico",
    area: /pix integrad|pix automatic|pix.{0,35}confirm(?:a|ar|acao).{0,15}automatic|confirm(?:a|ar|acao).{0,15}automatic.{0,35}pix/,
    texto: "O Pix do CRV PDV é registrado manualmente. Confira o recebimento no banco antes de registrar **Pix** no PDV. A confirmação automática de Pix ainda não está integrada."
  },
  {
    id: "relatorios",
    area: /\brelatorios?\b|\bexport(?:ar|acao|acoes)\b|\bpdf\b|\bexcel\b/,
    direto: /\b(?:tem|gera|existe|quais|onde|como)\b.{0,36}relatorio|^(?:como )?(?:eu )?(?:exporto|exportar|baixo|baixar) (?:em )?(?:pdf|excel)\??$/,
    uso: "Consultar relatórios, escolher período ou exportar PDF ou Excel.",
    texto: "Abra **Relatórios** e escolha um período. Para usar datas próprias, preencha as duas datas e clique em **Filtrar**.\n\nPara baixar, clique em **Exportar PDF** ou **Exportar Excel**, escolha **Completo**, **Financeiro** ou **Vendas e produtos** e então clique em **Gerar relatório**. **Controle de jogos** aparece para empresas com agenda esportiva habilitada."
  },
  {
    id: "indicadores",
    area: /dashboard|indicador|painel|ticket medio|lucro bruto|recebimentos por hora/,
    direto: /dashboard|indicador|ticket medio|lucro bruto|recebimentos por hora/,
    uso: "Acompanhar indicadores e pagamentos do período no Dashboard.",
    texto: "No **Dashboard**, use **Período** para consultar recebimentos, total de vendas, ticket médio e lucro bruto. Em **Pagamentos no período**, confira os valores por forma de pagamento. Para localizar um lançamento, abra **Vendas** no menu."
  },
  {
    id: "abrir_caixa",
    area: /\bcaixa\b|troco inicial|valor inicial/,
    direto: /ab(?:rir|ro|ertura).{0,12}caixa|caixa.{0,12}fechado|troco inicial|valor inicial/,
    uso: "Abrir o caixa e informar o valor inicial.",
    texto: "Em **Caixa / PDV**, informe o **Valor inicial (troco)** e clique em **Abrir Caixa**. Se a opção **Utilizar valor final do último fechamento** aparecer, confira o valor antes de usá-lo. A abertura depende da permissão do operador."
  },
  {
    id: "fechar_caixa",
    area: /\bcaixa\b|fechamento|dinheiro contado/,
    direto: /fech(?:ar|o|amento).{0,14}caixa|caixa.{0,14}fechamento|dinheiro contado/,
    uso: "Conferir e fechar o caixa.",
    texto: "Em **Caixa / PDV**, clique em **Fechar Caixa**. Confira o dinheiro esperado e informe o valor contado antes de confirmar. Se houver diferença, confira os registros do próprio caixa. O fechamento depende da permissão do operador."
  },
  {
    id: "movimentacao_caixa",
    area: /sangria|suprimento|retirada.{0,16}(?:do )?caixa|reforco de caixa/,
    direto: /sangria|suprimento|retirada.{0,16}(?:do )?caixa|reforco de caixa/,
    uso: "Fazer sangria ou suprimento e consultar o histórico.",
    texto: "No caixa aberto, use **Sangria / Suprimento**. Escolha **Sangria — retirada** ou **Suprimento — entrada**, informe **Valor** e **Motivo** e clique em **Registrar movimentação**. O resultado pode ser conferido em **Histórico deste caixa**."
  },
  {
    id: "venda_rapida",
    area: /venda rapida|finalizar venda|vender|leitor|codigo de barras|troco|balcao/,
    direto: /venda rapida|finalizar venda|\bcomo.{0,18}vender\b|leitor.{0,25}caixa/,
    uso: "Lançar produtos na venda rápida e finalizar o pagamento.",
    texto: "Em **Caixa / PDV**, abra **Venda rápida**. Leia ou digite o código de barras, ou localize o item em **Ver produtos** no Modo Balcão. Confira os itens, selecione a forma de pagamento e clique em **Finalizar Venda**. Para Pix ou cartão, confira o recebimento antes de registrar."
  },
  {
    id: "pagamento_misto",
    area: /pagamento misto|dividir pagamento|duas formas|parte.{0,28}parte/,
    direto: /pagamento misto|dividir pagamento|duas formas|parte.{0,28}parte/,
    uso: "Dividir pagamento da venda rápida entre duas formas no Modo Balcão.",
    texto: "No **Modo Balcão**, abra **Venda rápida** e use **Dividir pagamento**, quando disponível. Escolha duas formas diferentes e informe os valores. A soma deve fechar com o total. Clique em **Aplicar divisão**, confira os recebimentos e finalize a venda."
  },
  {
    id: "venda_espera",
    area: /em espera|retomar venda|guardar venda|pausar venda/,
    direto: /em espera|retomar venda|guardar venda|pausar venda/,
    uso: "Colocar uma venda em espera ou retomá-la no Balcão.",
    texto: "No **Modo Balcão**, abra **Em espera** e use **Colocar venda atual em espera**. Para continuar depois, abra **Em espera** e clique em **Retomar**. Guarde ou esvazie o carrinho atual antes de retomar outro."
  },
  {
    id: "atalhos_balcao",
    area: /atalhos?|teclas? rapidas?/,
    direto: /atalhos?|teclas? rapidas?/,
    uso: "Onde conferir as teclas de atalho do Balcão.",
    texto: "No **Modo Balcão**, clique em **Atalhos** na área de pagamento. O painel mostra as teclas disponíveis. Confira a lista na sua tela antes de usar um atalho."
  },
  {
    id: "comprovante",
    area: /comprovante|segunda via|2[\s.ªa]*via|ultima venda/,
    direto: /comprovante|segunda via|2[\s.ªa]*via|ultima venda/,
    uso: "Consultar a última venda e imprimir o comprovante.",
    texto: "No **Modo Balcão**, consulte **Última venda**. Quando houver detalhes disponíveis, use **Imprimir / 2ª via**. O PDV também pode mostrar **Ver comprovante** após finalizar a venda. O comprovante de venda é sem valor fiscal."
  },
  {
    id: "buscar_comanda",
    area: /comandas?|consumo/,
    direto: /(?:buscar|achar|localizar|encontrar|abrir).{0,25}comanda|comanda.{0,16}(?:nome|numero|busca)/,
    uso: "Encontrar uma comanda por nome ou número no Caixa.",
    texto: "Em **Caixa / PDV**, abra **Comandas** e clique na comanda desejada. Se ela não estiver visível, use **Buscar comanda** e procure pelo número ou pelo nome. A busca de produtos tem seu próprio campo."
  },
  {
    id: "parcial_comanda",
    area: /pagamento parcial|recebimento parcial|parte.{0,18}comanda|comanda/,
    direto: /(?:receber|pagamento|pag[ao]r|registrar|quanto).{0,25}parcial|pagamento parcial|recebimento parcial|parte.{0,18}comanda/,
    uso: "Registrar pagamento de parte do saldo da comanda.",
    texto: "Abra a comanda em **Consumo e pagamentos** e escolha **Pagamento parcial**. Informe um valor maior que zero e menor que o saldo, selecione a forma de recebimento e clique em **Registrar parcial**. A comanda continua aberta com o saldo restante."
  },
  {
    id: "pix_comanda",
    area: /\bpix\b/,
    uso: "Continuação sobre receber no Pix em uma comanda já identificada.",
    texto: "Na comanda, selecione **Pix** como forma de recebimento e confira o pagamento no banco antes de registrar. Para parte do saldo, use **Pagamento parcial**. Para receber o restante, use **Quitar saldo** e depois **Receber e encerrar**."
  },
  {
    id: "quitar_comanda",
    area: /comandas?|quitar|encerrar|saldo/,
    direto: /quitar|receber e encerrar|(?:fechar|encerrar).{0,20}comanda|comanda.{0,32}(?:todo|tudo|resto)|(?:pagar|receber).{0,14}(?:todo o saldo|o resto)/,
    uso: "Receber todo o saldo e encerrar uma comanda.",
    texto: "Em **Consumo e pagamentos**, selecione **Quitar saldo**. Confira **Falta pagar**, escolha a forma de recebimento e clique em **Receber e encerrar**. Se o saldo já estiver zerado e aparecer **Encerrar comanda**, use essa opção sem registrar outro recebimento."
  },
  {
    id: "cadastrar_comanda",
    area: /comandas?|cartoes|gerar lote/,
    direto: /nova comanda|(?:criar|cadastrar).{0,20}comanda|gerar lote/,
    uso: "Cadastrar comanda ou gerar um lote de comandas.",
    texto: "No menu **Comandas**, use **Nova Comanda** para o cadastro individual ou **Gerar Lote** para várias comandas, conforme a permissão do seu perfil. Para lançar consumo, use **Comandas** dentro de **Caixa / PDV**."
  },
  {
    id: "agenda",
    area: /agenda|reservas?|horarios?|quadras?|jogos?/,
    direto: /novo horario|(?:marcar|cadastrar|agendar).{0,20}(?:reserva|horario|jogo)|configurar grade/,
    uso: "Cadastrar um horário ou ajustar a grade da agenda.",
    texto: "Nas empresas com o módulo habilitado, abra **Agenda** e clique em **Novo Horário** para cadastrar a reserva. Para consultar ou ajustar a disponibilidade, use **Configurar grade** se o controle aparecer para o seu perfil."
  },
  {
    id: "produtos",
    area: /produtos?|catalogo|ean|codigo de barras|servicos?/,
    direto: /novo produto|(?:criar|cadastrar).{0,22}produto|consultar ean|codigo de barras.{0,15}cadastro/,
    uso: "Cadastrar um produto e consultar o EAN.",
    texto: "Abra **Produtos** e clique em **Novo produto**. Preencha os dados em **Identificação** e **Preços**. Se aparecer **Consultar EAN**, você pode buscar pelo código de barras e revisar os dados retornados. Caso não haja resultado, preencha o cadastro manualmente."
  },
  {
    id: "estoque_exportacao",
    area: /(?:relatorio|export|pdf|excel).{0,35}estoque|estoque.{0,35}(?:relatorio|export|pdf|excel)/,
    uso: "Conferir se existe uma exportação dedicada de estoque.",
    texto: "Os tipos de exportação em **Relatórios** não incluem um relatório exclusivo de estoque. Para consultar o estoque, abra **Produtos** e use **Baixo estoque** ou **Sem estoque**. No item, **Movimentar estoque** permite conferir o histórico quando a ação está disponível."
  },
  {
    id: "estoque",
    area: /estoque|saldo.{0,10}produto|movimentacoes.{0,15}produto/,
    direto: /estoque/,
    uso: "Consultar saldo, alertas ou movimentações de estoque.",
    texto: "Abra **Produtos** e use **Baixo estoque** ou **Sem estoque** para localizar itens. Para ver o histórico de um item com estoque controlado, abra **Movimentar estoque**, se o seu perfil tiver a ação, e use **Ver todas as movimentações**."
  },
  {
    id: "clientes",
    area: /clientes?|cadastro de cliente|consentimento|autorizacao/,
    direto: /novo cliente|(?:criar|cadastrar).{0,22}cliente/,
    uso: "Cadastrar um cliente ou registrar seu consentimento no cadastro.",
    texto: "Em **Clientes**, abra **Novo Cliente**. Preencha os dados e registre no campo próprio se o cliente autorizou receber promoções pelo WhatsApp. Ao trocar o número, confirme a autorização para o novo contato."
  },
  {
    id: "campanhas",
    area: /campanh|disparo|envio em massa|whats|destinatari/,
    direto: /campanh|envio em massa|disparo.{0,20}whats|whats.{0,25}disparo/,
    uso: "Revisar uma campanha ou conferir a disponibilidade de envio em massa.",
    texto: "Em **Clientes → Campanhas WhatsApp**, selecione os contatos autorizados e clique em **Revisar campanha**. Depois escolha **Envio em massa**, quando disponível, e **Enviar para todos os selecionados**. Se a opção estiver desabilitada, confira o aviso abaixo de **Forma de envio** antes de tentar outro disparo."
  },
  {
    id: "campanhas_historico",
    area: /ultimo disparo|resultado.{0,20}campanha|historico.{0,20}campanha|retomar.{0,19}disparo/,
    uso: "Consultar o resultado do último disparo ou retomar um lote interrompido.",
    texto: "Em **Clientes → Campanhas WhatsApp**, use **Consultar último disparo** quando aparecer. Se houver um lote pendente e a interface mostrar **Retomar último disparo**, abra essa opção e confira os destinatários antes de continuar."
  },
  {
    id: "vendas",
    area: /vendas?|historico|transacoes|lancamento/,
    direto: /historico de vendas|detalhe da venda|(?:onde|consultar|ver).{0,16}vendas/,
    uso: "Localizar uma venda já lançada e consultar seu detalhe.",
    texto: "Abra **Vendas** no menu. Use **Buscar por item ou valor** ou filtre por forma de pagamento. Abra o registro em **Detalhe da Venda** e confira os dados da transação. Para um consolidado do período, use **Relatórios**."
  },
  {
    id: "estorno",
    area: /estorn|devolv|cancelar venda/,
    direto: /estorn|cancelar venda/,
    uso: "Checar a opção de estornar uma venda no Balcão.",
    texto: "No **Modo Balcão**, consulte **Última venda**. Se a venda for elegível e seu perfil permitir, a ação **Estornar venda** aparece nos detalhes. Informe o motivo e confira o efeito no estoque. Em Pix ou cartão manual, a devolução deve ser conferida no banco ou na maquininha."
  },
  {
    id: "operadores",
    area: /operador|permiss|perfil|acesso/,
    direto: /novo operador|(?:cadastrar|criar).{0,20}operador|permissoes do operador/,
    uso: "Cadastrar operador ou localizar permissões.",
    texto: "Abra **Configurações → Operadores**. Em **Operadores internos**, use **Novo operador** ou abra **Permissões do operador**, se você tiver o acesso necessário. Se a área não estiver disponível para você, consulte o administrador da empresa ou o suporte."
  }
];

const suporte = {
  texto: "Não consigo confirmar essa função ou esse procedimento no CRV PDV. Se quiser, use **Falar com suporte CRV**. O PDV prepara um resumo com a tela atual para você revisar antes de enviar.",
  suporte: true
};

const erros = /\b(erro|falhou|bloquead[oa]|indisponivel|sumiu|nao aparece|nao encontrei|travou)\b/;
const continuacao = /^(?:e\b|mas\b|entao\b|nesse caso\b|onde fica\b|como assim\b)/;
const assuntoNaoDocumentado = /\b(?:previsao|prever|inteligencia artificial|ia|emissao|integracao|integracoes)\b/;
const duvidaFiscalExterna = /\b(obrigacao|obrigad[oa]|certificado|contabilidade|mei|tributo[s]?)\b/;

function normalizar(texto) {
  return texto.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[‐‑‒–—−]/g, "-").trim();
}

function respostaPublica(item, pergunta) {
  const inicio = normalizar(pergunta).match(/^(?:ola|oi|bom dia|boa tarde|boa noite)\b(?=[\s,!.])/);
  const textoInicial = inicio?.[0] === "ola" ? "olá" : inicio?.[0];
  const saudacao = textoInicial ? textoInicial[0].toUpperCase() + textoInicial.slice(1) + "! " : "";
  return { resposta: saudacao + item.texto, suporte: item.suporte === true };
}

export function planejarResposta(pergunta, contexto) {
  const consulta = normalizar(pergunta);
  const anterior = normalizar(contexto.anterior || "");
  const acompanhandoComanda = continuacao.test(consulta) && /\bcomanda[s]?\b/.test(anterior);

  // Estados fixos têm precedência sobre a classificação e respostas antigas da conversa.
  const fixos = respostas.filter(item => !item.uso && item.area.test(consulta));
  if (fixos.length) {
    return { pronta: respostaPublica({ texto: fixos.map(item => item.texto).join("\n\n"), suporte: erros.test(consulta) || duvidaFiscalExterna.test(consulta) }, pergunta) };
  }
  if (erros.test(consulta) && !/\benvio em massa\b|campanh/.test(consulta)) {
    return { pronta: respostaPublica(suporte, pergunta) };
  }
  if (acompanhandoComanda && /\bpix\b/.test(consulta)) {
    return { pronta: respostaPublica(respostas.find(item => item.id === "pix_comanda"), pergunta) };
  }

  if (assuntoNaoDocumentado.test(consulta) && !/campanh|envio em massa|agenda/.test(consulta)) {
    return { pronta: respostaPublica(suporte, pergunta) };
  }

  const detalhe = respostas.find(item => (item.id === "estoque_exportacao" || item.id === "campanhas_historico") && item.area.test(consulta));
  if (detalhe) return { pronta: respostaPublica(detalhe, pergunta) };

  const relacionados = respostas.filter(item => item.uso && item.id !== "pix_comanda" &&
    (item.area.test(consulta) || (anterior && continuacao.test(consulta) && item.area.test(anterior))));
  const diretos = relacionados.filter(item => item.direto?.test(consulta));
  if (diretos.length === 1) return { pronta: respostaPublica(diretos[0], pergunta) };
  if (!relacionados.length) return { pronta: respostaPublica(suporte, pergunta) };

  const candidatos = diretos.length ? diretos : relacionados;
  const instrucoes = [
    "Classifique a pergunta do operador. Escolha apenas um código da lista ou responda duvida.",
    "Responda com o código sozinho, sem frase, explicação, Markdown ou pontuação.",
    "Se a pergunta pedir outro assunto, for ambígua, perguntar sobre a disponibilidade na conta ou não tiver correspondência clara, responda duvida.",
    candidatos.map(item => item.id + " = " + item.uso).join("\n")
  ].join("\n");
  return {
    mensagens: [
      { role: "system", content: instrucoes },
      { role: "user", content: JSON.stringify(contexto) }
    ],
    concluir(codigo) {
      const escolhido = candidatos.find(item => item.id === codigo);
      return respostaPublica(escolhido || suporte, pergunta);
    }
  };
}
