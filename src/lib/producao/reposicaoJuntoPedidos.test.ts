import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, ajusteAutomatico, montarEntrada, type DadosProducao, type OrdemProducao } from './dadosProducao';
import { planejar } from './planejamento';

const HOJE = '2026-01-05';
const ordem = (id: string, produto: string, sequencia: number, prazo: string, reposicao = false): OrdemProducao => ({
  id, numero: sequencia, produto_id: produto, quantidade: 1000, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: null as any, data_necessaria: prazo,
  created_at: '2026-01-01T12:00:00Z', status: 'aberta', orcamento_id: reposicao ? null : id, motivo: reposicao ? 'reposicao_estoque' : 'pedido_cliente', motivo_detalhe: null,
  unidade_id: null, reposicao_unidade_id: null, sequencia, sequencia_aprovada: true, maquina_id: null, observacoes: null,
});
/** Pedido de A, pedido de B e reposição de A: juntar a reposição ao pedido de A poupa uma preparação de 60 minutos. */
const dados = (prazoB: string): DadosProducao => ({
  config: { ...CONFIG_PADRAO }, maquinas: [{ id: 'M', nome: 'M', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }],
  habilitados: [], operadores: [], unidades: [], materias: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
  pedidos: ['p1', 'p2'].map(id => ({ id, cliente: 'Cliente', data_entrega_cliente: null })),
  produzidos: ['A', 'B'].map(id => ({ id, nome: id, codigo: null, unidade: 'un', ficha_producao: { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'm', maquina_id: 'M', capacidade_minuto: 1, setup_minutos: 60 }] }] } })),
  ordens: [ordem('p1', 'A', 1, '2026-03-30'), ordem('p2', 'B', 2, prazoB), ordem('r1', 'A', 3, '2026-03-30', true)],
} as DadosProducao);

describe('estoque mínimo junto das produções de pedidos', () => {
  it('produz a reposição junto do pedido do mesmo produto quando nenhuma entrega fica em risco', () => {
    const entrada = montarEntrada(dados('2026-03-30'), HOJE);
    expect(entrada.ordens.map(o => o.id)).toEqual(['p1', 'r1', 'p2']);
    expect(planejar(entrada).ordens.map(o => o.id)).toEqual(['p1', 'r1', 'p2']);
  });
  it('mantém a reposição depois dos pedidos quando a entrega de um pedido ficaria em risco', () => {
    const folgado = planejar(montarEntrada(dados('2026-03-30'), HOJE)).ordens.find(o => o.id === 'p2')!.fim!;
    const semJuntar = planejar(montarEntrada(dados('2026-03-30'), HOJE, ['p1', 'p2', 'r1'].map(id => ({ id, maquinaId: null })))).ordens.find(o => o.id === 'p2')!.fim!;
    expect(folgado > semJuntar).toBe(true); // juntar empurra o pedido de B
    // Prazo de B igual ao término sem juntar: com a reposição na frente ele atrasaria.
    const entrada = montarEntrada(dados(semJuntar), HOJE);
    expect(entrada.ordens.map(o => o.id)).toEqual(['p1', 'p2', 'r1']);
    expect(planejar(entrada).ordens.find(o => o.id === 'p2')!.atrasoDias).toBe(0);
  });
  it('não junta estoque mínimo enquanto já existe pedido com entrega em risco', () => {
    expect(montarEntrada(dados('2026-01-04'), HOJE).ordens.map(o => o.id).pop()).toBe('r1');
  });
  it('o nível emprestado nunca é gravado como prioridade da ordem', () => {
    const ajuste = ajusteAutomatico(dados('2026-03-30'), HOJE);
    expect(ajuste.itens.map(i => i.id)).toEqual(['p1', 'r1', 'p2']);
    expect(ajuste.itens.find(i => i.id === 'r1')!.prioridade_nivel).toBeNull();
    expect(ajuste.resumo).toContain('junto de pedidos');
  });
});
