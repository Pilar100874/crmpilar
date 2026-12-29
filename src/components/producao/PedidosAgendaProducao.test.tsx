import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { CONFIG_PADRAO, type DadosProducao } from '@/lib/producao/dadosProducao';
import { PedidosAgendaProducao } from './PedidosAgendaProducao';
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc, auth: { getUser: async () => ({ data: { user: null } }) } } }));
const dados = (travar = false): DadosProducao => ({
  config: CONFIG_PADRAO, maquinas: [{ id: 'm', nome: 'Máquina de corte', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }], habilitados: [], operadores: [], unidades: [], materias: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
  pedidos: [1, 2].map(n => ({ id: `p${n}`, cliente: `Cliente ${n}`, data_entrega_cliente: travar && n === 1 ? '2027-01-30' : null })),
  produzidos: [{ id: 'produto', nome: 'Papel', codigo: null, unidade: 'un', ficha_producao: { quantidade_base: 1, materiais: [], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'op', maquina_id: 'm', capacidade_minuto: 1, setup_minutos: 10 }] }] } }],
  ordens: [1, 2].map(n => ({ id: `o${n}`, numero: n, produto_id: 'produto', quantidade: 100, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: '2027-01-30', data_necessaria: '2027-01-30', status: 'aberta', orcamento_id: `p${n}`, motivo: 'pedido_cliente', motivo_detalhe: null, unidade_id: null, reposicao_unidade_id: null, sequencia: n, sequencia_aprovada: true, maquina_id: null, observacoes: null })),
});
const abrir = (d = dados(), extras = {}) => {
  const recarregar = vi.fn();
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PedidosAgendaProducao dados={d} recarregar={recarregar} usuarioId="u" estabelecimentoId="est" {...extras} /></QueryClientProvider></MemoryRouter>);
  return recarregar;
};
beforeEach(() => { rpc.mockReset(); rpc.mockImplementation(async (nome: string) => ({ data: nome === 'producao_pode_liberar_fila' ? false : null, error: null })); });
describe('sequência na própria agenda', () => {
  it('mantém agrupamento e geração automática na lista unificada', () => {
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Juntar itens' }));
    expect(screen.getByTestId('juntar-itens')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gerar tudo automaticamente' })).toBeInTheDocument();
    expect(screen.getAllByTestId('agenda-linha-pedido')).toHaveLength(2);
  });
  it('filtra apenas a visualização sem mudar a sequência real', () => {
    abrir(dados(), { filtrarLinha: (l: { id: string }) => l.id === 'o2' });
    expect(screen.getAllByTestId('agenda-linha-pedido')).toHaveLength(1);
    expect(screen.getByText('2º da fila · OP nº 2')).toBeInTheDocument();
    expect(rpc.mock.calls.filter(c => c[0] === 'producao_aplicar_plano')).toHaveLength(0);
  });
  it('amplia o item com os dados da produção', () => {
    abrir(); fireEvent.click(screen.getByRole('button', { name: 'Ampliar item OP nº 1' }));
    expect(screen.getByTestId('agenda-item-ampliado')).toHaveTextContent('Quantidade da ordem: 100');
    expect(screen.getByRole('button', { name: 'Recolher item OP nº 1' })).toHaveAttribute('aria-expanded', 'true');
  });
  it('muda a sequência como simulação e só grava ao aprovar', async () => {
    const recarregar = abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Subir OP nº 2' }));
    expect(within(screen.getAllByTestId('agenda-linha-pedido')[0]).getByText('1º da fila · OP nº 2')).toBeInTheDocument();
    expect(screen.getByTestId('impacto-simulacao')).toBeInTheDocument();
    expect(rpc.mock.calls.filter(c => c[0] === 'producao_aplicar_plano')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar e aplicar à produção' }));
    await waitFor(() => expect(recarregar).toHaveBeenCalledOnce());
    const chamada = rpc.mock.calls.find(c => c[0] === 'producao_aplicar_plano');
    expect(chamada?.[1].p_itens.map((i: any) => [i.id, i.sequencia])).toEqual([['o2', 1], ['o1', 2]]);
  });
  it('descartar devolve a sequência sem gravar', () => {
    abrir(); fireEvent.click(screen.getByRole('button', { name: 'Subir OP nº 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar simulação' }));
    expect(screen.getAllByTestId('agenda-linha-pedido')[0]).toHaveTextContent('1º da fila · OP nº 1');
    expect(rpc.mock.calls.filter(c => c[0] === 'producao_aplicar_plano')).toHaveLength(0);
  });
  it('bloqueia ultrapassagem e prioridade de uma entrega programada', () => {
    abrir(dados(true));
    expect(screen.getByRole('button', { name: 'Subir OP nº 2' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descer OP nº 1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Priorizar OP nº 1' })).toBeDisabled();
  });
});


describe('O que produzir somente com ajustes', () => {
  it('reúne Nova Ordem, busca e ordenação na faixa de controles', () => {
    const novaOrdem = vi.fn(), aoBuscar = vi.fn();
    abrir(dados(), { semGeracao: true, acaoNovaOrdem: novaOrdem, busca: '', aoBuscar });
    fireEvent.click(screen.getByTestId('agenda-nova-ordem'));
    expect(novaOrdem).toHaveBeenCalledOnce();
    fireEvent.change(screen.getByLabelText('Buscar por número ou produto'), { target: { value: '2' } });
    expect(aoBuscar).toHaveBeenCalledWith('2');
    expect(screen.getByTestId('agenda-ordenacao')).toHaveTextContent('Sequência atual');
  });
  it('retira aprovação, criação e sequência, e mantém data para cada item', () => {
    abrir(dados(), { semGeracao: true });
    expect(screen.getAllByLabelText('Data de entrega')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Data de todos' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Aprovar|Criar ordem|Subir OP|Descer OP|Priorizar OP|Juntar itens/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Quantidade de estoque mínimo')).not.toBeInTheDocument();
  });
});
