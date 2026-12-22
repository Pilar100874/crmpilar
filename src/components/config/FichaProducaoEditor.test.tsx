import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FichaProducaoEditor } from './FichaProducaoEditor';
import { fichaVazia } from '@/lib/producao/fichaProducao';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getUser: async () => ({ data: { user: null } }) }, from: () => {
  const q: any = { select: () => q, in: () => q, order: () => q, then: (f: any) => Promise.resolve({ data: [], error: null }).then(f) };
  return q;
} } }));
vi.mock('@/hooks/usePermissoesUsuario', () => ({ usePermissoesUsuario: () => ({ pode: () => true }) }));
afterEach(cleanup);
function Tela() {
  const [ficha, setFicha] = useState(fichaVazia);
  return <FichaProducaoEditor ficha={ficha} onChange={setFicha} materias={[]} maquinas={[]} unidadeDoProdutoAtual="un" camposProcesso={<input aria-label="Observações do processo" />} />;
}
describe('navegação da ficha de produção', () => {
  it('oferece somente matérias-primas e bloqueia as já usadas, inclusive substitutos', async () => {
    const materias = [
      { id: 'a', nome: 'Papel', ativo: true, materia_prima: true, unidade: 'kg' },
      { id: 'b', nome: 'Tubete', ativo: true, materia_prima: true, unidade: 'un' },
      { id: 'c', nome: 'Produto de venda', ativo: true, materia_prima: false, unidade: 'un' },
      { id: 'd', nome: 'Cola', ativo: true, materia_prima: true, unidade: 'kg' },
    ];
    const ficha = { ...fichaVazia(), materiais: [{ id: 'g', nome: 'Papel', opcoes: [
      { id: 'o', produto_id: 'a', quantidade: 1, unidade: 'kg' },
      { id: 's', produto_id: 'b', quantidade: 1, unidade: 'un' },
    ] }] };
    await act(async () => { render(<FichaProducaoEditor ficha={ficha} onChange={() => {}} materias={materias} maquinas={[]} />); });
    fireEvent.click(screen.getByRole('button', { name: 'Etapa 2: Materiais' }));
    fireEvent.click(screen.getByRole('button', { name: /^Inserir várias$/ }));
    expect(screen.queryByRole('checkbox', { name: 'Selecionar Produto de venda' })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Selecionar Papel' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Selecionar Tubete' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Selecionar Cola' })).toBeEnabled();
  });
  it('mantém a quantidade-base e materiais adicionados ao avançar e voltar', async () => {
    await act(async () => { render(<Tela />); });
    fireEvent.change(screen.getByLabelText('Quantidade-base produzida'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo: Materiais' }));
    fireEvent.click(screen.getByRole('button', { name: /^Adicionar material$/ }));
    fireEvent.change(screen.getByLabelText('Nome do material 1'), { target: { value: 'Papel' } });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo: Máquinas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Etapa 2: Materiais' }));
    expect(screen.getByLabelText('Nome do material 1')).toHaveValue('Papel');
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(screen.getByLabelText('Quantidade-base produzida')).toHaveValue(100);
    await act(async () => {});
  });
  it('preserva observações ao alternar entre ficha completa e passo a passo', async () => {
    await act(async () => { render(<Tela />); });
    fireEvent.click(screen.getByRole('button', { name: 'Etapa 4: Rotina' }));
    fireEvent.change(screen.getByLabelText('Observações do processo'), { target: { value: 'Conferir peso' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver ficha completa' }));
    expect(screen.getByLabelText('Observações do processo')).toHaveValue('Conferir peso');
    fireEvent.click(screen.getByRole('button', { name: 'Usar passo a passo' }));
    expect(screen.getByLabelText('Observações do processo')).toHaveValue('Conferir peso');
    await act(async () => {});
  });
});
