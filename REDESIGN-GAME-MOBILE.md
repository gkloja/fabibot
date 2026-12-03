# Redesign game mobile Gold Empire

Referência analisada: https://petbtlh.plentifulradish32.chatgpt.site/game

Direção escolhida: transformar Gold Empire de painel financeiro em experiência de jogo mobile, com HUD, mapa de modos, cards de jogo, missão diária, temporada em destaque, menu inferior com microdescrições e estados ativos.

Implementação em golds.html:
- Nova seção `.game-world` com modos Tiger, Foguete, Pesca, Fazenda, Raid, Ranking e Conquistas usando `data-open-game`.
- A temporada `#geSeasonCard` tem prioridade visual no dashboard, nome, progresso, datas e countdown preservados.
- O menu `#geDock` mantém os mesmos `data-dock` e IDs funcionais, mas recebeu rótulos e microdescrições novas.
- A antiga `.arena-zone` fica oculta para evitar duplicação visual; os novos nós de jogo usam o listener delegado existente.
- Login, saldo, compras, Trader, ranking e integração continuam com os IDs existentes.
