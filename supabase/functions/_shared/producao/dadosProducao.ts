import type { RegraEnvio, SetorProducao } from './tipos.ts';
import { lerFicha, type FichaProducao } from './fichaProducao.ts';
import { juntarReposicaoAosPedidos, nivelDaOrdem, planejar, sugerirAgrupamentos, PESO_CONHECIMENTO, type CalendarioProducao, type EntradaPlano, type OrdemPlano, type Plano, somarDias, diaDaSemana, diaDeTrabalho } from './planejamento.ts';

export interface ConfigProducao { /** The planner creates the orders by itself: for customer items and for minimum-stock replenishment. */ gerar_ordens_pedidos?: boolean; gerar_ordens_reposicao?: boolean; /** Effective stock percentage of the minimum that triggers replenishment. */ reposicao_limite_percentual?: number; prazo_padrao_dias?: number; prazo_dias_trabalho?: boolean; /** Extra days added after probable production finish when suggesting a delivery date to the seller. */ margem_entrega_dias?: number; piloto_automatico: boolean; hora_inicio: string; hora_fim: string; intervalo_minutos: number; dias_semana: number[]; antecedencia_materia_horas: number; max_hora_extra_dia_minutos: number; /** R$ per person-hour and overtime surcharges (%), on working days and on days off. */ custo_hora_operador?: number; adicional_hora_extra_pct?: number; adicional_folga_pct?: number; piloto_ultima_execucao?: string | null }
export const CONFIG_PADRAO: ConfigProducao = { prazo_padrao_dias: 10, prazo_dias_trabalho: false, margem_entrega_dias: 2, gerar_ordens_pedidos: true, gerar_ordens_reposicao: true, reposicao_limite_percentual: 50, piloto_automatico: true, hora_inicio: '07:00', hora_fim: '17:00', intervalo_minutos: 60, dias_semana: [1, 2, 3, 4, 5], antecedencia_materia_horas: 24, max_hora_extra_dia_minutos: 120, custo_hora_operador: 0, adicional_hora_extra_pct: 50, adicional_folga_pct: 100 };
export interface OrdemProducao {
  sequencia_aprovada?: boolean; created_at?: string; id: string; numero: number; produto_id: string; quantidade: number; quantidade_produzida: number; quantidade_perda: number; data_prevista: string; data_necessaria: string | null;
  status: string; orcamento_id: string | null; motivo: string | null; motivo_detalhe: string | null; unidade_id: string | null; reposicao_unidade_id: string | null; sequencia: number; maquina_id: string | null; observacoes: string | null;
  /** Queue level set by the user: 2 = chosen priority, 1 = runs with the customer orders; empty = natural level. */
  prioridade_nivel?: number | null;
  data_producao_ajustada?: string | null;
}
export interface ServicoAvulsoProducao {
  id: string; nome: string; setor_id: string | null; duracao_padrao_minutos: number; descricao: string | null; ativo: boolean;
}
export interface AtividadeRotinaProducao {
  id: string; data: string; funcionario_id: string; servico_id: string | null; titulo: string; setor_id: string | null; minutos: number; observacao: string | null;
  /** Start time in the visual day routine; old rows may not have one yet. */
  hora_inicio?: string | null;
  /** Set when the row is not a saved activity but the time reserved by a deferred helper service. */
  auxilio_id?: string;
}
/** Helper work of a production service the supervisor left for later, so the service runs without the helper now. */
export interface AuxilioAdiadoProducao {
  id: string; data: string; ordem_id: string; maquina_id: string; etapa: string; titulo: string;
  funcionario_id: string; data_prevista: string; minutos: number; observacao: string | null; concluido_em: string | null;
}
/** Explicit per-date override: disables production on a regular day or enables a weekend/day off. */
export interface DiaCalendarioProducao { id: string; data: string; ativo: boolean; motivo: string | null }
export interface DadosProducao {
  config: ConfigProducao;
  ajustesItens?: { item_id: string; data_producao: string; quantidade: number | null }[];
  /** Production sectors with their supervisor; every machine points to one through setor_id. */
  setores?: SetorProducao[];
  maquinas: { id: string; nome: string; em_manutencao: boolean; unidade_id: string | null; setor_id?: string | null; limpeza_minutos: number; limpeza_quando: 'fim_ordem' | 'troca_produto' | 'fim_dia' }[];
  habilitados: { maquina_id: string; usuario_id: string; grau_conhecimento?: string }[];
  /** Active employees flagged setor_produtivo, including non-machine operators, for support assignments. */
  funcionarios?: { id: string; nome: string; unidade_id: string | null; operador_maquina: boolean; setor_produtivo: boolean }[];
  operadores: { id: string; nome: string }[];
  ajudantes?: { id: string; nome: string; unidade_id: string | null; operador_maquina?: boolean }[];
  unidades: { id: string; nome: string }[];
  produzidos: { id: string; nome: string; codigo: string | null; unidade: string | null; ficha_producao: unknown }[];
  materias: { id: string; nome: string; codigo: string | null; unidade: string | null; estoque_saldo: number | null }[];
  ordens: OrdemProducao[];
  pedidos: { /** Unit the customer order is sold from; it may differ from the unit that produces the item. */ unidadeId?: string | null; created_at?: string; id: string; data_entrega_cliente: string | null; cliente: string; empresaId?: string | null; recebimentoPalete?: string | null }[];
  /** Per-product shipping rules of the customers that have open orders. */
  regrasEnvio?: RegraEnvio[];
  compras: { produtoId: string; quantidade: number; data: string; numero?: number }[];
  paradas: { id: string; maquina_id: string; motivo: string; descricao: string | null; inicio: string; previsao_retorno: string | null }[];
  /** Stops scheduled to start later (planned maintenance): they only count in the plan from their first day on. */
  paradasProgramadas?: { id: string; maquina_id: string; motivo: string; descricao: string | null; inicio: string; previsao_retorno: string | null }[];
  /** People the supervisor placed on a machine for a day, as operator or as an extra hand. */
  escala?: { id: string; data: string; maquina_id: string; funcionario_id: string; papel: 'operador' | 'extra' }[];
  /** Days whose sequence the supervisor approved, with what was approved. */
  diasAprovados?: { id: string; data: string; aprovado_em: string; aprovado_por: string | null; aprovador: string | null; itens: unknown; /** Released by the system, with the signature of the day's inputs it was computed from. */ automatico?: boolean; assinatura?: string | null; /** When the supervisor finished the daily opening; an automatic release only counts with it. */ conferido_em?: string | null }[];
  faltas: { id: string; funcionario_id: string; data: string; motivo: string | null }[];
  horasExtras: { id: string; maquina_id: string | null; data: string; minutos: number; observacao: string | null; pessoas?: number | null; custo_estimado?: number | null }[];
  requisicoes: { id: string; ordem_id: string; maquina_id: string | null; produto_id: string; quantidade: number; unidade: string; necessario_em: string; local_entrega: string; status: string; quantidade_conferida: number | null }[];
  saldosUnidade: { produto_id: string; unidade_id: string; saldo: number; estoque_minimo: number }[];
  /** Finished products promised to released customer orders not invoiced yet, per unit (null = order without unit). */
  comprometidos?: { produtoId: string; unidadeId: string | null; quantidade: number; pedidos: number }[];
  /** Released customer orders still open, with their produced items. Loaded only by the screens. */
  pedidosAbertos?: { id: string; criado: string; unidadeId: string | null; dataEntregaCliente: string | null; cliente: string; itens: { produtoId: string; quantidade: number }[] }[];
  /** Finished-product balances the open customer orders are served from (general and per unit). */
  saldosAcabados?: { produtoId: string; unidadeId?: string | null; saldo: number }[];
  /** Catalog of non-production / ad-hoc tasks the supervisor can assign to free time (e.g. sector cleaning). */
  servicosAvulsos?: ServicoAvulsoProducao[];
  /** Ad-hoc tasks assigned to specific employees on specific days in the day routine. */
  atividadesRotina?: AtividadeRotinaProducao[];
  /** Helper services left for later: still open ones and those of today onwards. */
  auxiliosAdiados?: AuxilioAdiadoProducao[];
  /** Per-date overrides that disable or enable the production routine on specific dates. */
  diasCalendario?: DiaCalendarioProducao[];
  /** Snapshot of each day the supervisor left ready, compared with the live plan to tell when that day changed. */
  diasPreparados?: { data: string; retrato: unknown; preparado_em: string }[];
}

export const hojeIso = () => new Date().toLocaleDateString('en-CA');
export const calendarioDe = (c: ConfigProducao, diasCalendario?: DiaCalendarioProducao[]): CalendarioProducao => ({
  horaInicio: c.hora_inicio.slice(0, 5), horaFim: c.hora_fim.slice(0, 5), intervaloMinutos: c.intervalo_minutos, diasSemana: c.dias_semana,
  diasDesativados: diasCalendario?.filter(d => !d.ativo).map(d => d.data),
  diasHabilitados: diasCalendario?.filter(d => d.ativo).map(d => d.data),
});
/**
 * Whether the production routine is active on `dia`:
 * - Explicit per-date overrides always win (disabled by user or enabled by user).
 * - Otherwise regular days in `dias_semana` are active; weekends/days off stay disabled unless approved overtime exists on that date.
 */
export function rotinaAtivaNoDia(
  dados: Pick<DadosProducao, 'config'> & Partial<Pick<DadosProducao, 'diasCalendario' | 'horasExtras'>>,
  dia: string,
): { ativa: boolean; motivo: 'desativada_usuario' | 'fim_de_semana' | 'habilitada_usuario' | 'hora_extra' | 'normal'; observacao: string | null } {
  const exc = (dados.diasCalendario ?? []).find(d => d.data === dia);
  if (exc) return { ativa: exc.ativo, motivo: exc.ativo ? 'habilitada_usuario' : 'desativada_usuario', observacao: exc.motivo ?? null };
  if (dados.config.dias_semana.includes(diaDaSemana(dia))) return { ativa: true, motivo: 'normal', observacao: null };
  if ((dados.horasExtras ?? []).some(h => h.data === dia && h.minutos > 0)) return { ativa: true, motivo: 'hora_extra', observacao: null };
  return { ativa: false, motivo: 'fim_de_semana', observacao: null };
}
export const restante = (o: Pick<OrdemProducao, 'quantidade' | 'quantidade_produzida'>) => Math.max(0, Number(o.quantidade) - Number(o.quantidade_produzida));
export function fichasDe(d: DadosProducao): Record<string, FichaProducao> {
  return Object.fromEntries(d.produzidos.filter(p => p.ficha_producao).map(p => [p.id, lerFicha(p.ficha_producao)]));
}

/** Adds `dias` using the production deadline counting mode (calendar or working days). */
export function somarPrazo(c: ConfigProducao, inicio: string, dias: number, diasCalendario?: DiaCalendarioProducao[]): string {
  const n = Math.max(0, Math.round(dias));
  const base = inicio.slice(0, 10);
  if (n === 0) return base;
  if (!c.prazo_dias_trabalho || !c.dias_semana.length) return somarDias(base, n);
  const cal = calendarioDe(c, diasCalendario);
  let data = base, contados = 0;
  while (contados < n) { data = somarDias(data, 1); if (diaDeTrabalho(cal, data)) contados++; }
  return data;
}
/** Deadline stays anchored to creation, never to a forecast refreshed by autopilot. */
export function prazoPadrao(c: ConfigProducao, criadoEm: string): string {
  return somarPrazo(c, criadoEm, Math.max(1, Math.round(c.prazo_padrao_dias ?? 10)));
}
export function prazoDaOrdem(d: DadosProducao, o: OrdemProducao, hoje: string): string {
  const chave = o.id.replace(/^novopedido:/, "necessidade-pedido:").replace(/^nova:/, "necessidade:");
  const ajuste = d.ajustesItens?.find(a => a.item_id === chave);
  if (ajuste) return ajuste.data_producao;
  if (o.data_producao_ajustada) return o.data_producao_ajustada;
  const pedido = d.pedidos.find(p => p.id === o.orcamento_id);
  return pedido?.data_entrega_cliente || o.data_necessaria || prazoPadrao(d.config, pedido?.created_at || o.created_at || hoje);
}
/** Delivery date the seller scheduled with the customer; while it exists the order's queue position is locked. */
export const entregaProgramada = (d: Pick<DadosProducao, 'pedidos'>, o: Pick<OrdemProducao, 'orcamento_id'>): string | null => (o.orcamento_id && d.pedidos.find(p => p.id === o.orcamento_id)?.data_entrega_cliente) || null;
export const pedidoPrioritario = (o: Pick<OrdemProducao, 'orcamento_id' | 'motivo'>) => !!o.orcamento_id || o.motivo === 'pedido_cliente';

/** Engine input from what is saved; `fila` overrides queue order and fixed machines for a simulation. */
export function montarEntrada(d: DadosProducao, hoje: string, fila?: { id: string; maquinaId: string | null; nivel?: number | null; nivelAutomatico?: number | null }[]): EntradaPlano {
  const porId = new Map(d.ordens.map(o => [o.id, o]));
  const ordens: OrdemPlano[] = (fila ?? d.ordens.map(o => ({ id: o.id, maquinaId: o.status === 'em_producao' ? o.maquina_id : null } as { id: string; maquinaId: string | null; nivel?: number | null; nivelAutomatico?: number | null }))).flatMap(f => {
    const o = porId.get(f.id);
    return o && restante(o) > 0 ? [{ id: o.id, numero: o.numero, produtoId: o.produto_id, quantidade: restante(o), dataNecessaria: prazoDaOrdem(d, o, hoje), prioridadePedido: pedidoPrioritario(o), travada: !!entregaProgramada(d, o), maquinaId: o.status === 'em_producao' ? o.maquina_id : f.maquinaId, nivel: (f.nivel !== undefined ? f.nivel : o.prioridade_nivel) ?? null, nivelAutomatico: f.nivelAutomatico ?? null }] : [];
  });
  // Preserve approved relative order. New orders join by deadline without undoing prior approvals.
  const ordenar = (grupo: OrdemPlano[]) => {
    if (fila) return grupo;
    const aprovadas = grupo.filter(o => porId.get(o.id)?.sequencia_aprovada).sort((a, b) => porId.get(a.id)!.sequencia - porId.get(b.id)!.sequencia);
    const novas = grupo.filter(o => !porId.get(o.id)?.sequencia_aprovada).sort((a, b) => a.dataNecessaria.localeCompare(b.dataNecessaria));
    // A new order joins by deadline, but never ahead of an approved order whose delivery is already scheduled.
    for (const nova of novas) {
      const i = aprovadas.findIndex(o => o.dataNecessaria > nova.dataNecessaria);
      const piso = aprovadas.reduce((u, o, n) => (o.travada && porId.get(o.id)?.sequencia_aprovada ? n + 1 : u), 0);
      aprovadas.splice(i < 0 ? aprovadas.length : Math.max(i, piso), 0, nova);
    }
    return aprovadas;
  };
  // What the user chose as priority first, then customer orders, then replenishment and the rest.
  ordens.splice(0, ordens.length, ...[2, 1, 0].flatMap(n => ordenar(ordens.filter(o => Math.min(2, Math.max(0, nivelDaOrdem(o))) === n))));
  const dia = (iso: string) => new Date(iso).toLocaleDateString('en-CA');
  const entrada: EntradaPlano = {
    funcionarios: d.funcionarios,
    ajudantes: d.ajudantes ?? [],
    hoje, calendario: calendarioDe(d.config, d.diasCalendario), ordens, fichas: fichasDe(d),
    maquinas: d.maquinas.map(m => ({ id: m.id, nome: m.nome, unidadeId: m.unidade_id, limpezaMinutos: m.limpeza_minutos, limpezaQuando: m.limpeza_quando, operadores: d.habilitados.filter(h => h.maquina_id === m.id).map(h => h.usuario_id), conhecimento: Object.fromEntries(d.habilitados.filter(h => h.maquina_id === m.id).map(h => [h.usuario_id, PESO_CONHECIMENTO[h.grau_conhecimento ?? 'iniciante'] ?? 0])) })),
    unidades: Object.fromEntries([...d.materias, ...d.produzidos].map(p => [p.id, p.unidade])),
    saldos: Object.fromEntries(d.materias.map(p => [p.id, Number(p.estoque_saldo) || 0])), compras: d.compras,
    paradas: [
      ...[...d.paradas, ...(d.paradasProgramadas ?? [])].map(p => ({ maquinaId: p.maquina_id, inicio: dia(p.inicio), retorno: p.previsao_retorno ? dia(p.previsao_retorno) : null })),
      ...d.maquinas.filter(m => m.em_manutencao).map(m => ({ maquinaId: m.id, inicio: hoje, retorno: null })),
    ],
    faltas: d.faltas.map(f => ({ funcionarioId: f.funcionario_id, data: f.data })),
    escala: (d.escala ?? []).map(x => ({ data: x.data, funcionarioId: x.funcionario_id, maquinaId: x.maquina_id, papel: x.papel })),
    horasExtras: d.horasExtras.map(h => ({ maquinaId: h.maquina_id, data: h.data, minutos: h.minutos })),
  };
  // A simulated queue is the user's own choice; the saved one gets minimum stock next to customer orders only while no delivery is at risk.
  return fila ? entrada : juntarReposicaoAosPedidos(entrada);
}

export interface ItemPlano { id: string; sequencia: number; maquina_id: string | null; data_prevista: string | null; prioridade_nivel?: number | null }
/** What approving a plan writes: queue position, machine (the planned one when the fixed machine cannot run) and forecast. */
export function itensDoPlano(e: EntradaPlano, plano: Plano): ItemPlano[] {
  return plano.ordens.map((o, i) => ({ id: o.id, sequencia: i + 1, maquina_id: o.etapas[0]?.maquinaId ?? null, data_prevista: o.fim, prioridade_nivel: e.ordens.find(x => x.id === o.id)?.nivel ?? null }));
}
/**
 * Self-management: regroups while it saves setup without delaying anyone, moves orders off machines that cannot
 * run and refreshes forecasts. Returns nothing to write when the saved plan already matches.
 */
export function ajusteAutomatico(d: DadosProducao, hoje: string): { entrada: EntradaPlano; plano: Plano; itens: ItemPlano[]; mudou: boolean; resumo: string; remanejadas: number; agrupadas: number; previsoes: number } {
  let entrada = montarEntrada(d, hoje), agrupadas = 0;
  for (let i = 0; i < 5; i++) { const [s] = sugerirAgrupamentos(entrada); if (!s) break; agrupadas += s.ordemIds.length; const pos = new Map(s.sequencia.map((id, n) => [id, n])); entrada = { ...entrada, ordens: [...entrada.ordens].sort((a, b) => pos.get(a.id)! - pos.get(b.id)!) }; }
  const plano = planejar(entrada), itens = itensDoPlano(entrada, plano), salvas = new Map(d.ordens.map(o => [o.id, o]));
  const remanejadas = itens.filter(i => i.maquina_id && i.maquina_id !== salvas.get(i.id)?.maquina_id).length;
  const previsoes = itens.filter(i => i.data_prevista && i.data_prevista !== salvas.get(i.id)?.data_prevista).length;
  const prioridades = itens.filter(i => i.sequencia !== salvas.get(i.id)?.sequencia).length;
  const juntas = prioridades ? entrada.ordens.filter(o => o.nivelAutomatico != null).length : 0;
  const partes = [prioridades && `${prioridades} posição(ões) ajustada(s) por prioridade e prazo`, remanejadas && `${remanejadas} ordem(ns) remanejada(s) de máquina`, agrupadas && `${agrupadas} ordem(ns) agrupada(s)`, juntas && `${juntas} reposição(ões) de estoque mínimo junto de pedidos, sem risco para as entregas`, previsoes && `${previsoes} previsão(ões) atualizada(s)`].filter(Boolean);
  return { entrada, plano, itens, mudou: partes.length > 0, resumo: partes.join(', '), remanejadas, agrupadas, previsoes };
}
