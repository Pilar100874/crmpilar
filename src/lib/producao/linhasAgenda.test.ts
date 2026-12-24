import { describe, expect, it } from 'vitest';
import { linhasDaAgenda } from './linhasAgenda';
import { CONFIG_PADRAO, montarEntrada, type DadosProducao, type OrdemProducao } from './dadosProducao';
import { planejar } from './planejamento';
const ordem = (id: string, motivo: string, quantidade = 10): OrdemProducao => ({ id, numero: 1, produto_id: 'p', quantidade, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: '2026-12-30', data_necessaria: '2026-12-30', status: 'aberta', orcamento_id: motivo === 'pedido_cliente' ? 'pedido' : null, motivo, motivo_detalhe: null, unidade_id: 'u', reposicao_unidade_id: motivo === 'reposicao_estoque' ? 'u' : null, sequencia: 1, maquina_id: null, observacoes: null });
const dados = (ordens: OrdemProducao[]): DadosProducao => ({ config: CONFIG_PADRAO, ordens, maquinas: [], habilitados: [], operadores: [], unidades: [{ id: 'u', nome: 'São Lourenço' }], produzidos: [{ id: 'p', nome: 'Papel', codigo: null, unidade: 'un', ficha_producao: { quantidade_base: 1, materiais: [], etapas: [] } }], materias: [], pedidos: [{ id: 'pedido', cliente: 'Cliente Pilar', data_entrega_cliente: null }], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [{ produto_id: 'p', unidade_id: 'u', saldo: 0, estoque_minimo: 30 }] });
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
});
