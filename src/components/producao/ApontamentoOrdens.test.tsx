import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFIG_PADRAO, type DadosProducao } from '@/lib/producao/dadosProducao';
import { ApontamentoOrdens } from './ApontamentoOrdens';
import { ConcluirOrdemDialog } from './ConcluirOrdemDialog';

const { insert, rpc, registros } = vi.hoisted(() => ({ insert: vi.fn(), rpc: vi.fn(), registros: [] as any[] }));
vi.mock('@/integrations/supabase/client', () => {
  return { supabase: { rpc, from: (table: string) => {
    let inicio = 0;
    const leitura: any = { then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: table === 'producao_apontamentos' ? registros.slice(inicio, inicio + 30) : [], error: null }).then(ok), insert };
    for (const m of ['select', 'eq', 'in', 'or', 'is', 'order', 'limit']) leitura[m] = () => leitura;
    leitura.range = (de: number) => { inicio = de; return leitura; };
    return leitura;
  }, auth: { getUser: async () => ({ data: { user: null } }) } } };
});

const HOJE = '2026-01-05';
const dados = (): DadosProducao => ({
  config: { ...CONFIG_PADRAO, dias_semana: [1, 2, 3, 4, 5] },
  maquinas: [{ id: 'm1', nome: 'Corte', setor_id: 's1', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }],
  habilitados: [{ maquina_id: 'm1', usuario_id: 'ana', grau_conhecimento: 'avancado' }],
  operadores: [{ id: 'ana', nome: 'Ana' }, { id: 'bruno', nome: 'Bruno' }],
  funcionarios: [], unidades: [], materias: [], pedidos: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
  produzidos: [{ id: 'p1', nome: 'Papel toalha', codigo: null, unidade: 'un', ficha_producao: null }],
  ordens: [{ id: 'o1', numero: 15, produto_id: 'p1', quantidade: 1000, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: HOJE, data_necessaria: null, status: 'em_producao', orcamento_id: null, motivo: 'uso_interno', motivo_detalhe: null, unidade_id: null, reposicao_unidade_id: null, sequencia: 1, maquina_id: 'm1', observacoes: null }],
} as unknown as DadosProducao);

const tela = (recarregarAposProducao = vi.fn(async () => undefined), base = dados()) => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/producao/encarregado?aba=rotina&ver=historico']}>
    <ApontamentoOrdens dados={base} hoje={HOJE} estabelecimentoId="est-1" recarregar={vi.fn()} recarregarAposProducao={recarregarAposProducao}
      itensDoPlano={dia => dia === HOJE ? [{ ordemId: 'o1', maquinaId: 'm1', equipe: ['ana'], apoios: [] } as any] : []} />
  </MemoryRouter></QueryClientProvider>);
  return recarregarAposProducao;
};

beforeEach(() => { registros.length = 0; Element.prototype.scrollIntoView = vi.fn(); insert.mockReset(); insert.mockResolvedValue({ error: null }); rpc.mockReset(); rpc.mockResolvedValue({ data: "note-1", error: null }); });

describe('ApontamentoOrdens', () => {
  it('mostra todas as OPs abertas, com as do dia primeiro, permitindo filtrar e voltar', () => {
    const base = dados();
    base.ordens[0].status = 'aberta';
    base.ordens.push({ ...base.ordens[0], id: 'o2', numero: 16, status: 'em_producao' }, { ...base.ordens[0], id: 'o3', numero: 17, data_prevista: '2026-01-06' });
    tela(undefined, base);
    expect(screen.getAllByTestId('apontar-ordem')).toHaveLength(3);
    expect(screen.getAllByTestId('apontar-ordem')[0]).toHaveTextContent('OP nº 15');
    expect(screen.getAllByTestId('apontar-ordem')[0]).toHaveTextContent('No plano do dia');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar só as do dia' }));
    expect(screen.getAllByTestId('apontar-ordem')).toHaveLength(2);
    expect(screen.queryByText('OP nº 17')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar todas as abertas' }));
    expect(screen.getAllByTestId('apontar-ordem')).toHaveLength(3);
  });

  it('reaplica o filtro quando a data do apontamento muda', () => {
    const base = dados();
    base.ordens[0].status = 'aberta';
    tela(undefined, base);
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar só as do dia' }));
    fireEvent.change(screen.getByLabelText('Dia do apontamento'), { target: { value: '2026-01-04' } });
    expect(screen.queryByText('OP nº 15')).not.toBeInTheDocument();
    expect(screen.getByText('Nenhuma OP no plano deste dia ou em produção')).toBeInTheDocument();
  });

  it('mantém ordens fora do plano visíveis por padrão e explica o filtro sem resultados', () => {
    const base = dados();
    base.ordens = [{ ...base.ordens[0], id: 'futura', status: 'aberta' }];
    tela(undefined, base);
    expect(screen.getByTestId('apontar-ordem')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar só as do dia' }));
    expect(screen.getByText('Nenhuma OP no plano deste dia ou em produção')).toBeInTheDocument();
    expect(screen.queryByTestId('apontar-ordem')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar todas as abertas' }));
    expect(screen.getByTestId('apontar-ordem')).toBeInTheDocument();
  });

  it('lança o produzido na própria linha da ordem, com a máquina e a equipe do plano já preenchidas', async () => {
    const recalcular = tela();
    fireEvent.click(screen.getByRole('button', { name: 'Apontar' }));
    fireEvent.change(await screen.findByLabelText('Volume produzido (bom)'), { target: { value: '250' } });
    fireEvent.change(screen.getByLabelText('Horas trabalhadas'), { target: { value: '2' } });
    fireEvent.click(screen.getByLabelText('A limpeza foi feita?'));
    fireEvent.click(await screen.findByRole('option', { name: 'Não, ainda não foi feita' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar apontamento' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('producao_registrar_apontamento', expect.objectContaining({ p_ordem: 'o1', p_maquina: 'm1', p_data: HOJE, p_boa: 250, p_perda: 0, p_motivo: null, p_minutos: 120, p_pessoas: ['ana'], p_execucao: { consumos: [], limpeza: 'nao_feita' } })));
    await waitFor(() => expect(recalcular).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId('form-apontamento')).not.toBeInTheDocument());
  });

  it('não salva perda sem motivo', async () => {
    tela();
    fireEvent.click(screen.getByRole('button', { name: 'Apontar' }));
    fireEvent.change(await screen.findByLabelText('Perda'), { target: { value: '10' } });
    expect(screen.getByLabelText('Motivo da perda')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar apontamento' }));
    await waitFor(() => expect(screen.getByTestId('form-apontamento')).toBeInTheDocument());
    expect(rpc).not.toHaveBeenCalled();
  });
  it('guarda o consumo alterado, a perda e a limpeza junto com a produção', async () => {
    const base = dados();
    base.materias = [{ id: 'mp', nome: 'Papel', unidade: 'kg', codigo: null, estoque_saldo: 1000 }];
    base.produzidos[0].ficha_producao = { quantidade_base: 1, unidade_produto: 'un', materiais: [{ id: 'g', nome: 'Material', opcoes: [{ id: 'opt', produto_id: 'mp', quantidade: 2, unidade: 'kg' }] }], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'op', maquina_id: 'm1', capacidade_minuto: 1 }] }] };
    tela(undefined, base);
    fireEvent.click(screen.getByRole('button', { name: 'Apontar' }));
    fireEvent.change(await screen.findByLabelText('Volume produzido (bom)'), { target: { value: '10' } });
    expect(screen.getByLabelText('Consumo de Papel')).toHaveValue('20');
    fireEvent.change(screen.getByLabelText('Consumo de Papel'), { target: { value: '18,5' } });
    fireEvent.change(screen.getByLabelText('Perda de Papel'), { target: { value: '1,5' } });
    fireEvent.change(screen.getByLabelText('Horas trabalhadas'), { target: { value: '1,5' } });
    fireEvent.click(screen.getByLabelText('A limpeza foi feita?'));
    fireEvent.click(await screen.findByRole('option', { name: 'Sim, limpeza feita' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar apontamento' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('producao_registrar_apontamento', expect.objectContaining({ p_minutos: 90, p_pessoas: ['ana'], p_execucao: { limpeza: 'feita', consumos: [{ produto_id: 'mp', previsto: 20, consumido: 18.5, perda: 1.5, unidade: 'kg' }] } })));
  });

  it('inclui apontamentos de outras datas e de ordens concluídas, com os dados completos', async () => {
    registros.push({ id: 'n1', ordem_id: 'concluida', maquina_id: 'm1', data: '2026-01-02', quantidade_boa: 8, quantidade_perda: 2, minutos_trabalhados: 90, operadores: ['ana'], ordem: { numero: 12, status: 'concluida', produto: { nome: 'Papel antigo' } }, execucao: { limpeza: 'feita', consumos: [] } });
    tela();
    const registro = await screen.findByTestId('registro-apontamento');
    expect(registro).toHaveTextContent('OP nº 12');
    expect(registro).toHaveTextContent('02/01/2026');
    fireEvent.click(registro.querySelector('summary')!);
    expect(registro).toHaveTextContent('Ana');
    expect(registro).toHaveTextContent('Feita');
    expect(screen.queryByRole('button', { name: 'Novo lançamento nesta OP' })).not.toBeInTheDocument();
  });

  it('mantém o formulário quando o registro completo é recusado e não recalcula uma produção não salva', async () => {
    rpc.mockResolvedValue({ error: { message: 'Confira o consumo da bobina' } });
    const recalcular = tela();
    fireEvent.click(screen.getByRole('button', { name: 'Apontar' }));
    fireEvent.change(await screen.findByLabelText('Volume produzido (bom)'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Horas trabalhadas'), { target: { value: '1' } });
    fireEvent.click(screen.getByLabelText('A limpeza foi feita?'));
    fireEvent.click(await screen.findByRole('option', { name: 'Sim, limpeza feita' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar apontamento' }));
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(recalcular).not.toHaveBeenCalled();
    expect(screen.getByTestId('form-apontamento')).toBeInTheDocument();
    expect(insert).not.toHaveBeenCalled();
  });

  it('sugere na conclusão o consumo e a perda registrados, sem substituir pelo consumo teórico', async () => {
    const base = dados();
    base.materias = [{ id: 'mp', nome: 'Papel', unidade: 'kg', codigo: null, estoque_saldo: 1000 }];
    base.produzidos[0].ficha_producao = { quantidade_base: 1, unidade_produto: 'un', materiais: [{ id: 'g', nome: 'Material', opcoes: [{ id: 'opt', produto_id: 'mp', quantidade: 2, unidade: 'kg' }] }], etapas: [] };
    base.ordens[0].quantidade_produzida = 10;
    base.ordens[0].quantidade_perda = 2;
    registros.push({ id: 'n1', quantidade_boa: 10, quantidade_perda: 2, execucao: { consumos: [{ produto_id: 'mp', previsto: 24, consumido: 18.5, perda: 1.5, unidade: 'kg' }], limpeza: 'feita' } });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ConcluirOrdemDialog ordem={base.ordens[0]} dados={base} aoFechar={vi.fn()} recarregar={vi.fn()} /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByLabelText('Quantidade (kg)')).toHaveValue('20'));
    fireEvent.click(screen.getByRole('button', { name: 'Concluir e lançar no estoque' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('producao_concluir_ordem', { p_ordem: 'o1', p_baixas: [{ produto_id: 'mp', quantidade: 20 }] }));
  });

});
