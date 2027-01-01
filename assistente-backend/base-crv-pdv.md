# O que o Assistente CRV PDV sabe

Arquivo gerado por `npm run guia` a partir de `conhecimento.mjs`. O operador só recebe os textos abaixo.

## O que o sistema faz

### Como abro o caixa?

Abra **Caixa / PDV** no menu, digite em **Valor inicial (troco)** o dinheiro que já está na gaveta e clique em **Abrir Caixa**. O sistema mostra o valor e pede uma confirmação.

Se aparecer **Utilizar valor final do último fechamento**, você pode marcar para puxar o valor de ontem. Só conte o dinheiro antes, para começar certinho.

Se não aparecer: Se aparecer o aviso de que este operador não pode abrir o caixa, falta a permissão **Abrir caixa** no seu perfil. A conta principal libera em **Configurações → Operadores**.

### Como fecho o caixa?

Em **Caixa / PDV**, clique em **Fechar Caixa**. A tela mostra o **Saldo esperado** em dinheiro. Conte a gaveta, digite o total em **Valor em caixa (contagem física)** e o sistema avisa na hora se bateu, sobrou ou faltou. Depois é só clicar em **Confirmar Fechamento**.

O saldo esperado conta só dinheiro: valor inicial, mais vendas em dinheiro e suprimentos, menos sangrias. Pix e cartão não entram nessa conta.

Se não aparecer: O fechamento depende da permissão **Fechar caixa**. No Modo Balcão de um operador comum, confirme com a conta principal se ela está liberada.

### O caixa deu diferença, o que eu confiro?

Calma, quase sempre dá para achar. Confira nesta ordem:
1. Alguma venda em dinheiro foi lançada como Pix ou cartão, ou o contrário? Veja em **Atividades recentes** ou na tela **Vendas**.
2. Saiu dinheiro da gaveta sem registrar em **Sangria / Suprimento**?
3. O **Valor inicial** da abertura estava certo?
4. Teve venda estornada em que o dinheiro não foi devolvido?

Se a diferença for real, informe o valor que você contou mesmo. O sistema registra o fechamento com esse valor.

### Como registro uma sangria ou suprimento?

Com o caixa aberto, clique em **Sangria / Suprimento**. Sangria é dinheiro que sai da gaveta e suprimento é dinheiro que entra. Escolha o tipo, informe valor e motivo e clique em **Registrar movimentação**. O saldo esperado já se ajusta.

Lançou errado? No **Histórico deste caixa**, use **Cancelar** no registro e informe o motivo. Ele continua no histórico como cancelado. O cancelamento precisa de internet.

Se não aparecer: O botão depende das permissões **Registrar sangria** e **Registrar suprimento**. Por padrão, só Admin e Gerente já nascem com elas.

### Onde vejo os caixas já fechados?

Abra **Relatórios** e escolha o período. O bloco **Histórico de caixas** mostra abertura, fechamento, valor inicial e valor final de cada caixa já fechado.

Se não aparecer: Pode ser permissão: o que cada operador enxerga é definido em **Configurações → Operadores**. Peça para a conta principal ou para um operador Admin conferir o seu acesso.

### Onde vejo os últimos lançamentos do caixa?

Em **Caixa / PDV**, clique em **Mostrar atividades recentes**. Ali ficam as vendas e os recebimentos deste caixa, e as vendas que podem ser estornadas mostram o botão **Estornar**.

Para outros dias, use a tela **Vendas**.

### Fechei o caixa sem querer, dá para reabrir?

Um caixa fechado não reabre. Abra um novo em **Abrir Caixa** e continue dali: se aparecer **Utilizar valor final do último fechamento**, marque para começar com o dinheiro que ficou na gaveta.

As vendas do caixa anterior continuam salvas em **Vendas** e **Relatórios**, mas não podem mais ser estornadas por lá.

### Abri o caixa com o valor errado, como corrijo?

O **Valor inicial** não pode ser editado depois da abertura. Se ainda não vendeu nada, o mais limpo é fechar esse caixa e abrir outro com o valor certo.

Se já tem venda, acerte a diferença em **Sangria / Suprimento**: suprimento se havia mais dinheiro na gaveta, sangria se havia menos. Escreva no motivo que é correção da abertura.

### Lancei a venda na forma de pagamento errada, como corrijo?

Depois de finalizada, a forma de pagamento não pode ser editada. Com o caixa ainda aberto, use **Estornar venda**, com o motivo, e lance de novo com a forma certa. Como o dinheiro já está com você, não precisa devolver nada ao cliente.

Se o caixa já foi fechado, fale com o suporte.

### Posso ter dois caixas abertos ao mesmo tempo?

Não. É um caixa aberto por vez em cada empresa. Você pode usar mais de um aparelho, mas todos trabalham no mesmo caixa. Quando mudar a pessoa, use **Trocar operador**.

### Como faço uma venda?

Com o caixa aberto, vá em **Venda rápida** e:
1. Leia o código de barras ou digite o nome do produto na busca.
2. Confira quantidade e total.
3. Escolha a forma de pagamento: nenhuma vem marcada. Em dinheiro, preencha **Valor recebido** e o troco aparece sozinho.
4. Clique em **Finalizar Venda**.

No Pix e no cartão, confirme o pagamento no banco ou na maquininha antes de finalizar.

Continuação: Escolha **PIX** como forma de pagamento. Confira no app do banco se o valor caiu e só então clique em **Finalizar Venda**. O sistema registra o Pix, mas não confirma o recebimento sozinho.

Continuação: Clique em **Cartão** e escolha **Débito** ou **Crédito**. Passe o valor na maquininha, espere aprovar e clique em **Finalizar Venda**.

Continuação: Escolha **Dinheiro** e digite quanto o cliente entregou em **Valor recebido**. O troco aparece na hora. Depois clique em **Finalizar Venda**.

### Como uso o leitor de código de barras?

No Caixa, o cursor já fica no campo de busca. É só ler o código e o produto entra na venda, ou na comanda que estiver selecionada. Se preferir, digite o código e aperte Enter.

Se o item não entrar, abra **Produtos** e confira se o código está no cadastro e se o item está ativo.

### O que é o Modo Balcão?

É uma tela mais limpa do Caixa, feita para atender rápido. Ative em **Caixa / PDV → Modo balcão** e volte pelo botão **Modo completo**.

Ele ainda traz **Vincular cliente**, **Em espera**, **Última venda** e **Atalhos**. O **Modo completo** mostra o menu do sistema e a cobrança avulsa.

Operadores que não são Admin usam o Caixa somente no Modo Balcão.

### Por que não consigo sair do Modo Balcão?

Se você está com um operador que não é Admin, é assim mesmo: ele usa o Caixa somente no Modo Balcão. Para abrir o modo completo, clique na sua foto no topo, em **Trocar operador**, e entre com a conta principal ou com um operador Admin.

Se você já é Admin ou conta principal, use o botão **Modo completo** no alto da tela.

### Quais são os atalhos do teclado?

No Modo Balcão:
**F2** busca ou lê produto
**F4** finaliza a venda
**F6** dinheiro
**F7** débito ou crédito
**F8** Pix
**F9** desconto, se o seu perfil permitir
**F10** muda a quantidade do último item

No modo completo funcionam **F2** e **F4**. A lista também fica no botão **Atalhos**.

### Como divido o pagamento em duas formas?

Dá sim, no Caixa normal e no Modo Balcão. Em **Venda rápida**, coloque os itens e, em **Forma de pagamento**, clique em **Dividir**. Escolha duas formas diferentes, informe o valor de cada uma e clique em **Aplicar divisão**. A soma precisa fechar com o total.

No jogo, cada jogador pode pagar de um jeito: escolha a forma na linha de cada um.

Confira os dois recebimentos e finalize a venda. São no máximo duas formas por venda.

Se não aparecer: O botão **Dividir** só aparece em **Venda rápida** e só libera com itens no carrinho. Se for comanda, faça um **Pagamento parcial** para cada forma.

### Como deixo uma venda em espera?

No Modo Balcão, clique em **Em espera** e depois em **Colocar venda atual em espera**. O carrinho fica livre para atender outra pessoa. Para voltar, abra **Em espera** e clique em **Retomar**, com o carrinho vazio.

Importante: a espera vale só nesta aba do navegador, para este caixa e operador. Se fechar a aba, ela se perde. Para deixar uma conta aberta por mais tempo, use uma comanda.

### Como dou desconto?

Na **Venda rápida**, digite o valor em **Desconto**, em reais, antes de finalizar. Na comanda, abra **Consumo e pagamentos** e use **Desconto total** antes de registrar o primeiro pagamento.

O desconto é em valor, não em porcentagem. Cobranças de jogos vindas da Agenda não aceitam desconto no Caixa.

Se não aparecer: O desconto depende da permissão **Aplicar desconto** no seu perfil. Na comanda, ele também trava depois do primeiro recebimento.

### Como mudo a quantidade ou tiro um item?

No carrinho, use os botões de mais e menos ao lado do item ou remova o item da lista. No Modo Balcão, **F10** muda direto a quantidade do último item. Para zerar tudo, clique em **Limpar**.

Em comanda, a mudança já fica salva e, ao remover, o sistema pede confirmação.

### Como cobro algo que não está cadastrado?

No **Modo completo** do Caixa, clique em **Cobrança avulsa**, ao lado de **Gerenciar**. Na janela, escolha o tipo (serviço, taxa, multa, aluguel ou outros), escreva a descrição, o preço e a quantidade e adicione.

Use só para o que não existe no catálogo, porque cobrança avulsa não baixa estoque. Ela é liberada para a conta principal e operadores Admin.

### Como coloco o cliente na venda?

No Modo Balcão, em **Venda rápida**, clique em **Vincular cliente**, busque pelo nome e escolha. É opcional e precisa de internet. O cliente já tem que estar cadastrado em **Clientes**.

Se não aparecer: O botão só aparece no Modo Balcão e para quem tem a tela **Clientes** liberada.

### Como imprimo o comprovante?

No Modo Balcão, clique em **Ver comprovante** logo depois da venda ou abra **Última venda** e use **Imprimir / 2ª via**. Ele abre em outra janela para imprimir na impressora configurada no computador.

É um comprovante sem valor fiscal, e a segunda via cobre a última venda rápida deste caixa.

Se não aparecer: Se a janela não abriu, libere os pop-ups do navegador para o CRV PDV. Se a venda foi feita sem internet, os itens podem aparecer só depois da sincronização.

### Como estorno ou cancelo uma venda?

Dá para estornar enquanto o caixa em que a venda foi feita ainda está aberto. Abra **Vendas**, clique na venda e use **Estornar venda**. No Caixa, use **Atividades recentes** ou, na venda rápida, **Última venda**.

Vale para venda rápida, comanda, jogo avulso, mensalidade e 5ª semana, em qualquer forma de pagamento. Informe o motivo e clique em **Confirmar estorno**. Se tiver produto, confirme antes que ele voltou. O valor sai dos totais, o estoque volta, a cobrança de jogo ou mensalidade fica em aberto de novo e o registro continua no histórico.

O sistema não devolve o dinheiro. No Pix e no cartão, faça a devolução também no banco ou na maquininha.

Se não aparecer: O botão some quando o caixa daquela venda já foi fechado, quando a venda já foi estornada, quando você está sem internet ou sem a permissão **Cancelar venda**. Fora disso, chame o suporte e a gente olha junto.

### Onde vejo as vendas de outro dia?

Abra **Gestão → Vendas**. Ela começa no dia de hoje: use **← Dia anterior** e **Dia seguinte →** para mudar. Dá para buscar por item ou valor e filtrar por **Dinheiro**, **Cartão** ou **PIX**. Clique em uma venda para ver itens, pagamento e desconto.

Para um período inteiro, use **Relatórios**.

Se não aparecer: Pode ser permissão: o que cada operador enxerga é definido em **Configurações → Operadores**. Peça para a conta principal ou para um operador Admin conferir o seu acesso.

### Consigo ver qual operador fez a venda?

Consegue sim. Abra **Vendas**, clique na venda e veja **Registrada por**. Em **Relatórios**, o **Histórico de caixas** mostra quem abriu e quem fechou.

Para o resto, vá em **Configurações → Histórico de ações**: estornos, sangrias, comandas, cadastros e acessos, com filtro por pessoa, período e tipo de ação, e botão **Salvar em PDF**.

Isso só fica certo se cada um entrar com o próprio nome em **Trocar operador**.

Se não aparecer: O **Histórico de ações** é uma aba de **Configurações** que só abre para a conta principal ou para quem tem a permissão **Configurar empresa e operadores**.

### Como faço o sistema abrir direto no Caixa?

Em **Caixa / PDV**, marque **Iniciar no Caixa neste dispositivo**. No próximo login, este aparelho vai direto para o Caixa. A escolha vale só para o navegador em que você marcou.

### Como abro uma comanda para um cliente?

No **Caixa / PDV**, entre em **Comandas** e toque em **Buscar comanda**. Escolha uma comanda livre, escreva um nome ou referência (ou use **Abrir sem identificação**) e clique em **Abrir Comanda**.

Com ela selecionada, leia ou busque os produtos. Cada item já fica salvo e a comanda continua aberta até você receber.

Se ainda não existe nenhuma, crie primeiro em **Cadastros → Comandas**.

Se não aparecer: Comandas aparecem só para os tipos de negócio que têm esse módulo, com o caixa aberto. O seu perfil também precisa da tela **Comandas**.

### Como cadastro comandas?

Em **Cadastros → Comandas**, use **Nova Comanda** para criar uma, com um código como 001. Para criar várias de uma vez, use **Gerar Lote**: informe número inicial, número final e, se quiser, um prefixo como MESA-. São até 500 por vez.

Isso cadastra os números. O consumo é lançado no **Caixa / PDV**, em **Comandas**. Faça esse cadastro com internet.

Se não aparecer: Pode ser permissão: o que cada operador enxerga é definido em **Configurações → Operadores**. Peça para a conta principal ou para um operador Admin conferir o seu acesso.

### Como acho uma comanda aberta?

No **Caixa / PDV → Comandas**, as abertas já aparecem na tela. Se tiver muitas, clique em **Buscar comanda** e procure por número ou nome. Dá para filtrar por **Abertas**, **Com consumo**, **Parcial recebida**, **Fechadas** ou **Livres**.

### Como recebo só uma parte da comanda?

Abra a comanda em **Consumo e pagamentos** e escolha **Pagamento parcial**. Digite um valor menor que o saldo, a forma de pagamento e **Quem pagou**, e clique em **Registrar parcial**.

A comanda continua aberta com o que falta. Para rachar entre amigos, registre uma parcial para cada um e, no último, use **Quitar saldo**.

Continuação: Na própria parcial, escolha **Pix** em **Forma de pagamento**. Confira se caiu no banco e clique em **Registrar parcial**.

Continuação: Na própria parcial, escolha **Cartão de débito** ou **Cartão de crédito** em **Forma de pagamento**. Espere aprovar na maquininha e clique em **Registrar parcial**.

Continuação: Para receber o que falta, escolha **Quitar saldo**, confira **Falta pagar** e clique em **Receber e encerrar**.

### Como fecho e recebo uma comanda?

Com o caixa aberto, clique na comanda para abrir **Consumo e pagamentos**. Escolha **Quitar saldo**, confira **Falta pagar**, a forma de pagamento e **Quem pagou**, e clique em **Receber e encerrar**.

Se já estiver tudo pago, aparece **Encerrar comanda**, sem nova cobrança. Comanda sem itens usa **Encerrar comanda vazia**.

Continuação: Em **Forma de pagamento**, escolha **Pix**. Confira se caiu no banco e clique em **Receber e encerrar**.

Continuação: Em **Forma de pagamento**, escolha **Cartão de débito** ou **Cartão de crédito**. Espere aprovar na maquininha e clique em **Receber e encerrar**.

### Como corrijo um item da comanda?

Abra a comanda em **Consumo e pagamentos** e clique em **Editar consumo**. Ela volta para o Caixa, onde você muda quantidades, remove itens ou coloca outros. Ao terminar, abra **Consumo e pagamentos** de novo para receber.

### Como libero uma comanda para usar de novo?

Em **Cadastros → Comandas**, ache a comanda e clique em **Liberar para novo uso**. Ela volta a ficar livre e o atendimento anterior permanece no histórico.

Se a comanda ainda tem itens, o sistema não deixa liberar, cancelar nem excluir. Abra no Caixa e receba ou corrija os itens antes.

### Apareceu confirmação pendente na comanda, e agora?

Não receba de novo ainda. Isso acontece quando a internet falha bem na hora do recebimento. Com a conexão de volta, abra a comanda e clique em **Consultar confirmação**. O sistema confere se aquele pagamento entrou e não duplica.

Precisa ser no mesmo navegador e com o mesmo operador que iniciou o recebimento.

### Como marco um horário na quadra?

Abra **Agenda** e clique em **Novo Horário**. Preencha responsável (ao digitar aparecem os clientes já cadastrados), data, **Quadra / Campo**, início e fim, e escolha o **Tipo de jogo**: Avulso, Mensalista, Evento ou Campeonato. Se já tiver os nomes, adicione os jogadores. Se esse responsável já jogou antes, use **Repetir jogadores do último jogo**: vêm os nomes e valores, sem copiar pagamentos. Clique em **Salvar jogo**.

O sistema não deixa marcar dois jogos no mesmo campo e horário. O pagamento é recebido depois, no Caixa.

Se não aparecer: Essa parte só aparece para empresas cadastradas como arena ou quadra, e o seu perfil também precisa ter a tela **Agenda** liberada.

### Como vejo os horários livres?

Na **Agenda**, clique em **Gerenciar horários**. Escolha o dia e use o filtro **Livres**. Clicando em um horário livre, você já marca o jogo ali.

Dá para ver a mesma lista pelo botão **Agenda** da tela, filtrando por **Livres**.

Se não aparecer: Essa parte só aparece para empresas cadastradas como arena ou quadra, e o seu perfil também precisa ter a tela **Agenda** liberada.

### Como cadastro um mensalista?

Na **Agenda**, clique em **Novo Horário** e escolha **Mensalista** em **Tipo de jogo**. Informe **Valor mensal** e **Dia previsto de pagamento** e salve. O sistema já marca todos os jogos desse dia e horário até o fim do mês.

Mensalista paga uma vez no mês. Quem vier só para completar entra como avulso e paga só naquele jogo. Precisa de internet para criar ou mudar um ciclo mensal.

Se não aparecer: Essa parte só aparece para empresas cadastradas como arena ou quadra, e o seu perfil também precisa ter a tela **Agenda** liberada.

### Como recebo a mensalidade?

No **Caixa / PDV**, entre em **Jogos**, abra o jogo do mensalista e receba a mensalidade no bloco do topo. Escolha a forma de pagamento e finalize. Ela é recebida uma vez só por mês e quita o ciclo, então os outros jogos do mês já aparecem como pagos.

Os avulsos daquele jogo são cobrados separados.

Se não aparecer: Essa parte só aparece para empresas cadastradas como arena ou quadra, e o seu perfil também precisa ter a tela **Agenda** liberada.

### Como renovo o mensalista para o próximo mês?

Na **Agenda**, no último jogo do ciclo e com a mensalidade paga, aparece no cartão o botão **Renovar próximo mês**. O sistema mostra horário, campo e jogos previstos. Confira e clique em **Criar próximo mês**.

A renovação não é automática: alguém precisa confirmar.

Se não aparecer: O botão só aparece no último jogo do ciclo e depois que a mensalidade está paga. Se ainda não chegou lá, é por isso que ele não está na tela.

### Como funciona a 5ª semana?

Quando o mês tem cinco jogos no mesmo dia da semana, o quinto pode ter uma cobrança extra. Ative em **Agenda → Configurar grade**, na opção **Cobrar 5ª semana**, e defina o valor por duração.

Ela aparece separada da mensalidade. Receba pelo cartão do jogo, em **Receber 5ª semana no Caixa**.

Se não aparecer: Essa parte só aparece para empresas cadastradas como arena ou quadra, e o seu perfil também precisa ter a tela **Agenda** liberada.

### Como adiciono um jogador avulso?

O jeito mais rápido é pelo Caixa: em **Jogos**, abra o jogo e use **Adicionar avulso neste jogo**. Informe nome e valor e clique em **Adicionar**. Ele entra só nesse jogo e já fica pronto para cobrar.

Pela **Agenda**, abra o jogo, clique em **Adicionar** na lista de jogadores e salve.

Se não aparecer: Depois que o jogo é fechado ou cancelado, não dá mais para incluir jogador pelo Caixa.

### Como recebo o pagamento de um jogo?

No **Caixa / PDV**, entre em **Jogos** e abra o jogo. Para rachar, digite **Valor total do jogo** e clique em **Dividir entre jogadores**. Marque só quem está pagando agora, escolha a forma de cada um e clique em **Confirmar pagamento**.

Quem não pagou continua pendente e você recebe depois, no mesmo jogo. Se o jogador quiser pagar junto com o consumo, use **Comanda** na linha dele.

Se não aparecer: Essa parte só aparece para empresas cadastradas como arena ou quadra, e o seu perfil também precisa ter a tela **Agenda** liberada.

### Como coloco o jogo na comanda do jogador?

No Caixa, em **Jogos**, abra o jogo, confira o valor do jogador e clique em **Comanda** na linha dele. Escolha a comanda e pronto: a parte do jogo fica junto com o consumo e é paga quando a comanda for recebida.

Mandou para a comanda errada? Remova esse item da comanda e o jogador volta a ficar pendente no jogo.

### Como cancelo um jogo?

Na **Agenda**, clique em **Cancelar jogo** no cartão e escreva o motivo. Se for mensalista, você escolhe entre **Somente este jogo** e **Restante do mês**. O horário fica livre e o histórico é preservado. Precisa de internet.

Se não aparecer: Jogo já fechado ou cancelado não mostra essa opção.

### Como mudo o horário de um jogo?

Na **Agenda**, abra o jogo, mude data, horário ou campo e clique em **Salvar jogo**. No mensalista, preencha também o motivo da alteração: a mudança vale só para aquele jogo e os outros do mês continuam no horário de sempre.

### Como configuro quadras, horários e preços?

Na **Agenda**, clique em **Configurar grade**. Ali você define abertura e fechamento, intervalo, duração dos jogos, os valores padrão de cada duração e os **Campos / Quadras** em **Novo espaço**. No fim, clique em **Salvar configuração**.

Remover um campo não apaga os jogos antigos dele.

Se não aparecer: Essa parte só aparece para empresas cadastradas como arena ou quadra, e o seu perfil também precisa ter a tela **Agenda** liberada.

### Como cadastro um produto?

Abra **Cadastros → Produtos** e clique em **Novo produto**. A primeira pergunta é a situação dele:
**Já tenho em estoque**: está na geladeira ou na prateleira, você só informa quantos tem.
**Comprei agora**: primeira compra desse produto. Pede quantidade e custo e registra em Compras.
**Repor cadastrado**: já está no sistema e chegou mais.

Depois preencha nome e preço de venda. Se tiver código de barras, leia no campo e o sistema tenta trazer o nome. Nenhuma das opções mexe no dinheiro do caixa.

Se não aparecer: Se o que não apareceu foi a pergunta da situação, o seu operador não tem a permissão **Movimentar estoque**, e aí o formulário abre direto. Se o botão **Novo produto** não funciona, falta liberar a tela **Produtos** no seu perfil.

### Já tenho o produto na geladeira, como cadastro sem lançar compra?

Esse é o caso de quem está começando a usar o sistema. Em **Produtos → Novo produto**, escolha **Já tenho em estoque**, preencha nome e preço de venda, informe em **Quantos tem** a quantidade de agora e clique em **Salvar produto**.

O estoque já começa certo e nada entra em Compras.

Se o sistema avisar que o produto já existe, use **Corrigir o saldo** e digite o total que você contou.

### Chegou mercadoria de um produto que já existe, como lanço?

Em **Produtos**, ache o item e clique em **Repor / movimentar estoque**. Deixe em **Compra / reposição**, informe só a quantidade que chegou agora e o **Custo unitário**. O fornecedor é opcional. Clique em **Registrar compra**.

O sistema soma ao saldo atual e guarda em **Gestão → Compras**. O dinheiro só sai do caixa se você marcar **Pagou com dinheiro do caixa?**.

Veio de brinde ou não quer registrar compra? Escolha **Entrada manual (sem compra)**.

Se não aparecer: Esse botão aparece só em produtos com **Controlar estoque** ligado e para quem tem a permissão **Movimentar estoque**. Precisa também de internet.

### Contei o estoque e está diferente, como acerto?

Em **Produtos**, clique em **Repor / movimentar estoque** no item, escolha **Ajustar inventário** e digite em **Novo estoque** a quantidade que você contou. Escreva o motivo e registre.

Esse número substitui o saldo atual, então informe o total contado e não a diferença.

Se não aparecer: Falta a permissão **Movimentar estoque** ou o item não está com **Controlar estoque** ligado.

### Como dou baixa em produto vencido ou quebrado?

Em **Produtos**, clique em **Repor / movimentar estoque** no item e escolha **Perda**, **Vencimento** ou **Saída manual**, conforme o caso. Informe quantidade e motivo e clique em **Registrar movimentação**. Fica tudo no histórico do produto.

Se não aparecer: Falta a permissão **Movimentar estoque** ou o item não está com **Controlar estoque** ligado.

### Como vejo o que está acabando?

Em **Produtos**, use os filtros **Baixo estoque** e **Sem estoque**. O **Dashboard** também mostra **Atenção ao estoque**, e **Relatórios** traz os produtos com estoque baixo.

O alerta segue o **Estoque mínimo** de cada produto, que você define no cadastro.

### Onde vejo as movimentações de um produto?

Em **Produtos**, clique em **Repor / movimentar estoque** no item. Ao lado aparece o **Histórico recente**, com saldo anterior, alteração, motivo e, nas compras, fornecedor e custo. Para ver mais, clique em **Ver tudo**.

Se não aparecer: Falta a permissão **Movimentar estoque** ou o item não está com **Controlar estoque** ligado.

### O código de barras preenche o cadastro sozinho?

Ajuda bastante. No **Novo produto**, leia ou digite o código e o sistema consulta catálogos abertos para sugerir o nome. Você revisa, coloca o preço e salva.

Nem todo produto está nesses catálogos. Se não achar, é só preencher à mão. O preço nunca vem pronto. E se o código já existir no seu cadastro, aparece **Abrir produto existente**.

### Como mudo o preço de um produto?

Em **Produtos**, clique em **Editar** no item, mude o **Preço de venda (R$)** e salve. Se preencher o custo, o sistema mostra o lucro e a margem estimada. O custo não pode ser maior que o preço de venda.

Para vários de uma vez, use **Edição em massa**.

Se não aparecer: Pode ser permissão: o que cada operador enxerga é definido em **Configurações → Operadores**. Peça para a conta principal ou para um operador Admin conferir o seu acesso.

### Como altero vários produtos de uma vez?

Em **Produtos**, clique em **Edição em massa**. Marque os itens, escolha o que mudar (preço de venda, preço de custo, estoque ou categoria), informe o motivo e clique em **Confirmar alterações**. Antes de salvar, o sistema mostra o que vai mudar.

O valor digitado é o mesmo para todos os selecionados. Ele não aplica porcentagem de aumento.

Se não aparecer: A **Edição em massa** precisa da permissão **Editar produtos em massa**, que por padrão só o perfil Admin recebe.

### Como crio categorias e subcategorias?

Em **Produtos**, clique em **Gerenciar categorias**. Escolha o tipo de item, diga se é **Categoria** ou **Subcategoria**, digite o nome e clique em **Cadastrar**. Subcategoria precisa de uma categoria principal.

Você pode editar, desativar e reativar. Para excluir, transfira antes os itens que estão nela.

Se não aparecer: O botão depende de o recurso estar ativo para a sua empresa e do seu acesso a **Produtos**. Se você é a conta principal e ele não aparece, fale com o suporte.

### Como cadastro um serviço ou taxa?

Em **Produtos**, clique em **Novo produto** e troque o **Tipo** para Serviço, Taxa ou Outro item. Informe nome e preço e salve. Eles ficam nas abas **Serviços** e **Taxas e outros** e podem ser vendidos no Caixa como qualquer item, sem baixar estoque.

Se não aparecer: Se a aba não aparece na tela, abra **Gerenciar categorias** e marque o que quer ver em **Abas visíveis neste navegador**.

### Como faço um combo?

Em **Novo produto**, escolha a categoria Combos. Aparece **Itens do combo**: clique em **Adicionar item**, selecione produtos já cadastrados e a quantidade de cada um. Defina o preço do combo e salve.

Se não aparecer: Os combos dependem do tipo de negócio. Se a categoria Combos não aparece no cadastro, fale com o suporte para a gente verificar a sua empresa.

### Como coloco um produto nos rápidos do Caixa?

Edite o item em **Produtos** e ligue **Mostrar nos produtos rápidos**. Ele passa a aparecer como botão no Caixa. No Modo Balcão, os botões ficam escondidos até você clicar em **Mostrar rápidos**.

### Como excluo ou desativo um produto?

O mais seguro é desativar: edite o item em **Produtos** e desligue **Item ativo**. Ele some do Caixa e o cadastro continua guardado para quando você precisar.

Se foi cadastrado por engano, use **Excluir** no item. Essa remoção é permanente.

Se não aparecer: Pode ser permissão: o que cada operador enxerga é definido em **Configurações → Operadores**. Peça para a conta principal ou para um operador Admin conferir o seu acesso.

### O produto não aparece no Caixa, por quê?

Confira nesta ordem:
1. Em **Produtos**, busque o item e veja se **Item ativo** está ligado. Item inativo não vai para o Caixa.
2. Veja se o código no cadastro é igual ao da embalagem.
3. Se você acabou de cadastrar, recarregue o **Caixa / PDV**.
4. Com leitor, teste em um bloco de notas. Se o número não aparecer lá, o problema é no leitor ou no cabo.

Se estiver tudo certo e ele continuar sem aparecer, chame o suporte.

### O estoque baixa sozinho quando vendo?

Baixa sim. Ao finalizar a venda, o sistema tira a quantidade dos produtos com **Controlar estoque** ligado. Na comanda, o item fica reservado enquanto ela está aberta e a baixa acontece no fechamento. Se a venda for estornada, o estoque volta.

### Dá para copiar um produto parecido?

Dá sim. Em **Produtos**, clique em **Duplicar** no item. Abre um cadastro novo já preenchido, é só ajustar nome, código e preço e salvar.

### Como cadastro um fornecedor?

Em **Cadastros → Fornecedores**, clique em **Novo fornecedor**. Só o nome é obrigatório. Dá para incluir categoria, CNPJ ou CPF, contato, WhatsApp, e-mail e observações.

Para parar de usar um fornecedor sem perder o histórico, edite e desmarque **Fornecedor ativo**.

Se não aparecer: **Fornecedores** e **Compras** seguem o acesso à tela **Produtos**. Se o seu perfil não tem essa tela liberada, eles não abrem.

### Como chamo o fornecedor no WhatsApp?

Em **Cadastros → Fornecedores**, o cartão do fornecedor tem os botões de WhatsApp e e-mail quando esses dados estão preenchidos. Eles abrem a conversa e você escreve o pedido por lá.

### Onde vejo o que comprei e quanto custou?

Abra **Gestão → Compras**. Veja por dia, **Este mês**, **Últimos 90 dias** ou um **Período** seu, e filtre por fornecedor, produto ou categoria. A tela mostra total, evolução, compras por fornecedor e, para cada produto, último custo, custo médio, variação e menor custo.

Para um produto só, use **Histórico de compras** no próprio item. Entradas sem custo ficam fora dos totais.

Se não aparecer: **Compras** segue o acesso à tela **Produtos**. Peça para a conta principal conferir em **Configurações → Operadores**.

### A compra desconta do caixa?

Só se você quiser. Normalmente a compra atualiza apenas o estoque e o histórico de custos. Se você pagou com dinheiro da gaveta, marque **Pagou com dinheiro do caixa?** antes de clicar em **Registrar compra**: a sangria é lançada junto, com o fornecedor no motivo, e o fechamento bate.

A opção começa sempre desmarcada. Se depois você cancelar a sangria no Caixa, a compra e o estoque continuam registrados.

Se não aparecer: **Pagou com dinheiro do caixa?** precisa de caixa aberto e da permissão **Registrar sangria**. Ela também só vale para compra, não para entrada manual.

### Como cadastro um cliente?

Em **Cadastros → Clientes**, clique em **Novo Cliente**. Só o nome é obrigatório. Coloque o telefone com DDD e uma observação, se quiser.

Marque **Cliente autorizou receber promoções e convites por WhatsApp** apenas se a pessoa realmente autorizou. Sem isso, ela não entra nas campanhas.

Se não aparecer: Pode ser permissão: o que cada operador enxerga é definido em **Configurações → Operadores**. Peça para a conta principal ou para um operador Admin conferir o seu acesso.

### Como edito ou removo um cliente?

Em **Clientes**, busque por nome ou telefone. No cartão da pessoa há botões para chamar no WhatsApp, **Editar** e **Remover**. Se trocar o número, confirme de novo a autorização para receber mensagens.

Se não aparecer: Pode ser permissão: o que cada operador enxerga é definido em **Configurações → Operadores**. Peça para a conta principal ou para um operador Admin conferir o seu acesso.

### Como mando uma promoção pelo WhatsApp?

Em **Clientes**, clique em **Campanhas WhatsApp**. Escolha o tipo, escreva a oferta e as condições, selecione os contatos autorizados e clique em **Revisar campanha**.

Depois escolha a forma de envio. **Envio manual, conversa por conversa** abre cada WhatsApp para você enviar. **Envio em massa** manda para todos, mas só funciona se a integração do WhatsApp estiver configurada para a sua empresa.

Se não aparecer: O botão **Campanhas WhatsApp** aparece só na conta principal. Se o que está apagado é o **Envio em massa**, leia o aviso logo abaixo de **Forma de envio**: ele diz o motivo, e o suporte ajuda a configurar.

### Como sei se a campanha foi enviada?

Em **Clientes → Campanhas WhatsApp**, clique em **Consultar último disparo**. Ele mostra o resultado de cada contato. Se o envio parou no meio, dá para retomar os pendentes por ali.

Um detalhe: aceita pelo provedor quer dizer que o WhatsApp recebeu o pedido, mas ainda não garante que a pessoa recebeu. Confira antes de mandar de novo.

### O que mostra o Dashboard?

É o resumo do negócio. Em **Período** você escolhe hoje, semanal, mensal ou datas suas, e vê **Recebimentos**, **Total de Vendas**, **Ticket Médio**, **Lucro Bruto**, **Pagamentos no período** e **Últimas vendas**. **Compras no período** é só informativo: não desconta dos recebimentos nem do lucro. Também avisa quando tem estoque baixo.

Se não aparecer: Pode ser permissão: o que cada operador enxerga é definido em **Configurações → Operadores**. Peça para a conta principal ou para um operador Admin conferir o seu acesso.

### Como o lucro bruto é calculado?

Lucro bruto é o valor vendido menos o custo dos itens. Ele depende do **Preço de custo (R$)** no cadastro: produto sem custo faz o lucro parecer maior do que é. Despesas como aluguel, luz e salário não entram na conta.

Ticket médio é o total vendido dividido pelo número de vendas.

### Por que os números das telas não batem?

Primeiro confira se as duas telas estão no mesmo período. Em **Relatórios**, **Mensal** são os últimos 30 dias, não o mês do calendário.

Outro ponto: recebimentos contam no dia em que o dinheiro entrou, inclusive parciais de comanda. Já itens, lucro e ticket contam no dia em que a venda foi fechada. Uma comanda paga em dois dias aparece diferente em cada número.

Se estiver no mesmo período e mesmo assim não fechar, chame o suporte com os dois valores.

### Como tiro um relatório?

Abra **Gestão → Relatórios** e escolha o período, ou preencha as duas datas e clique em **Filtrar**. A tela já mostra recebimentos, lucro, formas de pagamento, itens mais vendidos e mais lucrativos.

Para baixar, clique em **Exportar PDF** ou **Exportar Excel**, escolha o tipo e clique em **Gerar relatório**. Tem **Completo**, **Financeiro**, **Vendas e produtos**, **Compras e fornecedores** e, para arenas, **Controle de jogos**.

Se não aparecer: **Relatórios** depende da tela liberada no seu perfil. Se o PDF não abriu, libere os pop-ups do navegador.

### Como vejo os produtos mais vendidos?

Em **Relatórios**, escolha o período e veja **Itens mais vendidos** e **Itens mais lucrativos**. O gráfico **Vendas por hora** mostra os horários de maior movimento.

### Tem relatório de compras por fornecedor?

Tem sim. Em **Relatórios**, escolha o período, clique em **Exportar PDF** ou **Exportar Excel** e marque **Compras e fornecedores**. Dá para gerar de um fornecedor só ou de todos.

Se não aparecer: Esse tipo exige acesso às telas **Produtos** e **Relatórios**, e precisa de internet.

### Tem relatório de estoque?

Um relatório com o saldo de todos os produtos ainda não existe. O que você tem hoje: o relatório **Completo** traz os itens com estoque baixo, e em **Produtos** dá para filtrar **Baixo estoque** e **Sem estoque** e ordenar por quantidade.

### Como cadastro um funcionário?

Em **Configurações → Operadores**, clique em **Novo operador**. Informe nome, usuário, senha interna e perfil, e salve. A pessoa não precisa de e-mail: ela entra por **Trocar operador**, no menu da foto no topo.

Depois confira o que ela pode fazer no botão **Permissões**.

Se não aparecer: Só a conta principal e quem tem a tela **Configurações** com a permissão **Configurar empresa e operadores** conseguem cadastrar.

### Como troco de operador?

Clique na foto no canto do topo e em **Trocar operador**. Escolha o nome e digite a senha interna. Para voltar à conta principal, faça o mesmo caminho e use a senha da conta principal.

Troque sempre que mudar a pessoa no caixa, para cada registro ficar no nome certo.

### O operador esqueceu a senha, o que faço?

Com a conta principal, abra **Configurações → Operadores**, clique em **Editar** no operador, digite a nova senha e salve. As permissões dele continuam como estavam.

Se aparecer "Operador, senha ou status inválido", a senha está errada ou o operador foi inativado.

### Qual a diferença entre os perfis?

Cada perfil já vem com telas liberadas:
**Admin**: acesso completo.
**Gerente**: todas as telas, menos Configurações, e já pode mexer no estoque e fazer sangria.
**Operador**: Dashboard, Caixa, Comandas e Vendas.
**Caixa**: o mesmo do Operador, mais a Agenda.
**Agenda**: Dashboard, Agenda e Clientes.
**Relatórios**: Dashboard, Vendas e Relatórios.

Depois você ajusta cada pessoa nas permissões. Vale conferir desconto e cancelamento de venda no perfil Caixa. Quem não é Admin usa o Caixa no Modo Balcão.

### Como mudo as permissões de um operador?

Em **Configurações → Operadores**, clique em **Permissões** no operador. Em **Telas liberadas** você escolhe o que ele abre e, em **Ações operacionais**, o que ele pode fazer: desconto, cancelar venda, abrir e fechar caixa, sangria, suprimento, estoque e edição em massa. Salve no fim.

Se você trocar o perfil de alguém, as permissões voltam ao padrão do novo perfil. E o Admin tem sempre acesso completo: para limitar a pessoa, escolha outro perfil.

Se não aparecer: Só a conta principal ou um operador com a permissão **Configurar empresa e operadores** consegue alterar.

### Um funcionário saiu, como tiro o acesso?

Em **Configurações → Operadores**, clique em **Inativar** no operador. Se for o que está em uso, troque de operador antes. Ele perde o acesso na hora e você pode reativar depois.

Excluir só vale para quem nunca entrou no sistema. Quem já usou fica inativo, para o histórico continuar mostrando quem fez cada venda.

### Como troco a senha da minha conta?

Clique na foto no topo e em **Alterar Senha**. Você recebe um link por e-mail para criar uma nova. Se está fora do sistema, use **Esqueceu sua senha?** na tela de login. Não chegou? Olhe também o spam.

Nunca me envie sua senha por aqui, nem para o suporte.

Se não aparecer: **Alterar Senha** aparece só na conta principal. Senha de operador é trocada em **Configurações → Operadores**.

### Minha conta está aguardando liberação, e agora?

O acesso é um login só, com o e-mail e a senha da conta principal. Conta nova se cria na tela de login, em **Criar minha conta**, com confirmação por e-mail.

Depois disso, a CRV libera cada conta pessoalmente. Enquanto espera, a tela mostra o botão do WhatsApp e o **Já fui liberado, verificar**. Se aparecer **Acesso pausado**, os dados continuam guardados: fale com a CRV para reativar. Eu não consigo liberar por aqui.

### Como altero os dados da empresa?

Em **Configurações**, clique em **Editar dados**, altere o que precisar e use **Salvar alterações**. Ali também ficam a categoria e o **Tipo de negócio**.

Cuidado com o tipo de negócio: ele define quais módulos aparecem, como Comandas e Agenda. Na dúvida, fale com o suporte antes de trocar.

Se não aparecer: Falta a permissão **Configurar empresa e operadores** ou a tela **Configurações** no seu perfil.

### Como coloco minha logo?

Em **Configurações → Aparência**, clique em **Editar dados** e em **Escolher logo**, selecione uma imagem de até 3 MB e use **Salvar alterações**. PNG com fundo transparente fica melhor.

Se não aparecer: Falta a permissão **Configurar empresa e operadores** ou a tela **Configurações** no seu perfil.

### Como troco o fundo do sistema?

Em **Configurações → Aparência**, clique em **Editar dados**, escolha o **Estilo visual** e use **Salvar alterações**. As opções são **Clássico CRV**, **Gestão**, **Sapphire**, **Imperial** e **Copper**, cada uma com uma imagem para o tema claro e outra para o escuro.

O fundo vale para toda a empresa.

Se não aparecer: Falta a permissão **Configurar empresa e operadores** ou a tela **Configurações** no seu perfil.

### O que mudou na última atualização?

Abra **Configurações → Sobre o sistema**. Ali aparecem a versão que você está usando e as **Novidades desta versão**, além do botão **Falar com o suporte**.

### Como mudo entre tema claro e escuro?

Clique no botão de tema no topo da tela, perto da sua foto. A troca é na hora.

### Como mudo minha foto?

Em **Configurações**, no bloco **Foto do perfil**, clique em **Escolher foto**. Ela fica salva só neste navegador, então em outro aparelho você escolhe de novo.

### Apareceu "Estoque insuficiente", o que faço?

O sistema não vende mais do que o saldo cadastrado. Se o produto está na sua mão, o saldo é que ficou para trás: em **Produtos**, clique em **Repor / movimentar estoque** no item. Use **Compra / reposição** se chegou mercadoria ou **Ajustar inventário** para informar o total que você contou.

Depois volte ao Caixa e finalize. Se o aviso falar em estoque reservado em comandas, o item já foi lançado em comanda aberta. Se for produto que você não quer controlar, edite o item e desligue **Controlar estoque**.

### Apareceu que a comanda mudou em outro atendimento, e agora?

Alguém mexeu nessa comanda em outro aparelho enquanto você estava com ela aberta. O sistema para de propósito, para não cobrar um valor antigo. Feche os detalhes, abra a comanda de novo e confira itens e **Falta pagar** antes de receber.

### O sistema funciona sem internet?

O **Caixa / PDV** funciona, em aparelho que já entrou no sistema com internet. Você pode abrir e fechar o caixa, vender, dividir pagamento, usar comandas, receber jogos já marcados e mensalidades, e lançar sangria e suprimento. Tudo fica salvo neste aparelho e sobe sozinho quando a conexão voltar.

Precisam de internet: entrar no sistema pela primeira vez no aparelho, trocar de conta, criar ou editar jogos, estornar, cancelar e as outras telas, como **Agenda**, **Produtos** e **Relatórios**. Pix e cartão dependem também do banco e da maquininha.

Enquanto houver pendência, não limpe os dados do navegador: essas vendas ainda estão só neste aparelho. Outro aparelho só enxerga depois da sincronização.

### Apareceu falha de sincronização, o que faço?

Nada foi descartado: os registros continuam guardados neste aparelho. Confira a internet, deixe o sistema aberto e espere uma nova tentativa. Não limpe o navegador e não refaça as vendas.

Se aparecer uma venda com **CONFERIR** na descrição, o dinheiro foi registrado, mas algo mudou enquanto o aparelho estava sem internet. Compare com a comanda ou o jogo.

Se o aviso continuar, chame o suporte e diga quantas pendências aparecem no topo da tela.

### Posso usar no celular?

Pode. O CRV PDV funciona pelo navegador no computador, no tablet e no celular, com o mesmo login. Se quiser um ícone na tela, use **Instalar aplicativo**. No celular, o menu abre pelo botão no canto do topo.

Vendas em espera, tema e foto ficam guardados em cada navegador e não passam de um aparelho para o outro.

### Como instalo o aplicativo?

Não é obrigatório: dá para usar direto no navegador, com o seu login. Mas se você quiser o CRV PDV com ícone próprio, no celular ou no computador, clique em **Instalar aplicativo**, no fim do menu ou na tela de login, e siga os passos. Ele abre em janela própria e continua sendo o mesmo sistema.

No iPhone, abra o menu de compartilhar do Safari e escolha **Adicionar à Tela de Início**. Não existe versão na Play Store nem na App Store.

Se não aparecer: O botão **Instalar aplicativo** some quando o aplicativo já está instalado neste aparelho. Procure o ícone do CRV PDV na tela inicial ou na área de trabalho.

### A tela travou ou não carrega, o que faço?

Vamos por partes:
1. Veja se o topo da tela mostra que você está online.
2. Se estava no meio de um pagamento, confira em **Vendas** ou na comanda se ele entrou, antes de repetir.
3. Recarregue a página. O caixa aberto e as vendas já registradas continuam salvos.

Se voltar a acontecer, me conte em qual tela ou chame o suporte com o aviso que apareceu.

### Por onde começo a usar o sistema?

Bora! Uma ordem que funciona bem:
1. Em **Configurações**, confira os dados da empresa e a logo.
2. Em **Produtos**, cadastre o que você vende. O que já está na prateleira entra como **Já tenho em estoque**.
3. Se usa comandas, crie os números em **Cadastros → Comandas**. Se é arena, monte as quadras em **Agenda → Configurar grade**.
4. Cadastre a equipe em **Configurações → Operadores**.
5. Abra o caixa e faça uma venda de teste. Depois dá para estornar, com o caixa ainda aberto.

Quer que eu detalhe algum desses passos?

### Você é uma pessoa ou um robô?

Sou o assistente virtual do CRV PDV, não uma pessoa. Conheço as telas do sistema e te mostro o caminho de cada tarefa. Não vejo os dados da sua empresa e não faço lançamentos por você.

Se eu não souber algo, eu falo e te passo para o suporte da CRV, que é gente de verdade.

### Como falo com o suporte?

Clique em **Falar com suporte CRV**, aqui embaixo. O sistema já monta um resumo com a tela em que você está. Você revisa, completa e envia pelo WhatsApp da CRV.

Para sugestões, também tem **Enviar sugestão** em **Configurações → Sobre o sistema**.

### Outra empresa consegue ver meus dados?

O sistema é multiempresa e cada tela trabalha só com os dados da empresa do seu login. Dentro da sua empresa, você decide o que cada operador abre em **Configurações → Operadores**.

Para perguntas sobre backup, guarda dos dados ou LGPD, prefiro que a CRV te responda direto, para eu não te passar nada pela metade.

### Quanto custa o sistema?

Valores, plano e cobrança do sistema são tratados direto com a CRV. Eu não tenho essa informação aqui e não quero te passar nada errado. Clique em **Falar com suporte CRV** que a equipe responde.

## O que o sistema ainda não faz

### O sistema emite nota fiscal?

Hoje não. O CRV PDV não emite NFC-e, NF-e nem NFS-e. O comprovante que ele imprime não tem valor fiscal. A emissão integrada está nos planos de evolução, mas sem data para eu te prometer.

Por enquanto, continue emitindo pelo meio que você já usa. O que é obrigatório para a sua empresa, confirme com o seu contador.

### Integra com a maquininha?

Ainda não. Você passa o valor na maquininha, espera aprovar e registra no Caixa como **Débito** ou **Crédito**. A integração direta está nos planos de evolução, sem data definida.

### O Pix confirma sozinho?

Não. O sistema não gera QR Code de Pix nem confere o banco. Receba pela sua chave, veja no app do banco se o valor caiu e então registre como **PIX** no Caixa.

### Dá para vender fiado?

Ainda não existe fiado ou conta do cliente. Está previsto para alguns tipos de negócio, sem data definida.

Uma comanda aberta com o nome da pessoa mostra o que falta pagar, mas ela é feita para o atendimento e não controla vencimento nem cobrança. Não finalize como paga uma venda que você não recebeu, porque o caixa vai dar diferença.

### Funciona com balança?

Ainda não integra com balança e não tem venda por peso. As quantidades são inteiras, então dose, porção ou unidade solta precisa de um cadastro próprio, com estoque separado. A balança está nos planos para mercados e padarias, sem data definida.

### Tem controle de mesas e cozinha?

Hoje não tem mapa de mesas, função de garçom nem impressão de pedido na cozinha. O que resolve em boa parte dos casos é a comanda: em **Gerar Lote**, use o prefixo MESA- e cada mesa vira uma comanda. Mesas e garçom estão nos planos, sem data definida.

### Tem delivery ou iFood?

Ainda não. O sistema não controla entregas nem se conecta com iFood ou outros aplicativos. Delivery está nos planos para lanchonetes e restaurantes, sem data definida.

### Dá para cadastrar tamanho e cor?

Grade de tamanho e cor ainda não existe, está nos planos sem data definida. Por enquanto, cadastre cada variação como um produto, por exemplo "Camiseta azul M". O botão **Duplicar** agiliza bastante.

### Tem caixa cego?

Ainda não. No fechamento, o operador vê o saldo esperado. O caixa cego está nos planos, sem data definida. Se isso te preocupa, tire a permissão **Fechar caixa** do operador e deixe o fechamento com o responsável.

### Tem ordem de serviço?

Ainda não. Você pode cadastrar e vender serviços no Caixa, mas não há ordem de serviço nem agenda para serviços. A **Agenda** atual é feita para quadras e campos. Esses recursos estão nos planos, sem data definida.

### Controla contas a pagar e receber?

Não. O CRV PDV cuida da operação: vendas, caixa, estoque e compras. Ele não controla contas a pagar, contas a receber, boletos nem despesas do mês. Dinheiro que sai da gaveta pode ser registrado em **Sangria / Suprimento**, com o motivo.

### Dá para fazer orçamento para o cliente?

Hoje não tem orçamento nem pré-venda para cliente. No Modo Balcão dá para ver o total dos itens e deixar a venda **Em espera**, mas isso não gera documento e fica só naquela aba.

### Tem cotação com fornecedor?

Na versão atual não há tela de cotação nem pedido de compra. Em **Cadastros → Fornecedores** você chama o fornecedor pelo WhatsApp ou e-mail, e em **Gestão → Compras** compara os custos que já pagou.

### Tem programa de fidelidade ou cashback?

Não tem fidelidade, pontos, cashback, cupom nem aviso de aniversário hoje. Para chamar o cliente de volta, o que existe é **Campanhas WhatsApp**, na tela **Clientes**.

### Dá para importar produtos de uma planilha?

Você não consegue importar planilha nem XML pelas telas do sistema hoje. O cadastro é feito em **Novo produto**, e o código de barras ajuda a preencher o nome. Se a sua lista for grande, fale com o suporte para ver se existe alguma alternativa.

### Dá para mudar o comprovante ou mandar por WhatsApp?

Hoje não. O comprovante tem um modelo só: nome da loja, data, itens, desconto, total e forma de pagamento. Ele não leva CNPJ, endereço nem logo, e o sistema não envia por WhatsApp ou e-mail. Na janela de impressão do navegador, você pode escolher salvar em PDF e mandar o arquivo por conta própria.

### Imprime etiqueta de preço?

Ainda não. O sistema lê código de barras, mas não gera nem imprime etiquetas. Está entre os recursos previstos para operações maiores, sem data definida.

### Avisa quando o produto vai vencer?

Não. O cadastro não tem data de validade nem lote, então o sistema não avisa vencimento. O que dá para fazer é registrar a baixa do que já venceu, em **Repor / movimentar estoque**, opção **Vencimento**.

### O cliente consegue reservar a quadra sozinho?

Hoje não. Os horários são marcados pela sua equipe na **Agenda**, e o sistema não tem página de reserva para clientes nem envia lembrete de jogo. Para divulgar um evento ou campeonato, dá para usar **Campanhas WhatsApp**.

### Tem loja virtual?

Não. O CRV PDV é para a venda no balcão, em comandas e na arena. Não tem loja virtual, link de pagamento nem integração com marketplaces.

### Dá para estornar só um item da venda?

Um produto só, não: o estorno é da venda inteira. O caminho é estornar tudo e lançar uma venda nova só com o que ficou, com o mesmo caixa ainda aberto. Na comanda, dá para estornar um recebimento parcial específico em **Histórico de pagamentos**. No jogo avulso, dá para estornar só um jogador: escolha o nome dele em **O que estornar**.

### Lê código de barras pela câmera?

Pela câmera, ainda não. Use um leitor USB ou Bluetooth que funcione como teclado, ou digite o código. No celular, dá para buscar o produto pelo nome.

### Dá para colocar foto no produto?

Hoje o cadastro de produto não tem foto. Os itens aparecem com nome, categoria e preço.

### Dá para controlar mais de uma loja?

O sistema atende várias empresas, cada uma com o próprio acesso, mas não junta filiais em um painel só nem transfere estoque entre elas. Se você vai abrir outra unidade, fale com a CRV para ver o melhor jeito.

### Registra parcelas do cartão?

O sistema registra que foi no **Crédito**, mas não guarda o número de parcelas, a taxa da maquininha nem quando o dinheiro cai. Parcele na maquininha normalmente e registre o valor total da venda.

### Dá para juntar ou transferir comandas?

Hoje não tem botão para juntar comandas nem transferir itens entre elas. O que dá para fazer é usar **Editar consumo**: remova os itens de uma e lance na outra antes de receber.

### Cobra os 10% do garçom ou couvert sozinho?

O sistema não calcula 10%, gorjeta nem couvert sozinho. Se você cobra um valor fixo, cadastre como Taxa em **Produtos** e lance na comanda como qualquer item. Porcentagem você calcula por fora.

### Tem preço promocional ou de atacado?

Cada produto tem um preço de venda só. Não existe preço de atacado, promoção com data ou happy hour automático. Você pode mudar o preço quando a promoção começar e voltar depois, usar **Desconto** na venda ou cadastrar um item separado para a promoção.

### Dá para aumentar os preços em porcentagem?

Por porcentagem, não. A **Edição em massa** aplica o mesmo valor em reais a todos os itens marcados, então ela serve para produtos que terão o mesmo preço. Para reajustar em porcentagem, mude cada item em **Editar**.

### Monta tabela de campeonato?

Não. Na **Agenda** você marca o horário com o tipo Campeonato e recebe por ele, mas o sistema não monta tabela, chaves, placar nem classificação.

### Calcula comissão ou relatório por vendedor?

Ainda não. Cada venda mostra quem registrou, em **Registrada por**, mas não existe total por vendedor, meta nem cálculo de comissão.

### Controla ponto de funcionário?

Não. O sistema tem operadores com permissões, mas não controla ponto, salário nem folha de pagamento.

### Integra com outros sistemas?

Hoje não existe integração pronta com outros sistemas, bancos, catracas ou agendas externas para você ligar por conta própria. Para o contador, você pode exportar os relatórios em PDF ou Excel. Se precisa de algo específico, conte para o suporte.

### Abre a gaveta de dinheiro?

O sistema não aciona gaveta de dinheiro. A impressão do comprovante usa a janela do navegador e sai na impressora instalada no computador, inclusive térmica, se ela já funcionar nele. Não há impressão automática a cada venda.
