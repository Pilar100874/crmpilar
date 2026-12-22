import { describe, expect, it } from 'vitest';
import { sugerirReposicao } from './chaoDeFabrica';
import { custoHoraExtra, custoHoraConfigurado, pessoasDaHoraExtra } from './custoHorasExtras';
import type { FichaProducao } from './fichaProducao';

describe('reposição desconta pedidos aprovados', () => {
  const saldo = [{ produtoId: 'A', unidadeId: 'u1', saldo: 400, minimo: 300 }];
  it('saldo acima do mínimo passa a pedir reposição quando pedidos aprovados já levam parte dele', () => {
    expect(sugerirReposicao(saldo, [], { A: 50 })).toEqual([]);
    expect(sugerirReposicao(saldo, [], { A: 50 }, [{ produtoId: 'A', unidadeId: 'u1', quantidade: 180 }])).toMatchObject([{ comprometido: 180, sugerido: 100 }]);
  });
  it('o que já está em produção para o pedido cobre o que ele comprometeu', () => {
    expect(sugerirReposicao(saldo, [{ produtoId: 'A', reposicaoUnidadeId: 'u1', restante: 180 }], {}, [{ produtoId: 'A', unidadeId: 'u1', quantidade: 180 }])).toEqual([]);
  });
  it('pedido de outra unidade não desconta; pedido sem unidade só desconta quando o produto tem uma única unidade com mínimo', () => {
    expect(sugerirReposicao(saldo, [], {}, [{ produtoId: 'A', unidadeId: 'u2', quantidade: 500 }])).toEqual([]);
    expect(sugerirReposicao(saldo, [], {}, [{ produtoId: 'A', unidadeId: null, quantidade: 150 }])).toMatchObject([{ sugerido: 50 }]);
    const duas = [...saldo, { produtoId: 'A', unidadeId: 'u2', saldo: 400, minimo: 300 }];
    expect(sugerirReposicao(duas, [], {}, [{ produtoId: 'A', unidadeId: null, quantidade: 150 }])).toEqual([]);
  });
});

describe('custo das horas extras', () => {
  // 2026-01-05 é segunda-feira; 2026-01-10 é sábado.
  const config = { custo_hora_operador: 20, adicional_hora_extra_pct: 50, adicional_folga_pct: 100, dias_semana: [1, 2, 3, 4, 5] };
  it('2 h de 2 pessoas a R$ 20 com 50% custam R$ 120 em dia de trabalho e R$ 160 em dia de folga (100%)', () => {
    expect(custoHoraExtra({ minutos: 120, data: '2026-01-05', pessoas: 2 }, config)).toBe(120);
    expect(custoHoraExtra({ minutos: 120, data: '2026-01-10', pessoas: 2 }, config)).toBe(160);
  });
  it('sem valor da hora informado o custo é zero e fica marcado como não configurado', () => {
    expect(custoHoraExtra({ minutos: 120, data: '2026-01-05', pessoas: 2 }, { dias_semana: [1] })).toBe(0);
    expect(custoHoraConfigurado({ dias_semana: [1] })).toBe(false);
  });
  it('conta as pessoas pela ficha: o maior número pedido na máquina, ou a soma de todas as máquinas', () => {
    const ficha = (ops: [string, number | undefined][]): FichaProducao => ({ quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'Corte', opcoes: ops.map(([m, n]) => ({ id: m, maquina_id: m, capacidade_minuto: 1, operadores_necessarios: n })) }] });
    const fichas = { A: ficha([['M1', 2], ['M2', undefined]]), B: ficha([['M1', 3]]) };
    expect(pessoasDaHoraExtra(fichas, 'M1', ['M1', 'M2'])).toBe(3);
    expect(pessoasDaHoraExtra(fichas, null, ['M1', 'M2', 'M3'])).toBe(5);
  });
});
