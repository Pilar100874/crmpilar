import { describe, expect, it } from 'vitest';
import { linhasDaAgenda, materiaDaLinha, planoComNecessidades, prazoDaLinha } from './linhasAgenda';
import { CONFIG_PADRAO, montarEntrada, type DadosProducao, type OrdemProducao } from './dadosProducao';
import { planejar } from './planejamento';
const ordem = (id: string, motivo: string, quantidade = 10): OrdemProducao => ({ id, numero: 1, produto_id: 'p', quantidade, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: '2026-12-30', data_necessaria: '2026-12-30', status: 'aberta', orcamento_id: motivo === 'pedido_cliente' ? 'pedido' : null, motivo, motivo_detalhe: null, unidade_id: 'u', reposicao_unidade_id: motivo === 'reposicao_estoque' ? 'u' : null, sequencia: 1, maquina_id: null, observacoes: null });
const dados = (ordens: OrdemProducao[]): DadosProducao => ({ config: { ...CONFIG_PADRAO, reposicao_limite_percentual: 100 }, ordens, maquinas: [], habilitados: [], operadores: [], unidades: [{ id: 'u', nome: 'São Lourenço' }], produzidos: [{ id: 'p', nome: 'Papel', codigo: null, unidade: 'un', ficha_producao: { quantidade_base: 1, materiais: [], etapas: [] } }], materias: [], pedidos: [{ id: 'pedido', cliente: 'Cliente Pilar', data_entrega_cliente: null }], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [{ produto_id: 'p', unidade_id: 'u', saldo: 0, estoque_minimo: 30 }] });
const ler = (d: DadosProducao) => linhasDaAgenda(d, planejar(montarEntrada(d, '2026-12-24')));
describe('pedidos e reposições na agenda', () => {
  it('identifica cliente e unidade nas ordens e mantém ordens bloqueadas visíveis', () => {
    const l = ler(dados([ordem('a', 'pedido_cliente'), ordem('b', 'reposicao_estoque')]));
    expect(l.find(l => l.id === 'a')).toMatchObject({ cliente: 'Cliente Pilar', reposicao: false });
    expect(l.find(l => l.id === 'b')).toMatchObject({ cliente: 'Reposição de estoque · Unidade São Lourenço', reposicao: true });
    expect(l.filter(l => l.plano).map(l => l.posicao)).toEqual([1, 2]);
  });
  it('mostra necessidade mesmo sem ordens sem inventar posição ou previsão', () => {
    const d = dados([]), antes = JSON.stringify(d), l = ler(d);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ cliente: 'Reposição de estoque · Unidade São Lourenço', quantidade: 30, reposicao: true, numero: null, posicao: null });
    expect(l[0].plano).toBeUndefined();
    expect(JSON.stringify(d)).toBe(antes);
  });
  it('mostra só a necessidade ainda não coberta pelas ordens abertas', () => {
    expect(ler(dados([ordem('r', 'reposicao_estoque', 10)])).find(l => l.necessidade != null)?.quantidade).toBe(20);
    expect(ler(dados([ordem('r', 'reposicao_estoque', 30)]))).toHaveLength(1);
  });
  it('coloca o estoque mínimo sempre depois dos itens de pedidos', () => {
    const l = ler(dados([ordem('r', 'reposicao_estoque', 10), ordem('a', 'pedido_cliente')]));
    expect(l.map(l => [l.id.split(':')[0], l.reposicao])).toEqual([['a', false], ['r', true], ['necessidade', true]]);
    expect(l[0].pedido).toBe('PEDIDO');
  });
  it('calcula a matéria-prima em cascata, do pedido até a necessidade de estoque mínimo', () => {
    // Cada unidade consome 1 bobina; saldo de 25: o pedido usa 10, a reposição 10 e a necessidade ainda sem ordem (10) fica sem 5.
    const d = dados([ordem('a', 'pedido_cliente'), ordem('r', 'reposicao_estoque', 10)]);
    d.maquinas = [{ id: 'm', nome: 'M', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }];
    d.materias = [{ id: 'bob', nome: 'Bobina', codigo: null, unidade: 'un', estoque_saldo: 25 }];
    d.produzidos[0].ficha_producao = { quantidade_base: 1, unidade_produto: 'un', materiais: [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'b', produto_id: 'bob', quantidade: 1, unidade: 'un' }] }], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'o', maquina_id: 'm', capacidade_minuto: 1 }] }] };
    const antes = JSON.stringify(d), plano = planejar(montarEntrada(d, '2026-12-24')), l = linhasDaAgenda(d, plano, planoComNecessidades(d, '2026-12-24').plano);
    expect(l.map(x => [x.materiais[0]?.saldoAntes, x.materiais[0]?.saldoDepois])).toEqual([[25, 15], [15, 5], [5, -5]]);
    expect(l.map(x => materiaDaLinha(x).situacao)).toEqual(['cobre', 'cobre', 'falta']);
    expect(materiaDaLinha(l[2]).faltas).toEqual([{ produtoId: 'bob', falta: 5, unidade: 'un', chegaEm: null }]);
    expect(JSON.stringify(d)).toBe(antes);
  });
});

describe('itens de pedidos em aberto ainda sem ordem de produção', () => {
  const comPedido = (saldo: number, ordens: OrdemProducao[] = []) => {
    const d = dados(ordens);
    d.saldosUnidade = [];
    d.pedidosAbertos = [{ id: 'aberto-0001', criado: '2026-12-11T10:00:00', unidadeId: null, dataEntregaCliente: null, cliente: 'Pilar Papeis', itens: [{ produtoId: 'p', quantidade: 3 }, { produtoId: 'saco', quantidade: 11 }] }];
    d.saldosAcabados = [{ produtoId: 'p', saldo }];
    return d;
  };
  it('puxa o item produzido sem estoque nem ordem, com o cliente e o pedido, e ignora o que não é produzido', () => {
    const d = comPedido(0), antes = JSON.stringify(d), l = linhasDaAgenda(d, planejar(montarEntrada(d, '2026-12-24')), planoComNecessidades(d, '2026-12-24').plano);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ cliente: 'Pilar Papeis', pedido: 'ABERTO-0', pedidoId: 'aberto-0001', produtoId: 'p', quantidade: 3, reposicao: false, numero: null, posicao: null, prazo: '2026-12-21' });
    expect(JSON.stringify(d)).toBe(antes);
  });
  it('desconta o estoque e não mostra o item que o estoque cobre', () => {
    expect(linhasDaAgenda(comPedido(1), planejar(montarEntrada(comPedido(1), '2026-12-24')))[0].quantidade).toBe(2);
    expect(linhasDaAgenda(comPedido(3), planejar(montarEntrada(comPedido(3), '2026-12-24')))).toHaveLength(0);
  });
  it('some quando já existe ordem de produção para o pedido', () => {
    const o = { ...ordem('a', 'pedido_cliente', 3), orcamento_id: 'aberto-0001' }, d = comPedido(0, [o]);
    expect(linhasDaAgenda(d, planejar(montarEntrada(d, '2026-12-24'))).map(l => l.id)).toEqual(['a']);
  });
  it('fica depois dos pedidos com ordem e antes da reposição, com a matéria-prima em cascata', () => {
    // O mínimo pede 20: 10 vêm da ordem aberta e os 3 do pedido já aparecem na linha própria, então a reposição sugerida é de 7.
    const d = comPedido(0, [ordem('a', 'pedido_cliente')]);
    d.saldosUnidade = [{ produto_id: 'p', unidade_id: 'u', saldo: 0, estoque_minimo: 20 }];
    d.maquinas = [{ id: 'm', nome: 'M', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }];
    d.materias = [{ id: 'bob', nome: 'Bobina', codigo: null, unidade: 'un', estoque_saldo: 12 }];
    d.produzidos[0].ficha_producao = { quantidade_base: 1, unidade_produto: 'un', materiais: [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'b', produto_id: 'bob', quantidade: 1, unidade: 'un' }] }], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'o', maquina_id: 'm', capacidade_minuto: 1 }] }] };
    const l = linhasDaAgenda(d, planejar(montarEntrada(d, '2026-12-24')), planoComNecessidades(d, '2026-12-24').plano);
    expect(l.map(x => x.id.split(':')[0])).toEqual(['a', 'necessidade-pedido', 'necessidade']);
    expect(l[2].quantidade).toBe(7);
    expect(l.map(x => [x.materiais[0]?.saldoAntes, x.materiais[0]?.saldoDepois])).toEqual([[12, 2], [2, -1], [-1, -8]]);
    expect(materiaDaLinha(l[1]).situacao).toBe('falta');
  });
  it('mantém na lista a ordem com tudo apontado até ela ser finalizada', () => {
    const d = dados([{ ...ordem('a', 'pedido_cliente', 10), quantidade_produzida: 10, status: 'em_producao' }]);
    d.saldosUnidade = [];
    const l = linhasDaAgenda(d, planejar(montarEntrada(d, '2026-12-24')));
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ id: 'a', faltaFinalizar: true, cliente: 'Cliente Pilar', reposicao: false, posicao: null });
    // Finalizada (concluída ou cancelada), a ordem deixa de ser carregada e some da lista.
    expect(linhasDaAgenda({ ...d, ordens: [] }, planejar(montarEntrada({ ...d, ordens: [] }, '2026-12-24')))).toHaveLength(0);
  });
});

describe('alerta de prazo dos cartões', () => {
  const o = (id: string, dataNecessaria: string, fim: string | null, atrasoDias: number, maquinaId = 'm', bloqueio: any = null) => ({ id, numero: 1, produtoId: 'p', dataNecessaria, inicio: fim, fim, atrasoDias, bloqueio, etapas: [{ maquinaId }], materiais: [], remanejada: false }) as any;
  it('atrasado quando o prazo já venceu, contando os dias', () => {
    expect(prazoDaLinha({ plano: o('a', '2026-12-25', '2026-12-30', 5) }, '2026-12-28')).toEqual({ situacao: 'atrasado', dias: 3 });
    expect(prazoDaLinha({ pedidoId: 'x', necessidade: 'n', prazo: '2026-12-25' }, '2026-12-28')).toEqual({ situacao: 'atrasado', dias: 3 });
  });
  it('pode atrasar pela fila quando há ordem à frente na mesma máquina e pelo tempo de produção quando não há', () => {
    const a = o('a', '2026-12-31', '2026-12-30', 0), b = o('b', '2026-12-30', '2027-01-02', 3), plano = { ordens: [a, b] } as any;
    expect(prazoDaLinha({ plano: b }, '2026-12-28', plano)).toEqual({ situacao: 'risco', dias: 3, motivo: 'fila' });
    expect(prazoDaLinha({ plano: b }, '2026-12-28', { ordens: [o('a', '2026-12-31', '2026-12-30', 0, 'outra'), b] } as any)).toEqual({ situacao: 'risco', dias: 3, motivo: 'tempo' });
    expect(prazoDaLinha({ plano: a }, '2026-12-28', plano).situacao).toBe('no_prazo');
  });
  it('pode atrasar quando está bloqueado e a reposição sem ordem não tem prazo', () => {
    expect(prazoDaLinha({ plano: o('a', '2026-12-31', null, 0, 'm', 'sem_materia') }, '2026-12-28')).toEqual({ situacao: 'risco', dias: 0, motivo: 'bloqueio' });
    expect(prazoDaLinha({ necessidade: 'n', simulado: o('n', '2026-12-20', '2026-12-30', 10) }, '2026-12-28').situacao).toBe('sem_prazo');
  });
});


describe('ajustes salvos de produção', () => {
  it('recalcula o prazo de uma ordem sem alterar entrega nem remover a trava', () => {
    const d = dados([ordem('a', 'pedido_cliente', 10)]);
    d.pedidos[0].data_entrega_cliente = '2026-12-31';
    d.ajustesItens = [{ item_id: 'a', data_producao: '2027-01-10', quantidade: null }];
    const entrada = montarEntrada(d, '2026-12-24');
    expect(entrada.ordens[0].dataNecessaria).toBe('2027-01-10');
    expect(entrada.ordens[0].travada).toBe(true);
    expect(d.pedidos[0].data_entrega_cliente).toBe('2026-12-31');
    d.ordens[0].data_producao_ajustada = '2027-01-10';
    d.ajustesItens = [];
    expect(montarEntrada(d, '2026-12-24').ordens[0].dataNecessaria).toBe('2027-01-10');
  });
  it('ajusta quantidade, matéria-prima e prazo de estoque mínimo sem criar ordem', () => {
    const d = dados([]);
    d.ajustesItens = [{ item_id: 'necessidade:p:u', data_producao: '2027-01-10', quantidade: 13 }];
    const resultado = planoComNecessidades(d, '2026-12-24');
    const linhas = linhasDaAgenda(d, planejar(montarEntrada(d, '2026-12-24')), resultado.plano);
    expect(linhas.find(l => l.id === 'necessidade:p:u')).toMatchObject({ quantidade: 13, prazo: '2027-01-10', numero: null });
    expect(resultado.dados.ordens.find(o => o.id === 'nova:p:u')).toMatchObject({ quantidade: 13, data_necessaria: '2027-01-10' });
    expect(d.ordens).toHaveLength(0);
    expect(prazoDaLinha(linhas.find(l => l.id === 'necessidade:p:u')!, '2027-01-11').situacao).toBe('atrasado');
  });
  it('usa data ajustada para pedido ainda sem ordem mantendo a quantidade original', () => {
    const d = dados([]); d.saldosUnidade = [];
    d.pedidosAbertos = [{ id: 'pedido', criado: '2026-12-20T10:00:00', unidadeId: null, dataEntregaCliente: null, cliente: 'Cliente', itens: [{ produtoId: 'p', quantidade: 3 }] }];
    d.ajustesItens = [{ item_id: 'necessidade-pedido:pedido:p', data_producao: '2027-01-10', quantidade: null }];
    const linhas = linhasDaAgenda(d, planejar(montarEntrada(d, '2026-12-24')), planoComNecessidades(d, '2026-12-24').plano);
    expect(linhas[0]).toMatchObject({ prazo: '2027-01-10', quantidade: 3 });
    expect(d.ordens).toHaveLength(0);
  });
});
