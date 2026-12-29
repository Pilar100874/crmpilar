import { montarEntrada, restante, somarPrazo, type DadosProducao } from './dadosProducao';
import { comPedidosSemOrdem } from './necessidadesPedidos';
import { diasEntre, planejar, type BloqueioOrdem } from './planejamento';

export interface PrevisaoEntregaOrcamento {
  precisaProduzir: boolean;
  risco: boolean;
  bloqueado: boolean;
  terminoProducao: string | null;
  dataSugerida: string | null;
  margemDias: number;
  atrasoDias: number;
  motivos: string[];
}

const MOTIVO_BLOQUEIO: Record<BloqueioOrdem, string> = {
  sem_materia: 'falta de matéria-prima',
  sem_ficha: 'produto sem ficha de produção',
  sem_maquina: 'falta de máquina ou operador disponível',
};

/**
 * Simulates the quote's produced items on top of the live PCP queue (read-only) to warn the seller when the
 * requested delivery date is likely to slip and suggest a safer date (production finish + configured margin).
 */
export function avaliarEntregaOrcamento(
  dados: DadosProducao,
  hoje: string,
  itens: { produtoId: string; quantidade: number }[],
  dataEntrega: string,
  opcoes?: { orcamentoId?: string | null; unidadeId?: string | null },
): PrevisaoEntregaOrcamento | null {
  const produzidos = new Set(dados.produzidos.map((p) => p.id));
  const porProduto = new Map<string, number>();
  for (const item of itens) {
    if (!produzidos.has(item.produtoId)) continue;
    const qtd = Math.max(0, Number(item.quantidade) || 0);
    if (qtd > 0) porProduto.set(item.produtoId, (porProduto.get(item.produtoId) ?? 0) + qtd);
  }
  if (!porProduto.size) return null;

  const margemDias = Math.max(0, Math.round(dados.config.margem_entrega_dias ?? 2));
  const pedidoId = opcoes?.orcamentoId || '__simulacao_orcamento__';
  const aberto = dados.pedidosAbertos?.find((p) => p.id === pedidoId);
  const salvo = dados.pedidos.find((p) => p.id === pedidoId);
  const unidadeId = opcoes?.unidadeId ?? aberto?.unidadeId ?? salvo?.unidadeId ?? null;
  const criado = aberto?.criado || salvo?.created_at || `${hoje}T23:59:59`;
  const itensPedido = [...porProduto].map(([produtoId, quantidade]) => ({ produtoId, quantidade }));

  const pedidosAbertos = [
    ...(dados.pedidosAbertos ?? []).filter((p) => p.id !== pedidoId),
    { id: pedidoId, criado, unidadeId, dataEntregaCliente: dataEntrega || null, cliente: 'Pedido atual', itens: itensPedido },
  ];
  const pedidos = [
    ...dados.pedidos.filter((p) => p.id !== pedidoId),
    { id: pedidoId, created_at: criado, data_entrega_cliente: dataEntrega || null, cliente: 'Pedido atual', unidadeId },
  ];

  const { dados: comSimulacao, novasOrdens } = comPedidosSemOrdem({ ...dados, pedidos, pedidosAbertos }, hoje);
  const idsDoPedido = new Set<string>([
    ...dados.ordens.filter((o) => o.orcamento_id === pedidoId && restante(o) > 0).map((o) => o.id),
    ...novasOrdens.filter((o) => o.orcamento_id === pedidoId).map((o) => o.id),
  ]);

  if (!idsDoPedido.size) {
    return { precisaProduzir: false, risco: false, bloqueado: false, terminoProducao: null, dataSugerida: null, margemDias, atrasoDias: 0, motivos: [] };
  }

  const plano = planejar(montarEntrada(comSimulacao, hoje));
  const ordensDoPedido = plano.ordens.filter((o) => idsDoPedido.has(o.id));
  const motivos = new Set<string>();
  let bloqueado = false;
  let terminoProducao: string | null = null;

  for (const o of ordensDoPedido) {
    if (o.bloqueio || !o.fim) {
      bloqueado = true;
      motivos.add(o.bloqueio ? MOTIVO_BLOQUEIO[o.bloqueio] : 'produção sem previsão');
    } else if (!terminoProducao || o.fim > terminoProducao) {
      terminoProducao = o.fim;
    }
  }

  if (bloqueado || !terminoProducao) {
    return { precisaProduzir: true, risco: true, bloqueado: true, terminoProducao: null, dataSugerida: null, margemDias, atrasoDias: 0, motivos: [...motivos] };
  }

  const dataSugerida = somarPrazo(dados.config, terminoProducao, margemDias);
  const atrasa = !!dataEntrega && dataEntrega < dataSugerida;
  const atrasoDias = atrasa ? Math.max(1, diasEntre(dataEntrega, dataSugerida)) : 0;
  if (atrasa) {
    motivos.add(dataEntrega < terminoProducao ? 'produção termina depois da data pedida' : 'prazo sem a margem de entrega configurada');
  }

  return { precisaProduzir: true, risco: atrasa, bloqueado: false, terminoProducao, dataSugerida, margemDias, atrasoDias, motivos: [...motivos] };
}