import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { SituacaoPreparacaoCarga } from './SituacaoPreparacaoCarga';
const { motivo } = vi.hoisted(() => ({ motivo: vi.fn() }));
vi.mock('@/lib/estoque/preparacaoCarga', () => ({ motivoPreparacaoCarga: motivo }));
function abrir(onPaletizar = vi.fn()) {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SituacaoPreparacaoCarga pedidoId="p1" onPaletizar={onPaletizar} /></QueryClientProvider>);
  return onPaletizar;
}
describe('preparação para carga', () => {
  it('orienta completar paletização sem dizer que o pedido está pronto', async () => {
    motivo.mockResolvedValue('Paletização obrigatória: coloque todo o pedido nos paletes e feche todos os paletes antes de liberar para a carga.');
    const acao = abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Concluir paletização' }));
    expect(acao).toHaveBeenCalledOnce();
    expect(screen.queryByText(/Preparação concluída/)).not.toBeInTheDocument();
  });
  it('mostra liberação só após confirmação da regra salva', async () => {
    motivo.mockResolvedValue(null); abrir();
    await screen.findByText('Preparação concluída · pronto para planejamento de carga.');
    expect(screen.queryByRole('button', { name: 'Concluir paletização' })).not.toBeInTheDocument();
  });
});