import type { FichaProducao } from './fichaProducao';

export interface MaquinaComUnidade { id: string; nome?: string; unidade_id?: string | null }

/** Máquinas que a unidade pode usar: as dela e as que ainda não têm unidade definida. */
export function maquinasDaUnidade<T extends MaquinaComUnidade>(maquinas: T[], unidadeId?: string | null): T[] {
  if (!unidadeId) return [];
  return maquinas.filter(m => !m.unidade_id || m.unidade_id === unidadeId);
}

const usadasNaFicha = (ficha: FichaProducao) => new Set(ficha.etapas.flatMap(e => e.opcoes.map(o => o.maquina_id)).filter(Boolean));

/** Lista oferecida na ficha: máquinas da unidade escolhida, mais as já usadas (para o nome continuar visível). */
export function maquinasParaFicha<T extends MaquinaComUnidade>(maquinas: T[], ficha: FichaProducao): T[] {
  const usadas = usadasNaFicha(ficha);
  const daUnidade = new Set(maquinasDaUnidade(maquinas, ficha.unidade_id).map(m => m.id));
  return maquinas.filter(m => daUnidade.has(m.id) || usadas.has(m.id));
}

/** A produção com máquinas exige a unidade, e toda máquina usada precisa ser dessa unidade. */
export function validarUnidadeProducao(ficha: FichaProducao, maquinas: MaquinaComUnidade[], empresaTemUnidades: boolean): string | null {
  if (!empresaTemUnidades) return null;
  const usadas = usadasNaFicha(ficha);
  if (!usadas.size) return null;
  if (!ficha.unidade_id) return 'Informe a unidade da empresa onde o produto é produzido';
  const outra = maquinas.find(m => usadas.has(m.id) && m.unidade_id && m.unidade_id !== ficha.unidade_id);
  return outra ? `A máquina ${outra.nome || ''} pertence a outra unidade. Troque a máquina ou a unidade da produção`.replace('  ', ' ') : null;
}
