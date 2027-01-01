import { calendarioDe, type AtividadeRotinaProducao, type ConfigProducao } from './dadosProducao';
import type { OcupacaoPessoaDia } from './tempoLivreRotina';
import type { ItemAgenda } from './agendaProducao';

export type TipoBlocoAgenda = 'producao' | 'atividade' | 'intervalo';
export type PapelNaOp = 'operador' | 'auxiliar';

/** The assigned job is distinct from the employee's machine-operator registration. */
export function rotuloPapelNaOp(papel: PapelNaOp, operadorCadastrado: boolean): string {
  return papel === 'operador' ? 'Operador' : operadorCadastrado ? 'Operador como auxiliar' : 'Auxiliar';
}

export interface BlocoAgendaVisual {
  id: string;
  tipo: TipoBlocoAgenda;
  inicio: number;
  fim: number;
  titulo: string;
  detalhe: string;
  atividade?: AtividadeRotinaProducao;
  conflito?: boolean;
  parte?: ParteAtividade;
  papel?: PapelNaOp;
  maquinaId?: string;
  itemProducao?: ItemAgenda;
}

export interface LinhaAgendaVisual {
  blocos: BlocoAgendaVisual[];
  /** Activities that cannot fit in the shift and need the supervisor to choose a time. */
  semHorario: AtividadeRotinaProducao[];
}

export interface LimitesTurnoVisual {
  inicio: number;
  fim: number;
  intervalo: { inicio: number; fim: number } | null;
}

/** Exact proportional bounds: rounding each edge to a slot makes adjacent orders overlap. */
export function posicaoBlocoNoTurno(inicio: number, fim: number, limites: LimitesTurnoVisual): { esquerda: number; largura: number } {
  const duracao = limites.fim - limites.inicio;
  if (duracao <= 0) return { esquerda: 0, largura: 0 };
  const de = Math.max(limites.inicio, Math.min(limites.fim, inicio));
  const ate = Math.max(de, Math.min(limites.fim, fim));
  return { esquerda: (de - limites.inicio) / duracao * 100, largura: (ate - de) / duracao * 100 };
}

export function minutosDeHora(hora: string | null | undefined): number | null {
  if (!hora || !/^\d{2}:\d{2}/.test(hora)) return null;
  const [h, m] = hora.slice(0, 5).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 24 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function horaDeMinutos(minutos: number): string {
  const total = Math.max(0, Math.min(1440, Math.round(minutos)));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export type BordaAtividade = 'inicio' | 'fim';
export const PASSO_AJUSTE_ATIVIDADE = 15;

/** Converts a horizontal drag on an activity edge into a snapped start/duration change. */
export function calcularAjusteAtividade(inicioAtual: number, fimAtual: number, borda: BordaAtividade, deslocamentoMinutos: number): { inicio: number; minutos: number } {
  const duracaoAtual = Math.max(1, Math.round(fimAtual - inicioAtual));
  const deslocamento = Math.round((Number.isFinite(deslocamentoMinutos) ? deslocamentoMinutos : 0) / PASSO_AJUSTE_ATIVIDADE) * PASSO_AJUSTE_ATIVIDADE;
  const minimo = Math.min(PASSO_AJUSTE_ATIVIDADE, duracaoAtual);
  if (borda === 'inicio') {
    const inicio = Math.min(fimAtual - minimo, inicioAtual + deslocamento);
    return { inicio, minutos: fimAtual - inicio };
  }
  const fim = Math.max(inicioAtual + minimo, fimAtual + deslocamento);
  return { inicio: inicioAtual, minutos: fim - inicioAtual };
}

/** Returns the wall-clock end, keeping the activity's minutes as worked time across the shift break. */
export function fimAtividadeComIntervalo(inicio: number, minutos: number, limites: LimitesTurnoVisual): number {
  const duracao = Math.max(0, Math.round(minutos));
  const pausa = limites.intervalo;
  if (!pausa || inicio >= pausa.fim || inicio + duracao <= pausa.inicio) return inicio + duracao;
  if (inicio >= pausa.inicio) return pausa.fim + duracao;
  const trabalhoAntes = Math.max(0, pausa.inicio - inicio);
  return pausa.fim + Math.max(0, duracao - trabalhoAntes);
}

export type ParteAtividade = 'unica' | 'antes' | 'depois';
export interface ParteAtividadeVisual {
  inicio: number;
  fim: number;
  parte: ParteAtividade;
}

/** Splits the visual block at the break while keeping `minutos` as worked time. */
export function partesAtividade(inicio: number, minutos: number, limites: LimitesTurnoVisual): ParteAtividadeVisual[] {
  const fim = fimAtividadeComIntervalo(inicio, minutos, limites);
  const pausa = limites.intervalo;
  if (!pausa || fim <= pausa.inicio || inicio >= pausa.fim) return [{ inicio, fim, parte: 'unica' }];
  const partes: ParteAtividadeVisual[] = [];
  if (inicio < pausa.inicio) partes.push({ inicio, fim: pausa.inicio, parte: 'antes' });
  if (fim > pausa.fim) partes.push({ inicio: pausa.fim, fim, parte: 'depois' });
  return partes.length ? partes : [{ inicio, fim, parte: 'unica' }];
}

export function limitesDoTurno(config: ConfigProducao): LimitesTurnoVisual {
  const cal = calendarioDe(config);
  const inicio = minutosDeHora(cal.horaInicio) ?? 7 * 60;
  const fim = Math.max(inicio, minutosDeHora(cal.horaFim) ?? 17 * 60);
  const pausa = Math.max(0, Math.round(cal.intervaloMinutos));
  const trabalho = Math.max(0, fim - inicio - pausa);
  const inicioIntervalo = pausa > 0 && trabalho > 0 ? inicio + Math.round(trabalho / 2) : null;
  return {
    inicio,
    fim,
    intervalo: inicioIntervalo === null ? null : { inicio: inicioIntervalo, fim: Math.min(fim, inicioIntervalo + pausa) },
  };
}

/** A loan occupies working time, not the break; its destination is kept in the saved activity title. */
export function cessaoDiaTodo(config: ConfigProducao): { inicio: string; minutos: number } {
  const turno = limitesDoTurno(config);
  return { inicio: horaDeMinutos(turno.inicio), minutos: turno.fim - turno.inicio - (turno.intervalo ? turno.intervalo.fim - turno.intervalo.inicio : 0) };
}

export function destinoDaCessao(titulo: string): string | null {
  return titulo.startsWith('Cedido para: ') ? titulo.slice('Cedido para: '.length) : null;
}

export function horasDoTurno(config: ConfigProducao): number[] {
  const { inicio, fim } = limitesDoTurno(config);
  return Array.from({ length: Math.max(0, Math.ceil((fim - inicio) / 60)) }, (_, i) => inicio + i * 60).filter(h => h < fim);
}

function intervalosLivres(inicio: number, fim: number, ocupados: { inicio: number; fim: number }[]): { inicio: number; fim: number }[] {
  let livres = [{ inicio, fim }];
  for (const bloco of [...ocupados].sort((a, b) => a.inicio - b.inicio)) {
    const proximos: { inicio: number; fim: number }[] = [];
    for (const livre of livres) {
      if (bloco.fim <= livre.inicio || bloco.inicio >= livre.fim) { proximos.push(livre); continue; }
      if (bloco.inicio > livre.inicio) proximos.push({ inicio: livre.inicio, fim: Math.min(livre.fim, bloco.inicio) });
      if (bloco.fim < livre.fim) proximos.push({ inicio: Math.max(livre.inicio, bloco.fim), fim: livre.fim });
    }
    livres = proximos.filter(x => x.fim > x.inicio);
  }
  return livres;
}

/** Builds the visual day for one person, putting legacy activities without a saved time into free gaps. */
export function montarLinhaDoTempo(pessoa: OcupacaoPessoaDia, config: ConfigProducao, nomeMaquina: (id: string) => string = id => id): LinhaAgendaVisual {
  const limites = limitesDoTurno(config);
  const producao: BlocoAgendaVisual[] = pessoa.itensProducao.flatMap(({ item, servico }, i) => {
    // All members of equipe operate, even when they are not the first/responsible member.
    // Support entries carry their assigned service instead of being machine operators.
    const papel: PapelNaOp = item.equipe?.includes(pessoa.id) || servico == null ? 'operador' : 'auxiliar';
    const inicio = minutosDeHora(item.inicio) ?? limites.inicio;
    const fim = minutosDeHora(item.fim) ?? limites.inicio;
    const pausa = limites.intervalo;
    // Production already has a wall-clock end from the plan: remove only the break,
    // never add its duration again or change the quantity/production minutes.
    const trechos = pausa && inicio < pausa.fim && fim > pausa.inicio
      ? [{ inicio, fim: Math.min(fim, pausa.inicio), parte: 'antes' as const }, { inicio: Math.max(inicio, pausa.fim), fim, parte: 'depois' as const }].filter(p => p.fim > p.inicio)
      : [{ inicio, fim, parte: 'unica' as const }];
    return trechos.map(trecho => ({
      id: `producao:${item.ordemId}:${item.etapa}:${item.parte}:${i}:${trecho.parte}`,
      tipo: 'producao' as const,
      ...trecho,
      papel,
      maquinaId: item.maquinaId,
      itemProducao: item,
      titulo: `OP nº ${item.numero}`,
      detalhe: `${nomeMaquina(item.maquinaId)} · ${item.etapa}${papel === 'auxiliar' && servico ? ` · ${servico}` : ''}`,
    }));
  });
  const intervalo: BlocoAgendaVisual[] = limites.intervalo ? [{ id: 'intervalo', tipo: 'intervalo', inicio: limites.intervalo.inicio, fim: limites.intervalo.fim, titulo: 'Intervalo', detalhe: '' }] : [];
  const ocupados = [...producao, ...intervalo];
  const atividades: BlocoAgendaVisual[] = [];
  const semHorario: AtividadeRotinaProducao[] = [];

  for (const atividade of pessoa.atividades) {
    const minutos = Math.max(1, Math.round(Number(atividade.minutos) || 0));
    const explicito = minutosDeHora(atividade.hora_inicio);
    if (explicito !== null) {
      const fim = fimAtividadeComIntervalo(explicito, minutos, limites);
      if (explicito < limites.inicio || fim > limites.fim) { semHorario.push(atividade); continue; }
      const bloco: BlocoAgendaVisual = {
        id: `atividade:${atividade.id}`, tipo: 'atividade', inicio: explicito, fim,
        titulo: atividade.titulo, detalhe: `${minutos} min`, atividade,
        conflito: ocupados.some(x => x.tipo !== 'intervalo' && explicito < x.fim && fim > x.inicio),
      };
      atividades.push(bloco); ocupados.push(bloco); continue;
    }
    const livre = intervalosLivres(limites.inicio, limites.fim, ocupados).find(x => x.fim - x.inicio >= minutos);
    if (!livre) { semHorario.push(atividade); continue; }
    const bloco: BlocoAgendaVisual = {
      id: `atividade:${atividade.id}`, tipo: 'atividade', inicio: livre.inicio, fim: livre.inicio + minutos,
      titulo: atividade.titulo, detalhe: `${minutos} min`, atividade,
    };
    atividades.push(bloco); ocupados.push(bloco);
  }
  return { blocos: [...producao, ...intervalo, ...atividades].sort((a, b) => a.inicio - b.inicio || a.tipo.localeCompare(b.tipo)), semHorario };
}

export type ResultadoEncaixe = { ok: true } | { ok: false; motivo: string; sugestao: string | null };

/** Checks a new position without writing anything, including the shift break and work done in other sectors. */
export function podeAgendar(pessoa: OcupacaoPessoaDia, config: ConfigProducao, inicio: number | null, minutos: number, ignorarAtividadeId?: string): ResultadoEncaixe {
  const limites = limitesDoTurno(config);
  if (pessoa.capacidade <= 0) return { ok: false, motivo: 'Não há turno de trabalho configurado para este dia.', sugestao: null };
  if (inicio === null || !Number.isFinite(inicio) || !Number.isFinite(minutos) || minutos <= 0) return { ok: false, motivo: 'Informe um horário e uma duração válidos.', sugestao: null };
  const intervalo = limites.intervalo;
  if (intervalo && inicio >= intervalo.inicio && inicio < intervalo.fim) return { ok: false, motivo: 'O início não pode ficar dentro do intervalo.', sugestao: horaDeMinutos(intervalo.fim) };
  const fim = fimAtividadeComIntervalo(inicio, minutos, limites);
  if (inicio < limites.inicio || fim > limites.fim) return { ok: false, motivo: `A atividade precisa ficar entre ${horaDeMinutos(limites.inicio)} e ${horaDeMinutos(limites.fim)}.`, sugestao: null };
  const linha = montarLinhaDoTempo(pessoa, config);
  const ocupados = linha.blocos.filter(b => b.id !== `atividade:${ignorarAtividadeId ?? ''}` && b.tipo !== 'intervalo');
  const conflita = (de: number, ate: number) => ocupados.some(b => de < b.fim && ate > b.inicio);
  if (!conflita(inicio, fim)) return { ok: true };
  let sugestao: string | null = null;
  const primeiro = Math.max(limites.inicio, Math.ceil(inicio / 15) * 15);
  for (let de = primeiro; de < limites.fim; de += 15) {
    if (intervalo && de >= intervalo.inicio && de < intervalo.fim) continue;
    const ate = fimAtividadeComIntervalo(de, minutos, limites);
    if (ate > limites.fim) break;
    if (!conflita(de, ate)) { sugestao = horaDeMinutos(de); break; }
  }
  return { ok: false, motivo: 'Esse horário cruza com produção ou outra atividade.', sugestao };
}
