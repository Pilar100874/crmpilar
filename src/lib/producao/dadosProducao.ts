import type { RegraEnvio } from '../orcamento/exigenciasCliente';
import { lerFicha, type FichaProducao } from './fichaProducao';
import { planejar, sugerirAgrupamentos, type CalendarioProducao, type EntradaPlano, type OrdemPlano, type Plano } from './planejamento';

export interface ConfigProducao { piloto_automatico: boolean; hora_inicio: string; hora_fim: string; intervalo_minutos: number; dias_semana: number[]; antecedencia_materia_horas: number; max_hora_extra_dia_minutos: number }
export const CONFIG_PADRAO: ConfigProducao = { piloto_automatico: false, hora_inicio: '07:00', hora_fim: '17:00', intervalo_minutos: 60, dias_semana: [1, 2, 3, 4, 5], antecedencia_materia_horas: 24, max_hora_extra_dia_minutos: 120 };
export interface OrdemProducao {
  id: string; numero: number; produto_id: string; quantidade: number; quantidade_produzida: number; quantidade_perda: number; data_prevista: string; data_necessaria: string | null;
  status: string; orcamento_id: string | null; motivo: string | null; motivo_detalhe: string | null; unidade_id: string | null; reposicao_unidade_id: string | null; sequencia: number; maquina_id: string | null; observacoes: string | null;
}
export interface DadosProducao {
  config: ConfigProducao;
  maquinas: { id: string; nome: string; em_manutencao: boolean; unidade_id: string | null; limpeza_minutos: number; limpeza_quando: 'fim_ordem' | 'troca_produto' | 'fim_dia' }[];
  habilitados: { maquina_id: string; usuario_id: string }[];
  operadores: { id: string; nome: string }[];
  unidades: { id: string; nome: string }[];
  produzidos: { id: string; nome: string; codigo: string | null; unidade: string | null; ficha_producao: unknown }[];
  materias: { id: string; nome: string; codigo: string | null; unidade: string | null; estoque_saldo: number | null }[];
  ordens: OrdemProducao[];
  pedidos: { id: string; data_entrega_cliente: string | null; cliente: string; empresaId?: string | null; recebimentoPalete?: string | null }[];
  /** Per-product shipping rules of the customers that have open orders. */
  regrasEnvio?: RegraEnvio[];
  compras: { produtoId: string; quantidade: number; data: string; numero?: number }[];
  paradas: { id: string; maquina_id: string; motivo: string; descricao: string | null; inicio: string; previsao_retorno: string | null }[];
  faltas: { id: string; funcionario_id: string; data: string; motivo: string | null }[];
  horasExtras: { id: string; maquina_id: string | null; data: string; minutos: number; observacao: string | null }[];
  requisicoes: { id: string; ordem_id: string; maquina_id: string | null; produto_id: string; quantidade: number; unidade: string; necessario_em: string; local_entrega: string; status: string; quantidade_conferida: number | null }[];
  saldosUnidade: { produto_id: string; unidade_id: string; saldo: number; estoque_minimo: number }[];
}

export const hojeIso = () => new Date().toLocaleDateString('en-CA');
export const calendarioDe = (c: ConfigProducao): CalendarioProducao => ({ horaInicio: c.hora_inicio.slice(0, 5), horaFim: c.hora_fim.slice(0, 5), intervaloMinutos: c.intervalo_minutos, diasSemana: c.dias_semana });
export const restante = (o: Pick<OrdemProducao, 'quantidade' | 'quantidade_produzida'>) => Math.max(0, Number(o.quantidade) - Number(o.quantidade_produzida));
export function fichasDe(d: DadosProducao): Record<string, FichaProducao> {
  return Object.fromEntries(d.produzidos.filter(p => p.ficha_producao).map(p => [p.id, lerFicha(p.ficha_producao)]));
}

/** Engine input from what is saved; `fila` overrides queue order and fixed machines for a simulation. */
export function montarEntrada(d: DadosProducao, hoje: string, fila?: { id: string; maquinaId: string | null }[]): EntradaPlano {
  const porId = new Map(d.ordens.map(o => [o.id, o]));
  const ordens: OrdemPlano[] = (fila ?? d.ordens.map(o => ({ id: o.id, maquinaId: o.maquina_id }))).flatMap(f => {
    const o = porId.get(f.id);
    return o && restante(o) > 0 ? [{ id: o.id, numero: o.numero, produtoId: o.produto_id, quantidade: restante(o), dataNecessaria: o.data_necessaria ?? o.data_prevista, maquinaId: f.maquinaId }] : [];
  });
  const dia = (iso: string) => new Date(iso).toLocaleDateString('en-CA');
  return {
    hoje, calendario: calendarioDe(d.config), ordens, fichas: fichasDe(d),
    maquinas: d.maquinas.map(m => ({ id: m.id, nome: m.nome, limpezaMinutos: m.limpeza_minutos, limpezaQuando: m.limpeza_quando, operadores: d.habilitados.filter(h => h.maquina_id === m.id).map(h => h.usuario_id) })),
    unidades: Object.fromEntries([...d.materias, ...d.produzidos].map(p => [p.id, p.unidade])),
    saldos: Object.fromEntries(d.materias.map(p => [p.id, Number(p.estoque_saldo) || 0])), compras: d.compras,
    paradas: [
      ...d.paradas.map(p => ({ maquinaId: p.maquina_id, inicio: dia(p.inicio), retorno: p.previsao_retorno ? dia(p.previsao_retorno) : null })),
      ...d.maquinas.filter(m => m.em_manutencao).map(m => ({ maquinaId: m.id, inicio: hoje, retorno: null })),
    ],
    faltas: d.faltas.map(f => ({ funcionarioId: f.funcionario_id, data: f.data })),
    horasExtras: d.horasExtras.map(h => ({ maquinaId: h.maquina_id, data: h.data, minutos: h.minutos })),
  };
}

export interface ItemPlano { id: string; sequencia: number; maquina_id: string | null; data_prevista: string | null }
/** What approving a plan writes: queue position, machine (the planned one when the fixed machine cannot run) and forecast. */
export function itensDoPlano(e: EntradaPlano, plano: Plano): ItemPlano[] {
  return plano.ordens.map((o, i) => ({ id: o.id, sequencia: i + 1, maquina_id: o.remanejada ? o.etapas[0]?.maquinaId ?? null : e.ordens[i].maquinaId ?? null, data_prevista: o.fim }));
}
/**
 * Self-management: regroups while it saves setup without delaying anyone, moves orders off machines that cannot
 * run and refreshes forecasts. Returns nothing to write when the saved plan already matches.
 */
export function ajusteAutomatico(d: DadosProducao, hoje: string): { itens: ItemPlano[]; mudou: boolean; resumo: string; remanejadas: number; agrupadas: number; previsoes: number } {
  let entrada = montarEntrada(d, hoje), agrupadas = 0;
  for (let i = 0; i < 5; i++) { const [s] = sugerirAgrupamentos(entrada); if (!s) break; agrupadas += s.ordemIds.length; const pos = new Map(s.sequencia.map((id, n) => [id, n])); entrada = { ...entrada, ordens: [...entrada.ordens].sort((a, b) => pos.get(a.id)! - pos.get(b.id)!) }; }
  const plano = planejar(entrada), itens = itensDoPlano(entrada, plano), salvas = new Map(d.ordens.map(o => [o.id, o]));
  const remanejadas = plano.ordens.filter(o => o.remanejada).length;
  const previsoes = itens.filter(i => i.data_prevista && i.data_prevista !== salvas.get(i.id)?.data_prevista).length;
  const partes = [remanejadas && `${remanejadas} ordem(ns) remanejada(s) de máquina`, agrupadas && `${agrupadas} ordem(ns) agrupada(s)`, previsoes && `${previsoes} previsão(ões) atualizada(s)`].filter(Boolean);
  return { itens, mudou: partes.length > 0, resumo: partes.join(', '), remanejadas, agrupadas, previsoes };
}
