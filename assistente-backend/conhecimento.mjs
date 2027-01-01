// Conhecimento do Assistente CRV PDV.
//
// Regra única: aqui só entra o que o sistema em uso faz de verdade. O modelo de IA nunca
// escreve texto para o operador; ele só escolhe qual destes artigos responde à pergunta.
//
// Cada artigo:
//   id           código usado pelo classificador
//   pergunta     como o operador perguntaria (vira sugestão clicável e teste automático)
//   direto       expressões que identificam a pergunta (texto sem acento e em minúsculas)
//   peso         desempate quando dois artigos batem (padrão 1; o maior vence)
//   texto        resposta entregue
//   seNaoAparece o que dizer quando a pessoa responde "não apareceu" ou "não tem esse botão"
//   seguimento   respostas para continuações curtas, como "e no Pix?"
//   relacionados próximos assuntos oferecidos como sugestão
//   existe:false recurso que o sistema NÃO tem hoje
//
// Rótulos entre ** são conferidos com as telas em tests/rotulos.test.mjs.
// Mudou um botão ou uma tela? Rode `npm test`: o teste aponta a resposta que ficou velha.

const permissao = "Pode ser permissão: o que cada operador enxerga é definido em **Configurações → Operadores**. Peça para a conta principal ou para um operador Admin conferir o seu acesso.";
const moduloArena = "Essa parte só aparece para empresas cadastradas como arena ou quadra, e o seu perfil também precisa ter a tela **Agenda** liberada.";

export const artigos = [
  // ===== Caixa =====
  {
    id: "abrir_caixa",
    pergunta: "Como abro o caixa?",
    direto: [/\babr(?:ir|o|e|indo)\b.{0,14}\bcaixa\b/, /\babertura (?:do|de) caixa/, /caixa.{0,14}(?:esta |ta )?fechado/, /troco inicial/, /valor inicial/],
    texto: "Abra **Caixa / PDV** no menu, digite em **Valor inicial (troco)** o dinheiro que já está na gaveta e clique em **Abrir Caixa**. O sistema mostra o valor e pede uma confirmação.\n\nSe aparecer **Utilizar valor final do último fechamento**, você pode marcar para puxar o valor de ontem. Só conte o dinheiro antes, para começar certinho.",
    seNaoAparece: "Se aparecer o aviso de que este operador não pode abrir o caixa, falta a permissão **Abrir caixa** no seu perfil. A conta principal libera em **Configurações → Operadores**.",
    relacionados: ["venda_rapida", "sangria_suprimento", "fechar_caixa"]
  },
  {
    id: "fechar_caixa",
    pergunta: "Como fecho o caixa?",
    direto: [/\b(?:fechar|fecho|fecha|fechando|encerrar)\b.{0,14}\bcaixa\b/, /fechamento (?:do|de) caixa/, /dinheiro contado/, /contagem (?:fisica|do dinheiro)/],
    texto: "Em **Caixa / PDV**, clique em **Fechar Caixa**. A tela mostra o **Saldo esperado** em dinheiro. Conte a gaveta, digite o total em **Valor em caixa (contagem física)** e o sistema avisa na hora se bateu, sobrou ou faltou. Depois é só clicar em **Confirmar Fechamento**.\n\nO saldo esperado conta só dinheiro: valor inicial, mais vendas em dinheiro e suprimentos, menos sangrias. Pix e cartão não entram nessa conta.",
    seNaoAparece: "O fechamento depende da permissão **Fechar caixa**. No Modo Balcão de um operador comum, confirme com a conta principal se ela está liberada.",
    relacionados: ["diferenca_caixa", "historico_caixas", "sangria_suprimento"]
  },
  {
    id: "diferenca_caixa",
    pergunta: "O caixa deu diferença, o que eu confiro?",
    direto: [/(?:diferenca|sobr(?:a|ou|ando)|falt(?:a|ou|ando)|nao bat(?:e|eu)|divergencia|quebra).{0,30}\b(?:caixa|dinheiro|fechamento|gaveta)\b/, /\b(?:caixa|dinheiro|fechamento)\b.{0,30}(?:diferenca|sobr(?:ou|ando)|falt(?:ou|ando)|nao bat(?:e|eu)|divergencia)/],
    peso: 3,
    texto: "Calma, quase sempre dá para achar. Confira nesta ordem:\n1. Alguma venda em dinheiro foi lançada como Pix ou cartão, ou o contrário? Veja em **Atividades recentes** ou na tela **Vendas**.\n2. Saiu dinheiro da gaveta sem registrar em **Sangria / Suprimento**?\n3. O **Valor inicial** da abertura estava certo?\n4. Teve venda estornada em que o dinheiro não foi devolvido?\n\nSe a diferença for real, informe o valor que você contou mesmo. O sistema registra o fechamento com esse valor.",
    relacionados: ["sangria_suprimento", "estornar_venda", "historico_caixas"]
  },
  {
    id: "sangria_suprimento",
    pergunta: "Como registro uma sangria ou suprimento?",
    direto: [/sangria/, /suprimento/, /(?:tirar|retir\w+|sacar|colocar|por|botar).{0,18}(?:dinheiro|troco).{0,18}(?:caixa|gaveta)/, /reforco (?:de|do) caixa/],
    texto: "Com o caixa aberto, clique em **Sangria / Suprimento**. Sangria é dinheiro que sai da gaveta e suprimento é dinheiro que entra. Escolha o tipo, informe valor e motivo e clique em **Registrar movimentação**. O saldo esperado já se ajusta.\n\nLançou errado? No **Histórico deste caixa**, use **Cancelar** no registro e informe o motivo. Ele continua no histórico como cancelado. O cancelamento precisa de internet.",
    seNaoAparece: "O botão depende das permissões **Registrar sangria** e **Registrar suprimento**. Por padrão, só Admin e Gerente já nascem com elas.",
    relacionados: ["fechar_caixa", "diferenca_caixa"]
  },
  {
    id: "historico_caixas",
    pergunta: "Onde vejo os caixas já fechados?",
    direto: [/historico (?:de|dos) caixas?/, /caixas? (?:ja )?(?:fechados?|anterior(?:es)?|de ontem)/, /(?:ver|consultar|onde).{0,24}(?:fechamentos?|aberturas?) (?:anterior|passad|antig)/],
    peso: 2,
    texto: "Abra **Relatórios** e escolha o período. O bloco **Histórico de caixas** mostra abertura, fechamento, valor inicial e valor final de cada caixa já fechado.",
    seNaoAparece: permissao,
    relacionados: ["relatorios_periodo", "fechar_caixa"]
  },
  {
    id: "atividades_recentes",
    pergunta: "Onde vejo os últimos lançamentos do caixa?",
    direto: [/atividades? recentes?/, /ultimos lancamentos/, /historico deste caixa/],
    texto: "Em **Caixa / PDV**, clique em **Mostrar atividades recentes**. Ali ficam as vendas e os recebimentos deste caixa, e as vendas que podem ser estornadas mostram o botão **Estornar**.\n\nPara outros dias, use a tela **Vendas**.",
    relacionados: ["estornar_venda", "vendas_historico"]
  },

  {
    id: "reabrir_caixa",
    pergunta: "Fechei o caixa sem querer, dá para reabrir?",
    direto: [/reabr\w+/, /(?:fechei|fechou).{0,16}caixa.{0,20}(?:sem querer|errado|errada|engano|antes)/],
    peso: 5,
    texto: "Um caixa fechado não reabre. Abra um novo em **Abrir Caixa** e continue dali: se aparecer **Utilizar valor final do último fechamento**, marque para começar com o dinheiro que ficou na gaveta.\n\nAs vendas do caixa anterior continuam salvas em **Vendas** e **Relatórios**, mas não podem mais ser estornadas por lá.",
    relacionados: ["abrir_caixa", "historico_caixas"]
  },
  {
    id: "valor_inicial_errado",
    pergunta: "Abri o caixa com o valor errado, como corrijo?",
    direto: [/(?:abri|abriu|abertura).{0,20}(?:caixa)?.{0,20}(?:valor|troco).{0,12}errad/, /(?:valor inicial|troco inicial).{0,14}errad/, /(?:mudar|corrigir|alterar).{0,12}(?:valor|troco) inicial/],
    peso: 5,
    texto: "O **Valor inicial** não pode ser editado depois da abertura. Se ainda não vendeu nada, o mais limpo é fechar esse caixa e abrir outro com o valor certo.\n\nSe já tem venda, acerte a diferença em **Sangria / Suprimento**: suprimento se havia mais dinheiro na gaveta, sangria se havia menos. Escreva no motivo que é correção da abertura.",
    relacionados: ["sangria_suprimento", "fechar_caixa"]
  },
  {
    id: "forma_pagamento_errada",
    pergunta: "Lancei a venda na forma de pagamento errada, como corrijo?",
    direto: [/(?:mudar|trocar|troco|corrigir|corrijo|alterar|errei|errada?).{0,16}forma de pagamento/, /forma de pagamento.{0,14}errad/, /(?:lancei|registrei|coloquei|marquei).{0,16}(?:pix|dinheiro|cartao|debito|credito).{0,22}\b(?:era|foi)\b/],
    peso: 5,
    texto: "Depois de finalizada, a forma de pagamento não pode ser editada. Com o caixa ainda aberto, use **Estornar venda**, com o motivo, e lance de novo com a forma certa. Como o dinheiro já está com você, não precisa devolver nada ao cliente.\n\nSe o caixa já foi fechado, fale com o suporte.",
    relacionados: ["estornar_venda", "diferenca_caixa"]
  },
  {
    id: "dois_caixas",
    pergunta: "Posso ter dois caixas abertos ao mesmo tempo?",
    direto: [/(?:dois|2|varios|mais de um|outro) caixas?\b/, /caixa ja aberto/, /ja existe um caixa/],
    peso: 3,
    texto: "Não. É um caixa aberto por vez em cada empresa. Você pode usar mais de um aparelho, mas todos trabalham no mesmo caixa. Quando mudar a pessoa, use **Trocar operador**.",
    relacionados: ["trocar_operador", "fechar_caixa", "celular"]
  },

  // ===== Venda e balcão =====
  {
    id: "venda_rapida",
    pergunta: "Como faço uma venda?",
    direto: [/venda rapida/, /\b(?:fazer|faco|lancar|lanco|registrar|registro|finalizar|finalizo|iniciar|comecar)\b.{0,12}\bvendas?\b/, /\bcomo\b.{0,12}\b(?:vender|vendo)\b/, /(?:passar|bipar|ler).{0,16}(?:produto|codigo).{0,14}(?:caixa|venda)/],
    texto: "Com o caixa aberto, vá em **Venda rápida** e:\n1. Leia o código de barras ou digite o nome do produto na busca.\n2. Confira quantidade e total.\n3. Escolha a forma de pagamento: nenhuma vem marcada. Em dinheiro, preencha **Valor recebido** e o troco aparece sozinho.\n4. Clique em **Finalizar Venda**.\n\nNo Pix e no cartão, confirme o pagamento no banco ou na maquininha antes de finalizar.",
    seguimento: [
      { quando: /\bpix\b/, texto: "Escolha **PIX** como forma de pagamento. Confira no app do banco se o valor caiu e só então clique em **Finalizar Venda**. O sistema registra o Pix, mas não confirma o recebimento sozinho." },
      { quando: /cartao|debito|credito|maquininha/, texto: "Clique em **Cartão** e escolha **Débito** ou **Crédito**. Passe o valor na maquininha, espere aprovar e clique em **Finalizar Venda**." },
      { quando: /dinheiro|troco/, texto: "Escolha **Dinheiro** e digite quanto o cliente entregou em **Valor recebido**. O troco aparece na hora. Depois clique em **Finalizar Venda**." }
    ],
    relacionados: ["dividir_pagamento", "desconto", "leitor_codigo"]
  },
  {
    id: "leitor_codigo",
    pergunta: "Como uso o leitor de código de barras?",
    direto: [/leitor/, /pistola/, /\bbip(?:ar|o|e|ador)\b/, /codigo de barras.{0,24}(?:caixa|venda|vender)/],
    texto: "No Caixa, o cursor já fica no campo de busca. É só ler o código e o produto entra na venda, ou na comanda que estiver selecionada. Se preferir, digite o código e aperte Enter.\n\nSe o item não entrar, abra **Produtos** e confira se o código está no cadastro e se o item está ativo.",
    seguimento: [{ quando: /camera|celular/, id: "sem_camera" }],
    relacionados: ["novo_produto", "ean"]
  },
  {
    id: "modo_balcao",
    pergunta: "O que é o Modo Balcão?",
    direto: [/modo balcao/, /modo completo/, /tela cheia/],
    texto: "É uma tela mais limpa do Caixa, feita para atender rápido. Ative em **Caixa / PDV → Modo balcão** e volte pelo botão **Modo completo**.\n\nEle ainda traz **Vincular cliente**, **Em espera**, **Última venda** e **Atalhos**. O **Modo completo** mostra o menu do sistema e a cobrança avulsa.\n\nOperadores que não são Admin usam o Caixa somente no Modo Balcão.",
    relacionados: ["atalhos", "venda_espera", "dividir_pagamento"]
  },
  {
    id: "modo_completo_bloqueado",
    pergunta: "Por que não consigo sair do Modo Balcão?",
    direto: [/(?:sair|sai|tirar|desativar|trocar|voltar).{0,18}(?:modo )?balcao/, /balcao obrigatorio/, /(?:nao|sem).{0,22}modo completo/, /preso.{0,18}balcao/],
    peso: 3,
    texto: "Se você está com um operador que não é Admin, é assim mesmo: ele usa o Caixa somente no Modo Balcão. Para abrir o modo completo, clique na sua foto no topo, em **Trocar operador**, e entre com a conta principal ou com um operador Admin.\n\nSe você já é Admin ou conta principal, use o botão **Modo completo** no alto da tela.",
    relacionados: ["trocar_operador", "perfis_operador"]
  },
  {
    id: "atalhos",
    pergunta: "Quais são os atalhos do teclado?",
    direto: [/\batalhos?\b/, /teclas? (?:rapidas?|de atalho)/, /\bf(?:2|4|6|7|8|9|10)\b/],
    texto: "No Modo Balcão:\n**F2** busca ou lê produto\n**F4** finaliza a venda\n**F6** dinheiro\n**F7** débito ou crédito\n**F8** Pix\n**F9** desconto, se o seu perfil permitir\n**F10** muda a quantidade do último item\n\nNo modo completo funcionam **F2** e **F4**. A lista também fica no botão **Atalhos**.",
    relacionados: ["venda_rapida", "modo_balcao"]
  },
  {
    id: "dividir_pagamento",
    pergunta: "Como divido o pagamento em duas formas?",
    direto: [/pagamento misto/, /(?:dividir|divido|separar|rachar).{0,16}(?:pagamento|a conta|venda)/, /duas formas/, /(?:parte|metade|um pouco|resto|\d+(?: reais)?) (?:no|em|na) (?:pix|dinheiro|cartao|debito|credito).{0,34}(?:no|em|na) (?:pix|dinheiro|cartao|debito|credito)/],
    peso: 2,
    texto: "Dá sim, no Caixa normal e no Modo Balcão. Em **Venda rápida**, coloque os itens e, em **Forma de pagamento**, clique em **Dividir**. Escolha duas formas diferentes, informe o valor de cada uma e clique em **Aplicar divisão**. A soma precisa fechar com o total.\n\nNo jogo, cada jogador pode pagar de um jeito: escolha a forma na linha de cada um.\n\nConfira os dois recebimentos e finalize a venda. São no máximo duas formas por venda.",
    seNaoAparece: "O botão **Dividir** só aparece em **Venda rápida** e só libera com itens no carrinho. Se for comanda, faça um **Pagamento parcial** para cada forma.",
    relacionados: ["comanda_parcial", "venda_rapida"]
  },
  {
    id: "venda_espera",
    pergunta: "Como deixo uma venda em espera?",
    direto: [/em espera/, /(?:guardar|pausar|segurar|estacionar|retomar|suspender).{0,14}(?:a |uma |essa )?(?:venda|carrinho|compra do cliente)/],
    texto: "No Modo Balcão, clique em **Em espera** e depois em **Colocar venda atual em espera**. O carrinho fica livre para atender outra pessoa. Para voltar, abra **Em espera** e clique em **Retomar**, com o carrinho vazio.\n\nImportante: a espera vale só nesta aba do navegador, para este caixa e operador. Se fechar a aba, ela se perde. Para deixar uma conta aberta por mais tempo, use uma comanda.",
    relacionados: ["abrir_comanda", "modo_balcao"]
  },
  {
    id: "desconto",
    pergunta: "Como dou desconto?",
    direto: [/\bdescont\w*/],
    texto: "Na **Venda rápida**, digite o valor em **Desconto**, em reais, antes de finalizar. Na comanda, abra **Consumo e pagamentos** e use **Desconto total** antes de registrar o primeiro pagamento.\n\nO desconto é em valor, não em porcentagem. Cobranças de jogos vindas da Agenda não aceitam desconto no Caixa.",
    seNaoAparece: "O desconto depende da permissão **Aplicar desconto** no seu perfil. Na comanda, ele também trava depois do primeiro recebimento.",
    relacionados: ["venda_rapida", "comanda_quitar"]
  },
  {
    id: "quantidade_item",
    pergunta: "Como mudo a quantidade ou tiro um item?",
    direto: [/(?:mudar|muda|mudo|alterar|aumentar|diminuir|trocar).{0,12}quantidade/, /(?:tirar|tiro|remover|removo|excluir|apagar).{0,12}(?:um |o )?item/, /limpar (?:o )?carrinho/],
    texto: "No carrinho, use os botões de mais e menos ao lado do item ou remova o item da lista. No Modo Balcão, **F10** muda direto a quantidade do último item. Para zerar tudo, clique em **Limpar**.\n\nEm comanda, a mudança já fica salva e, ao remover, o sistema pede confirmação.",
    relacionados: ["atalhos", "comanda_editar"]
  },
  {
    id: "cobranca_avulsa",
    pergunta: "Como cobro algo que não está cadastrado?",
    direto: [/cobranca avulsa/, /(?:cobr\w+|vend\w+).{0,24}(?:nao (?:esta |ta )?cadastrad|sem cadastr|fora do cadastro)/, /valor avulso/],
    peso: 2,
    texto: "No **Modo completo** do Caixa, clique em **Cobrança avulsa**, ao lado de **Gerenciar**. Na janela, escolha o tipo (serviço, taxa, multa, aluguel ou outros), escreva a descrição, o preço e a quantidade e adicione.\n\nUse só para o que não existe no catálogo, porque cobrança avulsa não baixa estoque. Ela é liberada para a conta principal e operadores Admin.",
    relacionados: ["novo_produto", "servicos_taxas"]
  },
  {
    id: "vincular_cliente",
    pergunta: "Como coloco o cliente na venda?",
    direto: [/vincul\w+.{0,12}cliente/, /(?:associar|colocar|coloco|por|escolher|identificar).{0,14}cliente.{0,18}venda/],
    texto: "No Modo Balcão, em **Venda rápida**, clique em **Vincular cliente**, busque pelo nome e escolha. É opcional e precisa de internet. O cliente já tem que estar cadastrado em **Clientes**.",
    seNaoAparece: "O botão só aparece no Modo Balcão e para quem tem a tela **Clientes** liberada.",
    relacionados: ["novo_cliente", "comprovante"]
  },
  {
    id: "comprovante",
    pergunta: "Como imprimo o comprovante?",
    direto: [/comprovante/, /segunda via/, /\b2a? ?via\b/, /imprim\w+.{0,18}(?:venda|cupom|recibo)/, /\brecibo\b/, /ultima venda/],
    texto: "No Modo Balcão, clique em **Ver comprovante** logo depois da venda ou abra **Última venda** e use **Imprimir / 2ª via**. Ele abre em outra janela para imprimir na impressora configurada no computador.\n\nÉ um comprovante sem valor fiscal, e a segunda via cobre a última venda rápida deste caixa.",
    seNaoAparece: "Se a janela não abriu, libere os pop-ups do navegador para o CRV PDV. Se a venda foi feita sem internet, os itens podem aparecer só depois da sincronização.",
    relacionados: ["fiscal", "vendas_historico"]
  },
  {
    id: "estornar_venda",
    pergunta: "Como estorno ou cancelo uma venda?",
    direto: [/estorn\w+/, /(?:cancelar|cancelo|desfazer|excluir|apagar|anular).{0,14}(?:uma |a |essa )?venda/, /venda (?:errada|duplicada|lancada errad)/, /vendi errado/, /devol(?:ver|ucao).{0,20}(?:venda|dinheiro|cliente)/],
    peso: 2,
    texto: "Dá para estornar enquanto o caixa em que a venda foi feita ainda está aberto. Abra **Vendas**, clique na venda e use **Estornar venda**. No Caixa, use **Atividades recentes** ou, na venda rápida, **Última venda**.\n\nVale para venda rápida, comanda, jogo avulso, mensalidade e 5ª semana, em qualquer forma de pagamento. Informe o motivo e clique em **Confirmar estorno**. Se tiver produto, confirme antes que ele voltou. O valor sai dos totais, o estoque volta, a cobrança de jogo ou mensalidade fica em aberto de novo e o registro continua no histórico.\n\nO sistema não devolve o dinheiro. No Pix e no cartão, faça a devolução também no banco ou na maquininha.",
    seNaoAparece: "O botão some quando o caixa daquela venda já foi fechado, quando a venda já foi estornada, quando você está sem internet ou sem a permissão **Cancelar venda**. Fora disso, chame o suporte e a gente olha junto.",
    relacionados: ["estorno_parcial", "vendas_historico"]
  },
  {
    id: "vendas_historico",
    pergunta: "Onde vejo as vendas de outro dia?",
    direto: [/historico de vendas/, /vendas? (?:de |do )?(?:ontem|outros? dias?|dia|anterior\w*|passad\w+)/, /(?:onde|como).{0,14}(?:vejo|ver|consult\w+|acho|encontro).{0,14}\bvendas?\b/, /detalhe da venda/],
    texto: "Abra **Gestão → Vendas**. Ela começa no dia de hoje: use **← Dia anterior** e **Dia seguinte →** para mudar. Dá para buscar por item ou valor e filtrar por **Dinheiro**, **Cartão** ou **PIX**. Clique em uma venda para ver itens, pagamento e desconto.\n\nPara um período inteiro, use **Relatórios**.",
    seNaoAparece: permissao,
    relacionados: ["relatorios_periodo", "estornar_venda", "quem_vendeu"]
  },
  {
    id: "quem_vendeu",
    pergunta: "Consigo ver qual operador fez a venda?",
    direto: [/(?:qual|que|quem).{0,16}(?:operador|funcionario|vendedor|usuario|atendente)?.{0,10}\b(?:fez|vendeu|lancou|registrou|abriu|fechou|estornou|cancelou|apagou|excluiu|mexeu|mudou|alterou)\b/, /historico de acoes/, /auditoria/, /(?:o que|acoes).{0,16}(?:operador|funcionario) (?:fez|faz)/],
    peso: 3,
    texto: "Consegue sim. Abra **Vendas**, clique na venda e veja **Registrada por**. Em **Relatórios**, o **Histórico de caixas** mostra quem abriu e quem fechou.\n\nPara o resto, vá em **Configurações → Histórico de ações**: estornos, sangrias, comandas, cadastros e acessos, com filtro por pessoa, período e tipo de ação, e botão **Salvar em PDF**.\n\nIsso só fica certo se cada um entrar com o próprio nome em **Trocar operador**.",
    seNaoAparece: "O **Histórico de ações** é uma aba de **Configurações** que só abre para a conta principal ou para quem tem a permissão **Configurar empresa e operadores**.",
    relacionados: ["trocar_operador", "vendas_historico", "permissoes"]
  },
  {
    id: "iniciar_no_caixa",
    pergunta: "Como faço o sistema abrir direto no Caixa?",
    direto: [/iniciar no caixa/, /(?:abrir|entrar|cair|iniciar).{0,14}diret\w+.{0,14}caixa/],
    peso: 3,
    texto: "Em **Caixa / PDV**, marque **Iniciar no Caixa neste dispositivo**. No próximo login, este aparelho vai direto para o Caixa. A escolha vale só para o navegador em que você marcou.",
    relacionados: ["modo_balcao"]
  },

  // ===== Comandas =====
  {
    id: "abrir_comanda",
    pergunta: "Como abro uma comanda para um cliente?",
    direto: [/\b(?:abrir|abro|iniciar|usar|uso)\b.{0,14}comanda/, /como funciona.{0,12}comandas?/, /(?:lancar|lanco|colocar|coloco|adicionar|adiciono|por).{0,24}(?:na|em uma|numa) comanda/, /^comandas?$/],
    texto: "No **Caixa / PDV**, entre em **Comandas** e toque em **Buscar comanda**. Escolha uma comanda livre, escreva um nome ou referência (ou use **Abrir sem identificação**) e clique em **Abrir Comanda**.\n\nCom ela selecionada, leia ou busque os produtos. Cada item já fica salvo e a comanda continua aberta até você receber.\n\nSe ainda não existe nenhuma, crie primeiro em **Cadastros → Comandas**.",
    seNaoAparece: "Comandas aparecem só para os tipos de negócio que têm esse módulo, com o caixa aberto. O seu perfil também precisa da tela **Comandas**.",
    relacionados: ["cadastrar_comanda", "comanda_parcial", "comanda_quitar"]
  },
  {
    id: "cadastrar_comanda",
    pergunta: "Como cadastro comandas?",
    direto: [/nova comanda/, /(?:criar|crio|cadastrar|cadastro|gerar|gero).{0,18}comandas?/, /gerar lote/, /lote de comandas?/],
    texto: "Em **Cadastros → Comandas**, use **Nova Comanda** para criar uma, com um código como 001. Para criar várias de uma vez, use **Gerar Lote**: informe número inicial, número final e, se quiser, um prefixo como MESA-. São até 500 por vez.\n\nIsso cadastra os números. O consumo é lançado no **Caixa / PDV**, em **Comandas**. Faça esse cadastro com internet.",
    seNaoAparece: permissao,
    relacionados: ["abrir_comanda", "liberar_comanda"]
  },
  {
    id: "buscar_comanda",
    pergunta: "Como acho uma comanda aberta?",
    direto: [/(?:buscar|busco|achar|acho|localizar|encontrar|encontro|procurar).{0,18}comanda/, /comandas? abertas?/],
    texto: "No **Caixa / PDV → Comandas**, as abertas já aparecem na tela. Se tiver muitas, clique em **Buscar comanda** e procure por número ou nome. Dá para filtrar por **Abertas**, **Com consumo**, **Parcial recebida**, **Fechadas** ou **Livres**.",
    relacionados: ["comanda_quitar", "comanda_editar"]
  },
  {
    id: "comanda_parcial",
    pergunta: "Como recebo só uma parte da comanda?",
    direto: [/(?:pagamento|recebimento) parcial/, /(?:receber|recebo|pagar|pagou|paga|quer pagar).{0,18}(?:so )?(?:uma )?parte/, /parcial.{0,12}comanda|comanda.{0,30}parcial/, /(?:cada um|dividir|rachar).{0,24}(?:comanda|mesa)/],
    peso: 2,
    texto: "Abra a comanda em **Consumo e pagamentos** e escolha **Pagamento parcial**. Digite um valor menor que o saldo, a forma de pagamento e **Quem pagou**, e clique em **Registrar parcial**.\n\nA comanda continua aberta com o que falta. Para rachar entre amigos, registre uma parcial para cada um e, no último, use **Quitar saldo**.",
    seguimento: [
      { quando: /\bpix\b/, texto: "Na própria parcial, escolha **Pix** em **Forma de pagamento**. Confira se caiu no banco e clique em **Registrar parcial**." },
      { quando: /cartao|debito|credito/, texto: "Na própria parcial, escolha **Cartão de débito** ou **Cartão de crédito** em **Forma de pagamento**. Espere aprovar na maquininha e clique em **Registrar parcial**." },
      { quando: /resto|restante|tudo|falta/, texto: "Para receber o que falta, escolha **Quitar saldo**, confira **Falta pagar** e clique em **Receber e encerrar**." }
    ],
    relacionados: ["comanda_quitar", "estornar_venda"]
  },
  {
    id: "comanda_quitar",
    pergunta: "Como fecho e recebo uma comanda?",
    direto: [/quitar/, /(?:fechar|fecho|encerrar|encerro|receber|recebo|cobrar|cobro|pagar|finalizar).{0,18}comanda/, /receber e encerrar/],
    texto: "Com o caixa aberto, clique na comanda para abrir **Consumo e pagamentos**. Escolha **Quitar saldo**, confira **Falta pagar**, a forma de pagamento e **Quem pagou**, e clique em **Receber e encerrar**.\n\nSe já estiver tudo pago, aparece **Encerrar comanda**, sem nova cobrança. Comanda sem itens usa **Encerrar comanda vazia**.",
    seguimento: [
      { quando: /\bpix\b/, texto: "Em **Forma de pagamento**, escolha **Pix**. Confira se caiu no banco e clique em **Receber e encerrar**." },
      { quando: /cartao|debito|credito/, texto: "Em **Forma de pagamento**, escolha **Cartão de débito** ou **Cartão de crédito**. Espere aprovar na maquininha e clique em **Receber e encerrar**." },
      { quando: /parte|metade|parcial/, id: "comanda_parcial" }
    ],
    relacionados: ["comanda_parcial", "liberar_comanda"]
  },
  {
    id: "comanda_editar",
    pergunta: "Como corrijo um item da comanda?",
    direto: [/(?:editar|corrigir|corrijo|alterar|tirar|tiro|remover|removo|trocar).{0,22}(?:da|na|a) comanda/, /editar consumo/, /item errado.{0,16}comanda/],
    peso: 2,
    texto: "Abra a comanda em **Consumo e pagamentos** e clique em **Editar consumo**. Ela volta para o Caixa, onde você muda quantidades, remove itens ou coloca outros. Ao terminar, abra **Consumo e pagamentos** de novo para receber.",
    relacionados: ["comanda_quitar", "quantidade_item"]
  },
  {
    id: "liberar_comanda",
    pergunta: "Como libero uma comanda para usar de novo?",
    direto: [/liberar.{0,14}comanda/, /comanda (?:ja )?(?:encerrada|fechada|cancelada)/, /(?:reusar|reutilizar|usar (?:de novo|outra vez)).{0,18}comanda|comanda.{0,18}(?:de novo|outra vez|novamente)/, /(?:cancelar|cancelo|excluir|apagar).{0,14}comanda/],
    peso: 3,
    texto: "Em **Cadastros → Comandas**, ache a comanda e clique em **Liberar para novo uso**. Ela volta a ficar livre e o atendimento anterior permanece no histórico.\n\nSe a comanda ainda tem itens, o sistema não deixa liberar, cancelar nem excluir. Abra no Caixa e receba ou corrija os itens antes.",
    relacionados: ["abrir_comanda", "comanda_quitar"]
  },
  {
    id: "confirmacao_pendente",
    pergunta: "Apareceu confirmação pendente na comanda, e agora?",
    direto: [/confirmacao pendente/, /consultar confirmacao/, /(?:nao sei se|sera que).{0,20}(?:pagamento|recebimento).{0,16}(?:foi|entrou|registr)/],
    peso: 4,
    texto: "Não receba de novo ainda. Isso acontece quando a internet falha bem na hora do recebimento. Com a conexão de volta, abra a comanda e clique em **Consultar confirmação**. O sistema confere se aquele pagamento entrou e não duplica.\n\nPrecisa ser no mesmo navegador e com o mesmo operador que iniciou o recebimento.",
    relacionados: ["comanda_quitar", "offline"]
  },

  // ===== Agenda e jogos =====
  {
    id: "agenda_novo",
    pergunta: "Como marco um horário na quadra?",
    direto: [/novo horario/, /novo jogo/, /(?:repet\w+|copi\w+|mesm\w+).{0,24}jogador(?:es)?/, /(?:marcar|marco|cadastrar|cadastro|agendar|agendo|reservar|reservo|criar).{0,22}(?:reserva|horario|jogo|quadra|campo)/, /como funciona.{0,10}agenda/],
    texto: "Abra **Agenda** e clique em **Novo Horário**. Preencha responsável (ao digitar aparecem os clientes já cadastrados), data, **Quadra / Campo**, início e fim, e escolha o **Tipo de jogo**: Avulso, Mensalista, Evento ou Campeonato. Se já tiver os nomes, adicione os jogadores. Se esse responsável já jogou antes, use **Repetir jogadores do último jogo**: vêm os nomes e valores, sem copiar pagamentos. Clique em **Salvar jogo**.\n\nO sistema não deixa marcar dois jogos no mesmo campo e horário. O pagamento é recebido depois, no Caixa.",
    seNaoAparece: moduloArena,
    relacionados: ["agenda_livres", "agenda_mensalista", "receber_jogo"]
  },
  {
    id: "agenda_livres",
    pergunta: "Como vejo os horários livres?",
    direto: [/horarios? (?:livres?|vagos?|disponive\w+)/, /(?:tem|ver|vejo).{0,16}(?:quadra|campo|horario).{0,10}(?:livre|vag|disponiv)/, /gerenciar horarios/],
    texto: "Na **Agenda**, clique em **Gerenciar horários**. Escolha o dia e use o filtro **Livres**. Clicando em um horário livre, você já marca o jogo ali.\n\nDá para ver a mesma lista pelo botão **Agenda** da tela, filtrando por **Livres**.",
    seNaoAparece: moduloArena,
    relacionados: ["agenda_novo", "agenda_grade"]
  },
  {
    id: "agenda_mensalista",
    pergunta: "Como cadastro um mensalista?",
    direto: [/mensalistas?/, /(?:jogo|horario) (?:fixo|mensal)/, /plano mensal/],
    texto: "Na **Agenda**, clique em **Novo Horário** e escolha **Mensalista** em **Tipo de jogo**. Informe **Valor mensal** e **Dia previsto de pagamento** e salve. O sistema já marca todos os jogos desse dia e horário até o fim do mês.\n\nMensalista paga uma vez no mês. Quem vier só para completar entra como avulso e paga só naquele jogo. Precisa de internet para criar ou mudar um ciclo mensal.",
    seNaoAparece: moduloArena,
    relacionados: ["agenda_mensalidade", "agenda_renovar", "agenda_avulso"]
  },
  {
    id: "agenda_mensalidade",
    pergunta: "Como recebo a mensalidade?",
    direto: [/mensalidades?/, /(?:receber|recebo|cobrar|cobro).{0,18}mensal(?:ista)?/],
    peso: 2,
    texto: "No **Caixa / PDV**, entre em **Jogos**, abra o jogo do mensalista e receba a mensalidade no bloco do topo. Escolha a forma de pagamento e finalize. Ela é recebida uma vez só por mês e quita o ciclo, então os outros jogos do mês já aparecem como pagos.\n\nOs avulsos daquele jogo são cobrados separados.",
    seNaoAparece: moduloArena,
    relacionados: ["agenda_renovar", "agenda_quinta", "receber_jogo"]
  },
  {
    id: "agenda_renovar",
    pergunta: "Como renovo o mensalista para o próximo mês?",
    direto: [/renov\w+/, /proximo mes/],
    peso: 3,
    texto: "Na **Agenda**, no último jogo do ciclo e com a mensalidade paga, aparece no cartão o botão **Renovar próximo mês**. O sistema mostra horário, campo e jogos previstos. Confira e clique em **Criar próximo mês**.\n\nA renovação não é automática: alguém precisa confirmar.",
    seNaoAparece: "O botão só aparece no último jogo do ciclo e depois que a mensalidade está paga. Se ainda não chegou lá, é por isso que ele não está na tela.",
    relacionados: ["agenda_mensalidade", "agenda_mensalista"]
  },
  {
    id: "agenda_quinta",
    pergunta: "Como funciona a 5ª semana?",
    direto: [/(?:quinta|5a?|5ª) ?semana/],
    peso: 4,
    texto: "Quando o mês tem cinco jogos no mesmo dia da semana, o quinto pode ter uma cobrança extra. Ative em **Agenda → Configurar grade**, na opção **Cobrar 5ª semana**, e defina o valor por duração.\n\nEla aparece separada da mensalidade. Receba pelo cartão do jogo, em **Receber 5ª semana no Caixa**.",
    seNaoAparece: moduloArena,
    relacionados: ["agenda_grade", "agenda_mensalidade"]
  },
  {
    id: "agenda_avulso",
    pergunta: "Como adiciono um jogador avulso?",
    direto: [/(?:jogador|convidado|suplente)(?:es)?.{0,14}(?:avulso|extra|a mais)/, /(?:adicionar|adiciono|colocar|incluir|por).{0,16}(?:jogador|avulso|convidado)/, /avulsos? (?:no|neste|nesse) jogo/],
    peso: 3,
    texto: "O jeito mais rápido é pelo Caixa: em **Jogos**, abra o jogo e use **Adicionar avulso neste jogo**. Informe nome e valor e clique em **Adicionar**. Ele entra só nesse jogo e já fica pronto para cobrar.\n\nPela **Agenda**, abra o jogo, clique em **Adicionar** na lista de jogadores e salve.",
    seNaoAparece: "Depois que o jogo é fechado ou cancelado, não dá mais para incluir jogador pelo Caixa.",
    relacionados: ["receber_jogo", "jogo_comanda"]
  },
  {
    id: "receber_jogo",
    pergunta: "Como recebo o pagamento de um jogo?",
    direto: [/(?:receber|recebo|cobrar|cobro|pagar|pagamento|finalizar).{0,20}\bjogos?\b/, /(?:dividir|divido|ratear|rateio|rachar).{0,20}(?:jogo|jogadores|quadra)/, /jogador(?:es)?.{0,14}(?:pagou|pagar|pagaram)/],
    peso: 2,
    texto: "No **Caixa / PDV**, entre em **Jogos** e abra o jogo. Para rachar, digite **Valor total do jogo** e clique em **Dividir entre jogadores**. Marque só quem está pagando agora, escolha a forma de cada um e clique em **Confirmar pagamento**.\n\nQuem não pagou continua pendente e você recebe depois, no mesmo jogo. Se o jogador quiser pagar junto com o consumo, use **Comanda** na linha dele.",
    seNaoAparece: moduloArena,
    relacionados: ["jogo_comanda", "agenda_avulso", "agenda_mensalidade"]
  },
  {
    id: "jogo_comanda",
    pergunta: "Como coloco o jogo na comanda do jogador?",
    direto: [/jog(?:o|ador).{0,26}comanda/, /comanda.{0,22}jog(?:o|ador)/],
    peso: 4,
    texto: "No Caixa, em **Jogos**, abra o jogo, confira o valor do jogador e clique em **Comanda** na linha dele. Escolha a comanda e pronto: a parte do jogo fica junto com o consumo e é paga quando a comanda for recebida.\n\nMandou para a comanda errada? Remova esse item da comanda e o jogador volta a ficar pendente no jogo.",
    relacionados: ["receber_jogo", "comanda_quitar"]
  },
  {
    id: "agenda_cancelar",
    pergunta: "Como cancelo um jogo?",
    direto: [/(?:cancelar|cancelo|desmarcar|desmarco|excluir|apagar|apago|excluo).{0,18}(?:jogo|horario|reserva|agendamento)/],
    peso: 3,
    texto: "Na **Agenda**, clique em **Cancelar jogo** no cartão e escreva o motivo. Se for mensalista, você escolhe entre **Somente este jogo** e **Restante do mês**. O horário fica livre e o histórico é preservado. Precisa de internet.",
    seNaoAparece: "Jogo já fechado ou cancelado não mostra essa opção.",
    relacionados: ["agenda_remarcar", "agenda_novo"]
  },
  {
    id: "agenda_remarcar",
    pergunta: "Como mudo o horário de um jogo?",
    direto: [/(?:remarcar|remarco|mudar|mudo|trocar|troco|alterar|altero|adiar).{0,20}(?:jogo|horario|data|reserva|quadra)/],
    peso: 2,
    texto: "Na **Agenda**, abra o jogo, mude data, horário ou campo e clique em **Salvar jogo**. No mensalista, preencha também o motivo da alteração: a mudança vale só para aquele jogo e os outros do mês continuam no horário de sempre.",
    relacionados: ["agenda_cancelar", "agenda_livres"]
  },
  {
    id: "agenda_grade",
    pergunta: "Como configuro quadras, horários e preços?",
    direto: [/configurar (?:a )?grade/, /(?:cadastrar|criar|adicionar|novo|nova|configur\w+|remover).{0,18}(?:quadras?|campos?|espacos?)\b/, /(?:valor|preco)(?:es|s)? (?:padrao|da quadra|do campo|do horario|por hora)/, /horario de (?:funcionamento|abertura)/],
    peso: 2,
    texto: "Na **Agenda**, clique em **Configurar grade**. Ali você define abertura e fechamento, intervalo, duração dos jogos, os valores padrão de cada duração e os **Campos / Quadras** em **Novo espaço**. No fim, clique em **Salvar configuração**.\n\nRemover um campo não apaga os jogos antigos dele.",
    seNaoAparece: moduloArena,
    relacionados: ["agenda_quinta", "agenda_novo"]
  },

  // ===== Produtos e estoque =====
  {
    id: "novo_produto",
    pergunta: "Como cadastro um produto?",
    direto: [/novo produto/, /(?:cadastrar|cadastro|criar|crio|adicionar|incluir|registrar).{0,18}produtos?\b/],
    texto: "Abra **Cadastros → Produtos** e clique em **Novo produto**. A primeira pergunta é a situação dele:\n**Já tenho em estoque**: está na geladeira ou na prateleira, você só informa quantos tem.\n**Comprei agora**: primeira compra desse produto. Pede quantidade e custo e registra em Compras.\n**Repor cadastrado**: já está no sistema e chegou mais.\n\nDepois preencha nome e preço de venda. Se tiver código de barras, leia no campo e o sistema tenta trazer o nome. Nenhuma das opções mexe no dinheiro do caixa.",
    seNaoAparece: "Se o que não apareceu foi a pergunta da situação, o seu operador não tem a permissão **Movimentar estoque**, e aí o formulário abre direto. Se o botão **Novo produto** não funciona, falta liberar a tela **Produtos** no seu perfil.",
    relacionados: ["produto_ja_tenho", "repor_estoque", "ean"]
  },
  {
    id: "produto_ja_tenho",
    pergunta: "Já tenho o produto na geladeira, como cadastro sem lançar compra?",
    direto: [/(?:ja (?:tenho|tem|tinha|esta|estava|existe\w*|possuo)|tenho).{0,34}(?:geladeira|estoque|prateleira|loja|freezer|deposito)/, /(?:geladeira|prateleira|freezer).{0,40}(?:cadastr|estoque|sistema)/, /(?:saldo|estoque) (?:inicial|anterior)/, /sem (?:lancar|registrar|ser|gerar).{0,8}compra/, /ja tenho em estoque/],
    peso: 4,
    texto: "Esse é o caso de quem está começando a usar o sistema. Em **Produtos → Novo produto**, escolha **Já tenho em estoque**, preencha nome e preço de venda, informe em **Quantos tem** a quantidade de agora e clique em **Salvar produto**.\n\nO estoque já começa certo e nada entra em Compras.\n\nSe o sistema avisar que o produto já existe, use **Corrigir o saldo** e digite o total que você contou.",
    relacionados: ["novo_produto", "repor_estoque", "inventario"]
  },
  {
    id: "repor_estoque",
    pergunta: "Chegou mercadoria de um produto que já existe, como lanço?",
    direto: [/\brepor\b/, /reposicao/, /(?:chegou|chegaram|comprei|entrada).{0,28}(?:mercadoria|produto|mais|estoque|fornecedor)/, /(?:dar|lancar|registrar|fazer) (?:uma |a )?entrada/, /nova compra/, /(?:lancar|lanco|registrar|registro|cadastrar|fazer).{0,14}compra\b/, /registrar em produtos/],
    peso: 2,
    texto: "Em **Produtos**, ache o item e clique em **Repor / movimentar estoque**. Deixe em **Compra / reposição**, informe só a quantidade que chegou agora e o **Custo unitário**. O fornecedor é opcional. Clique em **Registrar compra**.\n\nO sistema soma ao saldo atual e guarda em **Gestão → Compras**. O dinheiro só sai do caixa se você marcar **Pagou com dinheiro do caixa?**.\n\nVeio de brinde ou não quer registrar compra? Escolha **Entrada manual (sem compra)**.",
    seNaoAparece: "Esse botão aparece só em produtos com **Controlar estoque** ligado e para quem tem a permissão **Movimentar estoque**. Precisa também de internet.",
    relacionados: ["compras_historico", "compra_paga_caixa", "novo_fornecedor"]
  },
  {
    id: "inventario",
    pergunta: "Contei o estoque e está diferente, como acerto?",
    direto: [/inventario/, /(?:acertar|acerto|corrigir|corrijo|ajustar|ajusto|zerar|arrumar).{0,18}(?:estoque|saldo|quantidade)/, /estoque (?:esta |ta )?(?:errado|diferente|furado)/, /contei.{0,20}estoque/],
    peso: 3,
    texto: "Em **Produtos**, clique em **Repor / movimentar estoque** no item, escolha **Ajustar inventário** e digite em **Novo estoque** a quantidade que você contou. Escreva o motivo e registre.\n\nEsse número substitui o saldo atual, então informe o total contado e não a diferença.",
    seNaoAparece: "Falta a permissão **Movimentar estoque** ou o item não está com **Controlar estoque** ligado.",
    relacionados: ["perda_vencimento", "estoque_historico", "edicao_massa"]
  },
  {
    id: "perda_vencimento",
    pergunta: "Como dou baixa em produto vencido ou quebrado?",
    direto: [/\bvenc(?:eu|ido|idos|imento de produto)\b/, /(?:quebr(?:ou|ado|ados)|estrag\w+|perd(?:a|i|eu|as))\b/, /(?:dar|dou|fazer) baixa/, /consumo (?:proprio|interno)/],
    peso: 2,
    texto: "Em **Produtos**, clique em **Repor / movimentar estoque** no item e escolha **Perda**, **Vencimento** ou **Saída manual**, conforme o caso. Informe quantidade e motivo e clique em **Registrar movimentação**. Fica tudo no histórico do produto.",
    seNaoAparece: "Falta a permissão **Movimentar estoque** ou o item não está com **Controlar estoque** ligado.",
    relacionados: ["inventario", "estoque_historico"]
  },
  {
    id: "estoque_baixo",
    pergunta: "Como vejo o que está acabando?",
    direto: [/estoque (?:baixo|minimo)/, /baixo estoque/, /sem estoque/, /(?:o que|quais|produtos?).{0,16}(?:acabando|faltando|em falta|acabou)/, /alerta.{0,12}estoque/],
    texto: "Em **Produtos**, use os filtros **Baixo estoque** e **Sem estoque**. O **Dashboard** também mostra **Atenção ao estoque**, e **Relatórios** traz os produtos com estoque baixo.\n\nO alerta segue o **Estoque mínimo** de cada produto, que você define no cadastro.",
    relacionados: ["repor_estoque", "inventario"]
  },
  {
    id: "estoque_historico",
    pergunta: "Onde vejo as movimentações de um produto?",
    direto: [/historico (?:de|do) (?:estoque|movimentac\w+|produto)/, /moviment(?:acoes|acao).{0,18}(?:produto|estoque|item)/, /quem mexeu.{0,14}estoque/],
    texto: "Em **Produtos**, clique em **Repor / movimentar estoque** no item. Ao lado aparece o **Histórico recente**, com saldo anterior, alteração, motivo e, nas compras, fornecedor e custo. Para ver mais, clique em **Ver tudo**.",
    seNaoAparece: "Falta a permissão **Movimentar estoque** ou o item não está com **Controlar estoque** ligado.",
    relacionados: ["inventario", "compras_historico"]
  },
  {
    id: "ean",
    pergunta: "O código de barras preenche o cadastro sozinho?",
    direto: [/\bean\b/, /\bgtin\b/, /\bgs1\b/, /open food/, /codigo de barras.{0,40}(?:cadastr|preench|sozinho|nome|ach|encontr)/, /(?:consultar|consulta).{0,14}codigo/],
    peso: 2,
    texto: "Ajuda bastante. No **Novo produto**, leia ou digite o código e o sistema consulta catálogos abertos para sugerir o nome. Você revisa, coloca o preço e salva.\n\nNem todo produto está nesses catálogos. Se não achar, é só preencher à mão. O preço nunca vem pronto. E se o código já existir no seu cadastro, aparece **Abrir produto existente**.",
    relacionados: ["novo_produto", "leitor_codigo"]
  },
  {
    id: "editar_preco",
    pergunta: "Como mudo o preço de um produto?",
    direto: [/(?:mudar|mudo|alterar|altero|trocar|atualizar|atualizo|editar|edito|reajust\w+|corrigir).{0,18}(?:preco|valor|produto|custo)/, /preco de (?:venda|custo)/, /margem/],
    texto: "Em **Produtos**, clique em **Editar** no item, mude o **Preço de venda (R$)** e salve. Se preencher o custo, o sistema mostra o lucro e a margem estimada. O custo não pode ser maior que o preço de venda.\n\nPara vários de uma vez, use **Edição em massa**.",
    seNaoAparece: permissao,
    relacionados: ["edicao_massa", "compras_historico"]
  },
  {
    id: "edicao_massa",
    pergunta: "Como altero vários produtos de uma vez?",
    direto: [/(?:edicao|editar|alterar|mudar|precos?).{0,14}em massa/, /(?:varios|todos os|muitos) (?:produtos|precos|itens).{0,24}(?:uma vez|juntos|mesmo tempo)?/],
    peso: 3,
    texto: "Em **Produtos**, clique em **Edição em massa**. Marque os itens, escolha o que mudar (preço de venda, preço de custo, estoque ou categoria), informe o motivo e clique em **Confirmar alterações**. Antes de salvar, o sistema mostra o que vai mudar.\n\nO valor digitado é o mesmo para todos os selecionados. Ele não aplica porcentagem de aumento.",
    seNaoAparece: "A **Edição em massa** precisa da permissão **Editar produtos em massa**, que por padrão só o perfil Admin recebe.",
    relacionados: ["editar_preco", "categorias"]
  },
  {
    id: "categorias",
    pergunta: "Como crio categorias e subcategorias?",
    direto: [/\b(?:sub)?categorias?\b/],
    texto: "Em **Produtos**, clique em **Gerenciar categorias**. Escolha o tipo de item, diga se é **Categoria** ou **Subcategoria**, digite o nome e clique em **Cadastrar**. Subcategoria precisa de uma categoria principal.\n\nVocê pode editar, desativar e reativar. Para excluir, transfira antes os itens que estão nela.",
    seNaoAparece: "O botão depende de o recurso estar ativo para a sua empresa e do seu acesso a **Produtos**. Se você é a conta principal e ele não aparece, fale com o suporte.",
    relacionados: ["edicao_massa", "novo_produto"]
  },
  {
    id: "servicos_taxas",
    pergunta: "Como cadastro um serviço ou taxa?",
    direto: [/(?:cadastrar|cadastro|criar|novo|nova|vender).{0,14}(?:servicos?|taxas?)\b/],
    peso: 2,
    texto: "Em **Produtos**, clique em **Novo produto** e troque o **Tipo** para Serviço, Taxa ou Outro item. Informe nome e preço e salve. Eles ficam nas abas **Serviços** e **Taxas e outros** e podem ser vendidos no Caixa como qualquer item, sem baixar estoque.",
    seNaoAparece: "Se a aba não aparece na tela, abra **Gerenciar categorias** e marque o que quer ver em **Abas visíveis neste navegador**.",
    relacionados: ["cobranca_avulsa", "produtos_rapidos"]
  },
  {
    id: "combos",
    pergunta: "Como faço um combo?",
    direto: [/\bcombos?\b/, /\bkits?\b.{0,16}(?:produto|venda|montar|criar)/, /promocao.{0,18}(?:leve|junto|combo)/],
    peso: 2,
    texto: "Em **Novo produto**, escolha a categoria Combos. Aparece **Itens do combo**: clique em **Adicionar item**, selecione produtos já cadastrados e a quantidade de cada um. Defina o preço do combo e salve.",
    seNaoAparece: "Os combos dependem do tipo de negócio. Se a categoria Combos não aparece no cadastro, fale com o suporte para a gente verificar a sua empresa.",
    relacionados: ["novo_produto", "categorias"]
  },
  {
    id: "produtos_rapidos",
    pergunta: "Como coloco um produto nos rápidos do Caixa?",
    direto: [/(?:produtos?|itens?) rapidos?/, /(?:ocultar|mostrar) rapidos/, /atalho.{0,14}produto/],
    peso: 3,
    texto: "Edite o item em **Produtos** e ligue **Mostrar nos produtos rápidos**. Ele passa a aparecer como botão no Caixa. No Modo Balcão, os botões ficam escondidos até você clicar em **Mostrar rápidos**.",
    relacionados: ["venda_rapida", "editar_preco"]
  },
  {
    id: "excluir_produto",
    pergunta: "Como excluo ou desativo um produto?",
    direto: [/(?:excluir|excluo|apagar|apago|remover|deletar|desativar|desativo|inativar).{0,14}(?:um |o )?produtos?\b/],
    peso: 2,
    texto: "O mais seguro é desativar: edite o item em **Produtos** e desligue **Item ativo**. Ele some do Caixa e o cadastro continua guardado para quando você precisar.\n\nSe foi cadastrado por engano, use **Excluir** no item. Essa remoção é permanente.",
    seNaoAparece: permissao,
    relacionados: ["editar_preco", "duplicar_produto"]
  },
  {
    id: "produto_sumiu_caixa",
    pergunta: "O produto não aparece no Caixa, por quê?",
    direto: [/(?:produto|item).{0,20}(?:nao aparec\w+|sumi\w+|nao (?:acho|encontro)).{0,20}(?:caixa|venda)?/, /nao (?:acho|encontro|aparece).{0,14}(?:o |um )?(?:produto|item)/, /(?:leitor|codigo de barras|codigo).{0,14}nao (?:le|funciona|passa|acha|encontra)/],
    peso: 5,
    texto: "Confira nesta ordem:\n1. Em **Produtos**, busque o item e veja se **Item ativo** está ligado. Item inativo não vai para o Caixa.\n2. Veja se o código no cadastro é igual ao da embalagem.\n3. Se você acabou de cadastrar, recarregue o **Caixa / PDV**.\n4. Com leitor, teste em um bloco de notas. Se o número não aparecer lá, o problema é no leitor ou no cabo.\n\nSe estiver tudo certo e ele continuar sem aparecer, chame o suporte.",
    relacionados: ["leitor_codigo", "editar_preco"]
  },
  {
    id: "baixa_estoque",
    pergunta: "O estoque baixa sozinho quando vendo?",
    direto: [/estoque.{0,14}(?:baix\w+|desc\w+|diminu\w+).{0,20}(?:sozinh\w+|automatic\w+|vend\w+)/, /baix\w+.{0,12}estoque.{0,20}(?:sozinh\w+|automatic\w+|vend\w+)/],
    peso: 6,
    texto: "Baixa sim. Ao finalizar a venda, o sistema tira a quantidade dos produtos com **Controlar estoque** ligado. Na comanda, o item fica reservado enquanto ela está aberta e a baixa acontece no fechamento. Se a venda for estornada, o estoque volta.",
    relacionados: ["estoque_baixo", "aviso_estoque"]
  },
  {
    id: "duplicar_produto",
    pergunta: "Dá para copiar um produto parecido?",
    direto: [/(?:duplicar|duplico|copiar|copio|clonar).{0,16}(?:produto|item|cadastro)/],
    peso: 2,
    texto: "Dá sim. Em **Produtos**, clique em **Duplicar** no item. Abre um cadastro novo já preenchido, é só ajustar nome, código e preço e salvar.",
    relacionados: ["novo_produto"]
  },

  // ===== Fornecedores e compras =====
  {
    id: "novo_fornecedor",
    pergunta: "Como cadastro um fornecedor?",
    direto: [/fornecedor(?:es)?\b/, /distribuidor(?:a|as|es)?\b/],
    texto: "Em **Cadastros → Fornecedores**, clique em **Novo fornecedor**. Só o nome é obrigatório. Dá para incluir categoria, CNPJ ou CPF, contato, WhatsApp, e-mail e observações.\n\nPara parar de usar um fornecedor sem perder o histórico, edite e desmarque **Fornecedor ativo**.",
    seNaoAparece: "**Fornecedores** e **Compras** seguem o acesso à tela **Produtos**. Se o seu perfil não tem essa tela liberada, eles não abrem.",
    relacionados: ["repor_estoque", "compras_historico", "contato_fornecedor"]
  },
  {
    id: "contato_fornecedor",
    pergunta: "Como chamo o fornecedor no WhatsApp?",
    direto: [/(?:whats\w*|email|e-mail|falar|contat\w+|chamar|chamo).{0,20}fornecedor/, /fornecedor.{0,20}(?:whats\w*|email|e-mail|contato|telefone)/],
    peso: 2,
    texto: "Em **Cadastros → Fornecedores**, o cartão do fornecedor tem os botões de WhatsApp e e-mail quando esses dados estão preenchidos. Eles abrem a conversa e você escreve o pedido por lá.",
    relacionados: ["novo_fornecedor", "cotacao_fornecedor"]
  },
  {
    id: "compras_historico",
    pergunta: "Onde vejo o que comprei e quanto custou?",
    direto: [/historico de compras/, /tela (?:de )?compras/, /(?:onde|como|ver|vejo|consult\w+|conferir).{0,22}(?:compras\b|comprei|total comprado)/, /(?:ultimo|quanto).{0,12}custo/, /^compras\??$/],
    peso: 3,
    texto: "Abra **Gestão → Compras**. Veja por dia, **Este mês**, **Últimos 90 dias** ou um **Período** seu, e filtre por fornecedor, produto ou categoria. A tela mostra total, evolução, compras por fornecedor e, para cada produto, último custo, custo médio, variação e menor custo.\n\nPara um produto só, use **Histórico de compras** no próprio item. Entradas sem custo ficam fora dos totais.",
    seNaoAparece: "**Compras** segue o acesso à tela **Produtos**. Peça para a conta principal conferir em **Configurações → Operadores**.",
    relacionados: ["repor_estoque", "relatorio_compras"]
  },
  {
    id: "compra_paga_caixa",
    pergunta: "A compra desconta do caixa?",
    direto: [/compra.{0,30}(?:descont\w+|sai|saiu|tira|abate).{0,14}caixa/, /(?:paguei|pagar|pagamento).{0,18}(?:a )?(?:fornecedor|compra).{0,22}(?:dinheiro|caixa|gaveta)/],
    peso: 5,
    texto: "Só se você quiser. Normalmente a compra atualiza apenas o estoque e o histórico de custos. Se você pagou com dinheiro da gaveta, marque **Pagou com dinheiro do caixa?** antes de clicar em **Registrar compra**: a sangria é lançada junto, com o fornecedor no motivo, e o fechamento bate.\n\nA opção começa sempre desmarcada. Se depois você cancelar a sangria no Caixa, a compra e o estoque continuam registrados.",
    seNaoAparece: "**Pagou com dinheiro do caixa?** precisa de caixa aberto e da permissão **Registrar sangria**. Ela também só vale para compra, não para entrada manual.",
    relacionados: ["sangria_suprimento", "contas_pagar"]
  },

  // ===== Clientes e campanhas =====
  {
    id: "novo_cliente",
    pergunta: "Como cadastro um cliente?",
    direto: [/novo cliente/, /(?:cadastrar|cadastro|criar|adicionar|incluir).{0,14}clientes?/],
    texto: "Em **Cadastros → Clientes**, clique em **Novo Cliente**. Só o nome é obrigatório. Coloque o telefone com DDD e uma observação, se quiser.\n\nMarque **Cliente autorizou receber promoções e convites por WhatsApp** apenas se a pessoa realmente autorizou. Sem isso, ela não entra nas campanhas.",
    seNaoAparece: permissao,
    relacionados: ["campanha", "vincular_cliente"]
  },
  {
    id: "editar_cliente",
    pergunta: "Como edito ou removo um cliente?",
    direto: [/(?:editar|edito|alterar|mudar|corrigir|remover|removo|excluir|apagar|apago|excluo).{0,18}clientes?/, /(?:buscar|achar|procurar|encontrar).{0,12}cliente/],
    texto: "Em **Clientes**, busque por nome ou telefone. No cartão da pessoa há botões para chamar no WhatsApp, **Editar** e **Remover**. Se trocar o número, confirme de novo a autorização para receber mensagens.",
    seNaoAparece: permissao,
    relacionados: ["novo_cliente", "campanha"]
  },
  {
    id: "campanha",
    pergunta: "Como mando uma promoção pelo WhatsApp?",
    direto: [/campanhas?/, /(?:mandar|mando|enviar|envio|disparar|disparo).{0,26}(?:promoc\w+|whats\w*|zap|mensage\w+|convite)/, /envio em massa/, /mensagem.{0,14}(?:clientes|todos)/],
    texto: "Em **Clientes**, clique em **Campanhas WhatsApp**. Escolha o tipo, escreva a oferta e as condições, selecione os contatos autorizados e clique em **Revisar campanha**.\n\nDepois escolha a forma de envio. **Envio manual, conversa por conversa** abre cada WhatsApp para você enviar. **Envio em massa** manda para todos, mas só funciona se a integração do WhatsApp estiver configurada para a sua empresa.",
    seNaoAparece: "O botão **Campanhas WhatsApp** aparece só na conta principal. Se o que está apagado é o **Envio em massa**, leia o aviso logo abaixo de **Forma de envio**: ele diz o motivo, e o suporte ajuda a configurar.",
    relacionados: ["campanha_resultado", "novo_cliente"]
  },
  {
    id: "campanha_resultado",
    pergunta: "Como sei se a campanha foi enviada?",
    direto: [/ultimo disparo/, /campanha.{0,26}(?:foi enviada|chegou|resultado|parou|interromp\w+|entreg\w+)/, /resultado.{0,14}campanha/],
    peso: 3,
    texto: "Em **Clientes → Campanhas WhatsApp**, clique em **Consultar último disparo**. Ele mostra o resultado de cada contato. Se o envio parou no meio, dá para retomar os pendentes por ali.\n\nUm detalhe: aceita pelo provedor quer dizer que o WhatsApp recebeu o pedido, mas ainda não garante que a pessoa recebeu. Confira antes de mandar de novo.",
    relacionados: ["campanha"]
  },

  // ===== Dashboard e relatórios =====
  {
    id: "dashboard",
    pergunta: "O que mostra o Dashboard?",
    direto: [/dashboard/, /indicador(?:es)?/, /tela inicial/, /painel/],
    texto: "É o resumo do negócio. Em **Período** você escolhe hoje, semanal, mensal ou datas suas, e vê **Recebimentos**, **Total de Vendas**, **Ticket Médio**, **Lucro Bruto**, **Pagamentos no período** e **Últimas vendas**. **Compras no período** é só informativo: não desconta dos recebimentos nem do lucro. Também avisa quando tem estoque baixo.",
    seNaoAparece: permissao,
    relacionados: ["lucro_bruto", "relatorios_periodo"]
  },
  {
    id: "lucro_bruto",
    pergunta: "Como o lucro bruto é calculado?",
    direto: [/lucro/, /ticket medio/],
    peso: 2,
    texto: "Lucro bruto é o valor vendido menos o custo dos itens. Ele depende do **Preço de custo (R$)** no cadastro: produto sem custo faz o lucro parecer maior do que é. Despesas como aluguel, luz e salário não entram na conta.\n\nTicket médio é o total vendido dividido pelo número de vendas.",
    relacionados: ["editar_preco", "relatorios_periodo"]
  },
  {
    id: "numeros_diferentes",
    pergunta: "Por que os números das telas não batem?",
    direto: [/(?:numeros?|valores?|totais|total|dashboard|relatorio|vendas).{0,34}(?:nao bat\w+|diferentes?|errad\w+|divergen\w+)/],
    peso: 2,
    texto: "Primeiro confira se as duas telas estão no mesmo período. Em **Relatórios**, **Mensal** são os últimos 30 dias, não o mês do calendário.\n\nOutro ponto: recebimentos contam no dia em que o dinheiro entrou, inclusive parciais de comanda. Já itens, lucro e ticket contam no dia em que a venda foi fechada. Uma comanda paga em dois dias aparece diferente em cada número.\n\nSe estiver no mesmo período e mesmo assim não fechar, chame o suporte com os dois valores.",
    relacionados: ["relatorios_periodo", "diferenca_caixa"]
  },
  {
    id: "relatorios_periodo",
    pergunta: "Como tiro um relatório?",
    direto: [/relatorios?/, /export\w+/, /\b(?:pdf|excel|planilha)\b/, /vendas? (?:do|de um|por) (?:mes|periodo|semana|ano)/],
    texto: "Abra **Gestão → Relatórios** e escolha o período, ou preencha as duas datas e clique em **Filtrar**. A tela já mostra recebimentos, lucro, formas de pagamento, itens mais vendidos e mais lucrativos.\n\nPara baixar, clique em **Exportar PDF** ou **Exportar Excel**, escolha o tipo e clique em **Gerar relatório**. Tem **Completo**, **Financeiro**, **Vendas e produtos**, **Compras e fornecedores** e, para arenas, **Controle de jogos**.",
    seNaoAparece: "**Relatórios** depende da tela liberada no seu perfil. Se o PDF não abriu, libere os pop-ups do navegador.",
    relacionados: ["mais_vendidos", "relatorio_compras", "historico_caixas"]
  },
  {
    id: "mais_vendidos",
    pergunta: "Como vejo os produtos mais vendidos?",
    direto: [/mais (?:vend\w+|lucr\w+|sai|saem)/, /lucro (?:de|por) (?:cada )?produto/, /(?:ranking|top).{0,14}(?:produtos?|itens|vendas)/, /vendas por hora/, /horario de pico/],
    peso: 3,
    texto: "Em **Relatórios**, escolha o período e veja **Itens mais vendidos** e **Itens mais lucrativos**. O gráfico **Vendas por hora** mostra os horários de maior movimento.",
    relacionados: ["relatorios_periodo", "lucro_bruto"]
  },
  {
    id: "relatorio_compras",
    pergunta: "Tem relatório de compras por fornecedor?",
    direto: [/(?:relatorio|export\w+|pdf|excel).{0,30}(?:compras?|fornecedor)/, /(?:compras?|fornecedor).{0,30}(?:relatorio|export\w+|pdf|excel)/],
    peso: 4,
    texto: "Tem sim. Em **Relatórios**, escolha o período, clique em **Exportar PDF** ou **Exportar Excel** e marque **Compras e fornecedores**. Dá para gerar de um fornecedor só ou de todos.",
    seNaoAparece: "Esse tipo exige acesso às telas **Produtos** e **Relatórios**, e precisa de internet.",
    relacionados: ["compras_historico"]
  },
  {
    id: "relatorio_estoque",
    pergunta: "Tem relatório de estoque?",
    direto: [/(?:relatorio|export\w+|pdf|excel|lista|planilha|imprimir).{0,28}estoque/, /estoque.{0,24}(?:relatorio|export\w+|pdf|excel|planilha)/],
    peso: 4,
    texto: "Um relatório com o saldo de todos os produtos ainda não existe. O que você tem hoje: o relatório **Completo** traz os itens com estoque baixo, e em **Produtos** dá para filtrar **Baixo estoque** e **Sem estoque** e ordenar por quantidade.",
    relacionados: ["estoque_baixo", "relatorios_periodo"]
  },

  // ===== Operadores, configurações e conta =====
  {
    id: "novo_operador",
    pergunta: "Como cadastro um funcionário?",
    direto: [/novo operador/, /(?:cadastrar|cadastro|criar|crio|adicionar|incluir).{0,16}(?:operador|funcionario|usuario|vendedor|atendente|admin|gerente)/],
    texto: "Em **Configurações → Operadores**, clique em **Novo operador**. Informe nome, usuário, senha interna e perfil, e salve. A pessoa não precisa de e-mail: ela entra por **Trocar operador**, no menu da foto no topo.\n\nDepois confira o que ela pode fazer no botão **Permissões**.",
    seNaoAparece: "Só a conta principal e quem tem a tela **Configurações** com a permissão **Configurar empresa e operadores** conseguem cadastrar.",
    relacionados: ["perfis_operador", "permissoes", "trocar_operador"]
  },
  {
    id: "trocar_operador",
    pergunta: "Como troco de operador?",
    direto: [/(?:trocar|troco|mudar|mudo|entrar|entro|logar).{0,18}(?:de |com |como |o )?(?:outro )?(?:operador|usuario|funcionario)/, /trocar (?:de )?turno/, /voltar.{0,14}conta principal/],
    peso: 2,
    texto: "Clique na foto no canto do topo e em **Trocar operador**. Escolha o nome e digite a senha interna. Para voltar à conta principal, faça o mesmo caminho e use a senha da conta principal.\n\nTroque sempre que mudar a pessoa no caixa, para cada registro ficar no nome certo.",
    relacionados: ["novo_operador", "senha_operador"]
  },
  {
    id: "senha_operador",
    pergunta: "O operador esqueceu a senha, o que faço?",
    direto: [/senha.{0,18}(?:operador|funcionario|interna|admin|gerente)/, /(?:operador|funcionario).{0,24}senha/, /operador,? senha ou status/],
    peso: 4,
    texto: "Com a conta principal, abra **Configurações → Operadores**, clique em **Editar** no operador, digite a nova senha e salve. As permissões dele continuam como estavam.\n\nSe aparecer \"Operador, senha ou status inválido\", a senha está errada ou o operador foi inativado.",
    relacionados: ["permissoes", "trocar_operador"]
  },
  {
    id: "perfis_operador",
    pergunta: "Qual a diferença entre os perfis?",
    direto: [/perfi(?:l|s)\b/, /(?:diferenca|qual).{0,16}(?:admin|gerente|operador)/],
    texto: "Cada perfil já vem com telas liberadas:\n**Admin**: acesso completo.\n**Gerente**: todas as telas, menos Configurações, e já pode mexer no estoque e fazer sangria.\n**Operador**: Dashboard, Caixa, Comandas e Vendas.\n**Caixa**: o mesmo do Operador, mais a Agenda.\n**Agenda**: Dashboard, Agenda e Clientes.\n**Relatórios**: Dashboard, Vendas e Relatórios.\n\nDepois você ajusta cada pessoa nas permissões. Vale conferir desconto e cancelamento de venda no perfil Caixa. Quem não é Admin usa o Caixa no Modo Balcão.",
    relacionados: ["permissoes", "novo_operador"]
  },
  {
    id: "permissoes",
    pergunta: "Como mudo as permissões de um operador?",
    direto: [/permiss\w+/, /(?:liberar|libero|bloquear|bloqueio|restringir|dar|tirar|tiro).{0,14}(?:acesso|tela)/, /(?:operador|funcionario).{0,14}\b(?:ve|vai ver|enxerga|pode)\b/, /sem permissao/, /acesso (?:restrito|nao permitido|negado)/],
    peso: 2,
    texto: "Em **Configurações → Operadores**, clique em **Permissões** no operador. Em **Telas liberadas** você escolhe o que ele abre e, em **Ações operacionais**, o que ele pode fazer: desconto, cancelar venda, abrir e fechar caixa, sangria, suprimento, estoque e edição em massa. Salve no fim.\n\nSe você trocar o perfil de alguém, as permissões voltam ao padrão do novo perfil. E o Admin tem sempre acesso completo: para limitar a pessoa, escolha outro perfil.",
    seNaoAparece: "Só a conta principal ou um operador com a permissão **Configurar empresa e operadores** consegue alterar.",
    relacionados: ["perfis_operador", "novo_operador"]
  },
  {
    id: "inativar_operador",
    pergunta: "Um funcionário saiu, como tiro o acesso?",
    direto: [/(?:inativar|desativar|excluir|remover|tirar|apagar|bloquear).{0,18}(?:operador|funcionario|acesso)(?!.{0,20}(?:a|ao|aos|as|da|do) (?:tela|relatorio|dashboard|caixa|agenda|produto|venda|cliente))/, /funcionario (?:saiu|foi embora|demitid)/],
    peso: 3,
    texto: "Em **Configurações → Operadores**, clique em **Inativar** no operador. Se for o que está em uso, troque de operador antes. Ele perde o acesso na hora e você pode reativar depois.\n\nExcluir só vale para quem nunca entrou no sistema. Quem já usou fica inativo, para o histórico continuar mostrando quem fez cada venda.",
    relacionados: ["novo_operador", "senha_conta"]
  },
  {
    id: "senha_conta",
    pergunta: "Como troco a senha da minha conta?",
    direto: [/(?:trocar|troco|mudar|mudo|alterar|redefinir|esqueci|recuperar|perdi).{0,16}senha/, /nao (?:lembro|sei).{0,10}senha/],
    peso: 2,
    texto: "Clique na foto no topo e em **Alterar Senha**. Você recebe um link por e-mail para criar uma nova. Se está fora do sistema, use **Esqueceu sua senha?** na tela de login. Não chegou? Olhe também o spam.\n\nNunca me envie sua senha por aqui, nem para o suporte.",
    seNaoAparece: "**Alterar Senha** aparece só na conta principal. Senha de operador é trocada em **Configurações → Operadores**.",
    relacionados: ["senha_operador"]
  },
  {
    id: "liberacao_conta",
    pergunta: "Minha conta está aguardando liberação, e agora?",
    direto: [/aguardando (?:a )?liberacao/, /(?:conta|acesso|login|sistema) (?:esta |foi |ficou )?(?:pausad[oa]|suspens[oa])/, /(?:liberar|libera|liberam|liberacao).{0,14}(?:minha conta|meu acesso|conta nova|da conta)/, /(?:criar|crio) (?:uma |minha )?conta/],
    peso: 3,
    texto: "O acesso é um login só, com o e-mail e a senha da conta principal. Conta nova se cria na tela de login, em **Criar minha conta**, com confirmação por e-mail.\n\nDepois disso, a CRV libera cada conta pessoalmente. Enquanto espera, a tela mostra o botão do WhatsApp e o **Já fui liberado, verificar**. Se aparecer **Acesso pausado**, os dados continuam guardados: fale com a CRV para reativar. Eu não consigo liberar por aqui.",
    relacionados: ["senha_conta"]
  },
  {
    id: "dados_empresa",
    pergunta: "Como altero os dados da empresa?",
    direto: [/dados da (?:empresa|loja|arena)/, /(?:nome|cnpj|endereco|telefone) (?:da|do) (?:empresa|loja|negocio|arena)/, /razao social|nome fantasia/, /tipo de negocio|segmento/],
    texto: "Em **Configurações**, clique em **Editar dados**, altere o que precisar e use **Salvar alterações**. Ali também ficam a categoria e o **Tipo de negócio**.\n\nCuidado com o tipo de negócio: ele define quais módulos aparecem, como Comandas e Agenda. Na dúvida, fale com o suporte antes de trocar.",
    seNaoAparece: "Falta a permissão **Configurar empresa e operadores** ou a tela **Configurações** no seu perfil.",
    relacionados: ["logo", "novo_operador"]
  },
  {
    id: "logo",
    pergunta: "Como coloco minha logo?",
    direto: [/\blogo(?:tipo|marca)?\b/, /aparencia/],
    texto: "Em **Configurações → Aparência**, clique em **Editar dados** e em **Escolher logo**, selecione uma imagem de até 3 MB e use **Salvar alterações**. PNG com fundo transparente fica melhor.",
    seNaoAparece: "Falta a permissão **Configurar empresa e operadores** ou a tela **Configurações** no seu perfil.",
    relacionados: ["fundo_sistema", "tema", "dados_empresa"]
  },
  {
    id: "fundo_sistema",
    pergunta: "Como troco o fundo do sistema?",
    direto: [/(?:plano|imagem) de fundo|papel de parede|fundo (?:do sistema|da tela|do pdv)/, /(?:trocar|troco|mudar|mudo|escolher|escolho).{0,12}fundo(?! de (?:caixa|troco))/, /\b(?:sapphire|imperial|copper)\b/],
    peso: 2,
    texto: "Em **Configurações → Aparência**, clique em **Editar dados**, escolha o **Estilo visual** e use **Salvar alterações**. As opções são **Clássico CRV**, **Gestão**, **Sapphire**, **Imperial** e **Copper**, cada uma com uma imagem para o tema claro e outra para o escuro.\n\nO fundo vale para toda a empresa.",
    seNaoAparece: "Falta a permissão **Configurar empresa e operadores** ou a tela **Configurações** no seu perfil.",
    relacionados: ["tema", "logo"]
  },
  {
    id: "novidades_versao",
    pergunta: "O que mudou na última atualização?",
    direto: [/(?:o que|qual|quais).{0,16}(?:mudou|novo|nova|novidades?).{0,24}(?:atualizacao|versao|sistema)/, /novidades/, /(?:qual|que).{0,8}versao/, /versao (?:do sistema|instalada|atual)/],
    peso: 5,
    texto: "Abra **Configurações → Sobre o sistema**. Ali aparecem a versão que você está usando e as **Novidades desta versão**, além do botão **Falar com o suporte**.",
    relacionados: ["suporte"]
  },
  {
    id: "tema",
    pergunta: "Como mudo entre tema claro e escuro?",
    direto: [/\btema\b/, /modo (?:escuro|claro|noturno)/, /tela (?:escura|clara)/, /\bcor(?:es)? do sistema/],
    peso: 2,
    texto: "Clique no botão de tema no topo da tela, perto da sua foto. A troca é na hora.",
    relacionados: ["logo", "foto_perfil"]
  },
  {
    id: "foto_perfil",
    pergunta: "Como mudo minha foto?",
    direto: [/foto (?:do|de|da minha|no) ?(?:perfil|usuario|conta)?/, /minha foto/],
    peso: 2,
    texto: "Em **Configurações**, no bloco **Foto do perfil**, clique em **Escolher foto**. Ela fica salva só neste navegador, então em outro aparelho você escolhe de novo.",
    relacionados: ["logo"]
  },

  // ===== Avisos que aparecem na tela =====
  {
    id: "aviso_estoque",
    pergunta: "Apareceu \"Estoque insuficiente\", o que faço?",
    direto: [/estoque (?:insuficiente|reservado)/, /(?:nao (?:deixa|consigo)|nao da para) vender.{0,30}(?:estoque|zerado)/, /vender sem estoque/, /estoque (?:zerado|negativo)/],
    peso: 5,
    texto: "O sistema não vende mais do que o saldo cadastrado. Se o produto está na sua mão, o saldo é que ficou para trás: em **Produtos**, clique em **Repor / movimentar estoque** no item. Use **Compra / reposição** se chegou mercadoria ou **Ajustar inventário** para informar o total que você contou.\n\nDepois volte ao Caixa e finalize. Se o aviso falar em estoque reservado em comandas, o item já foi lançado em comanda aberta. Se for produto que você não quer controlar, edite o item e desligue **Controlar estoque**.",
    relacionados: ["inventario", "repor_estoque"]
  },
  {
    id: "aviso_comanda_mudou",
    pergunta: "Apareceu que a comanda mudou em outro atendimento, e agora?",
    direto: [/comanda (?:mudou|foi alterada)/, /atendimento (?:alterado|encerrado)/, /comanda nao esta (?:mais )?aberta/, /valor divergente do saldo/],
    peso: 6,
    texto: "Alguém mexeu nessa comanda em outro aparelho enquanto você estava com ela aberta. O sistema para de propósito, para não cobrar um valor antigo. Feche os detalhes, abra a comanda de novo e confira itens e **Falta pagar** antes de receber.",
    relacionados: ["comanda_quitar", "confirmacao_pendente"]
  },

  // ===== Internet, aparelho e dúvidas gerais =====
  {
    id: "offline",
    pergunta: "O sistema funciona sem internet?",
    direto: [/\boffline\b/, /(?:sem|caiu|cair|acab\w+|queda|falta|falha).{0,10}(?:a |de )?(?:internet|conexao|rede|wifi|wi-fi)/, /(?:internet|conexao|rede|wifi).{0,10}(?:cai\w*|falh\w+|acab\w+|instavel)/, /sincroniz\w+/, /pendente\(?s?\)?.{0,10}sinc/],
    peso: 3,
    texto: "O **Caixa / PDV** funciona, em aparelho que já entrou no sistema com internet. Você pode abrir e fechar o caixa, vender, dividir pagamento, usar comandas, receber jogos já marcados e mensalidades, e lançar sangria e suprimento. Tudo fica salvo neste aparelho e sobe sozinho quando a conexão voltar.\n\nPrecisam de internet: entrar no sistema pela primeira vez no aparelho, trocar de conta, criar ou editar jogos, estornar, cancelar e as outras telas, como **Agenda**, **Produtos** e **Relatórios**. Pix e cartão dependem também do banco e da maquininha.\n\nEnquanto houver pendência, não limpe os dados do navegador: essas vendas ainda estão só neste aparelho. Outro aparelho só enxerga depois da sincronização.",
    relacionados: ["falha_sync", "venda_rapida"]
  },
  {
    id: "falha_sync",
    pergunta: "Apareceu falha de sincronização, o que faço?",
    direto: [/falha (?:de|na) (?:sync|sincroniza\w+)/, /(?:nao|parou de) sincroniz\w+/, /pendencias? antigas?/],
    peso: 5,
    texto: "Nada foi descartado: os registros continuam guardados neste aparelho. Confira a internet, deixe o sistema aberto e espere uma nova tentativa. Não limpe o navegador e não refaça as vendas.\n\nSe aparecer uma venda com **CONFERIR** na descrição, o dinheiro foi registrado, mas algo mudou enquanto o aparelho estava sem internet. Compare com a comanda ou o jogo.\n\nSe o aviso continuar, chame o suporte e diga quantas pendências aparecem no topo da tela.",
    suporte: true,
    relacionados: ["offline"]
  },
  {
    id: "celular",
    pergunta: "Posso usar no celular?",
    direto: [/\b(?:celular|tablet|smartphone|iphone|android|ipad)\b/, /mais de um (?:aparelho|computador|dispositivo)/, /(?:outro|varios|dois) (?:computador|aparelho|dispositivo|caixa)\w*/],
    texto: "Pode. O CRV PDV funciona pelo navegador no computador, no tablet e no celular, com o mesmo login. Se quiser um ícone na tela, use **Instalar aplicativo**. No celular, o menu abre pelo botão no canto do topo.\n\nVendas em espera, tema e foto ficam guardados em cada navegador e não passam de um aparelho para o outro.",
    relacionados: ["instalar", "offline"]
  },
  {
    id: "instalar",
    pergunta: "Como instalo o aplicativo?",
    direto: [/instal\w+/, /baixar (?:o )?(?:app|aplicativo|programa|sistema)/, /\b(?:app|aplicativo)\b/, /play ?store|app ?store/],
    peso: 2,
    texto: "Não é obrigatório: dá para usar direto no navegador, com o seu login. Mas se você quiser o CRV PDV com ícone próprio, no celular ou no computador, clique em **Instalar aplicativo**, no fim do menu ou na tela de login, e siga os passos. Ele abre em janela própria e continua sendo o mesmo sistema.\n\nNo iPhone, abra o menu de compartilhar do Safari e escolha **Adicionar à Tela de Início**. Não existe versão na Play Store nem na App Store.",
    seNaoAparece: "O botão **Instalar aplicativo** some quando o aplicativo já está instalado neste aparelho. Procure o ícone do CRV PDV na tela inicial ou na área de trabalho.",
    relacionados: ["celular"]
  },
  {
    id: "tela_travada",
    pergunta: "A tela travou ou não carrega, o que faço?",
    direto: [/(?:tela|sistema|pagina|caixa|site).{0,18}(?:trav\w+|congel\w+|nao (?:abre|carrega|responde)|branc[ao]|lent[ao])/, /(?:travou|congelou|lento|lentidao)/],
    peso: 2,
    texto: "Vamos por partes:\n1. Veja se o topo da tela mostra que você está online.\n2. Se estava no meio de um pagamento, confira em **Vendas** ou na comanda se ele entrou, antes de repetir.\n3. Recarregue a página. O caixa aberto e as vendas já registradas continuam salvos.\n\nSe voltar a acontecer, me conte em qual tela ou chame o suporte com o aviso que apareceu.",
    suporte: true,
    relacionados: ["offline"]
  },
  {
    id: "primeiros_passos",
    pergunta: "Por onde começo a usar o sistema?",
    direto: [/por onde (?:eu )?comec\w+/, /primeiros passos/, /(?:comecar|comecando|comecei) (?:a usar|do zero|agora|hoje)/, /(?:sou|estou|to) (?:novo|nova|comecando|perdid[oa])/, /me ensina.{0,16}(?:sistema|usar|tudo)/, /como (?:usa|usar|funciona) (?:o |esse )?(?:sistema|pdv)/],
    peso: 4,
    texto: "Bora! Uma ordem que funciona bem:\n1. Em **Configurações**, confira os dados da empresa e a logo.\n2. Em **Produtos**, cadastre o que você vende. O que já está na prateleira entra como **Já tenho em estoque**.\n3. Se usa comandas, crie os números em **Cadastros → Comandas**. Se é arena, monte as quadras em **Agenda → Configurar grade**.\n4. Cadastre a equipe em **Configurações → Operadores**.\n5. Abra o caixa e faça uma venda de teste. Depois dá para estornar, com o caixa ainda aberto.\n\nQuer que eu detalhe algum desses passos?",
    relacionados: ["produto_ja_tenho", "abrir_caixa", "novo_operador"]
  },
  {
    id: "quem_e",
    pergunta: "Você é uma pessoa ou um robô?",
    direto: [/(?:voce|vc|tu).{0,14}(?:robo|humano|pessoa|ia\b|inteligencia artificial|real|chatbot|bot\b)/, /quem (?:e|eh) (?:voce|vc)/, /(?:o que|que).{0,6}(?:voce|vc) (?:faz|sabe|pode)/, /com quem (?:eu )?(?:falo|estou falando)/],
    peso: 5,
    texto: "Sou o assistente virtual do CRV PDV, não uma pessoa. Conheço as telas do sistema e te mostro o caminho de cada tarefa. Não vejo os dados da sua empresa e não faço lançamentos por você.\n\nSe eu não souber algo, eu falo e te passo para o suporte da CRV, que é gente de verdade.",
    relacionados: ["primeiros_passos", "suporte"]
  },
  {
    id: "suporte",
    pergunta: "Como falo com o suporte?",
    direto: [/\bsuporte\b/, /(?:falar|falo|conversar|atendimento).{0,16}(?:pessoa|humano|alguem|atendente|voces|crv)/, /(?:telefone|contato|whats\w*) (?:da|de) (?:crv|voces)/, /(?:reclam\w+|sugest\w+|feedback)/],
    peso: 4,
    texto: "Clique em **Falar com suporte CRV**, aqui embaixo. O sistema já monta um resumo com a tela em que você está. Você revisa, completa e envia pelo WhatsApp da CRV.\n\nPara sugestões, também tem **Enviar sugestão** em **Configurações → Sobre o sistema**.",
    suporte: true,
    relacionados: []
  },
  {
    id: "seguranca_dados",
    pergunta: "Outra empresa consegue ver meus dados?",
    direto: [/(?:outra|outras) empresas?/, /\blgpd\b/, /dados.{0,18}(?:segur\w+|protegid\w+|privacidade)/, /(?:segur\w+|privacidade).{0,16}dados/, /backup/],
    peso: 2,
    texto: "O sistema é multiempresa e cada tela trabalha só com os dados da empresa do seu login. Dentro da sua empresa, você decide o que cada operador abre em **Configurações → Operadores**.\n\nPara perguntas sobre backup, guarda dos dados ou LGPD, prefiro que a CRV te responda direto, para eu não te passar nada pela metade.",
    suporte: true,
    relacionados: ["permissoes"]
  },
  {
    id: "plano_preco",
    pergunta: "Quanto custa o sistema?",
    direto: [/(?:quanto custa|preco|valor|mensalidade).{0,14}(?:do |o |da |a )?(?:sistema|crv|plano|assinatura|licenca)/, /meu plano|assinatura|teste gratis|contrato|mensalidade do sistema/, /cancelar.{0,10}(?:o )?(?:crv|sistema|plano)/],
    peso: 3,
    texto: "Valores, plano e cobrança do sistema são tratados direto com a CRV. Eu não tenho essa informação aqui e não quero te passar nada errado. Clique em **Falar com suporte CRV** que a equipe responde.",
    suporte: true,
    relacionados: []
  }
];

// Recursos que o sistema NÃO tem hoje. "plano: true" só para o que o próprio sistema já
// apresenta como evolução (Configurações → Em evolução e página inicial). Nunca citar prazo.
export const ausentes = [
  {
    id: "fiscal", plano: true,
    pergunta: "O sistema emite nota fiscal?",
    direto: [/\bfisca(?:l|is)\b/, /\bnf[cs]?[\s-]?e?\b/, /notas? fisca/, /\bsefaz\b/, /certificado digital/, /\bsat\b/, /\b(?:emit\w+|emissao).{0,12}(?:nota|cupom)/],
    texto: "Hoje não. O CRV PDV não emite NFC-e, NF-e nem NFS-e. O comprovante que ele imprime não tem valor fiscal. A emissão integrada está nos planos de evolução, mas sem data para eu te prometer.\n\nPor enquanto, continue emitindo pelo meio que você já usa. O que é obrigatório para a sua empresa, confirme com o seu contador."
  },
  {
    id: "tef", plano: true,
    pergunta: "Integra com a maquininha?",
    direto: [/\btef\b/, /(?:integr\w+|conect\w+|lig\w+|comunic\w+).{0,24}(?:maquininha|maquina|stone|cielo|pagseguro|pagbank|mercado pago|sumup|rede|getnet|ton\b)/, /(?:maquininha|maquina de cartao).{0,24}(?:integr\w+|conect\w+|automatic\w+|sozinh\w+)/],
    texto: "Ainda não. Você passa o valor na maquininha, espera aprovar e registra no Caixa como **Débito** ou **Crédito**. A integração direta está nos planos de evolução, sem data definida."
  },
  {
    id: "pix_automatico", plano: false,
    pergunta: "O Pix confirma sozinho?",
    direto: [/pix.{0,30}(?:automatic\w+|sozinh\w+|integrad\w+|qr ?code|confirma\w*)/, /(?:qr ?code|chave).{0,16}pix/, /(?:gera\w*|confirma\w*).{0,20}\bpix\b/],
    texto: "Não. O sistema não gera QR Code de Pix nem confere o banco. Receba pela sua chave, veja no app do banco se o valor caiu e então registre como **PIX** no Caixa."
  },
  {
    id: "fiado", plano: true,
    pergunta: "Dá para vender fiado?",
    direto: [/\bfiado\b/, /crediario/, /(?:pagar|paga|vender|venda).{0,10}(?:depois|a prazo|mes que vem)/, /caderneta/, /conta (?:do|de) cliente/, /quem (?:(?:ta|esta) )?(?:me )?(?:deve|devendo)/, /\bnotinha\b/, /\bdevedor(?:es)?\b/],
    texto: "Ainda não existe fiado ou conta do cliente. Está previsto para alguns tipos de negócio, sem data definida.\n\nUma comanda aberta com o nome da pessoa mostra o que falta pagar, mas ela é feita para o atendimento e não controla vencimento nem cobrança. Não finalize como paga uma venda que você não recebeu, porque o caixa vai dar diferença."
  },
  {
    id: "balanca", plano: true,
    pergunta: "Funciona com balança?",
    direto: [/balanca/, /(?:vender|venda|preco).{0,12}(?:por|a) (?:quilo|kg|peso|grama)/, /\bpesar\b/, /fracionad\w+/, /\bdoses?\b/, /\bmeia porcao\b/, /cigarro solto|\bavulso solto\b/],
    texto: "Ainda não integra com balança e não tem venda por peso. As quantidades são inteiras, então dose, porção ou unidade solta precisa de um cadastro próprio, com estoque separado. A balança está nos planos para mercados e padarias, sem data definida."
  },
  {
    id: "mesas_cozinha", plano: true,
    pergunta: "Tem controle de mesas e cozinha?",
    direto: [/\bmesas?\b/, /mapa de mesas/, /\bgarco(?:m|ns)\b/, /\bcozinha\b/, /\bkds\b/, /imprim\w+.{0,16}(?:comanda|pedido)/],
    texto: "Hoje não tem mapa de mesas, função de garçom nem impressão de pedido na cozinha. O que resolve em boa parte dos casos é a comanda: em **Gerar Lote**, use o prefixo MESA- e cada mesa vira uma comanda. Mesas e garçom estão nos planos, sem data definida."
  },
  {
    id: "delivery", plano: true,
    pergunta: "Tem delivery ou iFood?",
    direto: [/delivery/, /\bifood\b/, /\b(?:rappi|aiqfome|entregador|motoboy)\b/, /retirada no balcao/, /pedidos? online/, /cardapio (?:digital|online|qr)/],
    texto: "Ainda não. O sistema não controla entregas nem se conecta com iFood ou outros aplicativos. Delivery está nos planos para lanchonetes e restaurantes, sem data definida."
  },
  {
    id: "variacoes", plano: true,
    pergunta: "Dá para cadastrar tamanho e cor?",
    direto: [/variac(?:ao|oes)/, /grade de (?:produtos?|tamanhos?)/, /tamanhos? e cor(?:es)?|cor(?:es)? e tamanhos?/, /(?:cadastrar|separar|por).{0,12}(?:tamanhos?|cores|numeracao)\b/],
    texto: "Grade de tamanho e cor ainda não existe, está nos planos sem data definida. Por enquanto, cadastre cada variação como um produto, por exemplo \"Camiseta azul M\". O botão **Duplicar** agiliza bastante."
  },
  {
    id: "caixa_cego", plano: true,
    pergunta: "Tem caixa cego?",
    direto: [/caixa cego/, /(?:esconder|ocultar).{0,16}saldo.{0,18}(?:operador|funcionario)?/],
    texto: "Ainda não. No fechamento, o operador vê o saldo esperado. O caixa cego está nos planos, sem data definida. Se isso te preocupa, tire a permissão **Fechar caixa** do operador e deixe o fechamento com o responsável."
  },
  {
    id: "ordem_servico", plano: true,
    pergunta: "Tem ordem de serviço?",
    direto: [/ordens? de servico/, /\bo\.?s\.? de servico/, /agendamento de servico/, /agenda.{0,18}(?:barbearia|salao|servico|consulta)/],
    texto: "Ainda não. Você pode cadastrar e vender serviços no Caixa, mas não há ordem de serviço nem agenda para serviços. A **Agenda** atual é feita para quadras e campos. Esses recursos estão nos planos, sem data definida."
  },
  {
    id: "contas_pagar", plano: false,
    pergunta: "Controla contas a pagar e receber?",
    direto: [/contas? a (?:pagar|receber)/, /\bboletos?\b/, /fluxo de caixa/, /\bdespesas?\b/, /\bdre\b/, /(?:pagar|vencimento).{0,12}boletos?/, /conciliac\w+/, /financeiro completo/],
    texto: "Não. O CRV PDV cuida da operação: vendas, caixa, estoque e compras. Ele não controla contas a pagar, contas a receber, boletos nem despesas do mês. Dinheiro que sai da gaveta pode ser registrado em **Sangria / Suprimento**, com o motivo."
  },
  {
    id: "orcamento_venda", plano: false,
    pergunta: "Dá para fazer orçamento para o cliente?",
    direto: [/orcamentos?/, /pre-?venda/, /proposta comercial/],
    texto: "Hoje não tem orçamento nem pré-venda para cliente. No Modo Balcão dá para ver o total dos itens e deixar a venda **Em espera**, mas isso não gera documento e fica só naquela aba."
  },
  {
    id: "cotacao_fornecedor", plano: false,
    pergunta: "Tem cotação com fornecedor?",
    direto: [/cotac(?:ao|oes)/, /cotar\b/, /pedido de compra/, /orcamento.{0,18}fornecedor/],
    peso: 2,
    texto: "Na versão atual não há tela de cotação nem pedido de compra. Em **Cadastros → Fornecedores** você chama o fornecedor pelo WhatsApp ou e-mail, e em **Gestão → Compras** compara os custos que já pagou."
  },
  {
    id: "fidelidade", plano: false,
    pergunta: "Tem programa de fidelidade ou cashback?",
    direto: [/(?<!contrato de )fidelidade/, /cashback/, /\bpontos\b/, /cup(?:om|ons) de desconto/, /vale[- ]?(?:presente|compra|troca)/, /credito (?:do|para o|pro) cliente/, /aniversari\w+/],
    texto: "Não tem fidelidade, pontos, cashback, cupom nem aviso de aniversário hoje. Para chamar o cliente de volta, o que existe é **Campanhas WhatsApp**, na tela **Clientes**."
  },
  {
    id: "importar", plano: false,
    pergunta: "Dá para importar produtos de uma planilha?",
    direto: [/import\w+/, /(?:subir|carregar|puxar|trazer|migrar).{0,20}(?:planilha|excel|csv|xml|outro sistema|produtos|clientes)/, /\bxml\b/],
    texto: "Você não consegue importar planilha nem XML pelas telas do sistema hoje. O cadastro é feito em **Novo produto**, e o código de barras ajuda a preencher o nome. Se a sua lista for grande, fale com o suporte para ver se existe alguma alternativa.",
    suporte: true
  },
  {
    id: "comprovante_personalizar", plano: false,
    pergunta: "Dá para mudar o comprovante ou mandar por WhatsApp?",
    direto: [/(?:mud\w+|personaliz\w+|coloc\w+|coloco|alterar|por).{0,30}comprovante/, /(?:envi\w+|mand\w+).{0,20}(?:comprovante|recibo)/, /comprovante.{0,24}(?:whats\w*|zap|e-?mail|cnpj|logo|endereco)/],
    peso: 4,
    texto: "Hoje não. O comprovante tem um modelo só: nome da loja, data, itens, desconto, total e forma de pagamento. Ele não leva CNPJ, endereço nem logo, e o sistema não envia por WhatsApp ou e-mail. Na janela de impressão do navegador, você pode escolher salvar em PDF e mandar o arquivo por conta própria."
  },
  {
    id: "etiquetas", plano: true,
    pergunta: "Imprime etiqueta de preço?",
    direto: [/etiquetas?/, /imprimir.{0,14}(?:codigo de barras|precos?)/, /gerar codigo de barras/],
    texto: "Ainda não. O sistema lê código de barras, mas não gera nem imprime etiquetas. Está entre os recursos previstos para operações maiores, sem data definida."
  },
  {
    id: "validade_lote", plano: false,
    pergunta: "Avisa quando o produto vai vencer?",
    direto: [/(?:data de |controle de )?validade/, /(?:vai|vao|perto de|proximo de) vencer/, /\blotes? (?:de |do )?produtos?/, /numero de (?:lote|serie)/],
    peso: 2,
    texto: "Não. O cadastro não tem data de validade nem lote, então o sistema não avisa vencimento. O que dá para fazer é registrar a baixa do que já venceu, em **Repor / movimentar estoque**, opção **Vencimento**."
  },
  {
    id: "reserva_online", plano: false,
    pergunta: "O cliente consegue reservar a quadra sozinho?",
    direto: [/(?:cliente|jogador|pessoal).{0,24}(?:reserv\w+|agend\w+|marc\w+).{0,20}(?:sozinh\w+|online|site|app|link|celular|direto)/, /reserva (?:online|pelo site|pelo app|pela internet)/, /link (?:de|da|para) (?:reserva|agenda)/, /lembrete/],
    peso: 5,
    texto: "Hoje não. Os horários são marcados pela sua equipe na **Agenda**, e o sistema não tem página de reserva para clientes nem envia lembrete de jogo. Para divulgar um evento ou campeonato, dá para usar **Campanhas WhatsApp**."
  },
  {
    id: "loja_virtual", plano: false,
    pergunta: "Tem loja virtual?",
    direto: [/loja (?:virtual|online)/, /e-?commerce/, /mercado livre|shopee|marketplace/, /vender (?:pela internet|online|no site)/, /link de pagamento/, /instagram shop/],
    texto: "Não. O CRV PDV é para a venda no balcão, em comandas e na arena. Não tem loja virtual, link de pagamento nem integração com marketplaces."
  },
  {
    id: "estorno_parcial", plano: false,
    pergunta: "Dá para estornar só um item da venda?",
    direto: [/(?:estorn\w+|devolv\w+|cancel\w+|troc\w+).{0,22}(?:so |apenas |somente )?(?:um|1|parte|alguns)\b.{0,10}(?:item|itens|produto|da venda)/, /estorno parcial/, /(?:estorn\w+|devolv\w+|cancel\w+) (?:so|apenas|somente) /, /troca de (?:produto|mercadoria)/],
    peso: 4,
    texto: "Um produto só, não: o estorno é da venda inteira. O caminho é estornar tudo e lançar uma venda nova só com o que ficou, com o mesmo caixa ainda aberto. Na comanda, dá para estornar um recebimento parcial específico em **Histórico de pagamentos**. No jogo avulso, dá para estornar só um jogador: escolha o nome dele em **O que estornar**."
  },
  {
    id: "sem_camera", plano: false,
    pergunta: "Lê código de barras pela câmera?",
    direto: [/camera.{0,26}(?:codigo|ler|leitor|produto)?/, /(?:ler|codigo).{0,26}(?:camera|celular)/],
    peso: 4,
    texto: "Pela câmera, ainda não. Use um leitor USB ou Bluetooth que funcione como teclado, ou digite o código. No celular, dá para buscar o produto pelo nome."
  },
  {
    id: "foto_produto", plano: false,
    pergunta: "Dá para colocar foto no produto?",
    direto: [/(?:foto|imagem).{0,18}(?:produto|item|cardapio)/, /produto.{0,14}com (?:foto|imagem)/],
    peso: 3,
    texto: "Hoje o cadastro de produto não tem foto. Os itens aparecem com nome, categoria e preço."
  },
  {
    id: "multiloja", plano: false,
    pergunta: "Dá para controlar mais de uma loja?",
    direto: [/(?:duas|2|varias|mais de uma|outra|segunda) (?:lojas?|unidades?|filia(?:l|is))/, /\bfilia(?:l|is)\b/, /transferir.{0,16}estoque/],
    peso: 2,
    texto: "O sistema atende várias empresas, cada uma com o próprio acesso, mas não junta filiais em um painel só nem transfere estoque entre elas. Se você vai abrir outra unidade, fale com a CRV para ver o melhor jeito.",
    suporte: true
  },
  {
    id: "parcelamento", plano: false,
    pergunta: "Registra parcelas do cartão?",
    direto: [/parcel\w+/, /\b\d{1,2} ?x\b/, /(?:taxa|desconto) da maquininha/, /antecipac\w+/],
    texto: "O sistema registra que foi no **Crédito**, mas não guarda o número de parcelas, a taxa da maquininha nem quando o dinheiro cai. Parcele na maquininha normalmente e registre o valor total da venda."
  },
  {
    id: "juntar_comandas", plano: false,
    pergunta: "Dá para juntar ou transferir comandas?",
    direto: [/(?:junt\w+|un(?:ir|o)|transfer\w+|transfir\w+|pass(?:ar|o)|mov(?:er|o)|mud(?:ar|o)).{0,34}comandas?.{0,20}(?:outra|mesa|para|pra)/, /(?:junt\w+|un(?:ir|o)|transfer\w+|transfir\w+).{0,30}comandas?/],
    peso: 5,
    texto: "Hoje não tem botão para juntar comandas nem transferir itens entre elas. O que dá para fazer é usar **Editar consumo**: remova os itens de uma e lance na outra antes de receber."
  },
  {
    id: "taxa_servico", plano: false,
    pergunta: "Cobra os 10% do garçom ou couvert sozinho?",
    direto: [/gorjeta/, /couvert/, /taxa de servico.{0,20}(?:10|comanda|automatic|garcom|por cento|%)/, /10 ?(?:%|por cento).{0,20}(?:garcom|servico|comanda|conta)/],
    peso: 5,
    texto: "O sistema não calcula 10%, gorjeta nem couvert sozinho. Se você cobra um valor fixo, cadastre como Taxa em **Produtos** e lance na comanda como qualquer item. Porcentagem você calcula por fora."
  },
  {
    id: "preco_promocional", plano: false,
    pergunta: "Tem preço promocional ou de atacado?",
    direto: [/atacado/, /preco promocional/, /happy hour/, /(?:segundo|dois|2|tres|3) precos/, /tabelas? de precos?/, /promocao.{0,20}(?:automatic|horario|data|programad)/, /leve \d+ pague \d+/],
    peso: 3,
    texto: "Cada produto tem um preço de venda só. Não existe preço de atacado, promoção com data ou happy hour automático. Você pode mudar o preço quando a promoção começar e voltar depois, usar **Desconto** na venda ou cadastrar um item separado para a promoção."
  },
  {
    id: "aumento_percentual", plano: false,
    pergunta: "Dá para aumentar os preços em porcentagem?",
    direto: [/(?:preco\w*|aument\w+|reajust\w+).{0,40}(?:\d+ ?%|por ?cento|porcentagem|percentual)/],
    peso: 4,
    texto: "Por porcentagem, não. A **Edição em massa** aplica o mesmo valor em reais a todos os itens marcados, então ela serve para produtos que terão o mesmo preço. Para reajustar em porcentagem, mude cada item em **Editar**."
  },
  {
    id: "campeonato_tabela", plano: false,
    pergunta: "Monta tabela de campeonato?",
    direto: [/tabela.{0,14}(?:campeonato|jogos)/, /campeonato.{0,18}(?:tabela|chave|classificacao|artilh\w+|pontos|placar)/, /artilh\w+|placar/],
    peso: 4,
    texto: "Não. Na **Agenda** você marca o horário com o tipo Campeonato e recebe por ele, mas o sistema não monta tabela, chaves, placar nem classificação."
  },
  {
    id: "comissao", plano: false,
    pergunta: "Calcula comissão ou relatório por vendedor?",
    direto: [/comiss(?:ao|oes)/, /(?:relatorio|desempenho|ranking|vendas|total).{0,18}(?:por|de cada) (?:operador|funcionario|vendedor|usuario)/, /meta de vendas?|metas? (?:do|por) vendedor/],
    peso: 4,
    texto: "Ainda não. Cada venda mostra quem registrou, em **Registrada por**, mas não existe total por vendedor, meta nem cálculo de comissão."
  },
  {
    id: "ponto_rh", plano: false,
    pergunta: "Controla ponto de funcionário?",
    direto: [/(?:bater|folha de|cartao de|relogio de|controle de) ponto/, /ponto (?:do|dos|de) funcionarios?/, /folha de pagamento/, /\bsalarios?\b/],
    peso: 3,
    texto: "Não. O sistema tem operadores com permissões, mas não controla ponto, salário nem folha de pagamento."
  },
  {
    id: "integracoes", plano: false,
    pergunta: "Integra com outros sistemas?",
    direto: [/\bapi\b/, /webhook/, /catraca/, /integr\w+.{0,20}(?:outros?|sistema|contabil\w*|contador|banco|erp|bling|omie|tiny|site|catraca)/, /google (?:drive|agenda|calendar|sheets)/],
    peso: 3,
    texto: "Hoje não existe integração pronta com outros sistemas, bancos, catracas ou agendas externas para você ligar por conta própria. Para o contador, você pode exportar os relatórios em PDF ou Excel. Se precisa de algo específico, conte para o suporte.",
    suporte: true
  },
  {
    id: "gaveta_impressora", plano: false,
    pergunta: "Abre a gaveta de dinheiro?",
    direto: [/(?:abrir|abre) (?:a )?gaveta/, /gaveta (?:automatic\w+|de dinheiro)/, /impressora/, /termica|bobina/],
    texto: "O sistema não aciona gaveta de dinheiro. A impressão do comprovante usa a janela do navegador e sai na impressora instalada no computador, inclusive térmica, se ela já funcionar nele. Não há impressão automática a cada venda."
  }
].map(item => ({ ...item, existe: false }));

// Perguntas prontas que aparecem ao abrir a conversa em cada tela.
export const iniciais = {
  dashboard: ["primeiros_passos", "lucro_bruto", "relatorios_periodo"],
  caixa: ["venda_rapida", "dividir_pagamento", "fechar_caixa"],
  comandas: ["cadastrar_comanda", "abrir_comanda", "liberar_comanda"],
  agenda: ["agenda_novo", "agenda_mensalista", "receber_jogo"],
  produtos: ["novo_produto", "produto_ja_tenho", "repor_estoque"],
  fornecedores: ["novo_fornecedor", "repor_estoque", "compras_historico"],
  clientes: ["novo_cliente", "campanha", "editar_cliente"],
  compras: ["repor_estoque", "compras_historico", "compra_paga_caixa"],
  vendas: ["vendas_historico", "estornar_venda", "numeros_diferentes"],
  relatorios: ["relatorios_periodo", "mais_vendidos", "historico_caixas"],
  configuracoes: ["novo_operador", "perfis_operador", "logo"]
};

// Onde conferir um dado da empresa. O assistente não lê os registros.
export const ondeConferir = [
  [/\bcomandas?\b/, "Em **Caixa / PDV → Comandas**, clique na comanda e veja **Falta pagar** em **Consumo e pagamentos**."],
  [/\b(?:compr\w+|gast\w+|paguei|fornecedor\w*)\b/, "Abra **Gestão → Compras**, escolha o período e confira o total de compras."],
  [/\b(?:estoque|unidades|sobrou|restam?|produtos?)\b/, "Abra **Cadastros → Produtos** e busque o item. O saldo aparece nele."],
  [/\b(?:jogos?|quadra|horarios?|mensalistas?)\b/, "Abra **Agenda** e escolha a data."],
  [/\bclientes?\b/, "Abra **Cadastros → Clientes** e busque pelo nome ou telefone."],
  [/\b(?:caixa|gaveta)\b/, "Em **Caixa / PDV**, veja **Saldo atual** no alto da tela."],
  [/\b(?:mes|semana|ano|periodo|lucr\w+|fatur\w+)\b/, "Abra **Gestão → Relatórios** e escolha o período. O **Dashboard** também mostra um resumo."],
  [/./, "Para o dia, abra **Gestão → Vendas**. Para um período, use **Relatórios**."]
];
