import { describe, expect, it } from 'vitest';
import {
  agruparPorUnidade, diasConsiderados, erroDoPeriodo, feriadosNacionais, limitesDoPeriodo, pascoa, resumirUso,
} from './diasFimDeSemanaFeriado';

describe('dias do relatório de fim de semana e feriados', () => {
  it('calcula a Páscoa e os feriados móveis', () => {
    expect(pascoa(2026)).toBe('2026-04-05');
    const f = feriadosNacionais(2026);
    expect(f.find((x) => x.nome === 'Sexta-feira Santa')?.data).toBe('2026-04-03');
    expect(f.find((x) => x.nome === 'Corpus Christi')).toMatchObject({ data: '2026-06-04', facultativo: true });
    expect(f.filter((x) => x.nome === 'Carnaval').map((x) => x.data)).toEqual(['2026-02-16', '2026-02-17']);
  });

  it('considera sábados, domingos e feriados do mês, sem repetir o feriado que cai no fim de semana', () => {
    const dias = diasConsiderados({ mesInicio: '2026-11', mesFim: '2026-11' });
    expect(dias.map((d) => d.data)).toEqual([
      '2026-11-01', '2026-11-02', '2026-11-07', '2026-11-08', '2026-11-14', '2026-11-15',
      '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-28', '2026-11-29',
    ]);
    expect(dias.find((d) => d.data === '2026-11-15')).toMatchObject({ tipo: 'feriado', nome: 'Proclamação da República' });
    expect(dias.find((d) => d.data === '2026-11-02')?.tipo).toBe('feriado');
    expect(dias.find((d) => d.data === '2026-11-07')?.tipo).toBe('sabado');
    expect(dias.find((d) => d.data === '2026-11-08')?.tipo).toBe('domingo');
  });

  it('só inclui ponto facultativo quando pedido e aceita feriados cadastrados', () => {
    const sem = diasConsiderados({ mesInicio: '2026-06', mesFim: '2026-06' });
    expect(sem.some((d) => d.data === '2026-06-04')).toBe(false);
    const com = diasConsiderados({ mesInicio: '2026-06', mesFim: '2026-06', incluirFacultativos: true });
    expect(com.find((d) => d.data === '2026-06-04')?.nome).toBe('Corpus Christi');
    const municipal = diasConsiderados({
      mesInicio: '2026-06', mesFim: '2026-06', feriadosCadastrados: [{ data: '2026-06-10', nome: 'Aniversário da cidade' }],
    });
    expect(municipal.find((d) => d.data === '2026-06-10')).toMatchObject({ tipo: 'feriado', nome: 'Aniversário da cidade' });
  });

  it('valida a faixa de meses e delimita o período no horário de Brasília', () => {
    expect(erroDoPeriodo('2026-08', '2026-11')).toBeNull();
    expect(erroDoPeriodo('2026-11', '2026-08')).toMatch(/posterior/);
    expect(erroDoPeriodo('2025-01', '2026-06')).toMatch(/12 meses/);
    expect(erroDoPeriodo('', '2026-06')).toMatch(/Informe/);
    expect(limitesDoPeriodo('2026-08', '2026-12')).toEqual({
      inicioIso: '2026-08-01T00:00:00-03:00', fimIso: '2027-01-01T00:00:00-03:00',
    });
  });

  it('soma os km por tipo de dia e ignora dias abaixo de 1 km', () => {
    const dias = diasConsiderados({ mesInicio: '2026-11', mesFim: '2026-11' });
    const r = resumirUso([
      { veiculoId: 'a', data: '2026-11-07', km: 20.5 },
      { veiculoId: 'a', data: '2026-11-08', km: 10 },
      { veiculoId: 'a', data: '2026-11-15', km: 5.25 },
      { veiculoId: 'a', data: '2026-11-14', km: 0.6 },
      { veiculoId: 'a', data: '2026-11-10', km: 99 },
    ], dias);
    expect(r).toEqual({ kmSabado: 20.5, kmDomingo: 10, kmFeriado: 5.3, kmTotal: 35.8, diasComUso: 3 });
  });

  it('agrupa por unidade com "Sem unidade" por último', () => {
    const g = agruparPorUnidade([
      { id: 1, unidadeNome: null }, { id: 2, unidadeNome: 'SP Embu' }, { id: 3, unidadeNome: 'GO' }, { id: 4, unidadeNome: 'SP Embu' },
    ]);
    expect(g.map((x) => [x.unidade, x.itens.length])).toEqual([['GO', 1], ['SP Embu', 2], ['Sem unidade', 1]]);
  });
});
