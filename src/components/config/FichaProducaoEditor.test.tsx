import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FichaProducaoEditor } from './FichaProducaoEditor';
import { fichaVazia, type FichaProducao } from '@/lib/producao/fichaProducao';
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
  it('permite marcar e desmarcar a proteção de qualidade e preserva ao navegar', async () => {
    await act(async () => { render(<Tela />); });
    const opcao = screen.getByRole('checkbox', { name: 'Não dividir a OP entre máquinas (preservar qualidade)' });
    expect(opcao).not.toBeChecked();
    fireEvent.click(opcao);
    expect(opcao).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo: Materiais' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(opcao).toBeChecked();
    fireEvent.click(opcao);
    expect(opcao).not.toBeChecked();
  });
  it('mantém o Simulador separado das cinco etapas de criação', async () => {
    await act(async () => { render(<Tela />); });
    const etapas = screen.getByRole('navigation', { name: 'Etapas da ficha de produção' });
    expect(etapas.querySelectorAll('button')).toHaveLength(5);
    expect(screen.queryByRole('button', { name: /Etapa 6/ })).toBeNull();
    const conferencia = screen.getByRole('button', { name: 'Simulador' });
    expect(etapas.contains(conferencia)).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Etapa 5: Rotina' }));
    expect(screen.getByText('Etapa 5 de 5')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Próximo/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir o simulador' }));
    expect(conferencia).toHaveAttribute('aria-pressed', 'true');
    expect(etapas.querySelector('[aria-current="step"]')).toBeNull();
    expect(screen.getByRole('region', { name: 'Simulação do lote' })).toBeVisible();
    expect(screen.getByLabelText('Quantidade-base produzida')).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar: Matérias-primas' }));
    expect(conferencia).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Simulação 2: Matérias-primas' })).toHaveAttribute('aria-current', 'step');
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à criação da ficha' }));
    expect(screen.getByRole('button', { name: 'Etapa 5: Rotina' })).toHaveAttribute('aria-current', 'step');
    fireEvent.click(screen.getByRole('button', { name: 'Etapa 1: Base' }));
    fireEvent.click(conferencia);
    expect(conferencia).toHaveAttribute('aria-pressed', 'true');
  });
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
    fireEvent.click(screen.getByRole('button', { name: 'Etapa 5: Rotina' }));
    fireEvent.change(screen.getByLabelText('Observações do processo'), { target: { value: 'Conferir peso' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver ficha completa' }));
    expect(screen.getByLabelText('Observações do processo')).toHaveValue('Conferir peso');
    fireEvent.click(screen.getByRole('button', { name: 'Usar passo a passo' }));
    expect(screen.getByLabelText('Observações do processo')).toHaveValue('Conferir peso');
    await act(async () => {});
  });
});


it('separa operadores e auxiliares e mantém os números ao navegar', async () => {
  function Equipe() {
    const [f, setF] = useState<FichaProducao>({ ...fichaVazia(), etapas: [{ id: 'e', nome: 'Produzir', opcoes: [{ id: 'm', maquina_id: 'maq', capacidade_minuto: 10, operadores_necessarios: 2 }] }] });
    return <FichaProducaoEditor ficha={f} onChange={setF} materias={[]} maquinas={[{ id: 'maq', nome: 'Máquina 1', codigo: 'M', ativo: true }]} />;
  }
  await act(async () => { render(<Equipe />); });
  fireEvent.click(screen.getByRole('button', { name: 'Etapa 3: Máquinas' }));
  expect(screen.getByLabelText('Funcionários necessários para operar etapa 1 opção 1')).not.toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Próximo: Equipe' }));
  fireEvent.change(screen.getByLabelText('Funcionários necessários para operar etapa 1 opção 1'), { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar serviço' }));
  fireEvent.change(screen.getByLabelText('Quantidade de funcionários extras serviço 1'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Serviço realizado pelos funcionários extras 1'), { target: { value: 'Abastecer' } });
  fireEvent.click(screen.getByRole('button', { name: 'Próximo: Rotina' }));
  fireEvent.click(screen.getByRole('button', { name: /^Anterior$/ }));
  expect(screen.getByLabelText('Funcionários necessários para operar etapa 1 opção 1')).toHaveValue(3);
  expect(screen.getByLabelText('Quantidade de funcionários extras serviço 1')).toHaveValue(2);
  expect(screen.getByLabelText('Serviço realizado pelos funcionários extras 1')).toHaveValue('Abastecer');
});


describe('digitação dos setups da esteira', () => {
  function Setups() {
    const [ficha, setFicha] = useState<FichaProducao>({ ...fichaVazia(), etapas: [{ id: 'e', nome: 'Produzir', opcoes: [{ id: 'm', maquina_id: '', capacidade_minuto: 10 }] }] });
    return <><FichaProducaoEditor ficha={ficha} onChange={setFicha} materias={[]} maquinas={[]} /><output data-testid="setup-salvo">{JSON.stringify(ficha.etapas[0].opcoes[0])}</output></>;
  }
  it.each([
    ['Setup etapa 1 opção 1 (min)', 'setup_minutos'],
    ['Setup reposição etapa 1 opção 1 (min)', 'setup_troca_material_minutos'],
  ])('permite apagar e digitar decimais em %s sem reformatar a cada tecla', async (label, campo) => {
    await act(async () => { render(<Setups />); });
    fireEvent.click(screen.getByRole('button', { name: 'Etapa 3: Máquinas' }));
    const input = screen.getByLabelText(label);
    fireEvent.focus(input);
    for (const texto of ['', '1', '12', '12,', '12,5', '12,50']) {
      fireEvent.change(input, { target: { value: texto } });
      expect(input).toHaveValue(texto);
    }
    expect(JSON.parse(screen.getByTestId('setup-salvo').textContent!)[campo]).toBe(12.5);
    fireEvent.blur(input);
    expect(input).toHaveValue('12,5');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '0.' } });
    expect(input).toHaveValue('0.');
    fireEvent.change(input, { target: { value: '0.75' } });
    expect(JSON.parse(screen.getByTestId('setup-salvo').textContent!)[campo]).toBe(0.75);
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole('button', { name: 'Próximo: Equipe' }));
    fireEvent.click(screen.getByRole('button', { name: 'Etapa 3: Máquinas' }));
    expect(input).toHaveValue('0,75');
  });
  it('permite apagar e substituir o máximo de setups por dia sem recolocar zero durante a digitação', async () => {
    await act(async () => { render(<Setups />); });
    fireEvent.click(screen.getByRole('button', { name: 'Etapa 3: Máquinas' }));
    const input = screen.getByLabelText('Número máximo de setups por dia etapa 1 opção 1');
    fireEvent.focus(input);
    for (const texto of ['', '2', '24']) {
      fireEvent.change(input, { target: { value: texto } });
      expect(input).toHaveValue(texto);
    }
    expect(JSON.parse(screen.getByTestId('setup-salvo').textContent!).max_setups_dia).toBe(24);
    fireEvent.change(input, { target: { value: '24,5' } });
    expect(input).toHaveValue('24');
    fireEvent.change(input, { target: { value: '' } });
    expect(input).toHaveValue('');
    expect(JSON.parse(screen.getByTestId('setup-salvo').textContent!).max_setups_dia).toBeUndefined();
    fireEvent.blur(input);
    expect(input).toHaveValue('0');
  });
});


it('marca embalagem nas duas apresentações, oculta na esteira e permite bloquear uma matéria-prima individual', async () => {
  function Materiais() {
    const [ficha, setFicha] = useState<FichaProducao>({ ...fichaVazia(), materiais: [
      { id: 'g', nome: 'Papel', opcoes: [{ id: 'papel', produto_id: 'p', quantidade: 1, unidade: 'kg' }] },
      { id: 'emb', nome: 'Saco', opcoes: [{ id: 'saco', produto_id: 's', quantidade: 1, unidade: 'un' }] },
    ], etapas: [{ id: 'e', nome: 'Produzir', opcoes: [{ id: 'm', maquina_id: 'maq', capacidade_minuto: 10 }] }] });
    return <><FichaProducaoEditor ficha={ficha} onChange={setFicha} materias={[{ id: 'p', nome: 'Papel', ativo: true, materia_prima: true, unidade: 'kg' }, { id: 's', nome: 'Saco', ativo: true, materia_prima: true, unidade: 'un' }]} maquinas={[{ id: 'maq', nome: 'Rebobinadeira', codigo: 'M', ativo: true }]} /><output data-testid="ficha-salva">{JSON.stringify(ficha)}</output></>;
  }
  await act(async () => { render(<Materiais />); });
  fireEvent.click(screen.getByRole('button', { name: 'Etapa 2: Materiais' }));
  fireEvent.click(screen.getByLabelText('É embalagem material 2 opção 1'));
  expect(JSON.parse(screen.getByTestId('ficha-salva').textContent!).materiais[1].opcoes[0].embalagem).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Ver em tabela rápida' }));
  expect(screen.getByLabelText('É embalagem material 2 opção 1')).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Etapa 3: Máquinas' }));
  expect(screen.queryByRole('checkbox', { name: 'Roda Saco na máquina Rebobinadeira' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Roda Papel na máquina Rebobinadeira'));
  expect(screen.getByText('Não roda nesta máquina')).toBeInTheDocument();
  expect(JSON.parse(screen.getByTestId('ficha-salva').textContent!).etapas[0].opcoes[0].regras_materiais).toEqual([{ material_opcao_id: 'papel', permitida: false, simultaneos: 1 }]);
});
