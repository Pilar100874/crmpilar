import { describe, expect, it } from 'vitest';
import { consumoRegistrado, pendenciaExecucao } from './execucaoApontamento';

const material = { produto_id: 'papel', previsto: 10, consumido: 9, perda: 1, unidade: 'kg' };
describe('execução do apontamento', () => {
  it('exige horas reais, sem considerar um turno não informado como trabalhado', () => {
    expect(pendenciaExecucao(0, ['ana'], 'feita', [])).toContain('horas');
  });
  it('exige confirmar quem trabalhou', () => {
    expect(pendenciaExecucao(60, [], 'feita', [])).toContain('pessoa');
  });
  it('exige informar a situação da limpeza, aceitando que não foi feita', () => {
    expect(pendenciaExecucao(60, ['ana'], '', [])).toContain('limpeza');
    expect(pendenciaExecucao(60, ['ana'], 'nao_feita', [])).toBeNull();
  });
  it('recusa consumo ou perda negativos e não numéricos', () => {
    expect(pendenciaExecucao(60, ['ana'], 'feita', [{ ...material, consumido: -1 }])).toContain('consumo');
    expect(pendenciaExecucao(60, ['ana'], 'feita', [{ ...material, perda: NaN }])).toContain('consumo');
  });
  it('soma usado e perda de vários apontamentos para a conclusão, sem usar o previsto', () => {
    expect(consumoRegistrado([{ execucao: { consumos: [material], limpeza: 'feita' } }, { execucao: { consumos: [{ ...material, consumido: 5, perda: 2 }], limpeza: 'nao_feita' } }], 'papel')).toBe(17);
  });
  it('preserva o cálculo teórico quando não há registro de consumo', () => {
    expect(consumoRegistrado([{}], 'papel')).toBeNull();
  });
});