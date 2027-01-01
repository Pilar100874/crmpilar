import { describe, expect, it } from 'vitest';
import type { FichaProducao } from './fichaProducao';
import { planejar, type EntradaPlano, type OrdemPlano } from './planejamento';
import { agendaProducao, cicloDoDia } from './agendaProducao';
import { diasDoPeriodo, fechamentoDoDia, itensDaAprovacao, lerItensAprovados, pessoasDaProducao, pessoasParaApoio } from './rotinaDoDia';

// 2026-01-05 é segunda-feira; turno 08:00–17:00 com 60 min de pausa (480 min); 1 unidade por minuto.
const ficha = (maquina: string): FichaProducao => ({
  quantidade_base: 1, unidade_produto: 'un', materiais: [],
  etapas: [{ id: 'e', nome: 'Rodar', opcoes: [{ id: 'o', maquina_id: maquina, capacidade_minuto: 1, operadores_necessarios: 1 }] }],
});
const maquina = (id: string, operadores: string[]) => ({ id, nome: id, limpezaMinutos: 0, limpezaQuando: 'fim_ordem' as const, operadores });
const ordem = (id: string, produtoId: string, quantidade: number): OrdemPlano => ({ id, numero: Number(id.slice(1)), produtoId, quantidade, dataNecessaria: '2026-01-09' });
const entrada = (mais: Partial<EntradaPlano> = {}): EntradaPlano => ({
  hoje: '2026-01-05', calendario: { horaInicio: '08:00', horaFim: '17:00', intervaloMinutos: 60, diasSemana: [1, 2, 3, 4, 5] },
  maquinas: [maquina('M1', ['ana']), maquina('M2', ['bia'])], fichas: { A: ficha('M1'), B: ficha('M2') }, unidades: {},
  ordens: [ordem('o1', 'A', 120), ordem('o2', 'B', 120)], saldos: {}, compras: [], paradas: [], faltas: [], horasExtras: [], ...mais,
});
const itens = (e: EntradaPlano) => agendaProducao(planejar(e), e).dias.flatMap(d => d.colaboradores.flatMap(c => c.itens));

describe('rotina do dia do encarregado', () => {
  it('a troca de funcionário feita pelo encarregado vence a sugestão do sistema', () => {
    const e = entrada({ escala: [{ data: '2026-01-05', funcionarioId: 'ana', maquinaId: 'M2', papel: 'operador' }] });
    const lista = itens(e);
    // Ana foi para a M2: é a responsável lá, e a M1 fica sem operador naquele dia e só roda no seguinte.
    expect(lista.find(i => i.maquinaId === 'M2')).toMatchObject({ dia: '2026-01-05', equipe: ['ana'], manuais: ['ana'] });
    expect(lista.find(i => i.maquinaId === 'M1')).toMatchObject({ dia: '2026-01-06', equipe: ['ana'] });
  });
  it('deixa colocar na máquina alguém que não está habilitado, cobrindo uma falta', () => {
    const base = { faltas: [{ funcionarioId: 'ana', data: '2026-01-05' }] };
    expect(itens(entrada(base)).find(i => i.maquinaId === 'M1')?.dia).toBe('2026-01-06');
    const coberto = itens(entrada({ ...base, escala: [{ data: '2026-01-05', funcionarioId: 'caio', maquinaId: 'M1', papel: 'operador' }] })).find(i => i.maquinaId === 'M1');
    expect(coberto).toMatchObject({ dia: '2026-01-05', equipe: ['caio'], faltamPessoas: 0 });
  });
  it('soma a pessoa extra ao serviço sem tirar o operador', () => {
    const m1 = itens(entrada({ ajudantes: [{ id: 'dudu', nome: 'Dudu', unidade_id: null }], escala: [{ data: '2026-01-05', funcionarioId: 'dudu', maquinaId: 'M1', papel: 'extra' }] })).find(i => i.maquinaId === 'M1')!;
    expect(m1.equipe).toEqual(['ana']);
    expect(m1.apoios).toEqual([{ id: 'dudu', servico: 'Pessoa extra', extra: true }]);
  });
  it('ignora a troca de quem faltou no dia', () => {
    const e = entrada({ faltas: [{ funcionarioId: 'ana', data: '2026-01-05' }], escala: [{ data: '2026-01-05', funcionarioId: 'ana', maquinaId: 'M2', papel: 'operador' }] });
    expect(itens(e).find(i => i.maquinaId === 'M2')).toMatchObject({ dia: '2026-01-05', equipe: ['bia'] });
  });
  it('manutenção programada para um dia futuro só para a máquina a partir desse dia', () => {
    const e = entrada({ ordens: [ordem('o1', 'A', 600)], paradas: [{ maquinaId: 'M1', inicio: '2026-01-06', retorno: '2026-01-07' }] });
    expect(itens(e).map(i => [i.dia, i.quantidade])).toEqual([['2026-01-05', 480], ['2026-01-07', 120]]);
  });
  it('guarda a sequência aprovada e confere os apontamentos no fim do dia', () => {
    const e = entrada(), ciclo = cicloDoDia(agendaProducao(planejar(e), e), e, '2026-01-05');
    const aprovados = lerItensAprovados(JSON.parse(JSON.stringify(itensDaAprovacao(ciclo))));
    expect(aprovados.map(i => [i.numero, i.maquinaId, i.inicio, i.fim, i.quantidade, i.equipe])).toEqual([[1, 'M1', '08:00', '10:00', 120, ['ana']], [2, 'M2', '08:00', '10:00', 120, ['bia']]]);
    const fechamento = fechamentoDoDia(aprovados, [
      { ordem_id: 'o1', maquina_id: 'M1', quantidade_boa: 70, quantidade_perda: 5 }, { ordem_id: 'o1', maquina_id: 'M1', quantidade_boa: '50', quantidade_perda: 0 },
      { ordem_id: 'o9', maquina_id: 'M1', quantidade_boa: 10, quantidade_perda: 0 },
    ]);
    expect(fechamento.map(l => [l.numero, l.planejado, l.boa, l.perda, l.situacao])).toEqual([[1, 120, 120, 5, 'apontado'], [2, 120, 0, 0, 'aguardando']]);
    expect(fechamentoDoDia(aprovados, [{ ordem_id: 'o2', maquina_id: 'M2', quantidade_boa: 30, quantidade_perda: 2 }])[1].situacao).toBe('parcial');
    expect(lerItensAprovados(null)).toEqual([]);
  });
  it('lista cada pessoa da produção uma vez e limita o período de faltas futuras', () => {
    expect(pessoasDaProducao({ operadores: [{ id: 'b', nome: 'Bia' }, { id: 'a', nome: 'Ana' }], ajudantes: [{ id: 'a', nome: 'Ana', unidade_id: null }, { id: 'c', nome: 'Caio', unidade_id: null }] }).map(p => p.nome)).toEqual(['Ana', 'Bia', 'Caio']);
    expect(diasDoPeriodo('2026-01-30', '2026-02-02')).toEqual(['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-02']);
    expect(diasDoPeriodo('2026-01-05', '2026-01-01')).toEqual(['2026-01-05']);
    expect(diasDoPeriodo('2026-01-01', '2027-01-01')).toHaveLength(62);
  });
});

import { assinaturaDoDia, itensDaLiberacao, metasDoDia } from './rotinaDoDia';
describe('liberação automática do dia e metas', () => {
  const cicloHoje = (e: EntradaPlano) => cicloDoDia(agendaProducao(planejar(e), e), e, '2026-01-05');
  const base = { faltas: [], paradas: [], maquinas: [], escala: [], horasExtras: [] };
  it('a assinatura muda quando alguém falta ou uma máquina para, e só então o dia é liberado de novo', () => {
    const c = cicloHoje(entrada()), a = assinaturaDoDia(base, '2026-01-05', c);
    expect(assinaturaDoDia(base, '2026-01-05', c)).toBe(a);
    expect(assinaturaDoDia({ ...base, faltas: [{ id: 'f', funcionario_id: 'ana', data: '2026-01-05', motivo: null }] }, '2026-01-05', c)).not.toBe(a);
    expect(assinaturaDoDia({ ...base, faltas: [{ id: 'f', funcionario_id: 'ana', data: '2026-01-06', motivo: null }] }, '2026-01-05', c)).toBe(a);
    expect(assinaturaDoDia({ ...base, paradas: [{ id: 'p', maquina_id: 'M1', motivo: 'quebra', descricao: null, inicio: '2026-01-05T08:00:00', previsao_retorno: null }] }, '2026-01-05', c)).not.toBe(a);
  });
  it('ao replanejar no meio do dia, o que já foi apontado continua na meta', () => {
    // De manhã: 120 na M1. Já apontaram 50; o plano refeito só traz os 70 que faltam.
    const antes = itensDaAprovacao(cicloHoje(entrada()));
    const depois = cicloHoje(entrada({ ordens: [ordem('o1', 'A', 70), ordem('o2', 'B', 120)] }));
    const itens = itensDaLiberacao(depois, antes, [{ ordem_id: 'o1', maquina_id: 'M1', quantidade_boa: 50 }]);
    expect(itens.find(i => i.ordemId === 'o1')?.quantidade).toBe(120);
    expect(itens.find(i => i.ordemId === 'o2')?.quantidade).toBe(120);
  });
  it('mantém no dia a ordem que saiu do plano mas já teve produção apontada', () => {
    const antes = itensDaAprovacao(cicloHoje(entrada()));
    const itens = itensDaLiberacao(cicloHoje(entrada({ ordens: [ordem('o2', 'B', 120)] })), antes, [{ ordem_id: 'o1', maquina_id: 'M1', quantidade_boa: 120 }]);
    expect(itens.map(i => [i.ordemId, i.quantidade]).sort()).toEqual([['o1', 120], ['o2', 120]]);
  });
  it('resume meta, produzido e perda por máquina e no total', () => {
    const f = fechamentoDoDia(itensDaAprovacao(cicloHoje(entrada())), [{ ordem_id: 'o1', maquina_id: 'M1', quantidade_boa: 90, quantidade_perda: 5 }]);
    const { maquinas, total } = metasDoDia(f);
    expect(maquinas.find(m => m.maquinaId === 'M1')).toMatchObject({ planejado: 120, boa: 90, perda: 5, atingido: 75 });
    expect(maquinas.find(m => m.maquinaId === 'M2')).toMatchObject({ planejado: 120, boa: 0, atingido: 0 });
    expect(total).toMatchObject({ planejado: 240, boa: 90, perda: 5, atingido: 37.5 });
  });
});


describe('candidatos de apoio', () => {
  it('exige pertence ao setor produtivo, inclusive para operadores, e prioriza não operadores', () => {
    const operadores = [{ id: 'operador', nome: 'Ana' }, { id: 'fora', nome: 'Fora' }];
    const funcionarios = [
      { id: 'fora', nome: 'Fora', unidade_id: 'u', operador_maquina: true, setor_produtivo: false },
      { id: 'operador', nome: 'Ana', unidade_id: 'u', operador_maquina: true, setor_produtivo: true },
      { id: 'apoio', nome: 'Bia', unidade_id: 'u', operador_maquina: false, setor_produtivo: true },
    ];
    expect(pessoasParaApoio({ operadores, funcionarios }).map(p => p.id)).toEqual(['apoio', 'operador']);
    expect(pessoasParaApoio({ operadores }).map(p => p.id)).toEqual([]);
  });
});
