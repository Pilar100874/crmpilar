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
  it('exibe alerta de atraso do PCP e aplica a data sugerida ao clicar no botão', () => {
    const salvarData = vi.fn();
    render(<DadosPedidoOrcamento id="teste" tipo="pedido" aoMudarTipo={() => {}} ordemCompra="" aoSalvarOrdemCompra={() => {}}
      dataEntrega="2026-01-07" aoSalvarDataEntrega={salvarData} pendencias={[]}
      previsaoEntrega={{ precisaProduzir: true, risco: true, bloqueado: false, terminoProducao: '2026-01-06', dataSugerida: '2026-01-08', margemDias: 2, atrasoDias: 1, motivos: [] }} />);
    const alerta = screen.getByTestId('alerta-entrega-pcp');
    expect(alerta.textContent).toContain('Grande chance de atrasar a entrega');
    expect(alerta.textContent).toContain('08/01/2026');
    fireEvent.click(screen.getByRole('button', { name: 'Usar 08/01/2026' }));
    expect(salvarData).toHaveBeenCalledWith('2026-01-08');
  });
});