import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, itensDoPlano, montarEntrada, type DadosProducao, type OrdemProducao } from './dadosProducao';
import { gruposPossiveis, planejar, sugerirAgrupamentos } from './planejamento';
import { idNovaReposicao, reposicoesSugeridas, simularGeracao } from './geracaoAutomatica';

// 2026-01-05 é segunda-feira; 1 unidade por minuto; setup de 60 min ao trocar de produto.
const ordem = (id: string, produto: string, sequencia: number, mais: Partial<OrdemProducao> = {}): OrdemProducao => ({
  id, numero: sequencia, produto_id: produto, quantidade: 100, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: '2026-02-20', data_necessaria: '2026-01-30',
  created_at: '2026-01-01T12:00:00Z', status: 'aberta', orcamento_id: id, motivo: 'pedido_cliente', motivo_detalhe: null, unidade_id: null, reposicao_unidade_id: null,
  sequencia, sequencia_aprovada: true, maquina_id: null, observacoes: null, ...mais,
});
const reposicao = (id: string, produto: string, sequencia: number, mais: Partial<OrdemProducao> = {}) => ordem(id, produto, sequencia, { orcamento_id: null, motivo: 'reposicao_estoque', ...mais });
const dados = (ordens: OrdemProducao[], mais: Partial<DadosProducao> = {}): DadosProducao => ({
  config: { ...CONFIG_PADRAO }, maquinas: ['M1', 'M2'].map(id => ({ id, nome: id, em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' as const })),
  habilitados: [], operadores: [], unidades: [], materias: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
  pedidos: ordens.filter(o => o.orcamento_id).map(o => ({ id: o.orcamento_id!, cliente: 'Cliente', data_entrega_cliente: null })),
  produzidos: ['A', 'B'].map(id => ({ id, nome: id, codigo: null, unidade: 'un', ficha_producao: { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'Corte', opcoes: ['M1', 'M2'].map(m => ({ id: 'o' + m, maquina_id: m, capacidade_minuto: 1, setup_minutos: 60 })) }] } })),
  ordens, ...mais,
});
const HOJE = '2026-01-05';
const fila = (d: DadosProducao, f?: Parameters<typeof montarEntrada>[2]) => montarEntrada(d, HOJE, f).ordens.map(o => o.id);

describe('prioridade definida pelo usuário', () => {
  it('sem escolha do usuário, pedidos de clientes ficam à frente da reposição', () => {
    expect(fila(dados([reposicao('r1', 'A', 1), ordem('p1', 'B', 2)]))).toEqual(['p1', 'r1']);
  });
  it('a reposição marcada como prioridade passa à frente dos pedidos, na fila salva e na simulação', () => {
    expect(fila(dados([ordem('p1', 'B', 1), reposicao('r1', 'A', 2, { prioridade_nivel: 2 })]))).toEqual(['r1', 'p1']);
    const d = dados([ordem('p1', 'B', 1), ordem('p2', 'B', 2), reposicao('r1', 'A', 3)]);
    const simulada = [{ id: 'p1', maquinaId: null, nivel: null }, { id: 'p2', maquinaId: null, nivel: 2 }, { id: 'r1', maquinaId: null, nivel: 2 }];
    expect(fila(d, simulada)).toEqual(['p2', 'r1', 'p1']);
    const e = montarEntrada(d, HOJE, simulada), itens = itensDoPlano(e, planejar(e));
    expect(itens.map(i => [i.id, i.sequencia, i.prioridade_nivel])).toEqual([['p2', 1, 2], ['r1', 2, 2], ['p1', 3, null]]);
  });
  it('tirar a prioridade devolve a ordem ao lugar natural', () => {
    const d = dados([reposicao('r1', 'A', 1, { prioridade_nivel: 2 }), ordem('p1', 'B', 2)]);
    expect(fila(d, [{ id: 'r1', maquinaId: null, nivel: null }, { id: 'p1', maquinaId: null }])).toEqual(['p1', 'r1']);
  });
});

describe('juntar itens quando o usuário desejar', () => {
  const d = dados([ordem('p1', 'A', 1), ordem('p2', 'B', 2), reposicao('r1', 'A', 3)], { maquinas: [{ id: 'M1', nome: 'M1', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }] });
  it('a sugestão automática não mistura pedido com reposição', () => {
    expect(sugerirAgrupamentos(montarEntrada(d, HOJE))).toEqual([]);
  });
  it('o usuário pode juntar o mesmo item de um pedido e de uma reposição: a reposição sobe para rodar junto', () => {
    // Fila separada pelo usuário (na fila salva o sistema já junta sozinho quando nenhuma entrega fica em risco).
    const [g] = gruposPossiveis(montarEntrada(d, HOJE, ['p1', 'p2', 'r1'].map(id => ({ id, maquinaId: null }))), { entreNiveis: true });
    expect(g).toMatchObject({ tipo: 'produto', chave: 'A', ordemIds: ['p1', 'r1'], sequencia: ['p1', 'r1', 'p2'], nivel: 1, elevadas: ['r1'], travado: false, economiaMinutos: 60 });
    const simulada = g.sequencia.map(id => ({ id, maquinaId: null, nivel: g.elevadas.includes(id) ? g.nivel : null }));
    expect(fila(d, simulada)).toEqual(['p1', 'r1', 'p2']);
  });
  it('mostra, sem simular, o grupo que passaria à frente de uma entrega programada', () => {
    const travado = { ...d, pedidos: d.pedidos.map(p => (p.id === 'p2' ? { ...p, data_entrega_cliente: '2026-01-30' } : p)) };
    expect(gruposPossiveis(montarEntrada(travado, HOJE), { entreNiveis: true })[0]).toMatchObject({ ordemIds: ['p1', 'r1'], travado: true });
  });
});

describe('gerar tudo automaticamente', () => {
  it('máquina informada em manutenção leva as ordens para a outra máquina', () => {
    const d = dados([ordem('p1', 'A', 1, { maquina_id: 'M1' })]);
    const r = simularGeracao(d, HOJE, { ausentes: [], emManutencao: ['M1'], reposicoes: [] });
    expect(r.novasParadas).toEqual(['M1']);
    expect(r.plano.ordens[0].etapas[0].maquinaId).toBe('M2');
    expect(r.itens[0]).toMatchObject({ id: 'p1', maquina_id: 'M2' });
  });
  it('quem não veio trabalhar tira a máquina do dia quando não há outro operador', () => {
    const d = dados([ordem('p1', 'A', 1)], { maquinas: [{ id: 'M1', nome: 'M1', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }], operadores: [{ id: 'ana', nome: 'Ana' }], habilitados: [{ maquina_id: 'M1', usuario_id: 'ana' }] });
    expect(simularGeracao(d, HOJE, { ausentes: [], emManutencao: [], reposicoes: [] }).plano.ordens[0].fim).toBe('2026-01-05');
    const r = simularGeracao(d, HOJE, { ausentes: ['ana'], emManutencao: [], reposicoes: [] });
    expect(r.novasFaltas).toEqual(['ana']);
    expect(r.plano.ordens[0].fim).toBe('2026-01-06');
  });
  it('não registra de novo a falta nem a parada que já existem', () => {
    const d = dados([ordem('p1', 'A', 1)], { faltas: [{ id: 'f', funcionario_id: 'ana', data: HOJE, motivo: null }], paradas: [{ id: 'x', maquina_id: 'M1', motivo: 'defeito', descricao: null, inicio: `${HOJE}T08:00:00`, previsao_retorno: null }] });
    const r = simularGeracao(d, HOJE, { ausentes: ['ana'], emManutencao: ['M1'], reposicoes: [] });
    expect([r.novasFaltas, r.novasParadas]).toEqual([[], []]);
  });
  it('inclui a reposição do estoque mínimo depois dos pedidos de clientes', () => {
    const d = dados([ordem('p1', 'A', 1)], { unidades: [{ id: 'U', nome: 'Matriz' }], saldosUnidade: [{ produto_id: 'B', unidade_id: 'U', saldo: 10, estoque_minimo: 50 }] });
    const reposicoes = reposicoesSugeridas(d);
    expect(reposicoes.map(s => [s.produtoId, s.sugerido])).toEqual([['B', 40]]);
    const r = simularGeracao(d, HOJE, { ausentes: [], emManutencao: [], reposicoes });
    expect(r.itens.map(i => i.id)).toEqual(['p1', idNovaReposicao(reposicoes[0])]);
    expect(r.novasOrdens[0]).toMatchObject({ motivo: 'reposicao_estoque', quantidade: 40, reposicao_unidade_id: 'U', data_necessaria: '2026-01-12' });
  });
});


describe('máquina automática sem perder a produção iniciada', () => {
  it('ordem aberta deixa o sistema escolher mesmo que antes tivesse máquina fixa', () => {
    const d = dados([ordem('p1', 'A', 1, { maquina_id: 'M2' })]);
    const e = montarEntrada(d, HOJE);
    expect(e.ordens[0].maquinaId).toBeNull();
    expect(itensDoPlano(e, planejar(e))[0].maquina_id).toBeTruthy();
  });
  it('ordem em produção permanece na máquina atual na leitura e na simulação de fila', () => {
    const d = dados([ordem('p1', 'A', 1, { maquina_id: 'M2', status: 'em_producao' })]);
    for (const e of [montarEntrada(d, HOJE), montarEntrada(d, HOJE, [{ id: 'p1', maquinaId: null }])]) {
      expect(e.ordens[0].maquinaId).toBe('M2');
      expect(itensDoPlano(e, planejar(e))[0].maquina_id).toBe('M2');
    }
  });
});
