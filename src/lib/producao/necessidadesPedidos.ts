import { analisarAtendimento } from '@/lib/orcamento/atendimentoPedido';
import { fichasDe, prazoDaOrdem, restante, type DadosProducao, type OrdemProducao } from './dadosProducao';

export interface NecessidadePedido {
  pedidoId: string; produtoId: string; unidadeId: string | null; cliente: string;
  /** What still has to be produced: ordered minus stock reserved for it minus open production orders. */
  quantidade: number; pedida: number; doEstoque: number; emProducao: number; detalhe: string;
}
export const idNovaDoPedido = (n: Pick<NecessidadePedido, 'pedidoId' | 'produtoId'>) => `novopedido:${n.pedidoId}:${n.produtoId}`;
const n3 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 3 });

/**
 * Produced items of released customer orders that neither stock nor an open production order covers. Same
 * reservation rule as the order monitor (oldest order first), so both screens agree on what is missing.
 */
export function necessidadesDePedidos(d: DadosProducao): NecessidadePedido[] {
  const produzidos = new Set(d.produzidos.map(p => p.id));
  const pedidos = (d.pedidosAbertos ?? []).map(p => {
    const porProduto = new Map<string, number>();
    for (const i of p.itens) if (produzidos.has(i.produtoId)) porProduto.set(i.produtoId, (porProduto.get(i.produtoId) ?? 0) + Math.max(0, Number(i.quantidade) || 0));
    return { ...p, itens: [...porProduto].map(([produtoId, quantidade]) => ({ produtoId, quantidade, produzido: true })) };
  }).filter(p => p.itens.length);
  if (!pedidos.length) return [];
  const analise = analisarAtendimento(pedidos, d.saldosAcabados ?? [],
    d.ordens.map(o => ({ id: o.id, numero: o.numero, produtoId: o.produto_id, quantidade: restante(o), dataPrevista: o.data_prevista, orcamentoId: o.orcamento_id })), []);
  return pedidos.flatMap(p => (analise.get(p.id)?.itens ?? []).filter(i => i.falta > 1e-9).map(i => {
    const emProducao = i.origens.reduce((t, o) => t + o.quantidade, 0);
    return { pedidoId: p.id, produtoId: i.produtoId, unidadeId: p.unidadeId ?? null, cliente: p.cliente, quantidade: i.falta, pedida: i.quantidade, doEstoque: i.doEstoque, emProducao,
      detalhe: `Pedido pede ${n3(i.quantidade)} · ${n3(i.doEstoque)} em estoque${emProducao ? ` · ${n3(emProducao)} já em produção` : ''} · falta produzir ${n3(i.falta)}` };
  }));
}

/** The data with one unsaved order per uncovered customer item, so the plan can show its dates and raw material. */
export function comPedidosSemOrdem(d: DadosProducao, hoje: string): { dados: DadosProducao; novasOrdens: OrdemProducao[] } {
  const necessidades = necessidadesDePedidos(d);
  if (!necessidades.length) return { dados: d, novasOrdens: [] };
  const fichas = fichasDe(d), conhecidos = new Set(d.pedidos.map(p => p.id));
  const pedidos = [...d.pedidos, ...(d.pedidosAbertos ?? []).filter(p => !conhecidos.has(p.id)).map(p => ({ id: p.id, created_at: p.criado, data_entrega_cliente: p.dataEntregaCliente ?? null, cliente: p.cliente }))];
  const base = { ...d, pedidos };
  const novasOrdens: OrdemProducao[] = necessidades.map(n => {
    const o: OrdemProducao = {
      id: idNovaDoPedido(n), numero: 0, produto_id: n.produtoId, quantidade: n.quantidade, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: hoje, data_necessaria: null,
      status: 'aberta', orcamento_id: n.pedidoId, motivo: 'pedido_cliente', motivo_detalhe: n.detalhe, unidade_id: fichas[n.produtoId]?.unidade_id ?? null, reposicao_unidade_id: null,
      sequencia: Number.MAX_SAFE_INTEGER, sequencia_aprovada: false, maquina_id: null, observacoes: null, created_at: `${hoje}T00:00:00`,
    };
    return { ...o, data_prevista: prazoDaOrdem(base, o, hoje) };
  });
  return { dados: { ...base, ordens: [...d.ordens, ...novasOrdens] }, novasOrdens };
}
