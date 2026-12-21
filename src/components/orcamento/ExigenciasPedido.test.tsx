import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DadosPedidoOrcamento } from './DadosPedidoOrcamento';
import { ExigenciasRecebimento } from '@/components/empresas/ExigenciasRecebimento';

describe('exigências no cadastro e no orçamento', () => {
  it('permite exigir ordem de compra no cadastro da empresa', () => {
    const alterar = vi.fn();
    render(<ExigenciasRecebimento palete="pbr" aoMudarPalete={() => {}} exigeOrdemCompra={false} aoMudarOrdemCompra={alterar} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Exige número da ordem de compra para aprovar o pedido' }));
    expect(alterar).toHaveBeenCalledWith(true);
  });
  it('carrega a exigência de palete e permite mudar no pedido sem alterar a empresa', () => {
    const alterar = vi.fn();
    render(<ExigenciasRecebimento palete="pbr" aoMudarPalete={alterar} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Recebimento em paletes' }));
    expect(screen.queryByRole('option', { name: /^Somente em paletes$/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Somente em paletes descartáveis' }));
    expect(alterar).toHaveBeenCalledWith('descartavel');
  });
  it('marca a ordem de compra como obrigatória, mas permite guardar o orçamento incompleto', () => {
    const salvar = vi.fn();
    render(<DadosPedidoOrcamento id="teste" tipo="orcamento" aoMudarTipo={() => {}} ordemCompra="" aoSalvarOrdemCompra={salvar}
      dataEntrega="" aoSalvarDataEntrega={() => {}} pendencias={[]} exigeOrdemCompra />);
    const campo = screen.getByLabelText('Ordem de compra do cliente');
    expect(campo.getAttribute('aria-required')).toBe('true');
    expect(campo.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(campo, { target: { value: 'OC-77' } });
    fireEvent.blur(campo);
    expect(salvar).toHaveBeenCalledWith('OC-77');
    expect(campo.getAttribute('aria-invalid')).toBe('false');
  });
});