import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, ajusteAutomatico, montarEntrada, type DadosProducao, type OrdemProducao } from './dadosProducao';
import { idsTravados, moverNaFila, sugerirAgrupamentos, ultrapassagens } from './planejamento';

const ordem = (id: string, produto: string, sequencia: number, aprovada = true): OrdemProducao => ({
  id, numero: sequencia, produto_id: produto, quantidade: 100, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: '2026-02-20', data_necessaria: '2026-01-30',
  created_at: '2026-01-01T12:00:00Z', status: 'aberta', orcamento_id: id, motivo: 'pedido_cliente', motivo_detalhe: null, unidade_id: null, reposicao_unidade_id: null,
  sequencia, sequencia_aprovada: aprovada, maquina_id: null, observacoes: null,
});
const dados = (programados: string[]): DadosProducao => ({
  config: { ...CONFIG_PADRAO }, maquinas: [{ id: 'M', nome: 'M', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }],
  habilitados: [], operadores: [], unidades: [], materias: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
  pedidos: ['p1', 'p2', 'p3', 'novo'].map(id => ({ id, cliente: 'Cliente', data_entrega_cliente: programados.includes(id) ? '2026-01-30' : null })),
  produzidos: ['A', 'B'].map(id => ({ id, nome: id, codigo: null, unidade: 'un', ficha_producao: { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'm', maquina_id: 'M', capacidade_minuto: 1, setup_minutos: 60 }] }] } })),
  ordens: [ordem('p1', 'A', 1), ordem('p2', 'B', 2), ordem('p3', 'A', 3)],
});

describe('pedido com entrega programada mantém a posição na fila', () => {
  it('trava só as ordens de pedidos com data de entrega programada', () => {
    expect([...idsTravados(montarEntrada(dados(['p2']), '2026-01-05').ordens)]).toEqual(['p2']);
    expect(idsTravados(montarEntrada(dados([]), '2026-01-05').ordens).size).toBe(0);
  });
  it('acusa quando outra ordem passa à frente da travada e aceita mudanças atrás dela', () => {
    const base = ['p1', 'p2', 'p3'], travadas = new Set(['p2']);
    expect(ultrapassagens(base, moverNaFila(base.map(id => ({ id })), 'p3', 0).map(o => o.id), travadas)).toEqual([{ travada: 'p2', por: 'p3' }]);
    expect(ultrapassagens(base, ['p1', 'p2', 'p3'], travadas)).toEqual([]);
    expect(ultrapassagens(base, ['p1', 'p2', 'novo', 'p3'], travadas)).toEqual([]);
    expect(ultrapassagens(base, ['novo', 'p1', 'p2', 'p3'], travadas)).toEqual([{ travada: 'p2', por: 'novo' }]);
  });
  it('não sugere agrupamento nem deixa o piloto automático passar à frente da entrega programada', () => {
    expect(sugerirAgrupamentos(montarEntrada(dados([]), '2026-01-05'))[0]?.sequencia).toEqual(['p1', 'p3', 'p2']);
    expect(sugerirAgrupamentos(montarEntrada(dados(['p2']), '2026-01-05'))).toEqual([]);
    expect(ajusteAutomatico(dados(['p2']), '2026-01-05').itens.map(i => i.id)).toEqual(['p1', 'p2', 'p3']);
  });
  it('pedido novo com prazo mais curto entra depois da entrega programada já aprovada', () => {
    const d = dados(['p2']);
    d.ordens.push({ ...ordem('novo', 'A', 4, false), data_necessaria: '2026-01-10' });
    expect(montarEntrada(d, '2026-01-05').ordens.map(o => o.id)).toEqual(['p1', 'p2', 'novo', 'p3']);
    const livre = dados([]);
    livre.ordens.push({ ...ordem('novo', 'A', 4, false), data_necessaria: '2026-01-10' });
    expect(montarEntrada(livre, '2026-01-05').ordens.map(o => o.id)).toEqual(['novo', 'p1', 'p2', 'p3']);
  });
});
