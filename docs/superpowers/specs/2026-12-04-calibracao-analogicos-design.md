# Calibração dos analógicos do DualSense

## Objetivo

Permitir que a pessoa ajuste o centro e o alcance dos dois analógicos no próprio controle DualSense padrão, para usar o resultado no PS5 e em outros dispositivos. A experiência é em português e usa o modelo 3D existente para orientar os movimentos.

## Abordagens

Foram consideradas uma calibração guiada completa e calibrações separadas de centro e alcance. O usuário escolheu a sequência completa, que conduz a pessoa pelas duas etapas e apresenta o resultado antes do salvamento permanente.

## Fluxo

1. A pessoa escolhe calibrar os analógicos e conecta o controle por USB com acesso avançado. O site verifica se o dispositivo e a conexão oferecem os comandos necessários e explica a necessidade de manter a conexão durante o processo.
2. O site registra e exibe as leituras iniciais dos dois analógicos. Antes de iniciar, avisa que a calibração de centro não pode ser cancelada depois do início. No centro, orienta movimentos dos dois analógicos para cima e esquerda, cima e direita, baixo e esquerda e baixo e direita, com soltura e amostra após cada movimento. O modelo 3D e as instruções mostram a etapa atual.
3. No alcance, pede que a pessoa gire ambos os analógicos até seus limites e acompanhe o progresso. O site mostra se há medições suficientes para continuar.
4. Ao terminar as etapas, apresenta leituras anteriores e posteriores, com espaço para testar o repouso e o alcance novamente. A pessoa escolhe salvar permanentemente no controle ou sair sem salvar. O botão de salvar não é acionado automaticamente. A interface não promete reverter alterações temporárias sem confirmação do protocolo.
5. O site informa o resultado do salvamento ou da saída e orienta a reconexão necessária. Uma falha ou desconexão interrompe o fluxo e informa qual etapa foi concluída e o estado confirmado; o estado do controle pode ser desconhecido, sem afirmar que dados foram salvos ou revertidos quando isso não puder ser verificado.

## Requisitos técnicos e limites

- Partir do protocolo e dos procedimentos do [DualShock Calibration GUI](https://github.com/dualshock-tools/dualshock-tools.github.io), respeitando sua licença e atribuição. Conferir os detalhes dos relatórios e os comandos de salvamento antes de implementá-los.
- A calibração temporária pode alterar o comportamento do controle antes do salvamento permanente. Explicar isso na interface antes do início, junto com a diferença entre aplicar temporariamente e salvar. Não prometer uma prévia sem efeito no controle.
- Identificar o DualSense padrão compatível, exigir USB e verificar capacidade e respostas dos comandos. Um dispositivo ou versão não reconhecidos devem apresentar motivo e não receber comandos de gravação.
- Coordenar acesso exclusivo ao dispositivo com os testes e efeitos existentes. Permitir cancelar antes do início e sair sem salvar na revisão; não oferecer cancelamento durante a sequência de centro. Impedir operações concorrentes e tratar repetição e desconexão sem enviar comandos a outro controle.
- Nunca salvar após erro, confirmação inválida ou cancelamento. Não iniciar uma segunda gravação enquanto a primeira estiver em andamento. Informar o estado como desconhecido se a confirmação da gravação se perder.
- Preservar as leituras originais e os resultados anteriores do teste na sessão. Exibir leituras reais e nunca atribuir sucesso a simulações.
- Verificar a sequência, cancelamento e respostas inválidas com testes automatizados. Validar em hardware real compatível antes de considerar a gravação permanente pronta para uso.

## Decisões para a implementação

A escolha dos limiares de movimento, duração das medições e detalhes de apresentação fica para o planejamento técnico, baseada no protocolo de referência. A interface de calibração integra a página atual e não exige conta nem envio de dados para servidores.
