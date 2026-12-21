import { describe, expect, it } from 'vitest';
import { previsaoProducao, textoPrevisao, type OrdemProducaoAberta } from './previsaoProducao';
const falta = { pedidoId: 'pedido', produtoId: 'bobina', quantidade: 100 };
const ordem = (numero: number, dataPrevista: string, quantidade: number, pedidoId: string | null = null, produtoId = 'bobina'): OrdemProducaoAberta => ({ numero, dataPrevista, quantidade, pedidoId, produtoId });
describe('previsão de produção na separação', () => {
  it('usa primeiro a ordem aberta para o próprio pedido', () => {
    const p = previsaoProducao(falta, [ordem(1, '2026-12-23', 500), ordem(2, '2026-12-28', 100, 'pedido')], '2026-12-21');
    expect(p).toMatchObject({ data: '2026-12-28', ordens: [2], cobre: true, atrasada: false });
    expect(textoPrevisao(p)).toContain('término previsto para 28/12/2026');
  });
  it('soma ordens de estoque até cobrir a falta e avisa a data da última necessária', () => {
    const p = previsaoProducao(falta, [ordem(3, '2026-12-30', 60), ordem(1, '2026-12-22', 60), ordem(4, '2027-01-10', 60)], '2026-12-21');
    expect(p).toMatchObject({ data: '2026-12-30', ordens: [1, 3], cobre: true });
  });
  it('ignora ordens reservadas a outro pedido e de outro produto', () => {
    const p = previsaoProducao(falta, [ordem(1, '2026-12-22', 100, 'outro'), ordem(2, '2026-12-22', 100, null, 'caixa')], '2026-12-21');
    expect(p).toMatchObject({ data: null, cobre: false });
    expect(textoPrevisao(p)).toContain('ainda não há ordem de produção aberta');
  });
  it('avisa quando a previsão já passou ou não cobre tudo', () => {
    const p = previsaoProducao(falta, [ordem(1, '2026-12-18', 40)], '2026-12-21');
    expect(p).toMatchObject({ atrasada: true, cobre: false });
    expect(textoPrevisao(p)).toContain('atrasada');
    expect(textoPrevisao(p)).toContain('não cobrem toda a quantidade');
  });
});
