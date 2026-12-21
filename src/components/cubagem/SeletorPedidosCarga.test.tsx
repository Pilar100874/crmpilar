import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SeletorPedidosCarga } from './SeletorPedidosCarga';
const mocks = vi.hoisted(() => ({ from: vi.fn(), validar: vi.fn(), error: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from } }));
vi.mock('@/lib/estoque/preparacaoCarga', () => ({ validarPedidosParaCarga: mocks.validar }));
vi.mock('sonner', () => ({ toast: { error: mocks.error, warning: vi.fn() } }));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.validar.mockResolvedValue(undefined);
  mocks.from.mockImplementation((table: string) => {
    const chain: any = { select: () => chain, eq: () => chain, neq: () => chain, order: () => chain,
      limit: async () => ({ error: null, data: table === 'pedidos_prontos_carga' ? [{ id: 'pedido01', etapa: 'pedido', empresas: { nome: 'Cliente liberado' } }] : [] }) };
    return chain;
  });
});
describe('pedidos separados no planejamento', () => {
  it('lê apenas a lista filtrada pela preparação e não todos os orçamentos', async () => {
    render(<SeletorPedidosCarga estabelecimentoId="est" produtos={[]} linhas={[]} onAdicionarPedido={vi.fn()} onRemoverPedido={vi.fn()} onMoverPedido={vi.fn()} />);
    await screen.findByRole('checkbox', { name: 'Incluir pedido #pedido01 de Cliente liberado' });
    expect(mocks.from).toHaveBeenCalledWith('pedidos_prontos_carga');
    expect(mocks.from).not.toHaveBeenCalledWith('orcamentos');
  });
  it('recusa incluir se um palete tiver sido reaberto depois de listar o pedido', async () => {
    mocks.validar.mockRejectedValue(new Error('Paletização obrigatória: feche todos os paletes.'));
    const adicionar = vi.fn();
    render(<SeletorPedidosCarga estabelecimentoId="est" produtos={[]} linhas={[]} onAdicionarPedido={adicionar} onRemoverPedido={vi.fn()} onMoverPedido={vi.fn()} />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Incluir pedido #pedido01 de Cliente liberado' }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Paletização obrigatória: feche todos os paletes.'));
    expect(adicionar).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalledWith('orcamento_itens');
  });
});