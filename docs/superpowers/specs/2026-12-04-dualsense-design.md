# Teste de compra do DualSense

Quem acaba de comprar um DualSense padrão precisa descobrir quais funções respondem, quais apresentaram problemas e quais ainda precisam de verificação. O site em português atenderá computador e celular e orientará a conexão por USB ou o pareamento Bluetooth pelo sistema.

## Abordagens

O painel livre facilita investigar uma peça específica. Um guia com repetição por etapa ajuda a concluir a inspeção. A escolha do usuário reúne os dois com um único registro por controle e sessão. Entre um desenho frontal e um controle 3D interativo, escolheu o 3D para representar o aparelho no painel. O [DualSense Studio](https://github.com/SafaElmali/dualsense-studio) serve de referência visual.

## Experiência

O modelo ocupa o centro da tela. A pessoa pode girá-lo com mouse ou toque para ver os gatilhos. Apertar um botão físico ilumina a peça correspondente, mover um analógico desloca sua representação e pressionar um gatilho mostra seu curso. Selecionar uma peça na tela abre o teste específico. O registro de funcionamento exige entrada física ou confirmação de um efeito percebido.

O guia começa por ação explícita, aproveita resultados anteriores, orienta uma ação de cada vez e enquadra a peça em teste. No celular, a instrução e os comandos ficam abaixo do modelo. Uma lista acessível permite selecionar peças por nome, inclusive se o navegador tiver dificuldade para renderizar a cena.

## Cobertura

- Botões de face, direcional, Create, Options, PS, L1/R1, L3/R3, clique do touchpad e botão de mudo. Registrar pressão e soltura quando observáveis.
- L2/R2 e analógicos. Mostrar valores de repouso e curso durante o movimento. Incluir observação dos analógicos soltos para investigar drift. Exibir a medição e permitir repetição. Propomos que a pessoa registre o problema observado, sem diagnóstico automático de defeito por limiar de drift.
- Touchpad e sensores de movimento. Verificar deslocamento de toque, inclinação e rotação conforme os dados acessíveis.
- Barra de luz, indicadores de jogador e de mudo, vibração, efeitos hápticos e resistência dos gatilhos. Acionar cada efeito disponível por tempo limitado e pedir confirmação visual ou tátil. Restaurar os efeitos controláveis ao terminar, cancelar ou sair.
- Microfone, alto-falante e conector de fone. Orientar seleção do dispositivo e confirmação da origem ou saída do áudio. Solicitar acesso ao microfone somente durante o teste. Bateria e carregamento terão indicação quando observáveis. A duração da bateria exige acompanhamento além da sessão.

## Resultado e compatibilidade

Detectar capacidades na sessão e informar o motivo quando o navegador, a conexão, uma permissão ou a falta de um acessório impedir a verificação. Diferenciar pendente, verificado, problema observado e indisponível. A falta de um evento por si só deixa o teste inconclusivo. O resumo identifica medições automáticas e confirmações da pessoa. Cada item permite repetição. Desconectar pausa a coleta e interrompe a sequência. Um novo controle inicia um registro próprio.

## Decisões propostas para a implementação

Usar processamento local, sem conta, e começar pelo DualSense padrão. Priorizar carregamento e interação por toque no celular. Validar licença e atribuição do modelo 3D antes de incorporá-lo. Cabem à implementação a escolha de biblioteca e asset, os adaptadores de hardware e a matriz de compatibilidade verificada com aparelhos reais. Qualificar como experimental qualquer integração sem validação física. A demonstração visual deve ser identificada e manter resultados separados dos testes reais.
