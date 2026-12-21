import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validarPedidosParaCarga } from './preparacaoCarga';
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
beforeEach(() => { rpc.mockReset(); });
describe('liberação de pedidos para carga', () => {
  it('recusa um pedido ainda em separação', async () => {
    rpc.mockResolvedValue({ data: 'Conclua a separação do pedido antes de enviá-lo ao planejamento de carga.', error: null });
    await expect(validarPedidosParaCarga([{ pedidoId: 'pedido01' }])).rejects.toThrow('Conclua a separação');
  });
  it('não libera o pedido quando ainda há itens de outro depósito', async () => {
    rpc.mockResolvedValue({ data: 'Separe todos os itens de todos os depósitos antes de liberar o pedido.', error: null });
    await expect(validarPedidosParaCarga([{ pedidoId: 'pedido01' }])).rejects.toThrow('todos os depósitos');
  });
  it('recusa paletização obrigatória incompleta mesmo com coleta concluída', async () => {
    rpc.mockResolvedValue({ data: 'Paletização obrigatória: coloque todo o pedido nos paletes e feche todos os paletes antes de liberar para a carga.', error: null });
    await expect(validarPedidosParaCarga([{ pedidoId: 'pedido01' }])).rejects.toThrow('Paletização obrigatória');
  });
  it('aceita os pedidos liberados e confere uma vez cada pedido da carga', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await validarPedidosParaCarga([{ pedidoId: 'p1' }, { pedidoId: 'p1' }, { pedidoId: 'p2' }]);
    expect(rpc.mock.calls).toEqual([['estoque_motivo_bloqueio_carga', { p_orcamento: 'p1' }], ['estoque_motivo_bloqueio_carga', { p_orcamento: 'p2' }]]);
  });
  it('não libera a carga quando não consegue conferir a preparação', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Sem conexão' } });
    await expect(validarPedidosParaCarga([{ pedidoId: 'pedido01' }])).rejects.toThrow('Não foi possível conferir');
  });
  it('volumes avulsos continuam sem alterar pedidos', async () => {
    await validarPedidosParaCarga([{}]);
    expect(rpc).not.toHaveBeenCalled();
  });
});