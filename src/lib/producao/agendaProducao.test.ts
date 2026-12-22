import { describe, expect, it } from 'vitest';
import type { FichaProducao } from './fichaProducao';
import { planejar, type EntradaPlano, type OrdemPlano } from './planejamento';
import { agendaProducao, horarioDoDia } from './agendaProducao';

// 2026-01-05 é segunda-feira; turno 08:00–17:00 com 60 min de pausa (480 min); 1 unidade por minuto; 1 bobina por unidade.
const ficha: FichaProducao = {
  quantidade_base: 1, unidade_produto: 'un',
  materiais: [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'b', produto_id: 'BOB', quantidade: 1, unidade: 'un' }] }],
  etapas: [{ id: 'e', nome: 'Rebobinar', opcoes: [{ id: 'o', maquina_id: 'M1', capacidade_minuto: 1, operadores_necessarios: 2 }] }],
};
const ordem = (id: string, quantidade: number, dataNecessaria: string, mais: Partial<OrdemPlano> = {}): OrdemPlano => ({ id, numero: Number(id.slice(1)), produtoId: 'A', quantidade, dataNecessaria, ...mais });
const entrada = (mais: Partial<EntradaPlano> = {}): EntradaPlano => ({
  hoje: '2026-01-05', calendario: { horaInicio: '08:00', horaFim: '17:00', intervaloMinutos: 60, diasSemana: [1, 2, 3, 4, 5] },
  maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: ['ana', 'bia', 'caio'] }], fichas: { A: ficha }, unidades: { BOB: 'un' },
  ordens: [ordem('o1', 120, '2026-01-05'), ordem('o2', 600, '2026-01-09')], saldos: { BOB: 1000 }, compras: [], paradas: [], faltas: [], horasExtras: [], ...mais,
});
const agenda = (mais: Partial<EntradaPlano> = {}) => { const e = entrada(mais); return agendaProducao(planejar(e), e); };

describe('agenda de produção', () => {
  it('dá o horário de cada item e pula a pausa no meio do turno', () => {
    const [hoje] = agenda().dias, itens = hoje.colaboradores.flatMap(c => c.itens);
    expect(itens.map(i => [i.numero, i.inicio, i.fim])).toEqual([[1, '08:00', '10:00'], [2, '10:00', '17:00']]);
    const c = entrada().calendario;
    expect([horarioDoDia(c, '2026-01-05', 240, true), horarioDoDia(c, '2026-01-05', 240)]).toEqual(['12:00', '13:00']);
  });
  it('divide a ordem que não cabe no dia e diz quanto produzir em cada dia', () => {
    const dias = agenda().dias, o2 = dias.flatMap(d => d.colaboradores.flatMap(c => c.itens)).filter(i => i.numero === 2);
    expect(o2.map(i => [i.dia, i.quantidade, i.total, i.parte, i.partes])).toEqual([['2026-01-05', 360, 600, 1, 2], ['2026-01-06', 240, 600, 2, 2]]);
  });
  it('calcula a matéria-prima do dia com o saldo que sobra para o seguinte', () => {
    const o2 = agenda().dias.flatMap(d => d.colaboradores.flatMap(c => c.itens)).filter(i => i.numero === 2);
    // A ordem 1 usa 120 das 1000; a ordem 2 chega com 880, usa 360 no primeiro dia e 240 no segundo.
    expect(o2.map(i => i.materiais[0])).toEqual([
      { produtoId: 'BOB', unidade: 'un', necessario: 360, disponivel: 880, sobra: 520 },
      { produtoId: 'BOB', unidade: 'un', necessario: 240, disponivel: 520, sobra: 280 },
    ]);
  });
  it('agrupa por responsável, mantém a equipe da máquina no dia e não escala quem faltou', () => {
    const [hoje] = agenda({ faltas: [{ funcionarioId: 'ana', data: '2026-01-05' }] }).dias;
    expect(hoje.colaboradores.map(c => [c.id, c.itens.map(i => i.equipe)])).toEqual([['bia', [['bia', 'caio'], ['bia', 'caio']]]]);
  });
  it('avisa quantas pessoas faltam e separa o que ficou sem agenda', () => {
    const a = agenda({ maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: ['ana', 'bia'] }], faltas: [{ funcionarioId: 'ana', data: '2026-01-05' }], saldos: { BOB: 120 } });
    expect(a.semAgenda.map(o => o.numero)).toEqual([2]);
    expect(a.dias.every(d => d.dia !== '2026-01-05')).toBe(true); // sem as duas pessoas a máquina não roda hoje
    expect(agenda({ maquinas: [{ id: 'M1', nome: 'M1', limpezaMinutos: 0, limpezaQuando: 'fim_ordem', operadores: [] }] }).dias[0].colaboradores[0].id).toBeNull();
  });
  it('não coloca a mesma pessoa em duas máquinas ao mesmo tempo', () => {
    const f2: FichaProducao = { ...ficha, etapas: [{ id: 'e', nome: 'Cortar', opcoes: [{ id: 'o', maquina_id: 'M2', capacidade_minuto: 1 }] }] };
    const umaPessoa: FichaProducao = { ...ficha, etapas: [{ id: 'e', nome: 'Rebobinar', opcoes: [{ id: 'o', maquina_id: 'M1', capacidade_minuto: 1 }] }] };
    const maquina = (id: string) => ({ id, nome: id, limpezaMinutos: 0, limpezaQuando: 'fim_ordem' as const, operadores: ['ana'] });
    const [hoje] = agenda({ maquinas: [maquina('M1'), maquina('M2')], fichas: { A: umaPessoa, B: f2 }, ordens: [ordem('o1', 120, '2026-01-05'), { ...ordem('o2', 120, '2026-01-05'), produtoId: 'B' }] }).dias;
    expect(hoje.colaboradores.map(c => [c.id, c.itens.map(i => [i.maquinaId, i.faltamPessoas])])).toEqual([['ana', [['M1', 0]]], [null, [['M2', 1]]]]);
  });
  it('informa quando terminam os pedidos de clientes e a fila inteira', () => {
    const a = agenda({ ordens: [ordem('o1', 120, '2026-01-05', { prioridadePedido: true }), ordem('o2', 600, '2026-01-09')] });
    expect([a.terminaPedidos, a.terminaTudo, a.ordensPedido, a.ordensDemais]).toEqual(['2026-01-05', '2026-01-06', 1, 1]);
  });
});
