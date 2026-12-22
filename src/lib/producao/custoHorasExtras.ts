import type { FichaProducao } from './fichaProducao';
import { diaDaSemana } from './planejamento';

/** Overtime cost: hours × people × hourly value × (1 + surcharge); the surcharge of a day off applies outside the working days. */
export interface CustoHoraExtraConfig { custo_hora_operador?: number; adicional_hora_extra_pct?: number; adicional_folga_pct?: number; dias_semana: number[] }
export const custoHoraConfigurado = (c: CustoHoraExtraConfig) => Number(c.custo_hora_operador) > 0;

/** People an overtime keeps at work: the most operators any recipe asks for on the machine; every machine when none is given. */
export function pessoasDaHoraExtra(fichas: Record<string, FichaProducao | undefined>, maquinaId: string | null, maquinaIds: string[]): number {
  const daMaquina = (id: string) => {
    const pedidos = Object.values(fichas).flatMap(f => (f?.etapas ?? []).flatMap(e => e.opcoes.filter(o => o.maquina_id === id).map(o => o.operadores_necessarios ?? 1)));
    return pedidos.length ? Math.max(...pedidos) : 1;
  };
  return maquinaId ? daMaquina(maquinaId) : maquinaIds.reduce((t, id) => t + daMaquina(id), 0);
}

export function custoHoraExtra(h: { minutos: number; data: string; pessoas: number }, c: CustoHoraExtraConfig): number {
  const adicional = c.dias_semana.includes(diaDaSemana(h.data)) ? c.adicional_hora_extra_pct ?? 50 : c.adicional_folga_pct ?? 100;
  const valor = (Math.max(0, h.minutos) / 60) * Math.max(0, h.pessoas) * Math.max(0, Number(c.custo_hora_operador) || 0) * (1 + Math.max(0, adicional) / 100);
  return Math.round(valor * 100) / 100;
}
export const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
