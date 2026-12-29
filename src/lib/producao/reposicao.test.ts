import { describe, expect, it } from 'vitest';
import { sugerirReposicao } from '../../../supabase/functions/_shared/producao/reposicao';

const saldo = (valor: number) => [{ produtoId: 'p', unidadeId: 'u', saldo: valor, minimo: 100 }];
describe('limite percentual da reposição', () => {
  it('não cria pequenas reposições acima do percentual escolhido', () => {
    expect(sugerirReposicao(saldo(51), [], {}, [], 50)).toEqual([]);
  });
  it('no limite e abaixo dele repõe até o mínimo, não só até o percentual', () => {
    expect(sugerirReposicao(saldo(50), [], {}, [], 50)[0].sugerido).toBe(50);
    expect(sugerirReposicao(saldo(30), [], {}, [], 50)[0].sugerido).toBe(70);
  });
  it('usa o percentual informado, e não um limite fixo', () => {
    expect(sugerirReposicao(saldo(70), [], {}, [], 70)[0].sugerido).toBe(30);
    expect(sugerirReposicao(saldo(70), [], {}, [], 30)).toEqual([]);
  });
  it('considera pedidos comprometidos e ordens em produção antes de disparar', () => {
    const comprometido = [{ produtoId: 'p', unidadeId: 'u', quantidade: 30 }];
    expect(sugerirReposicao(saldo(80), [], {}, comprometido, 50)[0].sugerido).toBe(50);
    expect(sugerirReposicao(saldo(80), [{ produtoId: 'p', reposicaoUnidadeId: 'u', restante: 1 }], {}, comprometido, 50)).toEqual([]);
  });
  it('respeita o lote ao completar o estoque mínimo', () => {
    expect(sugerirReposicao(saldo(45), [], { p: 20 }, [], 50)[0].sugerido).toBe(60);
  });
  it('permite zero e cem por cento sem repor um estoque já coberto', () => {
    expect(sugerirReposicao(saldo(1), [], {}, [], 0)).toEqual([]);
    expect(sugerirReposicao(saldo(0), [], {}, [], 0)[0].sugerido).toBe(100);
    expect(sugerirReposicao(saldo(99), [], {}, [], 100)[0].sugerido).toBe(1);
    expect(sugerirReposicao(saldo(100), [], {}, [], 100)).toEqual([]);
  });
});