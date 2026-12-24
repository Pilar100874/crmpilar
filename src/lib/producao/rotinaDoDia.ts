import type { CicloDia } from './agendaProducao';
import type { DadosProducao } from './dadosProducao';

/**
 * Supervisor's day routine: absences, machines, the day's sequence with its team, approval and the notes at the end.
 * Pure helpers; the plan itself always comes from the engine.
 */
export interface ItemAprovado {
  ordemId: string; numero: number; produtoId: string; maquinaId: string; etapa: string;
  /** Clock times, HH:MM. */
  inicio: string; fim: string; quantidade: number;
  /** Operators (the first one is responsible) and support people, as approved. */
  equipe: string[]; apoios: { id: string; servico: string }[];
}
/** What approving a day records: every piece of the day in clock order, with machine, quantity and team. */
export function itensDaAprovacao(ciclo: CicloDia): ItemAprovado[] {
  return ciclo.itens.map(i => ({ ordemId: i.ordemId, numero: i.numero, produtoId: i.produtoId, maquinaId: i.maquinaId, etapa: i.etapa, inicio: i.inicio, fim: i.fim, quantidade: i.quantidade, equipe: i.equipe, apoios: (i.apoios ?? []).map(a => ({ id: a.id, servico: a.servico })) }));
}
/** Approved items as saved; anything malformed is ignored instead of breaking the board. */
export function lerItensAprovados(itens: unknown): ItemAprovado[] {
  return Array.isArray(itens) ? itens.filter(i => i && typeof i.ordemId === 'string' && typeof i.maquinaId === 'string').map(i => ({ ...i, quantidade: Number(i.quantidade) || 0, equipe: Array.isArray(i.equipe) ? i.equipe : [], apoios: Array.isArray(i.apoios) ? i.apoios : [] })) : [];
}

export type SituacaoApontamento = 'aguardando' | 'parcial' | 'apontado';
export interface LinhaFechamento { ordemId: string; numero: number; produtoId: string; maquinaId: string; planejado: number; boa: number; perda: number; situacao: SituacaoApontamento }
/**
 * End of the day: what was approved for each order and machine against what was noted (good and loss).
 * Waiting = nothing noted yet; partial = less good production than approved.
 */
export function fechamentoDoDia(aprovados: ItemAprovado[], apontamentos: { ordem_id: string; maquina_id: string; quantidade_boa: number | string; quantidade_perda: number | string }[]): LinhaFechamento[] {
  const linhas = new Map<string, LinhaFechamento>();
  for (const i of aprovados) {
    const chave = `${i.ordemId}|${i.maquinaId}`, l = linhas.get(chave) ?? { ordemId: i.ordemId, numero: i.numero, produtoId: i.produtoId, maquinaId: i.maquinaId, planejado: 0, boa: 0, perda: 0, situacao: 'aguardando' as SituacaoApontamento };
    l.planejado += i.quantidade; linhas.set(chave, l);
  }
  for (const a of apontamentos) { const l = linhas.get(`${a.ordem_id}|${a.maquina_id}`); if (l) { l.boa += Number(a.quantidade_boa) || 0; l.perda += Number(a.quantidade_perda) || 0; } }
  return [...linhas.values()].map(l => ({ ...l, situacao: l.boa + l.perda <= 0 ? 'aguardando' : l.boa >= l.planejado - 1e-9 ? 'apontado' : 'parcial' }));
}

/** Everyone who works in production: machine operators and support people, once each, by name. */
export function pessoasDaProducao(d: Pick<DadosProducao, 'operadores' | 'ajudantes'>): { id: string; nome: string }[] {
  const mapa = new Map<string, string>();
  for (const p of [...d.operadores, ...(d.ajudantes ?? [])]) if (!mapa.has(p.id)) mapa.set(p.id, p.nome);
  return [...mapa.entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
/** Days between two dates, both included, capped so a typo cannot create hundreds of rows. */
export function diasDoPeriodo(de: string, ate: string, limite = 62): string[] {
  const dias: string[] = [];
  for (let t = Date.parse(de + 'T00:00:00Z'); t <= Date.parse((ate >= de ? ate : de) + 'T00:00:00Z') && dias.length < limite; t += 86400000) dias.push(new Date(t).toISOString().slice(0, 10));
  return dias;
}
