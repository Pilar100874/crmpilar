import { calcularProducao, converterQuantidade, unidadeCadastrada, type FichaProducao, type UnidadesCadastroPorProduto } from './fichaProducao';
import { somarDias, type OrdemPlanejada } from './planejamento';

/** Why an order exists; every screen shows it through `rotuloMotivo`. */
export type MotivoProducao = 'pedido_cliente' | 'reposicao_estoque' | 'amostra' | 'uso_interno';
export const MOTIVOS_PRODUCAO: { id: MotivoProducao; rotulo: string }[] = [
  { id: 'pedido_cliente', rotulo: 'Pedido de cliente' }, { id: 'reposicao_estoque', rotulo: 'Reposição de estoque' },
  { id: 'amostra', rotulo: 'Amostra / teste' }, { id: 'uso_interno', rotulo: 'Uso interno' },
];
export function rotuloMotivo(o: { motivo?: string | null; pedido?: string | null; cliente?: string | null; unidade?: string | null }): string {
  if (o.motivo === 'pedido_cliente') return `Pedido ${o.pedido ?? ''}${o.cliente ? ` · ${o.cliente}` : ''}`.trim();
  if (o.motivo === 'reposicao_estoque') return `Reposição de estoque${o.unidade ? ` · ${o.unidade}` : ''}`;
  return MOTIVOS_PRODUCAO.find(m => m.id === o.motivo)?.rotulo ?? 'Sem motivo informado';
}

export interface SaldoReposicao { produtoId: string; unidadeId: string; saldo: number; minimo: number }
export interface SugestaoReposicao extends SaldoReposicao { emProducao: number; /** Promised to released customer orders not invoiced yet. */ comprometido: number; sugerido: number; detalhe: string }
export interface ComprometidoPedidos { produtoId: string; unidadeId: string | null; quantidade: number }
/**
 * Stock replenishment: a product is suggested when what is on hand, minus what released customer orders already
 * took, plus what is being produced into that unit, is below the unit's minimum; rounded up to the production lot.
 * An order without unit counts against the product's only unit with a minimum, never against several.
 */
export function sugerirReposicao(saldos: SaldoReposicao[], abertas: { produtoId: string; reposicaoUnidadeId: string | null; restante: number }[], lotes: Record<string, number> = {}, comprometidos: ComprometidoPedidos[] = []): SugestaoReposicao[] {
  const n = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
  const comMinimo = saldos.filter(s => s.minimo > 0);
  return comMinimo.flatMap(s => {
    const emProducao = abertas.reduce((t, o) => t + (o.produtoId === s.produtoId && o.reposicaoUnidadeId === s.unidadeId ? Math.max(0, o.restante) : 0), 0);
    const unica = comMinimo.filter(x => x.produtoId === s.produtoId).length === 1;
    const comprometido = comprometidos.reduce((t, c) => t + (c.produtoId === s.produtoId && (c.unidadeId === s.unidadeId || (c.unidadeId == null && unica)) ? Math.max(0, c.quantidade) : 0), 0);
    const falta = s.minimo - s.saldo + comprometido - emProducao;
    if (falta <= 1e-9) return [];
    const lote = lotes[s.produtoId] > 0 ? lotes[s.produtoId] : 1;
    return [{ ...s, emProducao, comprometido, sugerido: Math.ceil(falta / lote - 1e-9) * lote, detalhe: `Saldo ${n(s.saldo)}${comprometido ? ` − ${n(comprometido)} em pedidos aprovados` : ''}${emProducao ? ` + ${n(emProducao)} em produção` : ''} · mínimo ${n(s.minimo)}` }];
  });
}

export interface UsoBobina { consumo: number; perda: number }
/**
 * Continuous materials (paper reels): each day records the theoretical use; when the reel leaves the machine the
 * leftover is weighed and the hidden loss is what the daily records did not explain.
 */
export function conciliarBobina(pesoInicial: number, usos: UsoBobina[], sobraPesada?: number | null) {
  const usado = usos.reduce((s, u) => s + u.consumo, 0), perdaApontada = usos.reduce((s, u) => s + u.perda, 0);
  const saldoEstimado = pesoInicial - usado - perdaApontada;
  if (sobraPesada == null) return { usado, perdaApontada, saldoEstimado, consumoReal: null, perdaOculta: null, perdaTotal: null, percentualPerda: null };
  const consumoReal = pesoInicial - sobraPesada, perdaOculta = saldoEstimado - sobraPesada, perdaTotal = perdaApontada + perdaOculta;
  return { usado, perdaApontada, saldoEstimado, consumoReal, perdaOculta, perdaTotal, percentualPerda: consumoReal > 0 ? (perdaTotal / consumoReal) * 100 : 0 };
}
/** Theoretical use of one raw material for what was produced, in the raw material's registered unit. */
export function consumoTeorico(f: FichaProducao | undefined, materiaId: string, produzido: number, unidades: UnidadesCadastroPorProduto): number | null {
  if (!f || !(produzido > 0)) return null;
  const grupo = f.materiais.find(g => g.opcoes.some(o => o.produto_id === materiaId)), opcao = grupo?.opcoes.find(o => o.produto_id === materiaId);
  const m = grupo && opcao ? calcularProducao(f, produzido, { [grupo.id]: opcao.id })?.materiais.find(x => x.grupo_id === grupo.id) : null;
  return m ? converterQuantidade(m.quantidade, m.unidade, unidadeCadastrada(unidades, materiaId)) ?? m.quantidade : null;
}

export interface RequisicaoSugerida { produtoId: string; quantidade: number; unidade: string; necessarioEm: string; maquinaId: string | null; localEntrega: string }
/** Raw materials to ask for in advance, to be at the machine before the order starts. */
export function requisicoesDaOrdem(o: OrdemPlanejada, antecedenciaHoras: number, nomeMaquina: (id: string) => string, hoje: string): RequisicaoSugerida[] {
  if (!o.inicio) return [];
  const antes = somarDias(o.inicio, -Math.ceil(antecedenciaHoras / 24)), maquinaId = o.etapas[0]?.maquinaId ?? null;
  return o.materiais.map(m => ({ produtoId: m.produtoId, quantidade: m.quantidade, unidade: m.unidade, necessarioEm: antes < hoje ? hoje : antes, maquinaId, localEntrega: maquinaId ? `Baia da ${nomeMaquina(maquinaId)}` : 'Setor de produção' }));
}
/** Production only starts when every requested raw material was checked at the machine. */
export const pendentesParaIniciar = <T extends { status: string }>(requisicoes: T[]) => requisicoes.filter(r => r.status === 'solicitada' || r.status === 'entregue');

/** Day goal of a note: what the machine should make of that product in the minutes worked. */
export function metaDoApontamento(f: FichaProducao | undefined, maquinaId: string, minutos: number): number | null {
  const capacidades = (f?.etapas ?? []).flatMap(e => e.opcoes.filter(o => o.maquina_id === maquinaId).map(o => o.capacidade_minuto));
  return capacidades.length && minutos > 0 ? Math.min(...capacidades) * minutos : null;
}
export interface ApontamentoDia { maquinaId: string; boa: number; perda: number; meta: number | null; operadores: string[]; motivoPerda?: string | null }
export function resumoPorMaquina(apontamentos: ApontamentoDia[]) {
  const mapa = new Map<string, { maquinaId: string; boa: number; perda: number; meta: number; pessoas: Set<string>; motivos: Record<string, number> }>();
  for (const a of apontamentos) {
    const r = mapa.get(a.maquinaId) ?? { maquinaId: a.maquinaId, boa: 0, perda: 0, meta: 0, pessoas: new Set<string>(), motivos: {} };
    r.boa += a.boa; r.perda += a.perda; r.meta += a.meta ?? 0; a.operadores.forEach(p => r.pessoas.add(p));
    if (a.perda > 0) r.motivos[a.motivoPerda || 'Sem motivo'] = (r.motivos[a.motivoPerda || 'Sem motivo'] ?? 0) + a.perda;
    mapa.set(a.maquinaId, r);
  }
  return [...mapa.values()].map(r => ({ ...r, pessoas: [...r.pessoas], atingido: r.meta > 0 ? (r.boa / r.meta) * 100 : null, percentualPerda: r.boa + r.perda > 0 ? (r.perda / (r.boa + r.perda)) * 100 : 0 }));
}
export const MOTIVOS_PERDA = ['Regulagem de máquina', 'Defeito de matéria-prima', 'Corte errado', 'Falha mecânica', 'Falta de energia', 'Troca de bobina', 'Outro'] as const;
export const MOTIVOS_PARADA: { id: string; rotulo: string }[] = [
  { id: 'defeito', rotulo: 'Defeito' }, { id: 'manutencao', rotulo: 'Manutenção' }, { id: 'falta_energia', rotulo: 'Falta de energia' },
  { id: 'falta_material', rotulo: 'Falta de material' }, { id: 'falta_operador', rotulo: 'Falta de operador' }, { id: 'regulagem', rotulo: 'Regulagem' }, { id: 'outro', rotulo: 'Outro' },
];

export type SituacaoMateria = 'conferida' | 'entregue' | 'solicitada' | 'nao_solicitada' | 'sem_saldo';
export interface ItemQuadro { ordemId: string; numero: number; produtoId: string; etapa: string; inicio: string; fim: string; atrasoDias: number; materiais: { produtoId: string; quantidade: number; unidade: string; situacao: SituacaoMateria; ate: string | null }[] }
/** Working days shown on the shop-floor board: today plus the next ones the shift works. */
export function diasDoQuadro(hoje: string, diasSemana: number[], quantidade: number): string[] {
  const dias = [hoje];
  for (let i = 1; dias.length < quantidade && i < 60; i++) { const d = somarDias(hoje, i); if (diasSemana.includes(new Date(d + 'T00:00:00Z').getUTCDay())) dias.push(d); }
  return dias;
}
/**
 * Board for the TV: what each machine runs on each day and whether every raw material is where it should be
 * (checked at the machine, delivered but unchecked, requested, not requested yet or without stock).
 */
export function quadroProducao(ordens: OrdemPlanejada[], requisicoes: { ordem_id: string; produto_id: string; status: string }[], dias: string[]): Record<string, Record<string, ItemQuadro[]>> {
  const quadro: Record<string, Record<string, ItemQuadro[]>> = {};
  for (const o of ordens) for (const e of o.etapas) for (const dia of dias) {
    if (dia < e.inicio || dia > e.fim) continue;
    const materiais = o.materiais.map(m => {
      const pedido = requisicoes.find(q => q.ordem_id === o.id && q.produto_id === m.produtoId)?.status;
      const situacao: SituacaoMateria = pedido === 'conferida' || pedido === 'entregue' || pedido === 'solicitada' ? pedido : !m.disponivelEm || m.disponivelEm > dia ? 'sem_saldo' : 'nao_solicitada';
      return { produtoId: m.produtoId, quantidade: m.quantidade, unidade: m.unidade, situacao, ate: situacao === 'sem_saldo' ? m.disponivelEm : null };
    });
    ((quadro[e.maquinaId] ??= {})[dia] ??= []).push({ ordemId: o.id, numero: o.numero, produtoId: o.produtoId, etapa: e.nome, inicio: e.inicio, fim: e.fim, atrasoDias: o.atrasoDias, materiais });
  }
  return quadro;
}

/** Open orders a machine can run: fixed on it, or with it among the machines of the product recipe. */
export function ordensDaMaquina<T extends { produto_id: string; maquina_id: string | null }>(ordens: T[], fichas: Record<string, FichaProducao>, maquinaId: string): T[] {
  return ordens.filter(o => (o.maquina_id ? o.maquina_id === maquinaId : (fichas[o.produto_id]?.etapas ?? []).some(e => e.opcoes.some(x => x.maquina_id === maquinaId))));
}
/** Minutes a stop took inside one day (local day bounds given in ms); an open stop counts up to `agora`. */
export function minutosParada(p: { inicio: string; fim: string | null }, inicioDia: number, agora: number): number {
  const de = Math.max(new Date(p.inicio).getTime(), inicioDia), ate = Math.min(p.fim ? new Date(p.fim).getTime() : agora, inicioDia + 86400000, agora);
  return ate > de ? Math.round((ate - de) / 60000) : 0;
}
