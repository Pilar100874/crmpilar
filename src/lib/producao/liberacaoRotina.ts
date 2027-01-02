import { agendaProducao, cicloDoDia, type CicloDia } from './agendaProducao';
import { montarEntrada, rotinaAtivaNoDia, type AtividadeRotinaProducao, type AuxilioAdiadoProducao, type ConfigProducao, type DadosProducao, type DiaCalendarioProducao } from './dadosProducao';
import { diaDaSemana, planejar } from './planejamento';
import { ocupacaoPessoasNoDia, type OcupacaoPessoaDia } from './tempoLivreRotina';

/** Leftover minutes below this are rounding of the plan, not idle time the supervisor has to assign. */
export const TOLERANCIA_TEMPO_LIVRE_MIN = 30;

export interface EquipeIncompleta {
  ordemId: string; numero: number; produtoId: string; maquinaId: string; etapa: string; inicio: string; fim: string;
  /** People still missing in the service, helpers included. */
  faltam: number; faltamAjudantes: number;
}
export interface PendenciasLiberacao {
  equipe: EquipeIncompleta[];
  /** Services running without their helpers because the helper work was left for later. */
  equipeAdiada: (EquipeIncompleta & { auxilio: AuxilioAdiadoProducao })[];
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
  adiados: AuxilioAdiadoProducao[] = [],
  diasCalendario?: DiaCalendarioProducao[],
): PendenciasLiberacao {
  if (diasCalendario?.some(d => d.data === dia && !d.ativo)) {
    return { equipe: [], equipeAdiada: [], tempoLivre: [], minutosLivres: 0, liberavel: true };
  }
  const equipe: EquipeIncompleta[] = [], equipeAdiada: PendenciasLiberacao['equipeAdiada'] = [];
  for (const i of ciclo.itens) {
    if (!(i.faltamPessoas > 0)) continue;
    const x = { ordemId: i.ordemId, numero: i.numero, produtoId: i.produtoId, maquinaId: i.maquinaId, etapa: i.etapa, inicio: i.inicio, fim: i.fim, faltam: i.faltamPessoas, faltamAjudantes: i.faltamAjudantes ?? 0 };
    // Leaving the helper work for later settles only the missing helpers: a missing operator still blocks the day.
    const auxilio = x.faltamAjudantes > 0 ? adiados.find(a => a.data === dia && a.ordem_id === x.ordemId && a.maquina_id === x.maquinaId && a.etapa === x.etapa) : undefined;
    if (!auxilio) equipe.push(x);
    else if (x.faltam > x.faltamAjudantes) equipe.push({ ...x, faltam: x.faltam - x.faltamAjudantes, faltamAjudantes: 0 });
    else equipeAdiada.push({ ...x, auxilio });
  }
  const tempoLivre = ocupacaoPessoasNoDia(ciclo, config, dia, atividades, diasCalendario).pessoas.filter(p => p.minutosLivres >= TOLERANCIA_TEMPO_LIVRE_MIN);
  return { equipe, equipeAdiada, tempoLivre, minutosLivres: tempoLivre.reduce((s, p) => s + p.minutosLivres, 0), liberavel: !equipe.length && !tempoLivre.length };
}

/** Same check straight from the production data, for screens that do not hold the day's cycle. */
export function pendenciasDoDia(dados: DadosProducao, hoje: string, dia: string): PendenciasLiberacao {
  const e = montarEntrada(dados, hoje);
  return pendenciasDaLiberacao(cicloDoDia(agendaProducao(planejar(e), e), e, dia, dados.requisicoes), dados.config, dia, dados.atividadesRotina ?? [], dados.auxiliosAdiados ?? [], dados.diasCalendario);
}

type Liberacao = NonNullable<DadosProducao['diasAprovados']>[number];

/** A day only counts as released after the supervisor ran its daily opening; rows approved by hand (legacy) keep counting. */
export const liberacaoConferida = (a?: Pick<Liberacao, 'automatico' | 'conferido_em'> | null): boolean => !!a && (!a.automatico || !!a.conferido_em);

/** Today's release that is actually in force, or undefined while the daily opening was not done. */
export const liberacaoDeHoje = (dados: Pick<DadosProducao, 'diasAprovados'>, hoje: string): Liberacao | undefined => {
  const a = (dados.diasAprovados ?? []).find(x => x.data === hoje);
  return liberacaoConferida(a) ? a : undefined;
};

/** The daily opening is owed on work days and on any day with planned services, until it is done. */
export const aberturaPendente = (
  dados: Pick<DadosProducao, 'diasAprovados' | 'config'> & Partial<Pick<DadosProducao, 'diasCalendario' | 'horasExtras'>>,
  hoje: string,
  servicosNoDia: number,
): boolean => {
  const status = rotinaAtivaNoDia(dados, hoje);
  if (status.motivo === 'desativada_usuario') return false;
  return !liberacaoDeHoje(dados, hoje) && (servicosNoDia > 0 || status.ativa);
};
