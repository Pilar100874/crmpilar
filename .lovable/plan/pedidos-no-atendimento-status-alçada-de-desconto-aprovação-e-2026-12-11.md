# Pedidos no Atendimento: status, alçada de desconto, aprovação e monitoramento

## O que o usuário passa a ter

### 1. Orçamento no Atendimento
- **Tipo do documento**: seletor com dois tipos, **Orçamento** e **Pedido**. Todo documento nasce como Orçamento; o vendedor muda para Pedido quando o cliente fecha.
- **Ordem de compra do cliente**: campo de texto para o número da ordem de compra.
- **Data de entrega pedida pelo cliente**: campo de data, opcional.
- **Editar o valor do produto**: cada item do carrinho ganha o preço editável. Ao lado aparece o desconto em relação ao preço de tabela e o máximo permitido para o vendedor.
  - Dentro da alçada: segue normal.
  - Fora da alçada: é permitido, mas o item fica marcado e o pedido vai para **Aguardando aprovação**.

### 2. Cadastro de usuário
- Novo campo **Desconto máximo (%)** em cada usuário (padrão 0%, ou seja, só o preço de tabela até ser configurado).

### 3. Cadastro do cliente
- Novo campo **Limite de crédito (R$)** na empresa, junto da situação de crédito que já existe.

### 4. Estágios do pedido
```text
Orçamento -> Aguardando aprovação -> Pedido -> A faturar -> Finalizado
                 (só quando há pendência)
```
Ao mudar o tipo para Pedido, o sistema confere as regras. Sem pendência, vai direto para **Pedido**. Com pendência, vai para **Aguardando aprovação**, guardando os motivos:

| Sinalizador | Quando aparece |
|---|---|
| Comercial: preço abaixo do autorizado | Algum item com desconto acima do máximo do vendedor |
| Frete: regra não atendida | CIF em que o frete no preço mais o frete cobrado não cobrem o custo do frete |
| Financeiro: valores em aberto | Cliente com títulos vencidos em aberto |
| Financeiro: limite de crédito | Títulos em aberto mais o valor do pedido passam do limite, ou cliente sem limite informado, ou bloqueado no financeiro |

### 5. Nova tela "Monitor de Pedidos" (menu Vendas)
Abas por estágio, com quantidade e valor em cada uma:
- **Orçamentos**: lista dos orçamentos em aberto.
- **Aguardando aprovação**: cada linha mostra os sinalizadores coloridos do motivo; **Aprovar** (vira Pedido) ou **Devolver ao vendedor** (volta a Orçamento com observação). Fica registrado quem aprovou e quando.
- **Pedidos**: análise de atendimento por pedido e por item:
  - **Pronto para faturar**: todos os itens com saldo em estoque. Botão para enviar para **A faturar**.
  - **Em produção**: itens produzidos na empresa, com a ordem de produção e a previsão de ficar pronto.
  - **Comprado**: itens sem estoque com pedido de compra, mostrando a data provável de recebimento.
  - **Sem cobertura**: itens sem estoque, sem compra e sem produção, com atalho para criar a compra ou a ordem de produção.
  - Mostra também a ordem de compra do cliente e a data de entrega pedida, destacando quando a previsão passa dessa data.
- **A faturar**: pedidos liberados para emissão da nota.
- **Finalizados**: pedidos concluídos.

### 6. Pedidos de compra (novo, simples)
Tela em Compras: fornecedor, itens com quantidade e **data prevista de recebimento**, situação (aberto, recebido, cancelado). Alimenta a coluna "Comprado" do monitor.

### 7. Ordens de produção (novo, simples)
Tela em Produção: produto, quantidade, **data prevista de conclusão**, situação (aberta, em produção, concluída, cancelada) e, opcionalmente, o pedido que originou. Alimenta a coluna "Em produção" do monitor.

## Definições assumidas (me avise se alguma for diferente)
- Aprovam pedidos: administradores e gestores.
- O saldo em estoque considerado é o da unidade do pedido.
- A reserva de estoque entre pedidos segue a ordem de data: pedidos mais antigos têm prioridade no saldo.
- Receber a compra ou concluir a ordem de produção nesta primeira versão só muda a situação; a entrada no estoque continua pelos lançamentos atuais.
- "A faturar" e "Finalizado" são mudados manualmente no monitor nesta primeira versão.

## Ordem de construção
1. Banco de dados: novos campos e tabelas.
2. Regras de alçada, pendências e análise de atendimento (com testes).
3. Orçamento no Atendimento: tipo, ordem de compra, data de entrega, preço editável.
4. Cadastros: desconto máximo no usuário e limite de crédito no cliente.
5. Pedidos de compra e ordens de produção.
6. Monitor de Pedidos com as cinco abas.
7. Menu, permissões, busca por voz, tutorial do Atendimento e catálogo de regras.

## Detalhes técnicos

### Banco (aditivo, sem remover nada)
- `orcamentos`: `ordem_compra_cliente text`, `data_entrega_cliente date`, `pendencias_aprovacao jsonb default '[]'`, `aprovado_por uuid`, `aprovado_em timestamptz`, `observacao_aprovacao text`. O estágio continua em `etapa` (já existe, a tabela está vazia hoje), com os valores `orcamento | aguardando_aprovacao | pedido | a_faturar | finalizado`; os valores antigos (`negociacao`, `aprovacao_gerencia`) passam a ser lidos como orçamento/aguardando aprovação por um mapeador único.
- `orcamento_itens`: já tem `preco_original`, `preco_unitario` e `desconto`; o preço editado grava em `preco_unitario`, mantendo `preco_original` como tabela.
- `usuarios.desconto_maximo_percentual numeric not null default 0` (0 a 100).
- `empresas.limite_credito numeric` (nulo = não informado).
- Novas tabelas com RLS por estabelecimento e GRANTs: `compras_pedidos`, `compras_pedido_itens` (`produto_id`, `quantidade`, `quantidade_recebida`, `data_prevista`), `producao_ordens` (`produto_id`, `quantidade`, `data_prevista`, `status`, `orcamento_id` opcional).
- Trigger em `orcamentos` que recalcula as pendências no servidor ao entrar em pedido, para o vendedor não conseguir pular a aprovação pela tela; aprovação só por administrador/gestor.

### Código
- `src/lib/orcamento/estagiosPedido.ts`: estágios, rótulos, transições permitidas e mapeamento dos valores antigos.
- `src/lib/orcamento/alcadaDesconto.ts`: desconto do item sobre o preço de tabela e comparação com o máximo do usuário.
- `src/lib/orcamento/pendenciasAprovacao.ts`: gera os sinalizadores (comercial, frete, financeiro) reaproveitando `avaliarFreteCif` e `fiscal_titulos`.
- `src/lib/orcamento/atendimentoPedido.ts`: classifica cada item (em estoque, em produção, comprado, sem cobertura) com `estoque_saldos_unidade`, `producao_ordens` e `compras_pedido_itens`, respeitando a prioridade por data.
- Testes unitários para os quatro arquivos.
- `POSView.tsx` e `MobilePOSLayout.tsx`: seletor de tipo, campos novos e preço editável; `UsuariosCRUD.tsx` e formulário de empresa: campos novos.
- Página `MonitorPedidos.tsx` (rota `/monitor-pedidos`), `PedidosCompra` em Compras e `OrdensProducao` em Produção; entradas em `Layout.tsx`, `menuStructure.ts`, `menus.ts`, `rotasSistema.ts` e `catalogoAtendimento.ts`.
- Ajustar consumidores de `etapa` (`potenciais.ts`, `copilotoAtendimento.ts`, `publicoInteligente.ts`, `PedidosRecebidos.tsx`, `analiseEstoqueFilial.ts`) para o mapeador único.

## Ideias opcionais (fora deste plano)
- Entrada automática no estoque ao receber a compra ou concluir a produção.
- Passar para "Finalizado" automaticamente quando a nota for autorizada.
- Aviso ao aprovador quando um pedido entra em aprovação.
