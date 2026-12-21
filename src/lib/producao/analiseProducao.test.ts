import { describe, expect, it } from 'vitest';
import { agruparAnalise, atingimento, fatoresAnalise, filtrarAnalise, inicioDaSemana, lerAnalise, porMotivo, situacaoDe, totalAnalise, type DadosAnalise, type MaquinaAnalise } from './analiseProducao';

const maquinas: MaquinaAnalise[] = [
  { id: 'm1', nome: 'Corte 1', setor: 'Corte', unidadeId: 'u1' },
  { id: 'm2', nome: 'Corte 2', setor: 'Corte', unidadeId: 'u1' },
  { id: 'm3', nome: 'Solda', setor: null, unidadeId: 'u2' },
];
const linha = (data: string, maquinaId: string, boa: number, meta: number | null, perda = 0) => ({ data, maquinaId, produtoId: 'p1', boa, perda, meta: meta ?? 0, boaComMeta: meta == null ? 0 : boa, minutos: 480 });
const base = (p: Partial<DadosAnalise>): DadosAnalise => ({ producao: [], paradas: [], faltas: [], perdas: [], horasExtras: [], operadores: [], ...p });

describe('análise de produção por período', () => {
  it('produção sem meta não entra no percentual atingido', () => {
    const t = totalAnalise(base({ producao: [linha('2026-12-01', 'm1', 80, 100), linha('2026-12-01', 'm2', 500, null)] }));
    expect(t.boa).toBe(580);
    expect(t.atingido).toBe(80);
    expect(atingimento(10, 0)).toBeNull();
  });
  it('classifica pela meta: 100% bom, 80% atenção, abaixo ruim', () => {
    expect([100, 80, 79.9, null].map(situacaoDe)).toEqual(['bom', 'aviso', 'ruim', 'sem_meta']);
  });
  it('agrupa por setor somando as máquinas e as paradas, pior primeiro', () => {
    const g = agruparAnalise(base({ producao: [linha('2026-12-01', 'm1', 50, 100), linha('2026-12-01', 'm2', 70, 100), linha('2026-12-01', 'm3', 100, 100)], paradas: [{ data: '2026-12-01', maquinaId: 'm1', motivo: 'Quebra', minutos: 90 }] }), maquinas, 'setor');
    expect(g.map(x => [x.chave, x.atingido, x.paradaMin])).toEqual([['Corte', 60, 90], ['Sem setor', 100, 0]]);
  });
  it('agrupa por semana a partir da segunda-feira, em ordem de data', () => {
    expect(inicioDaSemana('2026-12-06')).toBe('2026-11-30');
    expect(inicioDaSemana('2026-12-07')).toBe('2026-12-07');
    const g = agruparAnalise(base({ producao: [linha('2026-12-08', 'm1', 10, 10), linha('2026-12-01', 'm1', 5, 10), linha('2026-12-03', 'm1', 5, 10)] }), maquinas, 'semana');
    expect(g.map(x => [x.chave, x.boa])).toEqual([['2026-11-30', 10], ['2026-12-07', 10]]);
  });
  it('filtra por unidade, setor e máquina', () => {
    const d = base({ producao: [linha('2026-12-01', 'm1', 1, 1), linha('2026-12-01', 'm2', 2, 2), linha('2026-12-01', 'm3', 4, 4)] });
    expect(totalAnalise(filtrarAnalise(d, maquinas, { unidadeId: 'u1' })).boa).toBe(3);
    expect(totalAnalise(filtrarAnalise(d, maquinas, { setor: 'Sem setor' })).boa).toBe(4);
    expect(totalAnalise(filtrarAnalise(d, maquinas, { setor: 'Corte', maquinaId: 'm2' })).boa).toBe(2);
  });
  it('soma motivos com a participação de cada um', () => {
    expect(porMotivo([{ motivo: 'A', valor: 10 }, { motivo: 'B', valor: 30 }, { motivo: 'A', valor: 20 }])).toEqual([{ motivo: 'A', valor: 30, parte: 50 }, { motivo: 'B', valor: 30, parte: 50 }]);
  });
  it('aponta paradas e faltas quando os dias afetados ficam abaixo dos demais', () => {
    const d = base({
      producao: [linha('2026-12-01', 'm1', 50, 100), linha('2026-12-02', 'm1', 100, 100), linha('2026-12-03', 'm1', 100, 100)],
      paradas: [{ data: '2026-12-01', maquinaId: 'm1', motivo: 'Quebra', minutos: 120 }],
      faltas: [{ data: '2026-12-01', motivo: 'Atestado', pessoas: 1 }],
    });
    const titulos = fatoresAnalise(d, maquinas, (_, k) => k).map(x => x.titulo);
    expect(titulos).toContain('Paradas derrubam a meta');
    expect(titulos).toContain('Faltas de funcionários derrubam a meta');
    expect(titulos).toContain('Principal motivo de parada: Quebra');
  });
  it('não compara paradas quando não há dias sem parada', () => {
    const d = base({ producao: [linha('2026-12-01', 'm1', 50, 100)], paradas: [{ data: '2026-12-01', maquinaId: 'm1', motivo: 'Quebra', minutos: 120 }] });
    expect(fatoresAnalise(d, maquinas, (_, k) => k).some(x => x.titulo.startsWith('Paradas'))).toBe(false);
  });
  it('lê a resposta do banco convertendo números', () => {
    const d = lerAnalise({ producao: [{ data: '2026-12-01', maquina_id: 'm1', produto_id: null, boa: '10.5', perda: '1', meta: null, boa_com_meta: null, minutos: 60 }] });
    expect(d.producao[0]).toMatchObject({ boa: 10.5, meta: 0, boaComMeta: 0, produtoId: null });
    expect(d.paradas).toEqual([]);
  });
});
