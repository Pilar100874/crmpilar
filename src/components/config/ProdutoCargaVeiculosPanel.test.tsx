import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { organizarCargaProduto } from '@/lib/cubagem/cargaProdutoRapida';
import { ProdutoCargaVeiculosPanel } from './ProdutoCargaVeiculosPanel';
const eventos = vi.hoisted(() => ({ montagens: 0, consultas: 0 }));
const veiculos = [
  { id: 'pequeno', name: 'Pequeno', plate: 'P', comprimento_interno_cm: 300, largura_interna_cm: 200, altura_interna_cm: 200, capacidade_peso_kg: 3800 },
  { id: 'grande', name: 'Grande', plate: 'G', comprimento_interno_cm: 1200, largura_interna_cm: 350, altura_interna_cm: 300, capacidade_peso_kg: 11700 },
];
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getUser: async () => ({ data: { user: null } }) }, from: () => {
  eventos.consultas++;
  const q: any = { select: () => q, eq: () => q, order: () => q, then: (f: any) => Promise.resolve({ data: veiculos, error: null }).then(f) };
  return q;
} } }));
vi.mock('@/components/cubagem/SimuladorCargaCanvas3D', () => ({ SimuladorCargaCanvas3D: ({ veiculo, posicoes }: any) => {
  useEffect(() => { eventos.montagens++; }, []);
  return <div data-testid="cena">{veiculo.id}:{posicoes.length}</div>;
} }));
class WorkerTeste {
  onmessage: any;
  onerror: any;
  ativo = true;
  postMessage({ veiculo, linha }: any) {
    const resultado = organizarCargaProduto(veiculo, linha);
    queueMicrotask(() => { if (this.ativo) this.onmessage?.({ data: resultado }); });
  }
  terminate() { this.ativo = false; }
}
const dados = { formato_geometrico: 'cilindrico', diametro: 80, altura: 60, peso_unitario: 300, permite_empilhamento_acima: true, permite_girar_qualquer_angulo: false };
const props = { produtoId: 'bob', nomeProduto: 'Bob Interfolha 60', dados, estabelecimentoId: 'empresa', onFechar: vi.fn() };
beforeEach(() => { eventos.montagens = 0; eventos.consultas = 0; vi.stubGlobal('Worker', WorkerTeste); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe('estabilidade da carga do produto', () => {
  it('abre uma única cena já com a carga calculada, sem reler os veículos', async () => {
    render(<ProdutoCargaVeiculosPanel {...props} />);
    await waitFor(() => expect(screen.getByTestId('cena')).toHaveTextContent('pequeno:12'));
    expect(eventos.montagens).toBe(1);
    expect(eventos.consultas).toBe(1);
  });
  it('preserva o veículo e o modo manual quando o pai atualiza dados equivalentes', async () => {
    const { rerender } = render(<ProdutoCargaVeiculosPanel {...props} />);
    await screen.findByTestId('cena');
    fireEvent.change(screen.getByLabelText('Quantidade do pedido (un)'), { target: { value: '10' } });
    await waitFor(() => expect(screen.getByTestId('cena')).toHaveTextContent('pequeno:10'));
    fireEvent.click(screen.getByRole('button', { name: /Grande G/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver carga máxima' }));
    await waitFor(() => expect(screen.getByTestId('cena')).toHaveTextContent('grande:39'));
    rerender(<ProdutoCargaVeiculosPanel {...props} dados={{ ...dados }} />);
    await waitFor(() => expect(screen.queryByText('Organizando a carga...')).not.toBeInTheDocument());
    expect(screen.getByTestId('cena')).toHaveTextContent('grande:39');
    expect(eventos.consultas).toBe(1);
    expect(eventos.montagens).toBe(1);
  });
});
