# Compatibilidade do teste

A demonstração, os relatórios de entrada sintéticos e os testes automatizados podem ser executados sem controle. Nenhuma combinação de sistema, navegador e transporte foi homologada com DualSense físico nesta implementação.

| Ambiente   | USB                    | Bluetooth              |
| ---------- | ---------------------- | ---------------------- |
| Computador | Ensaio físico pendente | Ensaio físico pendente |
| Celular    | Ensaio físico pendente | Ensaio físico pendente |

O painel lê dispositivos reconhecidos com mapeamento padrão. A conexão avançada usa o DualSense padrão selecionado na permissão WebHID como única fonte daquela sessão. Depende de HTTPS ou localhost e dos relatórios liberados pelo sistema. O teste de vibração usa rumble. O teste háptico multicanal exige selecionar a saída USB do DualSense e o navegador expor quatro canais. As saídas de áudio dependem da rota selecionada no sistema ou no navegador. Os efeitos de iluminação terminam em azul de repouso e indicadores desligados, pois o estado anterior das luzes não é fornecido. O teste de bateria mostra a carga reportada, sem estimar autonomia.
