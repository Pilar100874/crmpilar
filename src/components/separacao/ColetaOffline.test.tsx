import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ColetaOffline } from './ColetaOffline';
import type { PreparacaoOffline } from '@/lib/estoque/offlineSeparacao';
const preparacao: PreparacaoOffline = { authId: 'auth', usuarioId: 'user', estabelecimentoId: 'est', preparadaEm: '2026-12-21T12:00:00Z', pedidos: [], pendentes: [], itens: [{ pedidoId: 'pedido', produtoId: 'produto', nome: 'Bobina', unidade: 'KG', origem: 'origem', endereco: 'A01', vaga: 'vaga', destino: 'S01', quantidade: 10, saldo: 10, pedida: 20, coletada: 0, exigeLeitura: true, codigos: ['789'] }] };
describe('estação offline', () => {
  it('guarda quantidade parcial e leitura como pendência, sem oferecer liberação de pedido', async () => {
    const salvar = vi.fn().mockResolvedValue(undefined);
    render(<ColetaOffline estado={{ preparacao, online: false, salvar, carregado: true, erro: '', sincronizando: false, sincronizar: vi.fn() }} />);
    fireEvent.change(screen.getByLabelText('Código do produto (obrigatório)'), { target: { value: '789' } });
    fireEvent.change(screen.getByLabelText('Quantidade coletada de Bobina'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar coleta pendente' }));
    expect(salvar).not.toHaveBeenCalled();
    expect(screen.getByText(/outro operador pode pegar o mesmo material/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Estou ciente, guardar' }));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith(expect.objectContaining({ pendentes: [expect.objectContaining({ quantidade: 4, codigo: '789' })] })));
    expect(screen.queryByRole('button', { name: /sincronizar|Finalizar|Faturar/i })).not.toBeInTheDocument();
  });
  it('avisa que está sem internet e bloqueia outro pedido até a baixa do pedido separado', () => {
    const item = preparacao.itens[0];
    const outro = { ...item, pedidoId: 'segundo-pedido', produtoId: 'outro' };
    const estado = { preparacao: { ...preparacao, itens: [item, outro], pendentes: [{ ...item, id: 'c1', codigo: '789', criadaEm: '2026-12-21' }] }, salvar: vi.fn(), carregado: true, erro: '', sincronizando: false, sincronizar: vi.fn() };
    const { rerender } = render(<ColetaOffline estado={{ ...estado, online: false }} onVoltar={vi.fn()} />);
    expect(screen.getByTestId('aviso-sem-internet')).toHaveTextContent('Você está sem internet');
    expect(screen.getByTestId('aviso-baixa')).toHaveTextContent('Conecte-se à rede para dar baixa');
    expect(screen.getByTestId('item-bloqueado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar coleta pendente' })).not.toBeInTheDocument();
    rerender(<ColetaOffline estado={{ ...estado, online: true }} onVoltar={vi.fn()} />);
    expect(screen.queryByTestId('aviso-sem-internet')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voltar à separação online' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dar baixa agora' }));
    expect(estado.sincronizar).toHaveBeenCalled();
  });
});