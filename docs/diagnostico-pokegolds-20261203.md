# Diagnóstico técnico — Golds + Pokémon Adventure

**Data:** 03/12/2026
**Escopo:** site versionado em `gkloja/fabibot` e runtime consultado no servidor SFTP (`connect.js` e `index.js`). Não foram lidos saldos individuais, perfis, sessões, arquivos `.env` ou dados de pagamento.

## Resumo executivo

A integração entre Pokémon e Golds já existe no backend: `resources.golds` e o campo legado `resources.stardust` são aliases da carteira global mantida pelo Gold Empire, e compras/recompensas usam a camada de aplicação de Golds. O problema não era uma rota ausente. Foram confirmados dois defeitos: o Hall da Fama executava hidratação mutável de perfis durante uma consulta pública, e o dispatcher do WhatsApp não definia o grupo corrente como contexto da carteira antes de chamar o motor Pokémon.

A sondagem pública reproduziu a lentidão: `/api/pokemon-adventure/health` respondeu HTTP 200 em aproximadamente 6,27 s; `/api/pokemon-adventure/hall-of-fame?limit=10` não respondeu em 12 s. O código mostra uma causa concreta para corrigir no Hall.

## Causas confirmadas no código

1. **Trabalho síncrono excessivo.** O Hall e o ranking antigo percorriam os arquivos dos treinadores e chamavam `_hydrate` em cada perfil. Essa rotina pode avaliar conquistas, migrar saldos legados e consultar o resumo global da carteira, cujo cálculo percorre saldos de vários grupos. Repetir o resumo por perfil torna a consulta cara.
2. **Efeito colateral financeiro em leitura.** `_hydrate` pode creditar uma migração de Poeira Estelar via Gold Empire e conceder recompensas de conquistas. Como o Hall não persistia a hidratação, chamadas repetidas poderiam repetir esses créditos antes de um fluxo de escrita salvar os marcadores de migração/conquista. Consulta pública de placar não deve alterar perfil nem saldo.
3. **Contexto da carteira no bot.** As rotas autenticadas do site chamam `engine.setGoldContext`, mas o dispatcher do WhatsApp não o fazia antes dos comandos Pokémon. Como o motor é compartilhado, um comando podia consultar o contexto de outro grupo ou não usar o saldo central esperado.
4. **Terminologia antiga.** Respostas do bot apresentavam “Pó Estelar”, embora custos e carteira já estivessem integrados aos Golds. Os campos `stardust` e a rota histórica `/shop/stardust` permanecem como aliases de compatibilidade, não como uma segunda carteira.

A taxa legada é configurável por `POKEMON_GOLD_MIGRATION_RATE`, com padrão de 100 Golds por unidade antiga. Foi mantida sem alteração para não modificar a quantidade creditada sem decisão explícita sobre a taxa.

## Correções locais preparadas

- **Hall e ranking:** projeções somente de leitura, sem `_hydrate`; o ledger é lido uma vez, e o índice aplica as regras originais `geIdsMatchGold` e `gePickBestUserEntry` por grupo, inclusive para IDs com/sem DDI e IDs parciais. O Hall fica em cache por 30 segundos; as respostas ainda mantêm `golds` e `stardust` como aliases iguais.
- **WhatsApp:** o grupo corrente é definido como contexto antes do dispatcher; há comando explícito `pokegolds`, registrado na lista de comandos rastreados, com `pokebolsa` mantido como alias para inventário/recursos. Textos de moeda foram alinhados para Golds sem renomear os identificadores internos legados.
- **Hall no site:** `assets/pokemon-adventure-v10.js` mantém a última resposta válida no navegador, sinaliza que o dado exibido está salvo se a API falhar e reduz o polling de 30 para 60 segundos.

## Validação realizada

- `node --check` passou em `connect.js`, `index.js` e no JavaScript do site.
- `git diff --check` passou no repositório do site.
- Um teste isolado com perfis/carteiras fictícios confirmou snapshot único, soma entre grupos, deduplicação por DDI e ID parcial com o comparador do ledger, cache e ranking sem hidratação. O saldo legado local não foi tratado como saldo central novo e nenhuma função de crédito foi executada.
- O teste não usou dados reais de carteira ou perfil.

## Publicação e pendências

O front-end e este diagnóstico foram commitados e enviados ao branch `main` do GitHub no commit `8363a7f`. A publicação automática no domínio não pôde ser confirmada: a verificação direta do asset retornou HTTP 403. O runtime do bot/API ainda não foi enviado ao SFTP: a conexão ao host foi testada sem senha, mas o servidor não aceitou autenticação por chave SSH. Sem um canal seguro para inserir a senha no terminal, não foi feito backup, upload ou reinício remoto. Portanto, as correções de leitura segura/performance do backend e o contexto de Golds do bot continuam apenas na cópia de revisão local. Para concluir o deploy, habilitar uma chave SSH/SFTP para esse acesso ou realizar o upload assistido e, depois, verificar health/Hall e comandos sem executar compras nem alterar saldos reais.
