import { diaDeTrabalho, minutosDoTurno } from './planejamento';
import { calendarioDe, fichasDe, pedidoPrioritario, restante, type AtividadeRotinaProducao, type ConfigProducao, type DadosProducao, type DiaCalendarioProducao, type OrdemProducao } from './dadosProducao';
import type { CicloDia, PessoaDoDia } from './agendaProducao';
import { necessidadesDePedidos } from './necessidadesPedidos';
import { sugerirReposicao, type SugestaoReposicao } from '../../../supabase/functions/_shared/producao/reposicao';

export interface OcupacaoPessoaDia {
  id: string;
  itensProducao: PessoaDoDia['itens'];
  minutosProducao: number;
  atividades: AtividadeRotinaProducao[];
  minutosAvulsos: number;
  capacidade: number;
  minutosLivres: number;
  /** Clock time (HH:MM) when the employee's last production task finishes, or null when free all day. */
  livreAPartirDe: string | null;
}

export interface ResumoTempoLivreDia {
  capacidade: number;
  pessoas: OcupacaoPessoaDia[];
  comTempoLivre: number;
  totalMinutosLivres: number;
}

/** Jobs and machine qualifications keep the person visible in every relevant sector. */
export function setoresDaPessoaNaRotina(pessoa: OcupacaoPessoaDia, dados: Pick<DadosProducao, 'maquinas' | 'habilitados'>): string[] {
  const maquinas = new Map(dados.maquinas.map(m => [m.id, m.setor_id]));
  const ids = new Set<string>();
  for (const { item } of pessoa.itensProducao) { const id = maquinas.get(item.maquinaId); if (id) ids.add(id); }
  for (const a of pessoa.atividades) if (a.setor_id) ids.add(a.setor_id);
  for (const h of dados.habilitados.filter(h => h.usuario_id === pessoa.id)) { const id = maquinas.get(h.maquina_id); if (id) ids.add(id); }
  return [...ids];
}

/** Only filter people, never their jobs or minutes: a person may work in several sectors. */
export function pessoasDaRotinaPorSetor(pessoas: OcupacaoPessoaDia[], dados: Pick<DadosProducao, 'maquinas' | 'habilitados'>, setor: string): OcupacaoPessoaDia[] {
  if (setor === 'todos') return pessoas;
  return pessoas.filter(p => { const ids = setoresDaPessoaNaRotina(p, dados); return setor === 'sem-setor' ? !ids.length : ids.includes(setor); });
}

/** An explicit destination overrides the service's default, without binding the employee to it. */
export function setorDaAtividade(escolhido: string | null | undefined, doServico: string | null | undefined, daVisualizacao: string | null | undefined, setores: { id: string }[]): string | null {
  const id = escolhido || doServico || daVisualizacao;
  return id && setores.some(s => s.id === id) ? id : null;
}

/** Regular shift capacity in minutes on `dia` (0 on days off). */
export function capacidadeTurnoDia(config: ConfigProducao, dia: string, diasCalendario?: DiaCalendarioProducao[]): number {
  const cal = calendarioDe(config, diasCalendario);
  return diaDeTrabalho(cal, dia) ? minutosDoTurno(cal) : 0;
}

/**
 * Daily occupation for every available employee (scheduled on production or completely free, never absent):
 * compares production minutes + assigned ad-hoc activities against the shift capacity.
 */
export function ocupacaoPessoasNoDia(
  ciclo: Pick<CicloDia, 'pessoas' | 'livres' | 'ausentes'>,
  config: ConfigProducao,
  dia: string,
  atividades: AtividadeRotinaProducao[] = [],
  diasCalendario?: DiaCalendarioProducao[],
): ResumoTempoLivreDia {
  const capacidade = capacidadeTurnoDia(config, dia, diasCalendario);
  const ausentes = new Set(ciclo.ausentes);
  const porPessoa = new Map(ciclo.pessoas.map(p => [p.id, p]));
  const atividadesDia = atividades.filter(a => a.data === dia && !ausentes.has(a.funcionario_id));
  const ids = new Set<string>([...ciclo.pessoas.map(p => p.id), ...ciclo.livres, ...atividadesDia.map(a => a.funcionario_id)]);
  const pessoas: OcupacaoPessoaDia[] = [...ids]
    .filter(id => !ausentes.has(id))
    .map(id => {
      const prod = porPessoa.get(id);
      const lista = atividadesDia.filter(a => a.funcionario_id === id);
      const minutosProducao = prod?.minutos ?? 0;
      const minutosAvulsos = lista.reduce((s, a) => s + Math.max(0, Number(a.minutos) || 0), 0);
      const minutosLivres = Math.max(0, Math.round(capacidade - minutosProducao - minutosAvulsos));
      const fins = (prod?.itens ?? []).map(x => x.item.fim).sort();
      const livreAPartirDe = minutosLivres > 0 && fins.length ? fins[fins.length - 1] : null;
      return { id, itensProducao: prod?.itens ?? [], minutosProducao, atividades: lista, minutosAvulsos, capacidade, minutosLivres, livreAPartirDe };
    })
    .sort((a, b) => Number(b.minutosLivres > 0) - Number(a.minutosLivres > 0) || b.minutosLivres - a.minutosLivres || b.minutosProducao - a.minutosProducao || a.id.localeCompare(b.id));
  return {
    capacidade,
    pessoas,
    comTempoLivre: pessoas.filter(p => p.minutosLivres > 0).length,
    totalMinutosLivres: pessoas.reduce((s, p) => s + p.minutosLivres, 0),
  };
}

/**
 * Narrows the whole-day occupation to the people of one sector. Minutes always come from the whole day, so work on
 * machines of other sectors is never shown as free time.
 */
export function ocupacaoDoSetor(geral: ResumoTempoLivreDia, idsDoSetor: Iterable<string>): ResumoTempoLivreDia {
  const ids = new Set(idsDoSetor);
  const pessoas = geral.pessoas.filter(p => ids.has(p.id));
  return {
    capacidade: geral.capacidade,
    pessoas,
    comTempoLivre: pessoas.filter(p => p.minutosLivres > 0).length,
    totalMinutosLivres: pessoas.reduce((s, p) => s + p.minutosLivres, 0),
  };
}

export interface EstoqueMinimoAdiantavel extends SugestaoReposicao {
  percentualAtual: number;
  limitePercentual: number;
  motivoNaoLancado: string;
}

/**
 * Minimum-stock items currently below their unit minimum that do not yet have an order covering the gap
 * because of the automatic replenishment rule (still above `reposicao_limite_percentual` or auto-generation disabled).
 */
export function estoquesMinimosAdiantaveis(d: DadosProducao): EstoqueMinimoAdiantavel[] {
  const fichas = fichasDe(d);
  const unidadeUnica = (produtoId: string) => {
    const u = d.saldosUnidade.filter(s => s.produto_id === produtoId && Number(s.estoque_minimo) > 0);
    return u.length === 1 ? u[0].unidade_id : null;
  };
  const unidadeDoPedido = (o: OrdemProducao) => {
    const pedido = o.orcamento_id ? d.pedidos.find(p => p.id === o.orcamento_id) ?? d.pedidosAbertos?.find(p => p.id === o.orcamento_id) : undefined;
    return pedido && 'unidadeId' in pedido && pedido.unidadeId !== undefined ? pedido.unidadeId ?? unidadeUnica(o.produto_id) : o.unidade_id;
  };
  const abertas = [
    ...d.ordens.filter(o => o.motivo === 'reposicao_estoque' || pedidoPrioritario(o)).map(o => ({ produtoId: o.produto_id, reposicaoUnidadeId: o.reposicao_unidade_id ?? unidadeDoPedido(o), restante: restante(o) })),
    ...necessidadesDePedidos(d).map(n => ({ produtoId: n.produtoId, reposicaoUnidadeId: n.unidadeId ?? unidadeUnica(n.produtoId), restante: n.quantidade })),
  ];
  const saldos = d.saldosUnidade.map(s => ({ produtoId: s.produto_id, unidadeId: s.unidade_id, saldo: Number(s.saldo), minimo: Number(s.estoque_minimo) }));
  const lotes = Object.fromEntries(Object.entries(fichas).map(([id, f]) => [id, f.quantidade_base]));
  const limite = d.config.reposicao_limite_percentual ?? 50;
  const autoLigado = d.config.gerar_ordens_reposicao !== false;

  // Everything below 100% of minimum without an open order covering it.
  const abaixoDoMinimo = sugerirReposicao(saldos, abertas, lotes, d.comprometidos ?? [], 100);
  const regraAutomatica = new Set(
    (autoLigado ? sugerirReposicao(saldos, abertas, lotes, d.comprometidos ?? [], limite) : []).map(s => `${s.produtoId}:${s.unidadeId}`),
  );

  return abaixoDoMinimo
    .filter(s => !regraAutomatica.has(`${s.produtoId}:${s.unidadeId}`))
    .map(s => {
      const considerado = s.saldo - s.comprometido + s.emProducao;
      const percentualAtual = Math.max(0, Math.round((considerado / s.minimo) * 100));
      const motivoNaoLancado = !autoLigado
        ? 'Geração automática de reposição está desligada'
        : `Saldo em ${percentualAtual}% do mínimo (regra automática cria ao atingir ${limite}%)`;
      return { ...s, percentualAtual, limitePercentual: limite, motivoNaoLancado };
    })
    .sort((a, b) => a.percentualAtual - b.percentualAtual || a.produtoId.localeCompare(b.produtoId));
}