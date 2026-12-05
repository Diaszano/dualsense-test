# Plano de implementação do teste DualSense 3D

> Para execução por agentes, usar superpowers:subagent-driven-development para revisão por etapa ou superpowers:executing-plans para execução direta.

**Objetivo** — Permitir que quem comprou um DualSense inspecione o controle no navegador e saia com um resultado por função.

**Arquitetura** — A sessão recebe leituras do controle selecionado e confirmações da pessoa. O modelo 3D, o guia e o resumo consultam a mesma sessão. A demonstração usa outra instância.

**Tecnologia proposta** — Bun, já indicado em mise.toml, TypeScript, HTML, CSS e Three.js. Distribuir arquivos estáticos em HTTPS, com modelo e dependências servidos pela própria aplicação.

**Especificação** — [Teste de compra do DualSense](../specs/2026-12-04-dualsense-design.md)

## Restrições gerais

Interface em português, uso local sem conta, DualSense padrão, acesso por computador e celular, USB e Bluetooth. Avaliar recursos individualmente. Identificar integrações sem validação física como experimentais. Manter os dados de áudio na sessão.

## Pontos de atenção na revisão

1. Dois controles do mesmo modelo podem ocupar o mesmo índice em momentos diferentes. Isolar seus resultados.
2. Um botão mantido pressionado antes do teste precisa de um novo ciclo completo.
3. Perda de WebGL precisa preservar resultados e seleção por teclado.
4. Cancelamento durante uma solicitação de permissão precisa descartar a resposta atrasada e liberar recursos.
5. Concluir uma etapa no painel livre deve atualizar o resumo uma única vez e preservar o estado do guia.

## 1. Sessão e entrada física

**Arquivos** — Criar package.json, tsconfig.json, index.html, src/main.ts, src/session.ts, src/gamepad.ts e tests/session.test.ts. Configurar comandos de desenvolvimento, build estático e testes com Bun.

- [ ] Escrever casos para pressão inicial mantida, pressão seguida de soltura, ausência de eventos, dispositivo sem mapeamento reconhecido e troca de controle no mesmo índice. Executar `bun test tests/session.test.ts` e confirmar a falha inicial.
- [ ] Implementar `createSession(deviceId, mode)`, com modos real e demonstração, resultados por função e origem da evidência. Implementar `watchGamepads(onConnect, onFrame, onDisconnect)` com seleção explícita, leitura de botões, gatilhos e eixos e função de encerramento. Usar o mapeamento reconhecido para nomear peças.
- [ ] Exibir instruções USB/Bluetooth, seletor e leituras. Registrar ciclos físicos completos, mostrar repouso e curso dos analógicos e gatilhos e permitir que a pessoa registre suspeita de drift. Uma amostra isolada não determina defeito.
- [ ] Rodar o teste e o build. Confirmar que uma desconexão pausa a sessão e que o próximo dispositivo começa com zero resultados. Registrar a etapa em commit.

## 2. Controle 3D interativo

**Arquivos** — Criar src/viewer.ts, src/parts.ts, src/style.css, assets/dualsense.glb, assets/credits.md e tests/parts.test.ts. Integrar em src/main.ts.

- [ ] Inspecionar um modelo com licença que permita distribuição, documentar autoria e modificações e conferir se botões, gatilhos e analógicos podem se mover individualmente. Preparar as peças e pivôs que faltarem antes de integrar.
- [ ] Criar teste para mapear os identificadores de entrada aos nós reais do GLB, incluindo analógicos e gatilhos distintos. Rodar `bun test tests/parts.test.ts` e verificar falha antes do mapeamento.
- [ ] Implementar `mountViewer(container, onSelect)` com atualização por frame, enquadramento de uma peça e liberação de recursos. Permitir girar com toque ou mouse, distinguir toque de arraste e oferecer lista equivalente por teclado. Perder ou falhar ao criar o contexto gráfico mantém a lista utilizável.
- [ ] Verificar testes, seleção de L2 após girar, animação de pressão e curso, uso em largura de 360 px e perda de contexto com uma sessão em andamento. Registrar em commit.

## 3. Funções especiais, áudio e compatibilidade

**Arquivos** — Criar src/capabilities.ts, src/dualsense-hid.ts, src/audio.ts e tests/capabilities.test.ts. Integrar em src/main.ts.

- [ ] Criar casos para relatórios USB e Bluetooth documentados, relatório truncado, permissão recusada, ausência de acessório e resposta de permissão após cancelamento. Rodar `bun test tests/capabilities.test.ts` e verificar falha inicial.
- [ ] Implementar `probeCapabilities(device)` com disponibilidade e motivo por função. Conferir o protocolo e a licença da referência usada. Associar o canal avançado ao controle selecionado antes de habilitá-lo. Interpretar touchpad, movimento, mudo, bateria e carregamento apenas com formato reconhecido.
- [ ] Implementar `runEffect(device, effect, signal)` com duração limitada, exclusão de efeitos simultâneos e restauração ao concluir, cancelar, ocultar a página ou encerrar a conexão, enquanto houver comunicação. Separar vibração convencional, resposta háptica, luzes e resistência de gatilho. Registrar confirmação da pessoa após cada efeito.
- [ ] Implementar teste de microfone com seleção de entrada e medidor local, tom curto para alto-falante e fone com confirmação do destino. Encerrar trilhas e áudio também após permissão tardia. Mostrar motivo específico quando não houver rota identificável.
- [ ] Rodar a suíte e conferir que recurso inacessível e efeito enviado sem confirmação nunca aparecem como verificados. Registrar em commit.

## 4. Guia, resumo e validação

**Arquivos** — Criar src/guide.ts, tests/guide.test.ts e docs/compatibilidade.md. Completar index.html, src/main.ts e src/style.css.

- [ ] Escrever testes de progresso compartilhado, repetição sem dupla contagem, desconexão durante etapa e isolamento da demonstração. Rodar `bun test tests/guide.test.ts` e confirmar a falha inicial.
- [ ] Implementar `nextPending(session)`. Iniciar o guia por comando explícito, enquadrar a peça, descrever uma ação e permitir pular ou repetir. No celular colocar os comandos sob o modelo. Exibir resultado pendente, verificado, problema observado ou indisponível, com evidência e motivo.
- [ ] Executar `bun test` e `bun run build`. Abrir a versão compilada, completar uma sessão demonstrativa por mouse e teclado e verificar que o resumo real permanece vazio.
- [ ] Em computador e celular, registrar sistema, navegador, USB/Bluetooth e evidências por função em docs/compatibilidade.md. Nas combinações com hardware disponível, exercitar entradas, efeitos e interrupções. Identificar combinações ainda sem ensaio físico e manter o rótulo experimental correspondente. Registrar em commit.
