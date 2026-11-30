# Fabi Creator — resultados

## Carteira separada e contrato de comissão — em andamento

- Cada compra confirmada de uma figurinha criada pelo usuário gera comissão de 80% do valor total efetivamente pago.
- A comissão usa centavos e separa `pendingCents`, `availableCents` e `paidCents`; a carteira não pode ser misturada com a carteira de planos/créditos.
- O lançamento é idempotente por pedido e item (`orderId + itemId`) e mantém auditoria da venda.
- A retirada mínima é de R$ 1,00 (100 centavos).
- O código do criador é único, legível e associado ao `creatorId`; o site mostra código, vendas, saldo pendente, disponível, pago e histórico.
- O criador solicita pagamento por mensagem privada para `5521989047220`, com o código; o pedido deve guardar auditoria e estado.
- O serviço real que confirma `/api/figurinhas/verificar-pagamento/:transactionId` e atende `/api/creator` ainda não foi localizado via SFTP; sem ele, não marcar a integração pós-pagamento como concluída.

## Estúdio e vitrine — em andamento

- O site comunica claramente “Crie. Publique. Ganhe.” e “80% por venda”, com retirada mínima de R$ 1,00.
- O estúdio mostra a carteira somente para o criador autenticado e não inventa saldo quando os endpoints não existem.
- Cada figurinha criada pela comunidade tem botão de compartilhamento com fallback de copiar link, além da página pública.
- A vitrine e `figurinhas-loja.html` incentivam autoria, divulgação e acesso ao estúdio.

## Comandos do dono e runtime — pendente de integração no serviço correto

- O dono consulta a conta pelo código em comando privado autorizado, recebendo nome, código, quantidade de criações, vendas, saldo pendente/disponível/pago e total pago.
- O dono baixa/desconta créditos depois do pagamento em comando privado autorizado; o valor não pode exceder o saldo disponível e a operação mantém auditoria.
- A autorização permanece estrita por `numerodono`/listas de JID e número, incluindo `5521989047220`.
- O runtime local recuperou `lib/fabi-creator-claims.cjs`, ausente na cópia anterior, sem alterar dados de produção.

## Critérios de entrega

- Validar JavaScript, HTML e JSON; conferir arredondamento em centavos, mínimo, idempotência, autenticação e compatibilidade do checkout.
- Só fazer commit/push na `main` depois de revisar as mudanças e confirmar o remoto; não declarar publicação sem confirmação real.
