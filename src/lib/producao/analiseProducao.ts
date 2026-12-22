/** Period analysis of planned goals against what was produced, pure so the screen and the tests agree. */
export type LinhaProducao = { data: string; maquinaId: string; produtoId: string | null; boa: number; perda: number; meta: number; boaComMeta: number; minutos: number };
export type ParadaDia = { data: string; maquinaId: string; motivo: string; minutos: number };
export type FaltaDia = { data: string; motivo: string; pessoas: number };
export type MaquinaAnalise = { id: string; nome: string; setor: string | null; unidadeId: string | null };
export type DadosAnalise = {
  producao: LinhaProducao[]; paradas: ParadaDia[]; faltas: FaltaDia[];
  perdas: { maquinaId: string; motivo: string; quantidade: number }[];
  horasExtras: { maquinaId: string; minutos: number; /** Estimated cost saved with each overtime; `semCusto` counts the ones saved before the hourly value existed. */ custo: number; semCusto: number }[];
  operadores: { operadorId: string; boa: number; perda: number; meta: number; boaComMeta: number }[];
};
export type Dimensao = 'setor' | 'maquina' | 'unidade' | 'produto' | 'semana' | 'dia';
export type Situacao = 'bom' | 'aviso' | 'ruim' | 'sem_meta';
export type Grupo = { chave: string; boa: number; perda: number; meta: number; boaComMeta: number; minutos: number; paradaMin: number; atingido: number | null; perdaPct: number; situacao: Situacao };
export type Fator = { tom: 'bom' | 'aviso' | 'ruim'; titulo: string; detalhe: string };

export const SEM_SETOR = 'Sem setor';
const n = (v: unknown) => Number(v) || 0;

/** Turns the database answer (snake case, numerics as text) into the shape used here. */
export function lerAnalise(bruto: any): DadosAnalise {
  const l = (k: string) => (Array.isArray(bruto?.[k]) ? bruto[k] : []) as any[];
  return {
    producao: l('producao').map(r => ({ data: r.data, maquinaId: r.maquina_id, produtoId: r.produto_id ?? null, boa: n(r.boa), perda: n(r.perda), meta: n(r.meta), boaComMeta: n(r.boa_com_meta), minutos: n(r.minutos) })),
    paradas: l('paradas').map(r => ({ data: r.data, maquinaId: r.maquina_id, motivo: r.motivo, minutos: n(r.minutos) })),
    faltas: l('faltas').map(r => ({ data: r.data, motivo: r.motivo, pessoas: n(r.pessoas) })),
    perdas: l('perdas').map(r => ({ maquinaId: r.maquina_id, motivo: r.motivo, quantidade: n(r.quantidade) })),
    horasExtras: l('horas_extras').map(r => ({ maquinaId: r.maquina_id, minutos: n(r.minutos), custo: n(r.custo), semCusto: n(r.sem_custo) })),
    operadores: l('operadores').map(r => ({ operadorId: r.operador_id, boa: n(r.boa), perda: n(r.perda), meta: n(r.meta), boaComMeta: n(r.boa_com_meta) })),
  };
}

/** Goal reached counts only production that had a goal, so output without a goal never inflates the percentage. */
export const atingimento = (boaComMeta: number, meta: number) => (meta > 0 ? (boaComMeta / meta) * 100 : null);
export const situacaoDe = (atingido: number | null): Situacao => (atingido == null ? 'sem_meta' : atingido >= 100 ? 'bom' : atingido >= 80 ? 'aviso' : 'ruim');
export const perdaPct = (boa: number, perda: number) => (boa + perda > 0 ? (perda / (boa + perda)) * 100 : 0);
/** Monday of the week of a yyyy-mm-dd date. */
export function inicioDaSemana(iso: string) {
  const t = Date.parse(iso + 'T00:00:00Z'), dia = new Date(t).getUTCDay();
  return new Date(t - ((dia + 6) % 7) * 86400000).toISOString().slice(0, 10);
}

/** Keeps only the machines of the chosen unit, sector and machine. Absences are per person, so they are not filtered. */
export function filtrarAnalise(d: DadosAnalise, maquinas: MaquinaAnalise[], f: { unidadeId?: string; setor?: string; maquinaId?: string }): DadosAnalise {
  if (!f.unidadeId && !f.setor && !f.maquinaId) return d;
  const ok = new Set(maquinas.filter(m => (!f.unidadeId || m.unidadeId === f.unidadeId) && (!f.setor || (m.setor ?? SEM_SETOR) === f.setor) && (!f.maquinaId || m.id === f.maquinaId)).map(m => m.id));
  const so = <T extends { maquinaId: string }>(l: T[]) => l.filter(x => ok.has(x.maquinaId));
  // Operator totals come summed over every machine, so they cannot be narrowed here.
  return { ...d, producao: so(d.producao), paradas: so(d.paradas), perdas: so(d.perdas), horasExtras: so(d.horasExtras), operadores: [] };
}

function fechar(chave: string, t: Omit<Grupo, 'chave' | 'atingido' | 'perdaPct' | 'situacao'>): Grupo {
  const atingido = atingimento(t.boaComMeta, t.meta);
  return { chave, ...t, atingido, perdaPct: perdaPct(t.boa, t.perda), situacao: situacaoDe(atingido) };
}

/** Totals by sector, machine, unit, product, week or day. Stops have no product, so that view shows none. */
export function agruparAnalise(d: DadosAnalise, maquinas: MaquinaAnalise[], por: Dimensao): Grupo[] {
  const mapa = new Map(maquinas.map(m => [m.id, m]));
  const chaveDe = (x: { data?: string; maquinaId: string; produtoId?: string | null }) =>
    por === 'dia' ? x.data! : por === 'semana' ? inicioDaSemana(x.data!) : por === 'maquina' ? x.maquinaId : por === 'produto' ? x.produtoId ?? '' : por === 'unidade' ? mapa.get(x.maquinaId)?.unidadeId ?? '' : mapa.get(x.maquinaId)?.setor ?? SEM_SETOR;
  const soma = new Map<string, Omit<Grupo, 'chave' | 'atingido' | 'perdaPct' | 'situacao'>>();
  const de = (k: string) => { let g = soma.get(k); if (!g) soma.set(k, g = { boa: 0, perda: 0, meta: 0, boaComMeta: 0, minutos: 0, paradaMin: 0 }); return g; };
  for (const l of d.producao) { const g = de(chaveDe(l)); g.boa += l.boa; g.perda += l.perda; g.meta += l.meta; g.boaComMeta += l.boaComMeta; g.minutos += l.minutos; }
  if (por !== 'produto') for (const p of d.paradas) de(chaveDe(p)).paradaMin += p.minutos;
  const lista = [...soma].map(([k, t]) => fechar(k, t));
  return por === 'dia' || por === 'semana' ? lista.sort((a, b) => a.chave.localeCompare(b.chave)) : lista.sort((a, b) => (a.atingido ?? Infinity) - (b.atingido ?? Infinity) || b.boa - a.boa);
}

export const totalAnalise = (d: DadosAnalise): Grupo => fechar('total', {
  ...d.producao.reduce((t, l) => ({ boa: t.boa + l.boa, perda: t.perda + l.perda, meta: t.meta + l.meta, boaComMeta: t.boaComMeta + l.boaComMeta, minutos: t.minutos + l.minutos }), { boa: 0, perda: 0, meta: 0, boaComMeta: 0, minutos: 0 }),
  paradaMin: d.paradas.reduce((t, p) => t + p.minutos, 0),
});

/** Sums by reason, largest first, with the share of the total. */
export function porMotivo(l: { motivo: string; valor: number }[]) {
  const m = new Map<string, number>(); let total = 0;
  for (const x of l) { m.set(x.motivo, (m.get(x.motivo) ?? 0) + x.valor); total += x.valor; }
  return [...m].map(([motivo, valor]) => ({ motivo, valor, parte: total > 0 ? (valor / total) * 100 : 0 })).sort((a, b) => b.valor - a.valor);
}

const pct = (v: number) => `${Math.round(v)}%`;
/** Goal reached on the lines that match against the ones that do not; null when one side has no goal. */
function comparar(linhas: LinhaProducao[], com: (l: LinhaProducao) => boolean) {
  const s = (l: LinhaProducao[]) => atingimento(l.reduce((t, x) => t + x.boaComMeta, 0), l.reduce((t, x) => t + x.meta, 0));
  const a = s(linhas.filter(com)), b = s(linhas.filter(l => !com(l)));
  return a == null || b == null ? null : { com: a, sem: b };
}

/**
 * What is helping or hurting the goals in the period. These are comparisons of what was recorded,
 * not proof of cause: each one says what was compared so the manager can judge.
 */
export function fatoresAnalise(d: DadosAnalise, maquinas: MaquinaAnalise[], nome: (por: Dimensao, chave: string) => string): Fator[] {
  const f: Fator[] = [], total = totalAnalise(d);
  if (!d.producao.length) return f;
  if (total.atingido != null) f.push({ tom: total.situacao === 'sem_meta' ? 'aviso' : total.situacao, titulo: `Meta do período: ${pct(total.atingido)} atingida`, detalhe: total.atingido >= 100 ? 'O produzido alcançou o que foi planejado.' : `Faltou ${pct(100 - total.atingido)} do planejado.` });
  for (const por of ['setor', 'maquina'] as const) {
    const g = agruparAnalise(d, maquinas, por).filter(x => x.atingido != null);
    if (g.length < 2) continue;
    const pior = g[0], melhor = g[g.length - 1], rotulo = por === 'setor' ? 'Setor' : 'Máquina';
    if (melhor.atingido! >= 100) f.push({ tom: 'bom', titulo: `${rotulo} que mais cumpre a meta: ${nome(por, melhor.chave)}`, detalhe: `${pct(melhor.atingido!)} da meta no período.` });
    if (pior.atingido! < 100 && pior.chave !== melhor.chave) f.push({ tom: pior.situacao === 'aviso' ? 'aviso' : 'ruim', titulo: `${rotulo} mais distante da meta: ${nome(por, pior.chave)}`, detalhe: `${pct(pior.atingido!)} da meta, com ${pct(pior.perdaPct)} de perda${pior.paradaMin ? ` e ${Math.round(pior.paradaMin / 60)}h parada` : ''}.` });
  }
  const paradaEm = new Set(d.paradas.map(p => `${p.data}|${p.maquinaId}`)), cp = comparar(d.producao, l => paradaEm.has(`${l.data}|${l.maquinaId}`));
  if (cp) f.push({ tom: cp.com < cp.sem - 5 ? 'ruim' : 'bom', titulo: cp.com < cp.sem - 5 ? 'Paradas derrubam a meta' : 'Paradas pouco afetaram a meta', detalhe: `Dias de máquina com parada: ${pct(cp.com)} da meta. Sem parada: ${pct(cp.sem)}.` });
  const faltaEm = new Set(d.faltas.map(x => x.data)), cf = comparar(d.producao, l => faltaEm.has(l.data));
  if (cf) f.push({ tom: cf.com < cf.sem - 5 ? 'ruim' : 'bom', titulo: cf.com < cf.sem - 5 ? 'Faltas de funcionários derrubam a meta' : 'Faltas pouco afetaram a meta', detalhe: `Dias com falta: ${pct(cf.com)} da meta. Dias sem falta: ${pct(cf.sem)}.` });
  if (total.perdaPct > 0) {
    const m = porMotivo(d.perdas.map(p => ({ motivo: p.motivo, valor: p.quantidade })))[0];
    f.push({ tom: total.perdaPct >= 5 ? 'ruim' : total.perdaPct >= 2 ? 'aviso' : 'bom', titulo: `Perda de ${total.perdaPct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do que passou pelas máquinas`, detalhe: m ? `Principal motivo: ${m.motivo} (${pct(m.parte)} das perdas).` : 'Sem motivo informado nos apontamentos.' });
  }
  const mp = porMotivo(d.paradas.map(p => ({ motivo: p.motivo, valor: p.minutos })))[0];
  if (mp) f.push({ tom: 'aviso', titulo: `Principal motivo de parada: ${mp.motivo}`, detalhe: `${Math.round(mp.valor / 60)}h paradas, ${pct(mp.parte)} do tempo parado no período.` });
  const semMeta = total.boa - total.boaComMeta;
  if (semMeta > 0 && total.boa > 0 && semMeta / total.boa >= 0.1) f.push({ tom: 'aviso', titulo: `${pct((semMeta / total.boa) * 100)} do produzido não tinha meta`, detalhe: 'Cadastre a capacidade na ficha de produção desses produtos para a análise ficar completa.' });
  return f;
}
