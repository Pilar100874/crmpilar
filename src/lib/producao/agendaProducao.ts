import { diaDaSemana, minutosDoTurno, nivelDaOrdem, type CalendarioProducao, type EntradaPlano, type OrdemPlanejada, type Plano } from './planejamento';

/**
 * Production agenda: the plan read day by day and person by person, with the clock time of each piece, how much
 * of the order is made that day, who runs it and the raw material that day needs. Pure reading of the engine's
 * plan: it never plans anything on its own, so it cannot disagree with the queue.
 */
export interface MaterialDoDia { produtoId: string; unidade: string; necessario: number; disponivel: number; sobra: number }
export interface ItemAgenda {
  ordemId: string; numero: number; produtoId: string; etapa: string; maquinaId: string; dia: string;
  /** Clock times, HH:MM. */
  inicio: string; fim: string; minutos: number;
  /** Units made on this day and the whole quantity still to produce. */
  quantidade: number; total: number;
  /** This is day `parte` of `partes` of the same step. */
  parte: number; partes: number;
  /** People assigned (the first one is responsible), and how many are still missing for the machine to run. */
  equipe: string[]; faltamPessoas: number;
  materiais: MaterialDoDia[]; dataNecessaria: string; atrasoDias: number;
}
export interface DiaAgenda { dia: string; itens: number; minutos: number; colaboradores: { id: string | null; minutos: number; itens: ItemAgenda[] }[] }
export interface AgendaProducao {
  dias: DiaAgenda[];
  /** Orders the plan could not place on any day. */
  semAgenda: OrdemPlanejada[];
  /** Day the customer orders end, and day the whole queue ends. */
  terminaPedidos: string | null; terminaTudo: string | null; ordensPedido: number; ordensDemais: number;
}

const minutosDe = (h: string) => { const [a, b] = h.split(':').map(Number); return a * 60 + (b || 0); };
const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
/**
 * Clock time of a point of the day's capacity. The shift break is taken in the middle of the shift (the
 * configuration only stores its length); overtime runs after the shift, and a day off has no break.
 */
export function horarioDoDia(c: CalendarioProducao, data: string, minutosUsados: number, fim = false): string {
  const turno = c.diasSemana.includes(diaDaSemana(data)) ? minutosDoTurno(c) : 0, meio = turno / 2;
  const passouPausa = turno > 0 && (fim ? minutosUsados > meio + 1e-9 : minutosUsados >= meio - 1e-9);
  return hhmm(minutosDe(c.horaInicio) + minutosUsados + (passouPausa ? c.intervaloMinutos : 0));
}

export function agendaProducao(plano: Plano, e: EntradaPlano): AgendaProducao {
  const quantidades = new Map(e.ordens.map(o => [o.id, o.quantidade])), maquinas = new Map(e.maquinas.map(m => [m.id, m]));
  const faltas = new Set(e.faltas.map(f => `${f.funcionarioId}|${f.data}`));
  const itens: (ItemAgenda & { pessoas: number })[] = [];
  for (const o of plano.ordens) o.etapas.forEach((et, indice) => {
    const total = quantidades.get(o.id) ?? 0, fatias = et.fatias ?? [];
    const antes = (et.setup ?? 0) + (et.trocaMaterial ?? 0), rodando = (et.minutosReposicao ?? 0) + (et.producao ?? 0);
    // Share of the run already done at a point of the step: preparation comes first and cleaning last.
    const feito = (min: number) => (rodando > 0 ? Math.min(1, Math.max(0, (min - antes) / rodando)) : 0);
    let decorrido = 0;
    fatias.forEach((f, i) => {
      const ultima = i === fatias.length - 1, de = feito(decorrido), ate = ultima ? 1 : feito(decorrido + f.minutos);
      const antesUn = Math.round(total * de), quantidade = Math.round(total * ate) - antesUn;
      decorrido += f.minutos;
      itens.push({
        ordemId: o.id, numero: o.numero, produtoId: o.produtoId, etapa: et.nome, maquinaId: et.maquinaId, dia: f.data,
        inicio: horarioDoDia(e.calendario, f.data, f.inicio), fim: horarioDoDia(e.calendario, f.data, f.inicio + f.minutos, true), minutos: f.minutos,
        quantidade, total, parte: i + 1, partes: fatias.length, equipe: [], faltamPessoas: 0, pessoas: et.operadores ?? 1,
        // Raw material is taken by the first step; each day gets its share, and the balance carries what the earlier days used.
        materiais: indice ? [] : o.materiais.map(m => {
          const necessario = m.quantidade * (ate - de), disponivel = (m.saldoAntes ?? 0) - m.quantidade * de;
          return { produtoId: m.produtoId, unidade: m.unidade, necessario, disponivel, sobra: disponivel - necessario };
        }).filter(m => m.necessario > 1e-9),
        dataNecessaria: o.dataNecessaria, atrasoDias: o.atrasoDias,
      });
    });
  });

  // People: the machine keeps the same team during the day; whoever has fewer hours that day is called first.
  const porDia = new Map<string, typeof itens>();
  for (const i of itens) porDia.set(i.dia, [...(porDia.get(i.dia) ?? []), i]);
  const dias: DiaAgenda[] = [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, doDia]) => {
    const carga = new Map<string, number>(), times = new Map<string, string[]>(), ocupado = new Map<string, [string, string][]>();
    doDia.sort((a, b) => a.inicio.localeCompare(b.inicio) || a.numero - b.numero);
    for (const i of doDia) {
      // Nobody is put on two machines at the same time: whoever is busy in this period is not called.
      const livre = (id: string) => !(ocupado.get(id) ?? []).some(([de, ate]) => de < i.fim && i.inicio < ate);
      const aptos = (maquinas.get(i.maquinaId)?.operadores ?? []).filter(id => !faltas.has(`${id}|${dia}`) && livre(id));
      const time = (times.get(i.maquinaId) ?? []).filter(livre);
      for (const id of [...aptos].sort((a, b) => (carga.get(a) ?? 0) - (carga.get(b) ?? 0) || a.localeCompare(b))) { if (time.length >= i.pessoas) break; if (!time.includes(id)) time.push(id); }
      times.set(i.maquinaId, time);
      i.equipe = time.slice(0, Math.max(i.pessoas, 1));
      i.faltamPessoas = maquinas.get(i.maquinaId)?.operadores.length ? Math.max(0, i.pessoas - i.equipe.length) : 0;
      for (const id of i.equipe) { carga.set(id, (carga.get(id) ?? 0) + i.minutos); ocupado.set(id, [...(ocupado.get(id) ?? []), [i.inicio, i.fim]]); }
    }
    const grupos = new Map<string | null, ItemAgenda[]>();
    for (const { pessoas: _p, ...i } of doDia) { const id = i.equipe[0] ?? null; grupos.set(id, [...(grupos.get(id) ?? []), i]); }
    return {
      dia, itens: doDia.length, minutos: doDia.reduce((s, i) => s + i.minutos, 0),
      colaboradores: [...grupos.entries()].map(([id, lista]) => ({ id, itens: lista, minutos: lista.reduce((s, i) => s + i.minutos, 0) })).sort((a, b) => (a.id == null ? 1 : b.id == null ? -1 : a.itens[0].inicio.localeCompare(b.itens[0].inicio))),
    };
  });

  const pedido = new Set(e.ordens.filter(o => nivelDaOrdem(o) >= 1).map(o => o.id));
  const ultimo = (lista: OrdemPlanejada[]) => lista.reduce<string | null>((m, o) => (o.fim && (!m || o.fim > m) ? o.fim : m), null);
  return {
    dias, semAgenda: plano.ordens.filter(o => o.bloqueio), terminaPedidos: ultimo(plano.ordens.filter(o => pedido.has(o.id))), terminaTudo: ultimo(plano.ordens),
    ordensPedido: plano.ordens.filter(o => pedido.has(o.id)).length, ordensDemais: plano.ordens.filter(o => !pedido.has(o.id)).length,
  };
}
