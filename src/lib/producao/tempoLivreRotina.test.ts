import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, type DadosProducao } from './dadosProducao';
import { capacidadeTurnoDia, estoquesMinimosAdiantaveis, ocupacaoDoSetor, ocupacaoPessoasNoDia, pessoasDaRotinaPorSetor, setorDaAtividade, setoresDaPessoaNaRotina } from './tempoLivreRotina';

const dadosBase = (extra: Partial<DadosProducao> = {}): DadosProducao => ({
  config: { ...CONFIG_PADRAO, hora_inicio: '07:00', hora_fim: '17:00', intervalo_minutos: 60, dias_semana: [1, 2, 3, 4, 5], reposicao_limite_percentual: 50, gerar_ordens_reposicao: true },
  maquinas: [],
  habilitados: [],
  operadores: [{ id: 'f1', nome: 'Ana' }, { id: 'f2', nome: 'Bruno' }],
  unidades: [{ id: 'u1', nome: 'Matriz' }],
  produzidos: [{ id: 'p1', nome: 'Bobina A', codigo: 'A', unidade: 'un', ficha_producao: null }, { id: 'p2', nome: 'Bobina B', codigo: 'B', unidade: 'un', ficha_producao: null }],
  materias: [],
  ordens: [],
  pedidos: [],
  compras: [],
  paradas: [],
  faltas: [],
  horasExtras: [],
  requisicoes: [],
  saldosUnidade: [],
  ...extra,
});

describe('tempoLivreRotina', () => {
  it('mostra a mesma pessoa nos dois setores em que trabalha sem recortar sua ocupação', () => {
    const dados = { maquinas: [{ id: 'm1', setor_id: 's1' }, { id: 'm2', setor_id: 's2' }], habilitados: [] } as any;
    const p = { id: 'f1', itensProducao: [{ item: { maquinaId: 'm1' }, responsavel: true }], atividades: [{ setor_id: 's2', minutos: 60 }], minutosProducao: 300, minutosAvulsos: 60, minutosLivres: 180 } as any;
    expect(setoresDaPessoaNaRotina(p, dados)).toEqual(['s1', 's2']);
    for (const setor of ['s1', 's2']) {
      const lista = pessoasDaRotinaPorSetor([p], dados, setor);
      expect(lista).toEqual([p]);
      expect(lista[0]).toBe(p);
      expect(lista[0].minutosLivres).toBe(180);
      expect(lista[0].itensProducao).toHaveLength(1);
      expect(lista[0].atividades).toHaveLength(1);
    }
  });
  it('mantém pessoas sem serviço por habilitação e deixa as sem setor acessíveis', () => {
    const dados = { maquinas: [{ id: 'm1', setor_id: 's1' }, { id: 'm2', setor_id: 's2' }], habilitados: [{ maquina_id: 'm1', usuario_id: 'f1' }, { maquina_id: 'm2', usuario_id: 'f1' }] } as any;
    const p = { id: 'f1', itensProducao: [], atividades: [] } as any;
    const livre = { ...p, id: 'f2' };
    expect(setoresDaPessoaNaRotina(p, dados)).toEqual(['s1', 's2']);
    expect(pessoasDaRotinaPorSetor([p, livre], dados, 'sem-setor')).toEqual([livre]);
    expect(pessoasDaRotinaPorSetor([p, livre], dados, 'todos')).toEqual([p, livre]);
  });
  it('não esconde do setor habilitado quem está trabalhando em outro setor', () => {
    const dados = { maquinas: [{ id: 'm1', setor_id: 's1' }, { id: 'm2', setor_id: 's2' }], habilitados: [{ maquina_id: 'm1', usuario_id: 'f1' }] } as any;
    const p = { id: 'f1', itensProducao: [{ item: { maquinaId: 'm2' }, responsavel: true }], atividades: [], minutosProducao: 540, minutosLivres: 0 } as any;
    expect(pessoasDaRotinaPorSetor([p], dados, 's1')).toEqual([p]);
    expect(pessoasDaRotinaPorSetor([p], dados, 's1')[0].minutosLivres).toBe(0);
  });
  it('a escolha explícita do setor prevalece sobre o cadastro do serviço', () => {
    const setores = [{ id: 's1' }, { id: 's2' }];
    expect(setorDaAtividade('s2', 's1', 's1', setores)).toBe('s2');
    expect(setorDaAtividade('', 's1', 's2', setores)).toBe('s1');
    expect(setorDaAtividade('', null, 's2', setores)).toBe('s2');
    expect(setorDaAtividade('outro', 's1', 's2', setores)).toBeNull();
  });
  it('calcula tempo livre no turno para escalados e livres, abatendo serviços avulsos e ignorando faltas', () => {
    const d = dadosBase();
    // 2026-01-05 é segunda-feira; turno 07:00-17:00 menos 60 min de intervalo = 540 min (9h)
    expect(capacidadeTurnoDia(d.config, '2026-01-05')).toBe(540);
    expect(capacidadeTurnoDia(d.config, '2026-01-04')).toBe(0); // domingo

    const resumo = ocupacaoPessoasNoDia(
      {
        pessoas: [{ id: 'f1', minutos: 300, itens: [] }],
        livres: ['f2'],
        ausentes: ['f3'],
      },
      d.config,
      '2026-01-05',
      [
        { id: 'a1', data: '2026-01-05', funcionario_id: 'f1', servico_id: 's1', titulo: 'Limpeza setor A', setor_id: null, minutos: 60, observacao: null },
        { id: 'a2', data: '2026-01-05', funcionario_id: 'f3', servico_id: 's1', titulo: 'Ignorada por falta', setor_id: null, minutos: 60, observacao: null },
        { id: 'a3', data: '2026-01-06', funcionario_id: 'f1', servico_id: 's1', titulo: 'Outro dia', setor_id: null, minutos: 60, observacao: null },
      ],
    );

    expect(resumo.capacidade).toBe(540);
    expect(resumo.comTempoLivre).toBe(2);
    expect(resumo.pessoas.map(p => p.id)).toEqual(['f2', 'f1']);
    expect(resumo.pessoas[0]).toMatchObject({ id: 'f2', minutosProducao: 0, minutosAvulsos: 0, minutosLivres: 540 });
    expect(resumo.pessoas[1]).toMatchObject({ id: 'f1', minutosProducao: 300, minutosAvulsos: 60, minutosLivres: 180, livreAPartirDe: null });
    expect(resumo.totalMinutosLivres).toBe(720);
  });

  it('informa o horário em que o funcionário fica livre após o último serviço de produção', () => {
    const d = dadosBase();
    const item = { inicio: '07:00', fim: '12:44' } as any;
    const resumo = ocupacaoPessoasNoDia(
      { pessoas: [{ id: 'f1', minutos: 284, itens: [{ item, responsavel: true }] }], livres: ['f2'], ausentes: [] },
      d.config,
      '2026-01-05',
      [],
    );
    expect(resumo.pessoas.find(p => p.id === 'f1')?.livreAPartirDe).toBe('12:44');
    expect(resumo.pessoas.find(p => p.id === 'f2')?.livreAPartirDe).toBeNull();
  });

  it('lista estoques mínimos abaixo do mínimo que a regra automática ainda não lançou por estarem acima do percentual', () => {
    const d = dadosBase({
      saldosUnidade: [
        { produto_id: 'p1', unidade_id: 'u1', saldo: 70, estoque_minimo: 100 }, // 70% -> acima de 50%, adiantável
        { produto_id: 'p2', unidade_id: 'u1', saldo: 40, estoque_minimo: 100 }, // 40% -> regra automática já cobre
      ],
    });
    const lista = estoquesMinimosAdiantaveis(d);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ produtoId: 'p1', unidadeId: 'u1', sugerido: 30, percentualAtual: 70, limitePercentual: 50 });
    expect(lista[0].motivoNaoLancado).toContain('70%');
    expect(lista[0].motivoNaoLancado).toContain('50%');
  });

  it('não lista item cujo mínimo já está coberto por ordem aberta e lista tudo quando reposição automática está desligada', () => {
    const d = dadosBase({
      config: { ...CONFIG_PADRAO, reposicao_limite_percentual: 50, gerar_ordens_reposicao: false },
      saldosUnidade: [
        { produto_id: 'p1', unidade_id: 'u1', saldo: 70, estoque_minimo: 100 },
        { produto_id: 'p2', unidade_id: 'u1', saldo: 40, estoque_minimo: 100 },
      ],
      ordens: [{
        id: 'o1', numero: 1, produto_id: 'p1', quantidade: 30, quantidade_produzida: 0, quantidade_perda: 0,
        data_prevista: '2026-01-10', data_necessaria: '2026-01-10', status: 'aberta', orcamento_id: null,
        motivo: 'reposicao_estoque', motivo_detalhe: null, unidade_id: 'u1', reposicao_unidade_id: 'u1',
        sequencia: 1, maquina_id: null, observacoes: null,
      }],
    });
    const lista = estoquesMinimosAdiantaveis(d);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ produtoId: 'p2', sugerido: 60 });
    expect(lista[0].motivoNaoLancado).toContain('desligada');
  });

  it('mantém funcionários livres e atividades avulsas visíveis em um dia sem nenhuma produção agendada', () => {
    const d = dadosBase();
    const resumo = ocupacaoPessoasNoDia(
      { pessoas: [], livres: ['f1', 'f2'], ausentes: [] },
      d.config,
      '2026-01-05',
      [{ id: 'a1', data: '2026-01-05', funcionario_id: 'f1', servico_id: null, titulo: 'Limpeza geral', setor_id: null, minutos: 120, observacao: null }],
    );
    expect(resumo.comTempoLivre).toBe(2);
    expect(resumo.pessoas.find(p => p.id === 'f1')).toMatchObject({ minutosProducao: 0, minutosAvulsos: 120, minutosLivres: 420 });
    expect(resumo.pessoas.find(p => p.id === 'f2')).toMatchObject({ minutosProducao: 0, minutosAvulsos: 0, minutosLivres: 540 });
  });
  it('com um setor escolhido, não mostra como livre quem está ocupado em máquinas de outro setor', () => {
    const d = dadosBase();
    // Dia inteiro: f1 trabalha o turno todo em outro setor; f2 está de fato livre.
    const geral = ocupacaoPessoasNoDia({ pessoas: [{ id: 'f1', minutos: 540, itens: [] }], livres: ['f2'], ausentes: [] }, d.config, '2026-01-05', []);
    // Recorte do setor: ali f1 e f2 só aparecem como habilitados, sem serviço.
    const doSetor = ocupacaoPessoasNoDia({ pessoas: [], livres: ['f1', 'f2'], ausentes: [] }, d.config, '2026-01-05', []);
    expect(doSetor.pessoas.find(p => p.id === 'f1')?.minutosLivres).toBe(540);

    const resumo = ocupacaoDoSetor(geral, doSetor.pessoas.map(p => p.id));
    expect(resumo.pessoas.find(p => p.id === 'f1')).toMatchObject({ minutosProducao: 540, minutosLivres: 0 });
    expect(resumo.comTempoLivre).toBe(1);
    expect(resumo.totalMinutosLivres).toBe(540);
  });
  it('abate atividades de outros setores antes de oferecer Todo o tempo livre', () => {
    const d = dadosBase();
    const geral = ocupacaoPessoasNoDia({ pessoas: [{ id: 'f1', minutos: 300, itens: [] }], livres: ['f2'], ausentes: [] }, d.config, '2026-01-05', [
      { id: 'a1', data: '2026-01-05', funcionario_id: 'f1', servico_id: null, titulo: 'Limpeza em outro setor', setor_id: 'outro', minutos: 200, observacao: null },
    ]);
    const resumo = ocupacaoDoSetor(geral, ['f1']);
    expect(resumo.pessoas[0]).toMatchObject({ minutosProducao: 300, minutosAvulsos: 200, minutosLivres: 40 });
    expect(resumo.totalMinutosLivres).toBe(40);
    expect(resumo.comTempoLivre).toBe(1);
  });
});