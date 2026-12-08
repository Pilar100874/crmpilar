import { describe, expect, it } from 'vitest';
import { fichaVazia, type FichaProducao } from './fichaProducao';
import { maquinasDaUnidade, maquinasParaFicha, validarUnidadeProducao } from './unidadeProducao';

const maquinas = [
  { id: 'a', nome: 'Rebobinadeira', unidade_id: 'u1' },
  { id: 'b', nome: 'Cortadeira', unidade_id: 'u2' },
  { id: 'c', nome: 'Seladora', unidade_id: null },
];
const fichaCom = (maquinaId: string, unidade_id?: string): FichaProducao => ({
  ...fichaVazia(), unidade_id,
  etapas: [{ id: 'e1', nome: 'Corte', opcoes: [{ id: 'o1', maquina_id: maquinaId, capacidade_minuto: 1 }] }],
});

describe('unidade da produção', () => {
  it('cada unidade só enxerga as próprias máquinas e as sem unidade', () => {
    expect(maquinasDaUnidade(maquinas, 'u1').map(m => m.id)).toEqual(['a', 'c']);
    expect(maquinasDaUnidade(maquinas, null)).toEqual([]);
  });
  it('mantém visível a máquina já usada na ficha', () => {
    expect(maquinasParaFicha(maquinas, fichaCom('b', 'u1')).map(m => m.id)).toEqual(['a', 'b', 'c']);
  });
  it('exige a unidade quando a produção usa máquinas', () => {
    expect(validarUnidadeProducao(fichaCom('a'), maquinas, true)).toMatch(/Informe a unidade/);
    expect(validarUnidadeProducao(fichaVazia(), maquinas, true)).toBeNull();
    expect(validarUnidadeProducao(fichaCom('a'), maquinas, false)).toBeNull();
  });
  it('recusa máquina de outra unidade', () => {
    expect(validarUnidadeProducao(fichaCom('b', 'u1'), maquinas, true)).toMatch(/Cortadeira pertence a outra unidade/);
    expect(validarUnidadeProducao(fichaCom('a', 'u1'), maquinas, true)).toBeNull();
    expect(validarUnidadeProducao(fichaCom('c', 'u1'), maquinas, true)).toBeNull();
  });
});
