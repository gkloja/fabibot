# Programa Fabi Creator — plano de implementação

## Produto e arquitetura

O Fabi Creator comunica “Crie. Publique. Ganhe.” dentro da vitrine e do estúdio. Cada venda confirmada de uma figurinha criada pela comunidade deve gerar 80% do valor efetivamente pago para o criador, sempre em centavos. A retirada mínima é de R$ 1,00. O criador visualiza código, vendas, saldo pendente, saldo disponível, total já pago e histórico; solicita o pagamento em mensagem privada para 5521989047220 usando o código. O dono consulta e baixa créditos exclusivamente por comandos privados autorizados.

A carteira será um ledger separado da carteira existente de planos/créditos. O registro de comissão é idempotente por `orderId + itemId`, só acontece após confirmação de pagamento, e guarda auditoria de venda, solicitação e baixa. A API do site deve expor carteira autenticada do criador e uma solicitação de pagamento; o runtime do bot deve consumir uma API administrativa protegida para consulta e baixa. Como o serviço que atualmente atende `/api/creator` e `/api/figurinhas` não foi localizado no diretório SFTP disponível, o frontend usará um contrato compatível e tratará endpoint ausente como indisponibilidade explícita, sem simular saldo.

## Estrutura do projeto

- `criar-figurinha.html` e `assets/creator-page.js`: estúdio principal, coleção, código e carteira.
- `figurinhas.html`, `assets/creator-studio.js` e `assets/creator-studio.css`: chamada de ganhos e resumo autenticado no estúdio compacto.
- `figurinhas-loja.html`, `assets/loja.js` e `assets/loja.css`: vitrine comercial e compartilhamento individual.
- `assets/loja-api.js` e `assets/loja-config.js`: normalização de API, sessão, WhatsApp e contrato opcional da carteira.
- Runtime Node/CommonJS: módulo separado de ledger do criador, comandos privados do dono e integração pós-pagamento quando o backend de checkout estiver disponível.

## Design

### Direções consideradas

- **Oficina neon editorial** — 0,06: painel escuro, lima elétrica e roxo profundo para transformar criação em produto.
- **Álbum de figurinhas premium** — 0,04: cartões claros, selos de coleção e foco em autoria.
- **Painel fintech minimalista** — 0,08: números grandes, estados de saldo e auditoria discreta.

Escolha: **Oficina neon editorial**, porque mantém a personalidade já presente na vitrine e torna o ganho visualmente memorável sem parecer uma promessa financeira agressiva.

- **Movimento:** estúdio criativo de áudio com acabamento de dashboard de creator economy.
- **Princípios:** autoria em primeiro plano; números legíveis; incentivo à divulgação; estados financeiros honestos.
- **Cores:** verde-lima para ação e ganho, roxo para descoberta, fundo petróleo para profundidade, âmbar apenas para pendência.
- **Layout:** faixa de promessa no topo, cartão de carteira assimétrico e lista de histórico abaixo; evitar painel genérico de banco.
- **Assinaturas:** ondas de áudio, selo “80% por venda” e código monoespaçado como identidade de resgate.
- **Interação:** cada ação informa o próximo passo; indisponibilidade do backend é apresentada como estado, nunca como saldo zero.
- **Animação:** microelevação, onda lenta e brilho reduzido com `prefers-reduced-motion` respeitado.
- **Tipografia:** hierarquia sans condensada já existente, números em fonte monoespaçada e labels curtas em caixa alta.
- **Essência:** um estúdio onde a comunidade cria reações que viram vitrine e renda; criativo, direto, generoso.
- **Voz:** “Sua ideia também pode render.” e “Publique, compartilhe e acompanhe cada venda.”
- **Marca:** o código do criador e a onda sonora funcionam como selo do programa.
- **Cor proprietária:** verde-lima `#b6ff5b` sobre petróleo `#101a13`.

## Dependências e limites

O checkout atual confirma pedidos por polling em `/api/figurinhas/verificar-pagamento/:transactionId`, mas o serviço responsável não está no runtime baixado. A integração de comissão precisa ser feita no serviço que confirma o pagamento, com lock/gravação atômica e sem modificar a carteira financeira existente. Até esse serviço ser localizado, o código entregue no site deve permanecer compatível e transparente sobre a ausência dos endpoints de carteira.
