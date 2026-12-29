import { agendaProducao, cicloDoDia, type CicloDia } from './agendaProducao';
import { montarEntrada, type AtividadeRotinaProducao, type ConfigProducao, type DadosProducao } from './dadosProducao';
import { planejar } from './planejamento';
import { ocupacaoPessoasNoDia, type OcupacaoPessoaDia } from './tempoLivreRotina';

/** Leftover minutes below this are rounding of the plan, not idle time the supervisor has to assign. */
export const TOLERANCIA_TEMPO_LIVRE_MIN = 15;

export interface EquipeIncompleta {
  ordemId: string; numero: number; produtoId: string; maquinaId: string; etapa: string; inicio: string; fim: string;
  /** People still missing in the service, helpers included. */
  faltam: number; faltamAjudantes: number;
}
export interface PendenciasLiberacao {
  equipe: EquipeIncompleta[];
  tempoLivre: OcupacaoPessoaDia[];
  minutosLivres: number;
  /** The day can only be released to production when no team is short and nobody has unassigned shift time. */
  liberavel: boolean;
}

/**
 * What the supervisor still has to settle before a day is released: services with fewer people than the machine
 * asks for, and employees whose shift is not filled by production or assigned ad-hoc activities.
 */
export function pendenciasDaLiberacao(
  ciclo: Pick<CicloDia, 'itens' | 'pessoas' | 'livres' | 'ausentes'>,
  config: ConfigProducao,
  dia: string,
  atividades: AtividadeRotinaProducao[] = [],
): PendenciasLiberacao {
  const equipe = ciclo.itens.filter(i => i.faltamPessoas > 0).map(i => ({ ordemId: i.ordemId, numero: i.numero, produtoId: i.produtoId, maquinaId: i.maquinaId, etapa: i.etapa, inicio: i.inicio, fim: i.fim, faltam: i.faltamPessoas, faltamAjudantes: i.faltamAjudantes ?? 0 }));
  const tempoLivre = ocupacaoPessoasNoDia(ciclo, config, dia, atividades).pessoas.filter(p => p.minutosLivres >= TOLERANCIA_TEMPO_LIVRE_MIN);
  return { equipe, tempoLivre, minutosLivres: tempoLivre.reduce((s, p) => s + p.minutosLivres, 0), liberavel: !equipe.length && !tempoLivre.length };
}

/** Same check straight from the production data, for screens that do not hold the day's cycle. */
export function pendenciasDoDia(dados: DadosProducao, hoje: string, dia: string): PendenciasLiberacao {
  const e = montarEntrada(dados, hoje);
  return pendenciasDaLiberacao(cicloDoDia(agendaProducao(planejar(e), e), e, dia, dados.requisicoes), dados.config, dia, dados.atividadesRotina ?? []);
}
