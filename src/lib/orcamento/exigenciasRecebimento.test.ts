import { describe, expect, it } from 'vitest';
import { faltaOrdemCompra, lerRecebimentoPalete, opcoesRecebimentoPalete } from './exigenciasRecebimento';

describe('exigências de recebimento', () => {
  it.each(['pbr', 'descartavel'] as const)('preserva o padrão %s da empresa e a escolha do pedido', valor => {
    expect(lerRecebimentoPalete(valor)).toBe(valor);
    expect(lerRecebimentoPalete(valor.toUpperCase())).toBe(valor);
  });
  it('não oferece mais a opção genérica, mas mantém cadastros antigos legíveis', () => {
    expect(lerRecebimentoPalete('palete')).toBe('palete');
    expect(opcoesRecebimentoPalete('pbr').map(o => o.id)).toEqual(['sem_exigencia', 'pbr', 'descartavel']);
    expect(opcoesRecebimentoPalete('palete')[0]).toEqual({ id: 'palete', rotulo: 'Somente em paletes (cadastro antigo)' });
  });
  it('empresa sem exigência não impõe paletes', () => {
    expect(lerRecebimentoPalete(null)).toBe('sem_exigencia');
  });
  it('não libera aprovação sem a ordem de compra exigida, inclusive só espaços', () => {
    expect(faltaOrdemCompra(true, null)).toBe(true);
    expect(faltaOrdemCompra(true, '   ')).toBe(true);
  });
  it('aceita a ordem de compra preenchida', () => {
    expect(faltaOrdemCompra(true, ' OC-123 ')).toBe(false);
  });
  it('não exige ordem de compra quando a empresa não marcou', () => {
    expect(faltaOrdemCompra(false, '')).toBe(false);
  });
});