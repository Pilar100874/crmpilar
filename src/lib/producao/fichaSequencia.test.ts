import { describe, expect, it } from 'vitest';
import type { FichaProducao } from './fichaProducao';
import { planejar, type EntradaPlano, type OrdemPlano } from './planejamento';
import { fichaDaSequencia } from './fichaSequencia';

// 2026-01-05 é segunda-feira; turno de 480 min; 1 unidade por minuto. Cada bobina rende 50 unidades.
const ficha: FichaProducao = {
  quantidade_base: 1, unidade_produto: 'un',
  materiais: [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'b', produto_id: 'BOB', quantidade: 1, unidade: 'un', rendimento: 50 }] }],
  etapas: [{ id: 'e', nome: 'Rebobinar', material_regra_id: 'g', opcoes: [{ id: 'o', maquina_id: 'M1', capacidade_minuto: 1, setup_minutos: 20, setup_troca_material_minutos: 10 }] }],
};
const ordem = (id: string, quantidade: number, dataNecessaria: string): OrdemPlano => ({ id, numero: Number(id.slice(1)), produtoId: 'A', quantidade, dataNecessaria });
const entrada = (mais: Partial<EntradaPlano> = {}): EntradaPlano => ({
  hoje: '2026-01-05', calendario: { horaInicio: '08:00', horaFim: '17:00', intervaloMinutos: 60, diasSemana: [1, 2, 3, 4, 5] },
  maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 15, limpezaQuando: 'fim_ordem', operadores: [] }], fichas: { A: ficha }, unidades: { BOB: 'un' },
  ordens: [ordem('o1', 200, '2026-01-05'), ordem('o2', 200, '2026-01-05')], saldos: { BOB: 5 }, compras: [], paradas: [], faltas: [], horasExtras: [], ...mais,
});
const ler = (e: EntradaPlano) => fichaDaSequencia(planejar(e), e.hoje);

describe('ficha completa da sequência de produção', () => {
  it('passa o saldo restante da matéria-prima de uma ordem para a próxima', () => {
    const { linhas } = ler(entrada({ saldos: { BOB: 10 } }));
    expect(linhas.map(l => [l.ordem.materiais[0].saldoAntes, l.ordem.materiais[0].quantidade, l.ordem.materiais[0].saldoDepois])).toEqual([[10, 4, 6], [6, 4, 2]]);
    expect(linhas.every(l => !l.quebras.length)).toBe(true);
  });
  it('soma preparação, trocas de bobina, produção e limpeza no tempo de cada ordem', () => {
    const { linhas, tempos } = ler(entrada({ saldos: { BOB: 10 } }));
    // 4 bobinas = 3 trocas de 10 min; a primeira ordem paga o setup e a troca inicial, a segunda (mesmo item e bobina) não.
    expect(linhas[0].tempos).toEqual({ setup: 20, trocas: 40, reposicoes: 3, producao: 200, limpeza: 15, total: 275 });
    expect(linhas[1].tempos).toEqual({ setup: 0, trocas: 30, reposicoes: 3, producao: 200, limpeza: 15, total: 245 });
    expect(tempos.total).toBe(520);
    expect(linhas[1].ordem.fim).toBe('2026-01-06'); // 520 min não cabem no turno de 480
  });
  it('acusa a quebra de produção quando o saldo que sobra não cobre a ordem seguinte', () => {
    const { linhas, comQuebra, prazosEmRisco } = ler(entrada());
    expect(linhas[1].ordem.materiais[0]).toMatchObject({ saldoAntes: 1, saldoDepois: -3 });
    expect(linhas[1].quebras).toEqual([{ tipo: 'sem_materia', produtoId: 'BOB', falta: 3, unidade: 'un' }]);
    expect(linhas[1].prazo).toEqual({ solicitada: '2026-01-05', prevista: null, dias: null, emRisco: true });
    expect([comQuebra, prazosEmRisco]).toEqual([1, 1]);
  });
  it('quando há compra a caminho, mostra até quando a ordem espera e o atraso frente à data solicitada', () => {
    const { linhas } = ler(entrada({ compras: [{ produtoId: 'BOB', quantidade: 10, data: '2026-01-08' }] }));
    expect(linhas[1].quebras).toEqual([{ tipo: 'aguarda_materia', produtoId: 'BOB', falta: 3, unidade: 'un', data: '2026-01-08' }]);
    expect(linhas[1].prazo).toMatchObject({ prevista: '2026-01-08', dias: 3, emRisco: true });
    expect(linhas[0].prazo).toMatchObject({ prevista: '2026-01-05', dias: 0, emRisco: false });
  });
  it('acusa a máquina sem operador no dia', () => {
    const { linhas } = ler(entrada({ saldos: { BOB: 10 }, ordens: [ordem('o1', 100, '2026-01-09')], maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: ['ana'] }], faltas: [{ funcionarioId: 'ana', data: '2026-01-05' }] }));
    expect(linhas[0].quebras).toEqual([{ tipo: 'sem_operador', maquinaId: 'M1', datas: ['2026-01-05'] }]);
    expect(linhas[0].prazo).toMatchObject({ prevista: '2026-01-06', dias: -3, emRisco: false });
  });
});
