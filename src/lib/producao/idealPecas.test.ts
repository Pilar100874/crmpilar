import { describe, expect, it } from 'vitest';
import { somarIdealPecas } from './idealPecas';

describe('somarIdealPecas', () => {
  it('soma o ideal de todas as máquinas e separa por unidade', () => {
    const s = somarIdealPecas([
      { maquina: 'Impressora 1', unidadeId: 'matriz', quantidade: 2 },
      { maquina: 'Impressora 2', unidadeId: 'matriz', quantidade: 3 },
      { maquina: 'Corte', unidadeId: 'filial', quantidade: 1.5 },
      { maquina: 'Reserva', unidadeId: null, quantidade: 4 },
    ]);
    expect(s.total).toBe(10.5);
    expect(s.porUnidade).toEqual({ matriz: 5, filial: 1.5 });
    expect(s.semUnidade).toBe(4);
  });

  it('sem máquinas a soma é zero', () => {
    expect(somarIdealPecas([])).toEqual({ total: 0, porUnidade: {}, semUnidade: 0 });
  });
});
