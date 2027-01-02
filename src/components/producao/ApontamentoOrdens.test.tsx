import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFIG_PADRAO, type DadosProducao } from '@/lib/producao/dadosProducao';
import { ApontamentoOrdens } from './ApontamentoOrdens';

const { insert } = vi.hoisted(() => ({ insert: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => {
  // Every read of this screen resolves to an empty list; only the insert is observed.
  const leitura: any = { then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok) };
  for (const m of ['select', 'eq', 'or', 'is', 'order', 'limit']) leitura[m] = () => leitura;
  return { supabase: { from: () => ({ ...leitura, insert }), auth: { getUser: async () => ({ data: { user: null } }) } } };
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

const tela = (recarregarAposProducao = vi.fn(async () => undefined)) => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/producao/encarregado?aba=rotina&ver=historico']}>
    <ApontamentoOrdens dados={dados()} hoje={HOJE} estabelecimentoId="est-1" recarregar={vi.fn()} recarregarAposProducao={recarregarAposProducao}
      itensDoPlano={() => [{ ordemId: 'o1', maquinaId: 'm1', equipe: ['ana'], apoios: [] } as any]} />
  </MemoryRouter></QueryClientProvider>);
  return recarregarAposProducao;
};

beforeEach(() => { insert.mockReset(); insert.mockResolvedValue({ error: null }); });

describe('ApontamentoOrdens', () => {
  it('lança o produzido na própria linha da ordem, com a máquina e a equipe do plano já preenchidas', async () => {
    const recalcular = tela();
    fireEvent.click(screen.getByRole('button', { name: 'Apontar' }));
    fireEvent.change(await screen.findByLabelText('Produzido (bom)'), { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar apontamento' }));
    await waitFor(() => expect(insert).toHaveBeenCalledWith(expect.objectContaining({ ordem_id: 'o1', maquina_id: 'm1', data: HOJE, quantidade_boa: 250, quantidade_perda: 0, motivo_perda: null, operadores: ['ana'] })));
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
    expect(insert).not.toHaveBeenCalled();
  });
});
