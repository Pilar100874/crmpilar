import { calcularProducao, materiasDaEsteira, grupoUnicoCiclado, converterQuantidade, unidadeCadastrada, type FichaProducao, type UnidadesCadastroPorProduto } from './fichaProducao.ts';

/**
 * Finite-capacity production plan. Pure: the same input always yields the same plan, so the supervisor can
 * simulate a change (priority, stop, absence, overtime) and compare it with the current plan before approving.
 */
export interface CalendarioProducao { horaInicio: string; horaFim: string; intervaloMinutos: number; /** 0 = domingo … 6 = sábado */ diasSemana: number[]; /** Specific dates with production routine disabled (e.g. holidays, shutdowns). */ diasDesativados?: string[]; /** Specific non-working dates explicitly enabled for a regular shift (e.g. working Saturday). */ diasHabilitados?: string[] }
export type LimpezaQuando = 'fim_ordem' | 'troca_produto' | 'fim_dia';
export const PESO_CONHECIMENTO: Record<string, number> = { iniciante: 1, basico: 2, intermediario: 3, avancado: 4, instrutor: 5 };
export interface MaquinaPlano { unidadeId?: string | null; id: string; nome: string; limpezaMinutos: number; limpezaQuando: LimpezaQuando; /** Usuários habilitados a operar a máquina. */ operadores: string[]; /** Knowledge level of each enabled operator, highest first when assigning the machine. */ conhecimento?: Record<string, number> }
/** `retorno` is the first day the machine works again; null = no forecast. */
export interface ParadaPlano { maquinaId: string; inicio: string; retorno: string | null }
export interface FaltaPlano { funcionarioId: string; data: string }
/** Supervisor's choice for one day: this person works on this machine, as operator or as an extra hand. */
export interface EscalaPlano { data: string; funcionarioId: string; maquinaId: string; papel: 'operador' | 'extra' }
export interface HoraExtraPlano { maquinaId: string | null; data: string; minutos: number }
export interface CompraPlano { produtoId: string; quantidade: number; data: string; numero?: number }
export interface OrdemPlano { prioridadePedido?: boolean; /** Level set by the user: 2 = chosen priority, 1 = runs with the customer orders; empty = natural level. */ nivel?: number | null; /** Level the planner lends a minimum-stock order so it runs next to a customer order while no delivery is at risk; recomputed on every read, never saved. */ nivelAutomatico?: number | null; /** Delivery already scheduled with the customer: nobody may pass ahead of it in the queue. */ travada?: boolean; id: string; numero: number; produtoId: string; /** Quantity still to produce. */ quantidade: number; dataNecessaria: string; maquinaId?: string | null }
/** Queue level: what the user chose, else customer orders (1) ahead of everything else (0). */
export const nivelDaOrdem = (o: Pick<OrdemPlano, 'nivel' | 'prioridadePedido' | 'nivelAutomatico'>) => o.nivelAutomatico ?? o.nivel ?? (o.prioridadePedido ? 1 : 0);
export interface EntradaPlano {
  /** Active production-sector employees can support a service; non-machine operators are preferred. */
  funcionarios?: { id: string; nome: string; unidade_id: string | null; operador_maquina?: boolean; setor_produtivo?: boolean }[];
  ajudantes?: { id: string; nome: string; unidade_id: string | null; operador_maquina?: boolean }[];
  hoje: string; calendario: CalendarioProducao; maquinas: MaquinaPlano[];
  /** In queue order: the first one is produced first. */
  ordens: OrdemPlano[];
  fichas: Record<string, FichaProducao | undefined>; unidades: UnidadesCadastroPorProduto;
  /** Raw-material balance per product, in the product's registered unit. */
  saldos: Record<string, number>; compras: CompraPlano[];
  paradas: ParadaPlano[]; faltas: FaltaPlano[]; horasExtras: HoraExtraPlano[]; horizonteDias?: number;
  /** People the supervisor placed by hand; it wins over the registered machine operators on that day. */
  escala?: EscalaPlano[];
}
export interface EtapaPlanejada { etapaId: string; nome: string; maquinaId: string; inicio: string; fim: string; minutos: number; setupEvitado: number; limpeza: number; semOperador: string[]; remanejada: boolean;
  /** Where the minutes go: preparation paid, material change at the start, reel/material replenishments during the run and pure production. */
  setup?: number; trocaMaterial?: number; reposicoes?: number; minutosReposicao?: number; producao?: number;
  /** People the machine needs for this step, and the piece of each day it occupies (`inicio` = minutes of the day's capacity already used when it starts). */
  operadores?: number; fatias?: { data: string; inicio: number; minutos: number }[];
  /** The order runs this step on several machines at the same time to avoid a delay: this machine's share of the quantity. */
  quantidade?: number; dividida?: boolean }
export interface MaterialPlanejado { grupoId: string; grupo: string; produtoId: string; quantidade: number; unidade: string; /** Raw material it replaces, when a substitute was chosen. */ substitutoDe?: string; /** Day the quantity is available; null = no stock nor purchase covers it. */ disponivelEm: string | null;
  /** Stock left for this order after the earlier ones in the queue took theirs, and what it leaves for the next (negative = missing). */ saldoAntes?: number; saldoDepois?: number }
export type BloqueioOrdem = 'sem_ficha' | 'sem_materia' | 'sem_maquina';
export interface OrdemPlanejada { id: string; numero: number; produtoId: string; dataNecessaria: string; inicio: string | null; fim: string | null; atrasoDias: number; bloqueio: BloqueioOrdem | null; etapas: EtapaPlanejada[]; materiais: MaterialPlanejado[]; remanejada: boolean; motivoNaoDistribuida?: string }
export const MOTIVO_QUALIDADE_MAQUINA = 'Divisão entre máquinas bloqueada na ficha do produto para evitar mudança de qualidade.';
export type AlertaPlano =
  | { tipo: 'materia_prima'; ordemId: string; produtoId: string; ate: string | null }
  | { tipo: 'funcionario'; ordemId: string; maquinaId: string; datas: string[] }
  | { tipo: 'maquina_parada'; ordemId: string; maquinaId: string | null }
  | { tipo: 'sem_ficha'; ordemId: string }
  | { tipo: 'atraso'; ordemId: string; dias: number };
export interface Plano { ordens: OrdemPlanejada[]; alertas: AlertaPlano[]; /** Setup and material-change minutes actually spent. */ setupMinutos: number; /** Minutes used per machine and day. */ uso: Record<string, Record<string, number>> }

const DIA = 86400000;
export const somarDias = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DIA).toISOString().slice(0, 10);
export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate + 'T00:00:00Z') - Date.parse(de + 'T00:00:00Z')) / DIA);
export const diaDaSemana = (iso: string) => new Date(iso + 'T00:00:00Z').getUTCDay();
/** True when the regular shift runs on `data`, honoring explicit per-date overrides before the weekly schedule. */
export function diaDeTrabalho(c: CalendarioProducao, data: string): boolean {
  if (c.diasDesativados?.includes(data)) return false;
  if (c.diasHabilitados?.includes(data)) return true;
  return c.diasSemana.includes(diaDaSemana(data));
}
const minutosDe = (h: string) => { const [a, b] = h.split(':').map(Number); return a * 60 + (b || 0); };
export const minutosDoTurno = (c: CalendarioProducao) => Math.max(0, minutosDe(c.horaFim) - minutosDe(c.horaInicio) - c.intervaloMinutos);
/** An order counts as late when it ends after the needed date or cannot be produced at all. */
export const ordemAtrasada = (o: OrdemPlanejada) => !!o.bloqueio || o.atrasoDias > 0;
/** Machines an order runs on at the same time (shared quantity), when the planner split it to avoid a delay. */
export const maquinasSimultaneas = (o: Pick<OrdemPlanejada, 'etapas'>) => [...new Set(o.etapas.filter(e => e.dividida).map(e => e.maquinaId))];

interface Ponto { dia: number; min: number }
const depois = (a: Ponto, b: Ponto) => (a.dia > b.dia || (a.dia === b.dia && a.min >= b.min) ? a : b);

export function planejar(e: EntradaPlano): Plano {
  const horizonte = e.horizonteDias ?? 180, turno = minutosDoTurno(e.calendario);
  const maquinas = new Map(e.maquinas.map(m => [m.id, m]));
  const datas = Array.from({ length: horizonte + 1 }, (_, i) => somarDias(e.hoje, i));
  const faltas = new Set(e.faltas.map(f => `${f.funcionarioId}|${f.data}`));
  const escalaPorDia = new Map<string, EscalaPlano[]>();
  for (const x of e.escala ?? []) escalaPorDia.set(x.data, [...(escalaPorDia.get(x.data) ?? []), x]);
  /** Who can run the machine on a day: the registered operators, minus who was placed elsewhere, plus who was placed here. */
  const equipeDoDia = (m: MaquinaPlano, data: string): { pessoas: number; exige: boolean } => {
    const escala = escalaPorDia.get(data);
    if (!escala) return { pessoas: m.operadores.filter(o => !faltas.has(`${o}|${data}`)).length, exige: m.operadores.length > 0 };
    const fora = new Set(escala.filter(x => x.maquinaId !== m.id || x.papel === 'extra').map(x => x.funcionarioId));
    const aqui = escala.filter(x => x.maquinaId === m.id && x.papel === 'operador').map(x => x.funcionarioId);
    const todos = [...new Set([...m.operadores.filter(o => !fora.has(o)), ...aqui])];
    return { pessoas: todos.filter(o => !faltas.has(`${o}|${data}`)).length, exige: m.operadores.length > 0 || aqui.length > 0 };
  };
  const capacidade = (m: MaquinaPlano, dia: number, operadores: number): { min: number; motivo?: 'operador' } => {
    const data = datas[dia];
    if (e.calendario.diasDesativados?.includes(data)) return { min: 0 };
    if (e.paradas.some(p => p.maquinaId === m.id && p.inicio <= data && (!p.retorno || data < p.retorno))) return { min: 0 };
    const extra = e.horasExtras.reduce((s, h) => s + (h.data === data && (!h.maquinaId || h.maquinaId === m.id) ? h.minutos : 0), 0);
    const base = (diaDeTrabalho(e.calendario, data) ? turno : 0) + extra;
    if (base <= 0) return { min: 0 };
    const equipe = equipeDoDia(m, data);
    if (equipe.exige && equipe.pessoas < operadores) return { min: 0, motivo: 'operador' };
    return { min: Math.max(0, base - (m.limpezaQuando === 'fim_dia' ? m.limpezaMinutos : 0)) };
  };
  const cursor = new Map<string, Ponto>(), ultimo = new Map<string, { produtoId: string; materialId?: string }>();
  const alocar = (m: MaquinaPlano, minutos: number, apartir: Ponto, operadores: number, pontos: Map<string, Ponto> = cursor) => {
    const p = depois(pontos.get(m.id) ?? { dia: 0, min: 0 }, apartir);
    let resto = minutos, inicio: Ponto | null = null; const semOperador: string[] = [], uso: [number, number, number][] = [];
    for (let dia = p.dia; dia <= horizonte; dia++) {
      const c = capacidade(m, dia, operadores), usado = dia === p.dia ? p.min : 0, livre = c.min - usado;
      if (livre <= 1e-9) { if (c.motivo) semOperador.push(datas[dia]); continue; }
      inicio ??= { dia, min: usado };
      const t = Math.min(livre, resto); resto -= t; uso.push([dia, t, usado]);
      if (resto <= 1e-9) return { inicio, fim: { dia, min: usado + t }, semOperador, uso };
    }
    return null;
  };
  const consumido: Record<string, number> = {};
  const chegadas = e.compras.map(c => ({ ...c, dia: Math.max(0, diasEntre(e.hoje, c.data)) })).sort((a, b) => a.dia - b.dia);
  /** First day the needed quantity exists, after what earlier orders in the queue already took. */
  const diaDisponivel = (produtoId: string, necessario: number): number | null => {
    let disponivel = (e.saldos[produtoId] ?? 0) - (consumido[produtoId] ?? 0);
    if (disponivel >= necessario - 1e-9) return 0;
    for (const c of chegadas) if (c.produtoId === produtoId) { disponivel += c.quantidade; if (disponivel >= necessario - 1e-9) return c.dia; }
    return null;
  };
  const plano: Plano = { ordens: [], alertas: [], setupMinutos: 0, uso: {} };

  for (const ordem of [...e.ordens].sort((a, b) => nivelDaOrdem(b) - nivelDaOrdem(a))) {
    const r: OrdemPlanejada = { id: ordem.id, numero: ordem.numero, produtoId: ordem.produtoId, dataNecessaria: ordem.dataNecessaria, inicio: null, fim: null, atrasoDias: 0, bloqueio: null, etapas: [], materiais: [], remanejada: false };
    plano.ordens.push(r);
    const f = e.fichas[ordem.produtoId];
    if (f?.nao_dividir_entre_maquinas) r.motivoNaoDistribuida = MOTIVO_QUALIDADE_MAQUINA;
    if (!f || !f.etapas.length || !calcularProducao(f, ordem.quantidade)) { r.bloqueio = 'sem_ficha'; plano.alertas.push({ tipo: 'sem_ficha', ordemId: r.id }); continue; }

    // Raw materials: registered option first; a substitute only when it is on hand and the machines accept it.
    const escolhas: Record<string, string> = {}; let liberado = 0;
    const idsEsteira = new Set(materiasDaEsteira(f).map(m => m.id));
    const aceita = (_grupoId: string, opcaoId: string) => !idsEsteira.has(opcaoId) || f.etapas.every(et => et.opcoes.some(o => maquinas.has(o.maquina_id) && o.regras_materiais?.find(x => x.material_opcao_id === opcaoId)?.permitida !== false));
    for (const g of [...f.materiais.filter(x => !x.segue_grupo_id), ...f.materiais.filter(x => x.segue_grupo_id)]) {
      const avaliar = (opcaoId: string) => {
        const m = calcularProducao(f, ordem.quantidade, { ...escolhas, [g.id]: opcaoId })!.materiais.find(x => x.grupo_id === g.id)!;
        const unidade = unidadeCadastrada(e.unidades, m.produto_id);
        const quantidade = converterQuantidade(m.quantidade_com_perda, m.unidade, unidade) ?? m.quantidade_com_perda;
        return { opcaoId, produtoId: m.produto_id, quantidade, unidade, dia: diaDisponivel(m.produto_id, quantidade) };
      };
      const opcoes = g.opcoes.filter(o => aceita(g.id, o.id)).map(o => avaliar(o.id));
      const padrao = opcoes[0] ?? avaliar(g.opcoes[0].id);
      const escolhida = padrao.dia === 0 ? padrao : opcoes.find(o => o.dia === 0) ?? opcoes.filter(o => o.dia != null).sort((a, b) => a.dia! - b.dia!)[0] ?? padrao;
      escolhas[g.id] = escolhida.opcaoId;
      if (g.opcional && escolhida.dia !== 0) continue;
      const saldoAntes = (e.saldos[escolhida.produtoId] ?? 0) - (consumido[escolhida.produtoId] ?? 0);
      consumido[escolhida.produtoId] = (consumido[escolhida.produtoId] ?? 0) + escolhida.quantidade;
      r.materiais.push({ saldoAntes, saldoDepois: saldoAntes - escolhida.quantidade, grupoId: g.id, grupo: g.nome, produtoId: escolhida.produtoId, quantidade: escolhida.quantidade, unidade: escolhida.unidade, ...(escolhida.produtoId !== padrao.produtoId ? { substitutoDe: padrao.produtoId } : {}), disponivelEm: escolhida.dia == null ? null : datas[Math.min(escolhida.dia, horizonte)] });
      if (escolhida.dia !== 0) plano.alertas.push({ tipo: 'materia_prima', ordemId: r.id, produtoId: escolhida.produtoId, ate: escolhida.dia == null ? null : datas[Math.min(escolhida.dia, horizonte)] });
      if (escolhida.dia == null) r.bloqueio = 'sem_materia'; else liberado = Math.max(liberado, escolhida.dia);
    }
    if (r.bloqueio) continue;

    // Steps in sequence; each one takes the fixed machine or, when it cannot run, the alternative that ends first.
    // With `dividir`, a step may run on several of its machines at the same time, sharing the quantity.
    const tentar = (dividir: boolean) => {
      const cur = new Map(cursor), ult = new Map(ultimo), etapas: EtapaPlanejada[] = [], alertas: AlertaPlano[] = [], usos: [string, number, number][] = [];
      let apartir: Ponto = { dia: Math.min(liberado, horizonte), min: 0 }, pago = 0, remanejadaOrdem = false;
      for (let i = 0; i < f.etapas.length; i++) {
        const et = f.etapas[i];
        const opcao = (o: (typeof et.opcoes)[number], quantidade: number) => {
          const calc = calcularProducao(f, quantidade, { ...escolhas, [et.id]: o.id }), m = maquinas.get(o.maquina_id), c = calc?.etapas[i];
          if (!m || !c || c.erro || c.minutosProducao == null) return null;
          const antes = ult.get(m.id);
          const setup = antes?.produtoId === ordem.produtoId ? 0 : c.setup, troca = c.material_id && antes?.materialId === c.material_id ? 0 : c.setupTrocaMaterial;
          const limpeza = m.limpezaQuando === 'fim_ordem' ? m.limpezaMinutos : m.limpezaQuando === 'troca_produto' && antes && antes.produtoId !== ordem.produtoId ? m.limpezaMinutos : 0;
          // A long run uses several reels of the step's material: each one after the first stops the machine for a replenishment.
          const ciclos = calc!.materiais.find(x => !x.embalagem && x.produto_id === c.material_id)?.ciclos;
          const reposicoes = ciclos != null && c.setupTrocaMaterial > 0 ? Math.max(0, Math.ceil(ciclos - 1e-9) - 1) : 0, minutosReposicao = reposicoes * c.setupTrocaMaterial;
          const minutos = setup + troca + minutosReposicao + c.minutosProducao + limpeza;
          const vaga = alocar(m, minutos, apartir, o.operadores_necessarios ?? 1, cur);
          return vaga ? { o, m, vaga, quantidade, minutos, setup, troca, reposicoes, minutosReposicao, producao: c.minutosProducao, operadores: o.operadores_necessarios ?? 1, pago: setup + troca, evitado: c.setup + c.setupTrocaMaterial - setup - troca, limpeza, materialId: c.material_id } : null;
        };
        type Parte = NonNullable<ReturnType<typeof opcao>>;
        const candidatas = et.opcoes.flatMap(o => opcao(o, ordem.quantidade) ?? []);
        const fixa = candidatas.find(c => c.m.id === ordem.maquinaId);
        const melhor = fixa ?? [...candidatas].sort((a, b) => a.vaga.fim.dia - b.vaga.fim.dia || a.vaga.fim.min - b.vaga.fim.min)[0];
        if (!melhor) return { bloqueada: et.opcoes.find(o => o.maquina_id === ordem.maquinaId)?.maquina_id ?? et.opcoes[0]?.maquina_id ?? null };
        let partes: Parte[] = [melhor];
        const livres = candidatas.filter((c, n) => candidatas.findIndex(x => x.m.id === c.m.id) === n);
        if (dividir && livres.length > 1 && melhor.vaga.fim.dia > melhor.vaga.inicio.dia) {
          // Hand the quantity out in equal lots, each to the machine that would finish it first, so the machines end close together.
          const lotes = Math.min(8, Math.floor(ordem.quantidade)), inteiro = Number.isInteger(ordem.quantidade), cota = new Map<string, number>();
          for (let n = 0; n < lotes; n++) {
            const lote = inteiro ? Math.floor(ordem.quantidade / lotes) + (n < ordem.quantidade % lotes ? 1 : 0) : ordem.quantidade / lotes;
            const escolhida = livres.flatMap(c => opcao(c.o, (cota.get(c.o.id) ?? 0) + lote) ?? []).sort((a, b) => a.vaga.fim.dia - b.vaga.fim.dia || a.vaga.fim.min - b.vaga.fim.min || Number(b.m.id === melhor.m.id) - Number(a.m.id === melhor.m.id))[0];
            if (!escolhida) break;
            cota.set(escolhida.o.id, escolhida.quantidade);
          }
          const divididas = livres.flatMap(c => (cota.get(c.o.id) ? opcao(c.o, cota.get(c.o.id)!) ?? [] : [])).sort((a, b) => Number(b.m.id === melhor.m.id) - Number(a.m.id === melhor.m.id));
          const termina = divididas.reduce<Ponto>((u, p) => depois(u, p.vaga.fim), { dia: 0, min: 0 });
          const total = divididas.reduce((t, p) => t + p.quantidade, 0);
          if (divididas.length > 1 && Math.abs(total - ordem.quantidade) < 1e-6 && (termina.dia < melhor.vaga.fim.dia || (termina.dia === melhor.vaga.fim.dia && termina.min < melhor.vaga.fim.min - 1e-9))) partes = divididas;
        }
        const remanejada = !!ordem.maquinaId && !fixa && et.opcoes.some(o => o.maquina_id === ordem.maquinaId);
        if (remanejada) { remanejadaOrdem = true; alertas.push({ tipo: 'maquina_parada', ordemId: r.id, maquinaId: ordem.maquinaId! }); }
        for (const p of partes) {
          cur.set(p.m.id, p.vaga.fim); ult.set(p.m.id, { produtoId: ordem.produtoId, materialId: p.materialId });
          pago += p.pago;
          for (const [dia, min] of p.vaga.uso) usos.push([p.m.id, dia, min]);
          if (p.vaga.semOperador.length) alertas.push({ tipo: 'funcionario', ordemId: r.id, maquinaId: p.m.id, datas: p.vaga.semOperador });
          etapas.push({ etapaId: et.id, nome: et.nome, maquinaId: p.m.id, inicio: datas[p.vaga.inicio.dia], fim: datas[p.vaga.fim.dia], minutos: p.minutos, setupEvitado: p.evitado, limpeza: p.limpeza, semOperador: p.vaga.semOperador, remanejada, setup: p.setup, trocaMaterial: p.troca, reposicoes: p.reposicoes, minutosReposicao: p.minutosReposicao, producao: p.producao, operadores: p.operadores, fatias: p.vaga.uso.map(([dia, minutos, inicio]) => ({ data: datas[dia], inicio, minutos })), ...(partes.length > 1 ? { quantidade: p.quantidade, dividida: true } : {}) });
        }
        apartir = partes.reduce<Ponto>((u, p) => depois(u, p.vaga.fim), { dia: 0, min: 0 });
      }
      const fim = etapas.reduce((u, x) => (x.fim > u ? x.fim : u), etapas[0].fim);
      return { cur, ult, etapas, alertas, usos, pago, remanejada: remanejadaOrdem, fim, termino: apartir, atraso: Math.max(0, diasEntre(ordem.dataNecessaria, fim)) };
    };
    let feito = tentar(false);
    // Split only steps that cannot finish in their first available day, regardless of delivery date.
    // Accept the split only if the complete order ends earlier (including its time within the day).
    if (!f.nao_dividir_entre_maquinas && !('bloqueada' in feito) && feito.etapas.some(etapa => etapa.fim > etapa.inicio)) {
      const dividido = tentar(true);
      if (!('bloqueada' in dividido) && (dividido.termino.dia < feito.termino.dia || (dividido.termino.dia === feito.termino.dia && dividido.termino.min < feito.termino.min - 1e-9))) feito = dividido;
    }
    if ('bloqueada' in feito) {
      r.bloqueio = 'sem_maquina';
      plano.alertas.push({ tipo: 'maquina_parada', ordemId: r.id, maquinaId: feito.bloqueada });
      continue;
    }
    for (const [id, p] of feito.cur) cursor.set(id, p);
    for (const [id, u] of feito.ult) ultimo.set(id, u);
    plano.setupMinutos += feito.pago; plano.alertas.push(...feito.alertas);
    for (const [maquinaId, dia, min] of feito.usos) (plano.uso[maquinaId] ??= {})[datas[dia]] = (plano.uso[maquinaId][datas[dia]] ?? 0) + min;
    r.etapas = feito.etapas; r.remanejada = feito.remanejada;
    r.inicio = r.etapas.reduce((u, x) => (x.inicio < u ? x.inicio : u), r.etapas[0].inicio); r.fim = feito.fim;
    r.atrasoDias = feito.atraso;
    if (r.atrasoDias) plano.alertas.push({ tipo: 'atraso', ordemId: r.id, dias: r.atrasoDias });
  }
  return plano;
}

export interface ImpactoOrdem { id: string; numero: number; antes: string | null; depois: string | null; /** Positive = ends later. */ dias: number; passouAAtrasar: boolean; deixouDeAtrasar: boolean }
/** What a simulated plan changes for each order, so a change is understood before it is approved. */
export function compararPlanos(antes: Plano, depois: Plano): { ordens: ImpactoOrdem[]; novasAtrasadas: ImpactoOrdem[]; recuperadas: ImpactoOrdem[]; alteradas: ImpactoOrdem[] } {
  const base = new Map(antes.ordens.map(o => [o.id, o]));
  const ordens = depois.ordens.map((d): ImpactoOrdem => {
    const a = base.get(d.id);
    return { id: d.id, numero: d.numero, antes: a?.fim ?? null, depois: d.fim, dias: a?.fim && d.fim ? diasEntre(a.fim, d.fim) : 0, passouAAtrasar: ordemAtrasada(d) && !(a && ordemAtrasada(a)), deixouDeAtrasar: !ordemAtrasada(d) && !!a && ordemAtrasada(a) };
  });
  return { ordens, novasAtrasadas: ordens.filter(o => o.passouAAtrasar), recuperadas: ordens.filter(o => o.deixouDeAtrasar), alteradas: ordens.filter(o => o.dias !== 0 || o.passouAAtrasar || o.deixouDeAtrasar) };
}

/** Moves one order to another queue position, keeping the others in their relative order. */
export function moverNaFila<T extends { id: string }>(ordens: T[], id: string, posicao: number): T[] {
  const item = ordens.find(o => o.id === id);
  if (!item) return ordens;
  const resto = ordens.filter(o => o.id !== id);
  resto.splice(Math.max(0, Math.min(posicao, resto.length)), 0, item);
  return resto;
}

/**
 * Orders that end up ahead of a locked order without having been ahead of it before (an order missing from
 * `antes` is new, so it counts). A locked order keeps its place because nothing may overtake it.
 */
export function ultrapassagens(antes: string[], depois: string[], travadas: Set<string>): { travada: string; por: string }[] {
  const pos = new Map(antes.map((id, i) => [id, i])), achadas: { travada: string; por: string }[] = [];
  depois.forEach((id, i) => {
    if (!travadas.has(id) || !pos.has(id)) return;
    for (let j = 0; j < i; j++) if (!pos.has(depois[j]) || pos.get(depois[j])! > pos.get(id)!) achadas.push({ travada: id, por: depois[j] });
  });
  return achadas;
}
export const idsTravados = (ordens: OrdemPlano[]) => new Set(ordens.filter(o => o.travada).map(o => o.id));

export interface SugestaoAgrupamento { tipo: 'produto' | 'materia_prima'; chave: string; ordemIds: string[]; economiaMinutos: number; /** Whole queue after grouping. */ sequencia: string[] }
export interface GrupoPossivel extends SugestaoAgrupamento {
  /** Orders that start missing their deadline if the group is formed. */ novasAtrasadas: number; /** Some order ends up later than its deadline by more than today. */ piora: boolean;
  /** Forming it would pass ahead of a scheduled delivery. */ travado: boolean;
  /** Level the whole group runs at (the highest among its orders) and the orders raised to it. */ nivel: number; elevadas: string[];
  /** With the group formed, some customer order is late or cannot be produced: its delivery date is at risk. */ riscoEntrega: boolean;
}
/**
 * Every set of orders that could run back to back: same product (no new setup) or same raw material on the same
 * machine (no material change), with what forming it costs. With `entreNiveis` a group may join customer orders
 * and replenishment; the lower ones are raised to the level of the highest so they really run together.
 */
export function gruposPossiveis(e: EntradaPlano, opcoes: { entreNiveis?: boolean; /** Only minimum-stock orders joining a customer order, the automatic case. */ reposicaoComPedidos?: boolean } = {}): GrupoPossivel[] {
  const pedidos = new Set(e.ordens.filter(o => o.prioridadePedido).map(o => o.id));
  const base = planejar(e), nivelDe = new Map(e.ordens.map(o => [o.id, nivelDaOrdem(o)]));
  const fila = [...e.ordens].sort((a, b) => nivelDaOrdem(b) - nivelDaOrdem(a)), filaIds = fila.map(o => o.id);
  const grupos = new Map<string, { tipo: 'produto' | 'materia_prima'; chave: string; ids: string[] }>();
  const juntar = (tipo: 'produto' | 'materia_prima', chave: string, id: string) => { const k = tipo + (opcoes.entreNiveis ? '' : nivelDe.get(id)) + '|' + chave; const g = grupos.get(k) ?? { tipo, chave, ids: [] }; g.ids.push(id); grupos.set(k, g); };
  for (const o of base.ordens) {
    // An order that cannot be produced yet is still the same item: the user may line it up with its equals.
    if (o.bloqueio) { if (opcoes.entreNiveis && !opcoes.reposicaoComPedidos) juntar('produto', o.produtoId, o.id); continue; }
    juntar('produto', o.produtoId, o.id);
    const f = e.fichas[o.produtoId], unico = f ? grupoUnicoCiclado(f) : undefined, et = f?.etapas.find(x => x.material_regra_id || x.opcoes.some(m => m.regras_materiais?.length)) ?? (unico ? f?.etapas.find(x => x.opcoes.some(m => (m.setup_troca_material_minutos ?? 0) > 0)) : undefined);
    const regras = new Set(et?.opcoes.flatMap(maq => (maq.regras_materiais ?? []).map(r => r.material_opcao_id)));
    const materiasEsteira = f ? materiasDaEsteira(f) : [];
    const produtos = new Set(materiasEsteira.filter(mp => regras.has(mp.id)).map(mp => mp.produto_id));
    const mat = o.materiais.find(m => (et && m.grupoId === (et.material_regra_id ?? unico?.id) && materiasEsteira.some(mp => mp.produto_id === m.produtoId)) || produtos.has(m.produtoId));
    const maquina = o.etapas.find(x => x.etapaId === et?.id)?.maquinaId;
    if (mat && maquina) juntar('materia_prima', `${mat.produtoId}|${maquina}`, o.id);
  }
  const vistos = new Set<string>(), achados: GrupoPossivel[] = [], travadas = idsTravados(e.ordens);
  for (const g of grupos.values()) {
    if (g.ids.length < 2) continue;
    const membros = new Set(g.ids), ids = filaIds.filter(id => membros.has(id)), posicoes = ids.map(id => filaIds.indexOf(id));
    const nivel = Math.max(...ids.map(id => nivelDe.get(id)!)), elevadas = ids.filter(id => nivelDe.get(id)! < nivel);
    if (!elevadas.length && posicoes[posicoes.length - 1] - posicoes[0] === ids.length - 1) continue; // already together
    if (opcoes.reposicaoComPedidos && (!elevadas.length || elevadas.some(id => pedidos.has(id)) || !ids.some(id => pedidos.has(id)))) continue;
    const nova = fila.filter(o => !membros.has(o.id));
    nova.splice(posicoes[0], 0, ...fila.filter(o => membros.has(o.id)).map(o => (elevadas.includes(o.id) ? { ...o, nivel } : o)));
    const sequencia = nova.map(o => o.id), assinatura = sequencia.join(',');
    if (vistos.has(assinatura)) continue; vistos.add(assinatura);
    const comum = { tipo: g.tipo, chave: g.chave, ordemIds: ids, sequencia, nivel, elevadas };
    // Scheduled deliveries keep their place: such a group is listed, never simulated.
    if (ultrapassagens(filaIds, sequencia, travadas).length) { achados.push({ ...comum, economiaMinutos: 0, novasAtrasadas: 0, piora: false, travado: true, riscoEntrega: false }); continue; }
    const simulado = planejar({ ...e, ordens: nova }), novasAtrasadas = compararPlanos(base, simulado).novasAtrasadas.length;
    achados.push({ ...comum, economiaMinutos: base.setupMinutos - simulado.setupMinutos, novasAtrasadas, travado: false, riscoEntrega: simulado.ordens.some(o => pedidos.has(o.id) && ordemAtrasada(o)),
      piora: novasAtrasadas > 0 || simulado.ordens.some(o => o.atrasoDias > (base.ordens.find(b => b.id === o.id)?.atrasoDias ?? 0)) });
  }
  return achados.sort((a, b) => Number(a.travado) - Number(b.travado) || Number(a.piora) - Number(b.piora) || b.economiaMinutos - a.economiaMinutos);
}
/** Only the groupings worth suggesting: they save time, delay nobody and respect scheduled deliveries. */
export const sugerirAgrupamentos = (e: EntradaPlano): SugestaoAgrupamento[] =>
  gruposPossiveis(e).filter(g => !g.travado && !g.piora && g.economiaMinutos > 1e-6).sort((a, b) => b.economiaMinutos - a.economiaMinutos);

/**
 * Minimum-stock orders run next to the customer order of the same product (or same raw material and machine) only
 * while no customer delivery is at risk: every customer order stays on time and producible with the group formed.
 * The borrowed level lives only in the returned input, so the order falls back behind the customer orders by
 * itself as soon as a delivery becomes at risk.
 */
export function juntarReposicaoAosPedidos(e: EntradaPlano): EntradaPlano {
  let atual = e;
  for (let i = 0; i < 3; i++) {
    if (!atual.ordens.some(o => o.prioridadePedido) || !atual.ordens.some(o => !o.prioridadePedido && nivelDaOrdem(o) < 1)) break;
    const [g] = gruposPossiveis(atual, { entreNiveis: true, reposicaoComPedidos: true }).filter(x => !x.travado && !x.piora && !x.riscoEntrega && x.economiaMinutos > 1e-6);
    if (!g) break;
    const pos = new Map(g.sequencia.map((id, n) => [id, n]));
    atual = { ...atual, ordens: [...atual.ordens].sort((a, b) => pos.get(a.id)! - pos.get(b.id)!).map(o => (g.elevadas.includes(o.id) ? { ...o, nivelAutomatico: g.nivel } : o)) };
  }
  return atual;
}

export interface PlanoHorasExtras { extras: HoraExtraPlano[]; plano: Plano; /** Late orders overtime cannot recover. */ semSolucao: string[]; minutos: number }
/** Smallest overtime (earliest days first, on the machine that holds each late order) that puts orders back on time. */
export function sugerirHorasExtras(e: EntradaPlano, opcoes: { maxPorDiaMinutos: number; incluirSabado?: boolean }): PlanoHorasExtras {
  const extras: HoraExtraPlano[] = [], semSolucao = new Set<string>(), turno = minutosDoTurno(e.calendario);
  let plano = planejar(e);
  for (let volta = 0; volta < 80 && opcoes.maxPorDiaMinutos > 0; volta++) {
    const atrasada = plano.ordens.find(o => o.atrasoDias > 0 && !o.bloqueio && !semSolucao.has(o.id));
    if (!atrasada) break;
    const etapa = [...atrasada.etapas].sort((a, b) => b.minutos - a.minutos)[0];
    const limite = diasEntre(e.hoje, atrasada.fim!);
    let escolhido: HoraExtraPlano | null = null;
    for (let d = 0; d <= limite && !escolhido; d++) {
      const data = somarDias(e.hoje, d);
      if (e.calendario.diasDesativados?.includes(data)) continue;
      const util = diaDeTrabalho(e.calendario, data);
      if (!util && !(opcoes.incluirSabado && diaDaSemana(data) === 6)) continue;
      const teto = util ? opcoes.maxPorDiaMinutos : turno;
      const ja = [...e.horasExtras, ...extras].reduce((s, h) => s + (h.data === data && (!h.maquinaId || h.maquinaId === etapa.maquinaId) ? h.minutos : 0), 0);
      if (teto - ja > 0) escolhido = { maquinaId: etapa.maquinaId, data, minutos: teto - ja };
    }
    if (!escolhido) { semSolucao.add(atrasada.id); continue; }
    extras.push(escolhido);
    plano = planejar({ ...e, horasExtras: [...e.horasExtras, ...extras] });
  }
  return { extras, plano, semSolucao: plano.ordens.filter(o => o.atrasoDias > 0 && !o.bloqueio).map(o => o.id), minutos: extras.reduce((s, h) => s + h.minutos, 0) };
}
