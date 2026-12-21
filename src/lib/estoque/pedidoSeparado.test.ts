import { beforeEach, describe, expect, it, vi } from 'vitest';
import { carregarPedidoSeparado } from './pedidoSeparado';
const mocks = vi.hoisted(() => ({ from: vi.fn(), completa: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from } }));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: mocks.completa }) }) });
});
describe('entrada na embalagem e paletização', () => {
  it('recusa acesso direto ao pedido com itens pendentes em qualquer depósito', async () => {
    mocks.completa.mockResolvedValue({ data: null, error: null });
    await expect(carregarPedidoSeparado('pedido')).rejects.toThrow('Separe todos os itens de todos os depósitos');
    expect(mocks.from.mock.calls).toEqual([['pedidos_separacao_completa']]);
  });
  it('não lê ou libera material quando a conferência falha', async () => {
    mocks.completa.mockResolvedValue({ data: null, error: new Error('Sem conexão') });
    await expect(carregarPedidoSeparado('pedido')).rejects.toThrow('Sem conexão');
    expect(mocks.from).toHaveBeenCalledTimes(1);
  });
});