import { restante, type DadosProducao } from './dadosProducao';
import { reposicoesSugeridas } from './geracaoAutomatica';
import type { Plano, OrdemPlanejada } from './planejamento';

export interface LinhaAgenda {
  id: string; produtoId: string; cliente: string; reposicao: boolean;
  quantidade: number; numero: number | null; posicao: number | null;
  plano?: OrdemPlanejada; necessidade?: string;
}
/** Read-only union of the actual queue and uncovered stock needs; never schedules or creates orders. */
export function linhasDaAgenda(d: DadosProducao, p: Plano): LinhaAgenda[] {
  const clienteReposicao = (id: string | null) => `Reposição de estoque · Unidade ${d.unidades.find(u => u.id === id)?.nome || 'não informada'}`;
  const linhas: LinhaAgenda[] = p.ordens.flatMap((plano, n) => {
    const o = d.ordens.find(o => o.id === plano.id);
    if (!o) return [];
    const reposicao = o.motivo === 'reposicao_estoque';
    return [{ id: o.id, produtoId: o.produto_id, cliente: reposicao ? clienteReposicao(o.reposicao_unidade_id ?? o.unidade_id) : d.pedidos.find(p => p.id === o.orcamento_id)?.cliente || (o.motivo === 'amostra' ? 'Amostra' : o.motivo === 'uso_interno' ? 'Uso interno' : 'Cliente não informado'), reposicao, quantidade: restante(o), numero: o.numero, posicao: n + 1, plano }];
  });
  return [...linhas, ...reposicoesSugeridas(d).map(s => ({ id: `necessidade:${s.produtoId}:${s.unidadeId}`, produtoId: s.produtoId, cliente: clienteReposicao(s.unidadeId), reposicao: true, quantidade: s.sugerido, numero: null, posicao: null, necessidade: s.detalhe }))];
}
