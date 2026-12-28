import { analisarAtendimento, type CompraEntrada, type ItemAnalisado } from '@/lib/orcamento/atendimentoPedido';
import { necessidades, type ColetaFeita, type EstoqueEndereco, type PedidoPicking } from './picking';
import type { OrdemProducaoAberta } from './previsaoProducao';

export interface EntradaSituacaoSeparacao {
  pedidos: PedidoPicking[];
  coletas: ColetaFeita[];
  estoque: EstoqueEndereco[];
  producao?: OrdemProducaoAberta[];
  compras?: CompraEntrada[];
  /** Order creation dates, used to reserve stock for the oldest order first. */
  criados?: Record<string, string>;
  /** When chosen, only stock in these deposits can be promised to the operator. */
  depositos?: string[];
}

/** What the operator reads when an order cannot be finalized because of an item still being produced. */
export const AVISO_AGUARDA_PRODUCAO = 'Item em produção: a separação só pode ser finalizada quando ele estiver disponível para separar.';
/**
 * An in-house item whose pending quantity is not all in stock yet. The rest of the order may be picked,
 * but this item is never closed with less and its order is not finalized without it
 * (the database repeats the rule in estoque_item_aguarda_producao).
 */
export const aguardaProducao = (item: Pick<ItemAnalisado, 'situacao'> | undefined, produzido?: boolean) => !!produzido && !!item && item.situacao !== 'em_estoque';

export const chaveSituacaoSeparacao = (pedidoId: string, produtoId: string) => `${pedidoId}:${produtoId}`;

/**
 * Analyses only what remains to be picked. It shares the monitor's reservation rules:
 * stock is reserved oldest order first, then open production or purchase orders cover the shortage.
 */
export function analisarSituacaoSeparacao({ pedidos, coletas, estoque, producao = [], compras = [], criados = {}, depositos = [] }: EntradaSituacaoSeparacao): Map<string, ItemAnalisado> {
  const pendentes = necessidades(pedidos, coletas);
  const entradas = pedidos.map(pedido => ({
    id: pedido.id,
    criado: criados[pedido.id] ?? '',
    itens: pendentes.filter(f => f.pedidoId === pedido.id).map(falta => {
      const item = pedido.itens.find(i => i.produtoId === falta.produtoId);
      return { produtoId: falta.produtoId, nome: item?.nome, quantidade: falta.quantidade, produzido: !!item?.produzido };
    }),
  })).filter(pedido => pedido.itens.length > 0);

  const saldos = new Map<string, number>();
  for (const endereco of estoque) {
    if (depositos.length && !depositos.includes(endereco.setorId)) continue;
    saldos.set(endereco.produtoId, (saldos.get(endereco.produtoId) ?? 0) + Math.max(0, Number(endereco.quantidade) || 0));
  }

  const analise = analisarAtendimento(
    entradas,
    [...saldos].map(([produtoId, saldo]) => ({ produtoId, saldo })),
    producao.map(ordem => ({
      id: ordem.id ?? `ordem-${ordem.produtoId}-${ordem.numero}`,
      numero: ordem.numero,
      produtoId: ordem.produtoId,
      quantidade: ordem.quantidade,
      dataPrevista: ordem.dataPrevista,
      orcamentoId: ordem.pedidoId,
    })),
    compras,
  );
  const resultado = new Map<string, ItemAnalisado>();
  for (const [pedidoId, pedido] of analise) for (const item of pedido.itens) resultado.set(chaveSituacaoSeparacao(pedidoId, item.produtoId), item);
  return resultado;
}
