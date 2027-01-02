import { agendaProducao, cicloDoDia } from './agendaProducao';
import { montarEntrada, rotinaAtivaNoDia, type DadosProducao } from './dadosProducao';
import { pendenciasDaLiberacao } from './liberacaoRotina';
import { planejar } from './planejamento';

export interface PreparoDoDia {
  dia: string;
  /** What is already saved for the day: absences, machines stopped on it and ad-hoc activities. */
  faltas: number; paradas: number; atividades: number;
  servicos: number;
  /** Short teams plus employees with unassigned shift time: what the day's opening would still ask for. */
  pendencias: number; pronto: boolean;
  /** True when the date is a weekend without work enabled or was manually disabled by the user. */
  desativado: boolean;
  motivoDesativado: string | null;
}

/** How far each day is already prepared, read from the same plan and release gate the daily opening uses. */
export function preparoDosDias(dados: DadosProducao, hoje: string, dias: string[]): PreparoDoDia[] {
  const e = montarEntrada(dados, hoje), agenda = agendaProducao(planejar(e), e);
  return dias.map(dia => {
    const status = rotinaAtivaNoDia(dados, dia);
    if (!status.ativa) {
      return {
        dia, faltas: 0, paradas: 0, atividades: 0, servicos: 0, pendencias: 0, pronto: true,
        desativado: true, motivoDesativado: status.observacao || (status.motivo === 'fim_de_semana' ? 'Fim de semana' : 'Rotina desativada'),
      };
    }
    const ciclo = cicloDoDia(agenda, e, dia, dados.requisicoes);
    const p = pendenciasDaLiberacao(ciclo, dados.config, dia, dados.atividadesRotina ?? [], dados.auxiliosAdiados ?? [], dados.diasCalendario);
    return {
      dia, faltas: dados.faltas.filter(f => f.data === dia).length, paradas: ciclo.paradas.length,
      atividades: (dados.atividadesRotina ?? []).filter(a => a.data === dia).length,
      servicos: ciclo.itens.length, pendencias: p.equipe.length + p.tempoLivre.length, pronto: p.liberavel,
      desativado: false, motivoDesativado: null,
    };
  });
}
