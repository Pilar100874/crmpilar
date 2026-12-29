import { prazoDaLinha, type LinhaAgenda } from './linhasAgenda';
import type { Plano } from './planejamento';

export type OrdenacaoAgenda = 'fila' | 'atrasado' | 'solicitacao' | 'termino';

export const ORDENACOES_AGENDA: { id: OrdenacaoAgenda; rotulo: string }[] = [
  { id: 'fila', rotulo: 'Sequência atual' },
  { id: 'atrasado', rotulo: 'Atrasados primeiro' },
  { id: 'solicitacao', rotulo: 'Data de solicitação' },
  { id: 'termino', rotulo: 'Término provável' },
];

const solicitacaoDaLinha = (l: LinhaAgenda) => l.plano?.dataNecessaria ?? l.prazo ?? l.simulado?.dataNecessaria ?? null;
const terminoDaLinha = (l: LinhaAgenda) => l.plano?.fim ?? l.simulado?.fim ?? null;
const semDataPorUltimo = (a: string | null, b: string | null) => a === b ? 0 : !a ? 1 : !b ? -1 : a.localeCompare(b);
const pesoSituacao = { atrasado: 0, risco: 1, no_prazo: 2, sem_prazo: 3 } as const;

/** Sorts the cards only inside their existing order/replenishment groups; it never changes the real queue. */
export function ordenarLinhasAgenda(linhas: LinhaAgenda[], ordenacao: OrdenacaoAgenda, hoje: string, plano?: Plano): LinhaAgenda[] {
  if (ordenacao === 'fila') return linhas;
  const ordenarGrupo = (grupo: LinhaAgenda[]) => grupo.map((linha, indice) => ({ linha, indice })).sort((a, b) => {
    if (ordenacao === 'atrasado') {
      const pa = prazoDaLinha(a.linha, hoje, plano), pb = prazoDaLinha(b.linha, hoje, plano);
      const situacao = pesoSituacao[pa.situacao] - pesoSituacao[pb.situacao];
      if (situacao) return situacao;
      if (pa.situacao === 'atrasado' && pb.situacao === 'atrasado') return pb.dias - pa.dias || a.indice - b.indice;
      return a.indice - b.indice;
    }
    const data = ordenacao === 'solicitacao' ? solicitacaoDaLinha : terminoDaLinha;
    return semDataPorUltimo(data(a.linha), data(b.linha)) || a.indice - b.indice;
  }).map(x => x.linha);
  return [...ordenarGrupo(linhas.filter(l => !l.reposicao)), ...ordenarGrupo(linhas.filter(l => l.reposicao))];
}
