import { describe, expect, it } from 'vitest';
import { CHAVE_MINIMO_VENDA, lerMinimoVenda, minimoVendaValido, salvarMinimoVenda } from './quantidadeMinimaVenda';

describe('Quantidade mínima para venda no cadastro', () => {
  it('não exige quantidade quando o flag está desmarcado', () => {
    expect(minimoVendaValido({ exigir: false, quantidade: '' })).toBe(true);
    expect(lerMinimoVenda({})).toEqual({ exigir: false, quantidade: '' });
  });
  it.each(['', '0', '-1', 'NaN', 'Infinity'])('exige quantidade positiva quando marcado: %s', quantidade => {
    expect(minimoVendaValido({ exigir: true, quantidade })).toBe(false);
    expect(() => salvarMinimoVenda({ [CHAVE_MINIMO_VENDA]: { exigir: true, quantidade } })).toThrow();
  });
  it('preserva o flag, a quantidade fracionada e os demais campos ao salvar e reabrir', () => {
    const campos = salvarMinimoVenda({ cor: 'azul', [CHAVE_MINIMO_VENDA]: { exigir: true, quantidade: '2.5' } });
    expect(campos.cor).toBe('azul');
    expect(campos[CHAVE_MINIMO_VENDA]).toEqual({ exigir: true, quantidade: 2.5 });
    expect(lerMinimoVenda(JSON.parse(JSON.stringify(campos)))).toEqual({ exigir: true, quantidade: '2.5' });
  });
  it('remove a restrição salva ao desmarcar', () => {
    expect(salvarMinimoVenda({ [CHAVE_MINIMO_VENDA]: { exigir: false, quantidade: '10' } })[CHAVE_MINIMO_VENDA]).toEqual({ exigir: false, quantidade: null });
  });
});