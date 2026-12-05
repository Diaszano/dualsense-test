# Calibração dos analógicos — plano de implementação

> **Para execução:** usar `superpowers:executing-plans` e executar as tarefas em ordem.

**Objetivo:** orientar a calibração de centro e alcance dos dois analógicos e permitir salvar o resultado no DualSense compatível.

**Arquitetura:** isolar o protocolo HID e a máquina de estados da interface. Integrar a sequência ao controle de acesso ao dispositivo e à visualização 3D existentes, mantendo gravação permanente atrás de confirmação explícita.

**Tecnologias:** TypeScript, WebHID, Gamepad API, Three.js, Bun e Vite.

**Especificação:** `docs/superpowers/specs/2026-12-04-calibracao-analogicos-design.md`.

## Restrições globais

- Usar apenas DualSense padrão identificado e conectado por USB; não enviar comandos de calibração por Bluetooth ou a outro modelo.
- Explicar as alterações temporárias e a impossibilidade de cancelar o centro após seu início. Não prometer reversão sem evidência.
- Não gravar permanentemente sem confirmação explícita, nem após erro ou resposta inválida. Nunca inferir sucesso de gravação quando a resposta se perder.
- Preservar resultados dos testes existentes; bloquear comandos concorrentes durante a calibração.
- Conferir protocolo, licença e atribuição em `dualshock-tools/dualshock-tools.github.io`; não executar comandos de calibração em hardware sem autorização específica.

## Pontos de revisão

- Dispositivo desconectado ou substituído durante uma operação: interromper e indicar estado desconhecido.
- Resposta HID curta, inesperada ou ausente: falhar sem avançar nem gravar.
- Dois comandos ou cliques simultâneos: executar apenas uma sequência no dispositivo selecionado.
- Movimentos insuficientes ou fora de ordem: não aprovar a etapa nem avançar.
- Fechar a interface durante o centro: manter a sequência ativa e explicar que precisa ser concluída.

### Tarefa 1: Protocolo HID e identificação

**Arquivos:** criar `src/calibration-hid.ts` e `tests/calibration-hid.test.ts`; consultar `src/hid.ts` e o projeto de referência.

**Interfaces:** criar `CalibrationHid`, instanciado com o dispositivo HID validado, com métodos assíncronos `beginCenter`, `sampleCenter`, `endCenter`, `beginRange`, `endRange` e `save`; cada método retorna `Promise<void>` e rejeita respostas inválidas. Exportar `isCalibrationDevice(device): boolean`.

- [ ] Escrever testes com dispositivo falso que verifiquem identificação USB, comandos e respostas do projeto de referência, incluindo resposta truncada, incorreta, exceção e desconexão. Verificar que nenhuma falha chama `save`.
- [ ] Executar `bun test tests/calibration-hid.test.ts` e confirmar falha pela ausência da implementação.
- [ ] Implementar os relatórios de recurso e validar respostas conforme o protocolo conferido, incluindo a diferença entre o identificador do relatório e seu conteúdo recebido. Não presumir que o sucesso de transporte comprova gravação permanente. Documentar atribuição e licença quando necessário.
- [ ] Executar `bun test tests/calibration-hid.test.ts` e confirmar aprovação.

### Tarefa 2: Fluxo e medições

**Arquivos:** criar `src/calibration.ts` e `tests/calibration.test.ts`.

**Interfaces:** criar `CalibrationSession`, recebendo `CalibrationHid` e leituras normalizadas dos quatro eixos. Expor estado, `start`, `updateAxes`, `advance`, `save` e `leave`, com operações assíncronas serializadas. A interface consulta estado e progresso para renderizar o passo atual.

- [ ] Escrever testes do percurso centro com as quatro direções e solturas na ordem da especificação, seguido por alcance de ambos os analógicos e revisão. Verificar progresso somente com leituras reais suficientes e preservar a medição inicial.
- [ ] Escrever testes para não cancelar o centro em andamento, rejeitar cliques repetidos, rejeitar comandos fora de ordem e sinalizar estado desconhecido após erro ou desconexão. Verificar que sair na revisão não chama `save` e não declara reversão.
- [ ] Executar `bun test tests/calibration.test.ts` e confirmar falha pela ausência da implementação.
- [ ] Implementar a máquina de estados, definindo limiares de movimento e repouso verificáveis, distinguindo aplicação temporária de gravação e exigindo confirmação explícita para `save`.
- [ ] Executar `bun test tests/calibration.test.ts` e confirmar aprovação.

### Tarefa 3: Interface e integração

**Arquivos:** modificar `index.html`, `src/main.ts`, `src/viewer.ts` e `src/style.css`; criar testes de integração em `tests/calibration-ui.test.ts` quando necessário.

**Interfaces:** integrar `CalibrationSession` ao dispositivo HID e às leituras existentes; mostrar instrução, progresso e movimentos no modelo 3D, bem como medições antes e depois e ações de salvar ou sair.

- [ ] Escrever testes com dispositivo simulado para abertura somente com USB compatível, prevenção de concorrência com efeitos e testes, aviso de impossibilidade de cancelar o centro, bloqueio do fechamento durante o centro e retorno à sessão anterior.
- [ ] Executar `bun test tests/calibration-ui.test.ts` e confirmar falha pela ausência da integração.
- [ ] Integrar o fluxo em português à página e ao modelo 3D, com estados de erro e desconexão, acessibilidade por teclado e instruções claras sobre os efeitos temporários e permanentes. Assegurar que o botão salvar exige confirmação e não pode ser acionado duas vezes.
- [ ] Executar `bun test tests/calibration-ui.test.ts`, `bun test` e `bun run build`; confirmar aprovação.

### Tarefa 4: Verificação

**Arquivos:** documentação relevante e arquivos alterados nas tarefas anteriores.

- [ ] Revisar os relatórios e a sequência contra a referência, identificar qualquer comportamento de reconexão ou gravação que não possa ser confirmado e apresentá-lo honestamente na interface.
- [ ] Verificar o fluxo visual em computador e celular com dispositivo simulado, incluindo desconexão e falha no salvamento. Executar `bun test` e `bun run build` e registrar os resultados.
- [ ] Antes de enviar comandos reais que alterem o controle, pedir autorização específica para teste em hardware. Até validar a gravação em um DualSense compatível, não apresentá-la como comprovadamente funcional.
