import { fichasDe, prazoDaOrdem, restante, type DadosProducao, type OrdemProducao } from './dadosProducao.ts';
import { PRAZO_REPOSICAO_DIAS, reposicoesSugeridas } from './geracaoAutomatica.ts';
import { necessidadesDePedidos } from './necessidadesPedidos.ts';
import { somarDias } from './planejamento.ts';

/** One production order the planner wants created; `visto` is the open quantity of the product it planned with. */
export interface OrdemAGerar {
  produto_id: string; quantidade: number; data: string; orcamento_id: string | null; reposicao_unidade_id: string | null;
  unidade_id: string | null; detalhe: string; visto: number;
}

/**
 * What the automatic planning turns into real orders: produced items of released customer orders that neither
 * stock nor an open order covers and, when the company allows it, minimum-stock replenishments. Dates come from
 * the customer's delivery, the date the supervisor set in "what to produce" or the default lead times. Pure: the
 * server writes the result through producao_gerar_ordens_servico, which skips what another run already created.
 */
export function ordensAGerar(d: DadosProducao, hoje: string): OrdemAGerar[] {
  const fichas = fichasDe(d), ajuste = (id: string) => d.ajustesItens?.find(a => a.item_id === id);
  const visto = (produtoId: string) => d.ordens.reduce((t, o) => t + (o.produto_id === produtoId ? restante(o) : 0), 0);
  // Without a recipe the order could never be planned: it stays listed as a need until the recipe exists.
  const comFicha = (produtoId: string) => !!fichas[produtoId]?.etapas.length;
  // What was noted but not concluded is not in stock yet: an open order still covers its whole quantity,
  // otherwise every partial note would ask for the produced part again.
  const cobertura: DadosProducao = { ...d, ordens: d.ordens.map(o => ({ ...o, quantidade_produzida: 0 })) };
  const lista: OrdemAGerar[] = [];
  if (d.config.gerar_ordens_pedidos !== false) {
    const pedidos = new Map([...d.pedidos.map(p => [p.id, { created_at: p.created_at, data_entrega_cliente: p.data_entrega_cliente }] as const),
      ...(d.pedidosAbertos ?? []).map(p => [p.id, { created_at: p.criado, data_entrega_cliente: p.dataEntregaCliente }] as const)]);
    for (const n of necessidadesDePedidos(cobertura)) {
      if (!comFicha(n.produtoId)) continue;
      const p = pedidos.get(n.pedidoId);
      const virtual = { id: `novopedido:${n.pedidoId}:${n.produtoId}`, orcamento_id: n.pedidoId, data_necessaria: null, created_at: p?.created_at } as OrdemProducao;
      const data = prazoDaOrdem({ ...d, pedidos: [...d.pedidos.filter(x => x.id !== n.pedidoId), { id: n.pedidoId, created_at: p?.created_at, data_entrega_cliente: p?.data_entrega_cliente ?? null, cliente: n.cliente }] }, virtual, hoje);
      lista.push({ produto_id: n.produtoId, quantidade: n.quantidade, data, orcamento_id: n.pedidoId, reposicao_unidade_id: null, unidade_id: fichas[n.produtoId]?.unidade_id ?? null, detalhe: n.detalhe, visto: visto(n.produtoId) });
    }
  }
  if (d.config.gerar_ordens_reposicao !== false) {
    for (const s of reposicoesSugeridas(cobertura)) {
      if (!comFicha(s.produtoId) || !(s.sugerido > 0)) continue;
      lista.push({ produto_id: s.produtoId, quantidade: s.sugerido, data: ajuste(`necessidade:${s.produtoId}:${s.unidadeId}`)?.data_producao ?? somarDias(hoje, PRAZO_REPOSICAO_DIAS), orcamento_id: null, reposicao_unidade_id: s.unidadeId, unidade_id: fichas[s.produtoId]?.unidade_id ?? null, detalhe: s.detalhe, visto: visto(s.produtoId) });
    }
  }
  return lista;
}
