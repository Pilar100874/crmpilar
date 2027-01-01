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

export interface PessoaApoio { id: string; nome: string; unidade_id: string | null; operador: boolean }
/** Any active employee may support a service; non-machine operators are offered first. */
export function pessoasParaApoio(d: Pick<DadosProducao, 'operadores' | 'ajudantes' | 'funcionarios'>): PessoaApoio[] {
  const operadores = new Set(d.operadores.map(p => p.id));
  const fonte: { id: string; nome: string; unidade_id: string | null; operador_maquina?: boolean }[] = d.funcionarios ?? [
    ...d.operadores.map(p => ({ ...p, unidade_id: null, operador_maquina: true })),
    ...(d.ajudantes ?? []).map(p => ({ ...p, operador_maquina: operadores.has(p.id) })),
  ];
  const mapa = new Map<string, PessoaApoio>();
  for (const p of fonte) if (!mapa.has(p.id)) mapa.set(p.id, { id: p.id, nome: p.nome, unidade_id: p.unidade_id ?? null, operador: p.operador_maquina ?? operadores.has(p.id) });
  return [...mapa.values()].sort((a, b) => Number(a.operador) - Number(b.operador) || a.nome.localeCompare(b.nome, 'pt-BR'));
}
/** Days between two dates, both included, capped so a typo cannot create hundreds of rows. */
export function diasDoPeriodo(de: string, ate: string, limite = 62): string[] {
  const dias: string[] = [];
  for (let t = Date.parse(de + 'T00:00:00Z'); t <= Date.parse((ate >= de ? ate : de) + 'T00:00:00Z') && dias.length < limite; t += 86400000) dias.push(new Date(t).toISOString().slice(0, 10));
  return dias;
}

/**
 * What the day was planned with: absences, stopped machines, manual placements, overtime and the orders that run.
 * When it changes, the released sequence no longer matches the plan and is released again.
 */
export function assinaturaDoDia(d: Pick<DadosProducao, 'faltas' | 'paradas' | 'maquinas' | 'escala' | 'horasExtras'>, dia: string, ciclo: Pick<CicloDia, 'itens'>): string {
  const lista = (v: string[]) => [...new Set(v)].sort().join(',');
  return [
    lista(d.faltas.filter(f => f.data === dia).map(f => f.funcionario_id)),
    lista([...d.paradas.map(p => p.maquina_id), ...d.maquinas.filter(m => m.em_manutencao).map(m => m.id)]),
    lista((d.escala ?? []).filter(x => x.data === dia).map(x => `${x.funcionario_id}>${x.maquina_id}>${x.papel}`)),
    lista(d.horasExtras.filter(h => h.data === dia).map(h => `${h.maquina_id ?? ''}:${h.minutos}`)),
    lista(ciclo.itens.map(i => `${i.ordemId}@${i.maquinaId}`)),
  ].join('|');
}
/**
 * The day's sequence as the system releases it. On a replan in the middle of the day the plan only holds what is
 * still to produce, so what was already noted is added back: the day's goal never shrinks because work was done.
 */
export function itensDaLiberacao(ciclo: CicloDia, anteriores: ItemAprovado[], apontamentos: { ordem_id: string; maquina_id: string; quantidade_boa: number | string }[]): ItemAprovado[] {
  const novos = itensDaAprovacao(ciclo), boa = new Map<string, number>(), chave = (o: string, m: string) => `${o}|${m}`;
  for (const a of apontamentos) boa.set(chave(a.ordem_id, a.maquina_id), (boa.get(chave(a.ordem_id, a.maquina_id)) ?? 0) + (Number(a.quantidade_boa) || 0));
  const somados = new Set<string>();
  for (const i of novos) { const k = chave(i.ordemId, i.maquinaId), feito = boa.get(k) ?? 0; if (feito > 0 && !somados.has(k)) { i.quantidade += feito; somados.add(k); } }
  // Work noted for an order that left today's plan (finished, or moved away) stays in the day's record.
  for (const a of anteriores) { const k = chave(a.ordemId, a.maquinaId), feito = boa.get(k) ?? 0; if (feito > 0 && !somados.has(k)) { novos.push({ ...a, quantidade: feito }); somados.add(k); } }
  return novos;
}

export interface MetaMaquina { maquinaId: string; planejado: number; boa: number; perda: number; /** % of the goal reached; null when nothing was planned. */ atingido: number | null; linhas: LinhaFechamento[] }
/** Goals follow-up for the supervisor: the released day against the notes, machine by machine, and the day's total. */
export function metasDoDia(fechamento: LinhaFechamento[]): { maquinas: MetaMaquina[]; total: Omit<MetaMaquina, 'maquinaId' | 'linhas'> } {
  const pct = (boa: number, planejado: number) => (planejado > 0 ? Math.round((boa / planejado) * 1000) / 10 : null);
  const porMaquina = new Map<string, MetaMaquina>();
  for (const l of fechamento) {
    const m = porMaquina.get(l.maquinaId) ?? { maquinaId: l.maquinaId, planejado: 0, boa: 0, perda: 0, atingido: null, linhas: [] };
    m.planejado += l.planejado; m.boa += l.boa; m.perda += l.perda; m.linhas.push(l); porMaquina.set(l.maquinaId, m);
  }
  const maquinas = [...porMaquina.values()].map(m => ({ ...m, atingido: pct(m.boa, m.planejado) }));
  const t = maquinas.reduce((s, m) => ({ planejado: s.planejado + m.planejado, boa: s.boa + m.boa, perda: s.perda + m.perda }), { planejado: 0, boa: 0, perda: 0 });
  return { maquinas, total: { ...t, atingido: pct(t.boa, t.planejado) } };
}
