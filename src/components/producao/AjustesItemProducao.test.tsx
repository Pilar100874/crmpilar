import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ajusteDoItem, DataTodosItens, AjustesItemProducao } from './AjustesItemProducao';
import type { LinhaAgenda } from '@/lib/producao/linhasAgenda';
import { CONFIG_PADRAO, type DadosProducao } from '@/lib/producao/dadosProducao';
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ error: null })) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc, auth: { getUser: async () => ({ data: { user: null } }) } } }));
const linha = (reposicao = false): LinhaAgenda => ({ id: reposicao ? 'necessidade:produto:unidade' : 'necessidade-pedido:pedido:produto', reposicao, produtoId: 'produto', quantidade: 10, numero: null, posicao: null, cliente: 'Cliente', materiais: [], prazo: '2027-01-10' });
const dados = { config: CONFIG_PADRAO, ordens: [] } as unknown as DadosProducao;
const abrir = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
describe('ajustes sem criação de ordens', () => {
  it('aceita data de pedido sem permitir quantidade', () => {
    expect(ajusteDoItem(linha(), '2027-01-20')).toEqual({ id: linha().id, data: '2027-01-20' });
    expect(() => ajusteDoItem(linha(), '2027-01-20', '2')).toThrow('Quantidade só pode');
  });
  it('aceita quantidade positiva apenas de estoque mínimo', () => {
    expect(ajusteDoItem(linha(true), '2027-01-20', '12,5').quantidade).toBe(12.5);
    expect(() => ajusteDoItem(linha(true), '2027-01-20', '0')).toThrow('maior que zero');
  });
  it('salva data de todos sem alterar quantidades', async () => {
    rpc.mockClear(); const recarregar = vi.fn();
    abrir(<DataTodosItens linhas={[linha(), linha(true)]} recarregar={recarregar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Data de todos' }));
    fireEvent.change(screen.getByLabelText('Nova data de produção', { exact: true }), { target: { value: '2027-01-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar data de todos' }));
    await waitFor(() => expect(recarregar).toHaveBeenCalledOnce());
    expect(rpc).toHaveBeenCalledWith('producao_ajustar_itens', { p_itens: [ajusteDoItem(linha(), '2027-01-20'), ajusteDoItem(linha(true), '2027-01-20')] });
  });
  it('pedido mostra apenas data, sem aprovação nem criação', () => {
    abrir(<AjustesItemProducao linha={linha()} dados={dados} recarregar={vi.fn()} />);
    expect(screen.getByLabelText('Data de produção')).toHaveValue('2027-01-10');
    expect(screen.queryByLabelText('Quantidade de estoque mínimo')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /aprovar|criar ordem/i })).not.toBeInTheDocument();
  });
  it('falha não informa sucesso nem recarrega', async () => {
    rpc.mockResolvedValueOnce({ error: { message: 'recusado' } } as any); const recarregar = vi.fn();
    abrir(<AjustesItemProducao linha={linha(true)} dados={dados} recarregar={recarregar} />);
    fireEvent.change(screen.getByLabelText('Quantidade de estoque mínimo'), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar ajuste' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar ajuste' })).toBeEnabled());
    expect(recarregar).not.toHaveBeenCalled();
  });
});