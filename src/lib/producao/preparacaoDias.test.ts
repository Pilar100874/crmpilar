import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, type DadosProducao } from './dadosProducao';
import { dadosDoInicio } from './inicioRotina';
import { preparoDosDias } from './preparacaoDias';

// 2026-01-05 é segunda-feira; 06 e 07 são os dias seguintes de trabalho.
const HOJE = '2026-01-05', AMANHA = '2026-01-06', DEPOIS = '2026-01-07';
const dados = (): DadosProducao => ({
  config: { ...CONFIG_PADRAO, dias_semana: [1, 2, 3, 4, 5] }, maquinas: [{ id: 'm1', nome: 'Corte', setor_id: 's1', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }],
  habilitados: [{ maquina_id: 'm1', usuario_id: 'ana' }], operadores: [{ id: 'ana', nome: 'Ana' }], unidades: [], materias: [], produzidos: [], ordens: [], pedidos: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
});

describe('preparação antecipada dos dias', () => {
  it('mostra por dia o que já foi informado e o que ainda falta ajustar', () => {
    const d = { ...dados(),
      faltas: [{ id: 'f1', funcionario_id: 'ana', data: DEPOIS, motivo: null }],
      paradasProgramadas: [{ id: 'p1', maquina_id: 'm1', motivo: 'manutencao', descricao: null, inicio: `${AMANHA}T03:00:00+00:00`, previsao_retorno: null }],
      atividadesRotina: [{ id: 'a1', data: AMANHA, funcionario_id: 'ana', servico_id: null, titulo: 'Limpeza', setor_id: null, minutos: 1440, observacao: null }],
    } as DadosProducao;
    const [hoje, amanha, depois] = preparoDosDias(d, HOJE, [HOJE, AMANHA, DEPOIS]);
    expect(hoje).toMatchObject({ faltas: 0, paradas: 0, atividades: 0, pronto: false, pendencias: 1 });
    expect(amanha).toMatchObject({ faltas: 0, paradas: 1, atividades: 1, pronto: true, pendencias: 0 });
    // Quem avisou a falta não fica com tempo livre pendente naquele dia.
    expect(depois).toMatchObject({ faltas: 1, paradas: 1, pronto: true });
  });
  it('desfazer uma parada antecipada tira a máquina da simulação daquele dia', () => {
    const d = { ...dados(), paradasProgramadas: [{ id: 'p1', maquina_id: 'm1', motivo: 'manutencao', descricao: null, inicio: `${AMANHA}T03:00:00+00:00`, previsao_retorno: null }] } as DadosProducao;
    const sem = dadosDoInicio(d, AMANHA, { faltas: [], substitutos: {}, paradas: [], desfazerParadas: ['m1'] });
    expect(sem.paradasProgramadas).toEqual([]);
    expect(preparoDosDias(sem, HOJE, [AMANHA])[0].paradas).toBe(0);
  });
  it('marca finais de semana não habilitados e datas desativadas pelo usuário como desativados e sem pendências', () => {
    // 2026-01-03 é sábado; 2026-01-06 é terça-feira desativada manualmente.
    const d = { ...dados(), diasCalendario: [{ id: 'c1', data: AMANHA, ativo: false, motivo: 'Feriado municipal' }] } as DadosProducao;
    const [sabado, segunda, terca] = preparoDosDias(d, '2026-01-03', ['2026-01-03', HOJE, AMANHA]);
    expect(sabado).toMatchObject({ desativado: true, pendencias: 0, pronto: true, motivoDesativado: 'Fim de semana' });
    expect(segunda).toMatchObject({ desativado: false, pendencias: 1, pronto: false });
    expect(terca).toMatchObject({ desativado: true, pendencias: 0, pronto: true, motivoDesativado: 'Feriado municipal' });
  });
});
