import { describe, expect, it } from 'vitest';
import { duracao, simularLote, cenarioInicial, type CenarioLote } from './simulacaoLote';
import type { FichaProducao } from './fichaProducao';

const ficha = (): FichaProducao => ({
  quantidade_base: 100, unidade_produto: 'un',
  materiais: [{ id: 'papel', nome: 'Papel', opcoes: [
    { id: 'p1', produto_id: 'bobina', quantidade: 50, unidade: 'kg', rendimento: 250, perda_max_percentual: 10 },
    { id: 'p2', produto_id: 'bobina-b', quantidade: 60, unidade: 'kg', rendimento: 500 },
  ] }],
  etapas: [
    { id: 'e1', nome: 'Rebobinar', material_regra_id: 'papel', opcoes: [
      { id: 'm1', maquina_id: 'reb1', capacidade_minuto: 10, setup_minutos: 30, setup_troca_material_minutos: 15, operadores_necessarios: 2, max_setups_dia: 2 },
      { id: 'm2', maquina_id: 'reb2', capacidade_minuto: 20, setup_minutos: 10, operadores_necessarios: 1 },
    ] },
    { id: 'e2', nome: 'Embalar', opcoes: [{ id: 'm3', maquina_id: 'emb', capacidade_minuto: 5, operadores_necessarios: 1 }] },
  ],
  funcionarios_extras: [{ id: 'x', quantidade: 2, servico: 'Paletizar' }],
  checklist: [{ id: 'c', texto: 'Pesar' }],
});
const cenario = (c: Partial<CenarioLote> = {}): CenarioLote => ({ ...cenarioInicial(), quantidade: 1000, escolhas: {}, ...c });
const dados = { materias: [{ id: 'bobina', unidade: 'kg', preco_tabela: 2 }, { id: 'bobina-b', unidade: 'kg', preco_tabela: 3 }], operadoresPorMaquina: { reb1: 2, reb2: 1, emb: 1 }, indisponiveis: [] as string[] };

describe('simulação do lote', () => {
  it('calcula consumo, custo, tempo e equipe sem depender de saldo em estoque', () => {
    const r = simularLote(ficha(), cenario(), dados)!;
    // 1000 un / 250 por bobina = 4 cargas de 50 kg, +10% de perda.
    expect(r.materiais[0]).toMatchObject({ cargas: 4, quantidade: 200 });
    expect(r.materiais[0].custo).toBeCloseTo(440);
    expect(r.materiais[0].quantidade_com_perda).toBeCloseTo(220);
    // Rebobinar: setup 30 + 3 reposições × 15 + 1000/10; Embalar: 1000/5.
    expect(r.etapas[0]).toMatchObject({ reposicoesSugeridas: 3, minutos: 175 });
    expect(r.minutos).toBe(375);
    expect(r.dias).toBeCloseTo(375 / 480);
    expect(r.equipe).toMatchObject({ operadores: 3, extras: 2, pessoas: 5, faltam: 0 });
    expect(r.podeProduzir).toBe(true);
    // The same scenario with any stock figure attached to the materials gives the same answer.
    const comSaldo = { ...dados, materias: dados.materias.map(m => ({ ...m, estoque: 0 })) };
    expect(simularLote(ficha(), cenario(), comSaldo)).toEqual(r);
  });
  it('sem troca de produto na máquina não conta o setup inicial', () => {
    const r = simularLote(ficha(), cenario({ semTrocaProduto: ['e1'] }), dados)!;
    expect(r.etapas[0]).toMatchObject({ trocaProduto: false, setup: 0, minutos: 145 });
  });
  it('trocar a matéria-prima pelo substituto e a máquina pela alternativa muda consumo, custo e tempo', () => {
    const r = simularLote(ficha(), cenario({ escolhas: { papel: 'p2', e1: 'm2' } }), dados)!;
    expect(r.materiais[0]).toMatchObject({ substituto: true, cargas: 2, quantidade: 120, custo: 360 });
    expect(r.etapas[0]).toMatchObject({ alternativa: true, maquina_id: 'reb2', minutos: 60, operadoresNecessarios: 1 });
    expect(r.equipe.pessoas).toBe(4);
  });
  it('usa as reposições informadas no lugar das sugeridas e avisa setups acima do ideal', () => {
    const r = simularLote(ficha(), cenario({ reposicoes: { e1: 0 } }), dados)!;
    expect(r.etapas[0].minutos).toBe(130);
    expect(r.alertas.some(a => a.texto.includes('acima do ideal'))).toBe(false);
    const cheio = simularLote(ficha(), cenario(), dados)!;
    expect(cheio.alertas.find(a => a.texto.includes('acima do ideal'))).toMatchObject({ tipo: 'atencao' });
  });
  it('impede quando faltam pessoas, a máquina está parada ou não aceita a matéria-prima', () => {
    expect(simularLote(ficha(), cenario({ pessoasDisponiveis: 3 }), dados)).toMatchObject({ podeProduzir: false, equipe: { faltam: 2 } });
    expect(simularLote(ficha(), cenario(), { ...dados, indisponiveis: ['emb'] })!.podeProduzir).toBe(false);
    const f = ficha(); f.etapas[0].opcoes[0].regras_materiais = [{ material_opcao_id: 'p1', permitida: false, simultaneos: 1 }];
    expect(simularLote(f, cenario(), dados)).toMatchObject({ podeProduzir: false, minutos: null });
  });
  it('aponta o gargalo e a máquina sem funcionário treinado como atenção', () => {
    const r = simularLote(ficha(), cenario(), { ...dados, operadoresPorMaquina: { reb1: 1 } })!;
    expect(r.etapas[1].gargalo).toBe(true);
    expect(r.alertas.filter(a => a.tipo === 'atencao').length).toBeGreaterThanOrEqual(3);
    expect(r.podeProduzir).toBe(true);
  });
  it('formata a duração', () => {
    expect(duracao(45.5)).toBe('45,5 min');
    expect(duracao(375)).toBe('6h 15min');
    expect(duracao(null)).toBe('—');
  });
});


it('simulação usa rendimento individual sem grupo e mantém operadores e auxiliares separados', () => {
  const f = ficha(); f.etapas[0].material_regra_id = undefined;
  f.etapas[0].opcoes[0].regras_materiais = [{ material_opcao_id: 'p1', permitida: true, simultaneos: 1, capacidade_minuto: 25 }];
  const r = simularLote(f, cenario(), dados)!;
  expect(r.etapas[0]).toMatchObject({ capacidade: 25, minutosProducao: 40, reposicoesSugeridas: 3, operadoresNecessarios: 2 });
  expect(r.equipe).toMatchObject({ operadores: 3, extras: 2, pessoas: 5 });
});
