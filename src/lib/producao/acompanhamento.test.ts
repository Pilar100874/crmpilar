import { describe, expect, it } from 'vitest';
import type { FichaProducao } from './fichaProducao';
import { planejar, type EntradaPlano, type OrdemPlano } from './planejamento';
import { agendaDosDias, faltasDeMaterial, simularHorasExtras } from './acompanhamento';

// 2026-01-05 é segunda-feira; turno de 480 min; 1 unidade por minuto; cada unidade consome 1 bobina.
const ficha: FichaProducao = {
  quantidade_base: 1, unidade_produto: 'un',
  materiais: [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'b', produto_id: 'BOB', quantidade: 1, unidade: 'un' }] }],
  etapas: [{ id: 'e', nome: 'Rebobinar', opcoes: [{ id: 'o', maquina_id: 'M1', capacidade_minuto: 1 }] }],
};
const ordem = (id: string, quantidade: number, dataNecessaria: string): OrdemPlano => ({ id, numero: Number(id.slice(1)), produtoId: 'A', quantidade, dataNecessaria });
const entrada = (mais: Partial<EntradaPlano> = {}): EntradaPlano => ({
  hoje: '2026-01-05', calendario: { horaInicio: '08:00', horaFim: '17:00', intervaloMinutos: 60, diasSemana: [1, 2, 3, 4, 5] },
  maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: [] }], fichas: { A: ficha }, unidades: { BOB: 'un' },
  ordens: [ordem('o1', 480, '2026-01-05'), ordem('o2', 480, '2026-01-06'), ordem('o3', 480, '2026-01-07')], saldos: { BOB: 5000 }, compras: [], paradas: [], faltas: [], horasExtras: [], ...mais,
});

describe('acompanhamento: o que está previsto para hoje e os próximos dias', () => {
  it('mostra em cada dia o que o sistema planejou para cada máquina', () => {
    const dias = agendaDosDias(planejar(entrada()), [], ['2026-01-05', '2026-01-06', '2026-01-07']);
    expect(dias.map(d => [d.dia, d.ordens, d.maquinas[0].itens.map(i => i.numero)])).toEqual([['2026-01-05', 1, [1]], ['2026-01-06', 1, [2]], ['2026-01-07', 1, [3]]]);
  });
});

describe('acompanhamento: falta de material prevista com antecedência', () => {
  it('não acusa falta quando o saldo cobre a fila inteira', () => {
    const e = entrada();
    expect(faltasDeMaterial(planejar(e), e.compras, e.hoje)).toEqual([]);
  });
  it('avisa antes da quebra: o que comprar e até quando o material tem de estar na fábrica', () => {
    const e = entrada({ saldos: { BOB: 1000 } });
    const [f] = faltasDeMaterial(planejar(e), e.compras, e.hoje);
    // O saldo cobre as duas primeiras ordens (960); a terceira fica sem. O estoque acaba no fim da segunda, dia 06.
    expect(f).toMatchObject({ produtoId: 'BOB', situacao: 'sem_compra', saldo: 1000, necessario: 1440, aCaminho: 0, falta: 440, acabaEm: '2026-01-06', chegaEm: null });
    expect(f.ordens).toEqual([{ id: 'o3', numero: 3, falta: 440, espera: null, atrasoDias: 0 }]);
  });
  it('separa a compra que chega a tempo da que chega depois do prazo', () => {
    const aTempo = entrada({ saldos: { BOB: 1000 }, compras: [{ produtoId: 'BOB', quantidade: 500, data: '2026-01-07' }] });
    expect(faltasDeMaterial(planejar(aTempo), aTempo.compras, aTempo.hoje)[0]).toMatchObject({ situacao: 'compra_cobre', falta: 0, chegaEm: '2026-01-07' });
    const tarde = entrada({ saldos: { BOB: 1000 }, compras: [{ produtoId: 'BOB', quantidade: 500, data: '2026-01-12' }] });
    expect(faltasDeMaterial(planejar(tarde), tarde.compras, tarde.hoje)[0]).toMatchObject({ situacao: 'compra_atrasa', falta: 0, chegaEm: '2026-01-12', acabaEm: '2026-01-06' });
  });
});

describe('acompanhamento: simulação de horas extras', () => {
  // Três ordens de um turno cada, todas para o dia 06: a terceira termina no dia 07, um dia depois do prazo.
  const apertado = () => entrada({ ordens: [ordem('o1', 480, '2026-01-06'), ordem('o2', 480, '2026-01-06'), ordem('o3', 240, '2026-01-06')] });
  it('hora extra de hoje ou de um dia futuro traz a ordem de volta ao prazo, sem gravar nada', () => {
    const e = apertado();
    expect(planejar(e).ordens[2]).toMatchObject({ fim: '2026-01-07', atrasoDias: 1 });
    for (const data of ['2026-01-05', '2026-01-06']) {
      const s = simularHorasExtras(e, [{ maquinaId: 'M1', data, minutos: 240 }]);
      expect(s.recuperadas.map(o => o.id)).toEqual(['o3']);
      expect(s.continuamAtrasadas).toEqual([]);
      expect(s.minutos).toBe(240);
    }
    expect(e.horasExtras).toEqual([]);
  });
  it('mostra quando a hora extra é insuficiente ou não muda nada', () => {
    const e = apertado();
    const pouca = simularHorasExtras(e, [{ maquinaId: 'M1', data: '2026-01-05', minutos: 60 }]);
    expect(pouca.recuperadas).toEqual([]);
    expect(pouca.continuamAtrasadas.map(o => o.id)).toEqual(['o3']);
    const tarde = simularHorasExtras(e, [{ maquinaId: 'M1', data: '2026-01-20', minutos: 240 }]);
    expect(tarde.semEfeito).toBe(true);
  });
  it('conta por cima do que já está programado', () => {
    const e = { ...apertado(), horasExtras: [{ maquinaId: 'M1', data: '2026-01-05', minutos: 120 }] };
    const s = simularHorasExtras(e, [{ maquinaId: 'M1', data: '2026-01-06', minutos: 120 }]);
    expect(s.recuperadas.map(o => o.id)).toEqual(['o3']);
  });
});
