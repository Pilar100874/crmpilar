import type { SituacaoMateria } from './chaoDeFabrica';
import { diaDaSemana, minutosDoTurno, nivelDaOrdem, type CalendarioProducao, type EntradaPlano, type OrdemPlanejada, type Plano } from './planejamento';

/**
 * Production agenda: the plan read day by day and person by person, with the clock time of each piece, how much
 * of the order is made that day, who runs it and the raw material that day needs. Pure reading of the engine's
 * plan: it never plans anything on its own, so it cannot disagree with the queue.
 */
export interface MaterialDoDia { produtoId: string; unidade: string; necessario: number; disponivel: number; sobra: number }
export type TipoFase = 'preparacao' | 'troca_material' | 'producao' | 'limpeza';
/** One stretch of the machine cycle inside a day: preparation, material change, the run itself or cleaning. */
export interface FaseCiclo { tipo: TipoFase; inicio: string; fim: string; minutos: number; /** Reel replenishments that happen during this run. */ reposicoes?: number }
export interface ItemAgenda {
  /** Position of the order in the production queue, starting at 1. */
  fila: number;
  /** The day's piece split into the stretches of the cycle, in clock order. */
  fases: FaseCiclo[];
  ordemId: string; numero: number; produtoId: string; etapa: string; maquinaId: string; dia: string;
  /** Clock times, HH:MM. */
  inicio: string; fim: string; minutos: number;
  /** Units made on this day and the whole quantity still to produce. */
  quantidade: number; total: number;
  /** This is day `parte` of `partes` of the same step. */
  parte: number; partes: number;
  /** People assigned (the first one is responsible), and how many are still missing for the machine to run. */
  apoios?: { id: string; servico: string; /** Added by the supervisor beyond what the recipe asks. */ extra?: boolean }[];
  /** People of this item the supervisor placed by hand. */
  manuais?: string[];
  faltamAjudantes?: number;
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
  plano.ordens.forEach((o, posicao) => o.etapas.forEach((et, indice) => {
    const total = et.quantidade ?? quantidades.get(o.id) ?? 0, fatias = et.fatias ?? [];
    const antes = (et.setup ?? 0) + (et.trocaMaterial ?? 0), rodando = (et.minutosReposicao ?? 0) + (et.producao ?? 0);
    // Share of the run already done at a point of the step: preparation comes first and cleaning last.
    const feito = (min: number) => (rodando > 0 ? Math.min(1, Math.max(0, (min - antes) / rodando)) : 0);
    // Stretches of the step in step minutes: preparation, material change, the run and cleaning, in this order.
    const trechos: [TipoFase, number, number][] = [['preparacao', 0, et.setup ?? 0], ['troca_material', et.setup ?? 0, antes], ['producao', antes, antes + rodando], ['limpeza', antes + rodando, Math.max(antes + rodando, et.minutos)]];
    let decorrido = 0;
    fatias.forEach((f, i) => {
      const ultima = i === fatias.length - 1, de = feito(decorrido), ate = ultima ? 1 : feito(decorrido + f.minutos);
      const antesUn = Math.round(total * de), quantidade = Math.round(total * ate) - antesUn;
      const fases = trechos.flatMap(([tipo, a, b]): FaseCiclo[] => {
        const de0 = Math.max(a, decorrido), ate0 = Math.min(b, decorrido + f.minutos);
        if (ate0 - de0 <= 1e-9) return [];
        const reposicoes = tipo === 'producao' ? Math.round((et.reposicoes ?? 0) * ate) - Math.round((et.reposicoes ?? 0) * de) : 0;
        return [{ tipo, inicio: horarioDoDia(e.calendario, f.data, f.inicio + de0 - decorrido), fim: horarioDoDia(e.calendario, f.data, f.inicio + ate0 - decorrido, true), minutos: ate0 - de0, ...(reposicoes ? { reposicoes } : {}) }];
      });
      decorrido += f.minutos;
      itens.push({
        fila: posicao + 1, fases,
        ordemId: o.id, numero: o.numero, produtoId: o.produtoId, etapa: et.nome, maquinaId: et.maquinaId, dia: f.data,
        inicio: horarioDoDia(e.calendario, f.data, f.inicio), fim: horarioDoDia(e.calendario, f.data, f.inicio + f.minutos, true), minutos: f.minutos,
        quantidade, total, parte: i + 1, partes: fatias.length, equipe: [], faltamPessoas: 0, pessoas: et.operadores ?? 1,
        // Raw material is taken by the first step; each day gets its share, and the balance carries what the earlier days used.
        // An order split between machines takes on each one the share of the quantity that machine runs.
        materiais: et.etapaId !== o.etapas[0].etapaId ? [] : o.materiais.map(m => {
          const cota = m.quantidade * (et.quantidade != null && quantidades.get(o.id) ? et.quantidade / quantidades.get(o.id)! : 1);
          const necessario = cota * (ate - de), disponivel = (m.saldoAntes ?? 0) - cota * de;
          return { produtoId: m.produtoId, unidade: m.unidade, necessario, disponivel, sobra: disponivel - necessario };
        }).filter(m => m.necessario > 1e-9),
        dataNecessaria: o.dataNecessaria, atrasoDias: o.atrasoDias,
      });
    });
  }));

  // People: the machine keeps the same team during the day and from the day before; then whoever has fewer hours that day is called first.
  // From one day to the next the machine keeps who ran it last, so people change machines as little as possible.
  const pessoasApoio = e.funcionarios?.filter(p => p.setor_produtivo === true) ?? e.ajudantes ?? [];
  const idsApoio = new Set(pessoasApoio.map(p => p.id));
  const timeAnterior = new Map<string, string[]>();
  // Keep helper/operator partnerships across items and days, without reserving idle people.
  const apoiosPorOperador = new Map<string, Set<string>>(), apoiosPorMaquina = new Map<string, Set<string>>();
  const porDia = new Map<string, typeof itens>();
  for (const i of itens) porDia.set(i.dia, [...(porDia.get(i.dia) ?? []), i]);
  const dias: DiaAgenda[] = [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, doDia]) => {
    const carga = new Map<string, number>(), times = new Map<string, string[]>(), ocupado = new Map<string, [string, string][]>();
    doDia.sort((a, b) => a.inicio.localeCompare(b.inicio) || a.numero - b.numero);
    // The supervisor's choice wins over the suggestion: whoever was placed on a machine stays there all day and is not called elsewhere.
    const escala = (e.escala ?? []).filter(x => x.data === dia && !faltas.has(`${x.funcionarioId}|${dia}`) && (x.papel !== 'extra' || idsApoio.has(x.funcionarioId))), lugar = new Map(escala.map(x => [x.funcionarioId, x]));
    for (const i of doDia) {
      const fixos = escala.filter(x => x.maquinaId === i.maquinaId && x.papel === 'operador').map(x => x.funcionarioId);
      // Nobody is put on two machines at the same time: whoever is busy in this period is not called.
      const livre = (id: string) => !(ocupado.get(id) ?? []).some(([de, ate]) => de < i.fim && i.inicio < ate);
      const maquina = maquinas.get(i.maquinaId), conhecimento = maquina?.conhecimento ?? {};
      const aptos = (maquina?.operadores ?? []).filter(id => !faltas.has(`${id}|${dia}`) && livre(id) && !lugar.has(id));
      const anteriores = (times.get(i.maquinaId) ?? []).filter(id => livre(id) && !lugar.has(id));
      const antes = timeAnterior.get(i.maquinaId) ?? [];
      // Manual placements stay fixed. Among available operators, the highest machine knowledge comes first;
      // continuity and the lighter workload break ties, so experience wins without breaking a manual choice.
      const candidatos = [...new Set([...anteriores, ...aptos])];
      const time = [...fixos];
      for (const id of candidatos.sort((a, b) => (conhecimento[b] ?? 0) - (conhecimento[a] ?? 0) || Number(antes.includes(b)) - Number(antes.includes(a)) || (carga.get(a) ?? 0) - (carga.get(b) ?? 0) || a.localeCompare(b))) { if (time.length >= i.pessoas) break; if (!time.includes(id)) time.push(id); }
      times.set(i.maquinaId, time);
      i.equipe = time.slice(0, Math.max(i.pessoas, fixos.length, 1)); i.manuais = fixos;
      i.faltamPessoas = Math.max(0, i.pessoas - i.equipe.length);
      for (const id of i.equipe) { carga.set(id, (carga.get(id) ?? 0) + i.minutos); ocupado.set(id, [...(ocupado.get(id) ?? []), [i.inicio, i.fim]]); }
    }
    for (const i of doDia) {
      i.apoios = []; i.faltamAjudantes = 0;
      const unidadeId = maquinas.get(i.maquinaId)?.unidadeId ?? e.fichas[i.produtoId]?.unidade_id;
      const operador = i.equipe[0];
      const parceiros = operador ? apoiosPorOperador.get(operador) : undefined;
      const daMaquina = apoiosPorMaquina.get(i.maquinaId);
      const registrarApoio = (id: string) => {
        if (operador) { const ids = apoiosPorOperador.get(operador) ?? new Set<string>(); ids.add(id); apoiosPorOperador.set(operador, ids); }
        const ids = apoiosPorMaquina.get(i.maquinaId) ?? new Set<string>(); ids.add(id); apoiosPorMaquina.set(i.maquinaId, ids);
      };
      const manuaisApoio = escala.filter(x => x.maquinaId === i.maquinaId && x.papel === 'extra'
        && pessoasApoio.some(p => p.id === x.funcionarioId && (!unidadeId || p.unidade_id === unidadeId))
        && !(ocupado.get(x.funcionarioId) ?? []).some(([de, ate]) => de < i.fim && i.inicio < ate));
      const colocarApoio = (id: string, servico: string, extra = false) => {
        i.apoios!.push({ id, servico, ...(extra ? { extra: true } : {}) });
        ocupado.set(id, [...(ocupado.get(id) ?? []), [i.inicio, i.fim]]);
        carga.set(id, (carga.get(id) ?? 0) + i.minutos);
        registrarApoio(id);
        if (extra) i.manuais = [...(i.manuais ?? []), id];
      };
      for (const servico of e.fichas[i.produtoId]?.funcionarios_extras ?? []) {
        const escolhidosManualmente = manuaisApoio.splice(0, servico.quantidade);
        for (const x of escolhidosManualmente) colocarApoio(x.funcionarioId, servico.servico, true);
        const aptos = pessoasApoio.filter(a => !lugar.has(a.id) && (!unidadeId || a.unidade_id === unidadeId) && !faltas.has(`${a.id}|${dia}`) && !(ocupado.get(a.id) ?? []).some(([de, ate]) => de < i.fim && i.inicio < ate))
          // Prefer non-operators, then keep the operator's helper and the machine's team.
          // Reuse already employed available helpers instead of spreading short jobs across idle people.
          .sort((a, b) => Number(!!a.operador_maquina) - Number(!!b.operador_maquina)
            || Number(!!parceiros?.has(b.id)) - Number(!!parceiros?.has(a.id))
            || Number(!!daMaquina?.has(b.id)) - Number(!!daMaquina?.has(a.id))
            || (carga.get(b.id) ?? 0) - (carga.get(a.id) ?? 0) || a.id.localeCompare(b.id));
        const escolhidos = aptos.slice(0, servico.quantidade - escolhidosManualmente.length);
        i.faltamAjudantes += Math.max(0, servico.quantidade - escolhidosManualmente.length - escolhidos.length);
        for (const a of escolhidos) {
          colocarApoio(a.id, servico.servico);
        }
      }
      // Only placements beyond the recipe count are additional helpers.
      i.faltamPessoas += i.faltamAjudantes;
      for (const x of manuaisApoio) colocarApoio(x.funcionarioId, 'Pessoa extra', true);
    }
    for (const [maquinaId, time] of times) if (time.length) timeAnterior.set(maquinaId, time);
    const grupos = new Map<string | null, ItemAgenda[]>();
    for (const { pessoas: _p, ...i } of doDia) { const id = i.equipe[0] ?? null; grupos.set(id, [...(grupos.get(id) ?? []), i]); }
    return {
      dia, itens: doDia.length, minutos: doDia.reduce((s, i) => s + i.minutos, 0),
      colaboradores: [...grupos.entries()].map(([id, lista]) => ({ id, itens: lista, minutos: lista.reduce((s, i) => s + i.minutos, 0) })).sort((a, b) => (a.id == null ? 1 : b.id == null ? -1 : a.itens[0].inicio.localeCompare(b.itens[0].inicio))),
    };
  });

  const pedido = new Set(e.ordens.filter(o => nivelDaOrdem({ nivel: o.nivel, prioridadePedido: o.prioridadePedido }) >= 1).map(o => o.id));
  const ultimo = (lista: OrdemPlanejada[]) => lista.reduce<string | null>((m, o) => (o.fim && (!m || o.fim > m) ? o.fim : m), null);
  return {
    dias, semAgenda: plano.ordens.filter(o => o.bloqueio), terminaPedidos: ultimo(plano.ordens.filter(o => pedido.has(o.id))), terminaTudo: ultimo(plano.ordens),
    ordensPedido: plano.ordens.filter(o => pedido.has(o.id)).length, ordensDemais: plano.ordens.filter(o => !pedido.has(o.id)).length,
  };
}

export interface MaquinaDoDia {
  maquinaId: string; itens: ItemAgenda[]; minutos: number;
  /** Minutes the machine can work that day: the shift plus approved overtime. */
  capacidade: number;
  /** Sector cleaning kept at the end of the day (machines cleaned once a day), outside the items. */
  limpezaFimDia: number;
}
export interface PessoaDoDia { id: string; minutos: number; itens: { item: ItemAgenda; responsavel: boolean; servico?: string }[] }
export interface MateriaDoDia {
  produtoId: string; unidade: string;
  /** Balance when the day starts (stock, purchases already arrived, less what the earlier orders took), what the day uses and what is left for the next day. */
  saldoInicio: number; consumo: number; sobra: number;
  /** The least advanced situation among the orders that use it that day. */
  situacao: SituacaoMateria; ordens: number[];
  /** Purchases expected on this very day. */
  chegadas: { quantidade: number; numero?: number }[];
}
export interface CicloDia {
  dia: string; itens: ItemAgenda[]; maquinas: MaquinaDoDia[]; pessoas: PessoaDoDia[];
  /** People who reported absence, and enabled people with nothing scheduled that day. */
  ausentes: string[]; livres: string[];
  /** Machines stopped that day. */
  paradas: string[];
  materiais: MateriaDoDia[]; tempos: Record<TipoFase, number>; trocasBobina: number;
}
const PESO_SITUACAO: Record<SituacaoMateria, number> = { sem_saldo: 0, nao_solicitada: 1, solicitada: 2, entregue: 3, conferida: 4 };
/**
 * The whole cycle of one day of the agenda: the sequence of each machine with its occupation and cleaning, everyone
 * involved (responsible or support), and each raw material with the balance at the start, the day's use and what is
 * left. `maquinas` narrows the reading (a sector); nothing here plans, it only reads the agenda.
 */
export function cicloDoDia(agenda: AgendaProducao, e: EntradaPlano, dia: string, requisicoes: { ordem_id: string; produto_id: string; status: string }[] = [], maquinas?: Set<string>): CicloDia {
  const itens = (agenda.dias.find(d => d.dia === dia)?.colaboradores.flatMap(c => c.itens) ?? []).filter(i => !maquinas || maquinas.has(i.maquinaId))
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.fila - b.fila);
  const turno = e.calendario.diasSemana.includes(diaDaSemana(dia)) ? minutosDoTurno(e.calendario) : 0;
  const porMaquina = new Map<string, ItemAgenda[]>(), porPessoa = new Map<string, PessoaDoDia>(), porMateria = new Map<string, MateriaDoDia & { fila: number }>();
  const tempos: Record<TipoFase, number> = { preparacao: 0, troca_material: 0, producao: 0, limpeza: 0 };
  let trocasBobina = 0;
  for (const i of itens) {
    porMaquina.set(i.maquinaId, [...(porMaquina.get(i.maquinaId) ?? []), i]);
    i.equipe.forEach((id, n) => { const p = porPessoa.get(id) ?? { id, minutos: 0, itens: [] }; p.minutos += i.minutos; p.itens.push({ item: i, responsavel: n === 0 }); porPessoa.set(id, p); });
    for (const apoio of i.apoios ?? []) {
      const p = porPessoa.get(apoio.id) ?? { id: apoio.id, minutos: 0, itens: [] };
      p.minutos += i.minutos; p.itens.push({ item: i, responsavel: false, servico: apoio.servico }); porPessoa.set(apoio.id, p);
    }
    for (const f of i.fases) { tempos[f.tipo] += f.minutos; trocasBobina += f.reposicoes ?? 0; }
    for (const m of i.materiais) {
      const pedido = requisicoes.find(q => q.ordem_id === i.ordemId && q.produto_id === m.produtoId)?.status;
      const situacao: SituacaoMateria = pedido === 'conferida' || pedido === 'entregue' || pedido === 'solicitada' ? pedido : 'nao_solicitada';
      const chegou = e.compras.filter(c => c.produtoId === m.produtoId && c.data <= dia).reduce((s, c) => s + c.quantidade, 0);
      const atual = porMateria.get(m.produtoId);
      if (!atual) { porMateria.set(m.produtoId, { produtoId: m.produtoId, unidade: m.unidade, saldoInicio: m.disponivel + chegou, consumo: m.necessario, sobra: 0, situacao, ordens: [i.numero], chegadas: e.compras.filter(c => c.produtoId === m.produtoId && c.data === dia).map(c => ({ quantidade: c.quantidade, numero: c.numero })), fila: i.fila }); continue; }
      // The balance of the day is the one found by the order that comes first in the queue.
      if (i.fila < atual.fila) { atual.fila = i.fila; atual.saldoInicio = m.disponivel + chegou; }
      atual.consumo += m.necessario;
      if (PESO_SITUACAO[situacao] < PESO_SITUACAO[atual.situacao]) atual.situacao = situacao;
      if (!atual.ordens.includes(i.numero)) atual.ordens.push(i.numero);
    }
  }
  const ausentes = [...new Set(e.faltas.filter(f => f.data === dia).map(f => f.funcionarioId))];
  const habilitados = new Set(e.maquinas.filter(m => !maquinas || maquinas.has(m.id)).flatMap(m => m.operadores));
  for (const a of e.ajudantes ?? []) if (!maquinas || e.maquinas.some(m => maquinas.has(m.id) && m.unidadeId === a.unidade_id)) habilitados.add(a.id);
  return {
    dia, itens, tempos, trocasBobina, ausentes: ausentes.filter(id => habilitados.has(id)),
    livres: [...habilitados].filter(id => !porPessoa.has(id) && !ausentes.includes(id)),
    paradas: [...new Set(e.paradas.filter(p => p.inicio <= dia && (p.retorno == null || p.retorno > dia) && (!maquinas || maquinas.has(p.maquinaId))).map(p => p.maquinaId))],
    maquinas: [...porMaquina.entries()].map(([maquinaId, lista]) => {
      const m = e.maquinas.find(x => x.id === maquinaId);
      return {
        maquinaId, itens: lista, minutos: lista.reduce((s, i) => s + i.minutos, 0),
        capacidade: turno + e.horasExtras.filter(h => h.data === dia && (h.maquinaId == null || h.maquinaId === maquinaId)).reduce((s, h) => s + h.minutos, 0),
        limpezaFimDia: m?.limpezaQuando === 'fim_dia' ? m.limpezaMinutos : 0,
      };
    }),
    pessoas: [...porPessoa.values()].sort((a, b) => a.itens[0].item.inicio.localeCompare(b.itens[0].item.inicio) || a.id.localeCompare(b.id)),
    materiais: [...porMateria.values()].map(({ fila: _f, ...m }) => { const sobra = m.saldoInicio - m.consumo; return { ...m, sobra, situacao: (sobra < -1e-9 ? 'sem_saldo' : m.situacao) as SituacaoMateria }; })
      .sort((a, b) => PESO_SITUACAO[a.situacao] - PESO_SITUACAO[b.situacao] || a.produtoId.localeCompare(b.produtoId)),
  };
}
