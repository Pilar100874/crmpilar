import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FaturarPedidos from './FaturarPedidos';
const mocks = vi.hoisted(() => ({ from: vi.fn(), completos: [] as any[], notas: [] as any[] }));
vi.mock('@/lib/estoque/contexto', () => ({ useContextoInterno: () => ({ estabelecimentoId: 'est' }), brl: (v: number) => String(v), dataBr: () => '21/12/2026', nomeEmpresa: (e: any) => e?.nome ?? '' }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from, auth: { getUser: async () => ({ data: { user: null } }) } } }));
beforeEach(() => {
  vi.clearAllMocks(); mocks.completos = []; mocks.notas = [];
  mocks.from.mockImplementation((t: string) => {
    const q: any = { select: () => q, eq: () => q, in: () => q, order: () => q, limit: () => Promise.resolve({ data: mocks.completos, error: null }), neq: () => Promise.resolve({ data: mocks.notas, error: null }) };
    return q;
  });
});
describe('pedidos disponíveis para faturamento', () => {
  it('consulta apenas pedidos liberados e não oferece preparar NF-e quando nenhum está completo', async () => {
    render(<MemoryRouter><FaturarPedidos /></MemoryRouter>);
    await screen.findByText('Nenhum pedido com separação completa encontrado.');
    expect(mocks.from).toHaveBeenCalledWith('pedidos_disponiveis_faturamento');
    expect(mocks.from).not.toHaveBeenCalledWith('orcamentos');
    expect(screen.queryByRole('link', { name: 'Preparar NF-e' })).not.toBeInTheDocument();
  });
  it('mantém acesso à nota já preparada e oferece preparar apenas o pedido liberado', async () => {
    mocks.completos = ['completo', 'antigo'].map(id => ({ id, empresas: { nome: id }, valor_total: 100, created_at: '2026-12-21' }));
    mocks.notas = [{ id: 'nota', orcamento_id: 'antigo', situacao: 'autorizada' }];
    render(<MemoryRouter><FaturarPedidos /></MemoryRouter>);
    expect(await screen.findByRole('link', { name: 'Preparar NF-e' })).toHaveAttribute('href', '/faturamento/nova?pedido=completo');
    expect(screen.getByRole('link', { name: 'Abrir nota' })).toHaveAttribute('href', '/faturamento/nfe/nota');
  });
});