import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SimulacaoLoteWizard } from './SimulacaoLoteWizard';
import type { FichaProducao } from '@/lib/producao/fichaProducao';

afterEach(cleanup);
const ficha: FichaProducao = {
  quantidade_base: 100, unidade_produto: 'un',
  materiais: [{ id: 'g', nome: 'Papel', opcoes: [{ id: 'o', produto_id: 'a', quantidade: 50, unidade: 'kg', rendimento: 250 }] }],
  etapas: [{ id: 'e', nome: 'Rebobinar', material_regra_id: 'g', opcoes: [{ id: 'm', maquina_id: 'maq', capacidade_minuto: 10, setup_minutos: 30, setup_troca_material_minutos: 15, operadores_necessarios: 2 }] }],
  funcionarios_extras: [{ id: 'x', quantidade: 1, servico: 'Paletizar' }],
  checklist: [{ id: 'c', texto: 'Pesar a bobina' }],
};
// The stock figure is deliberately zero: the simulation must not look at it.
const materias = [{ id: 'a', nome: 'Bobina', unidade: 'kg', preco_tabela: 2, estoque: 0 }];
const maquinas = [{ id: 'maq', nome: 'Rebobinadeira 1', codigo: 'R1', ativo: true }];
function Tela() {
  const [q, setQ] = useState(1000); const [e, setE] = useState<Record<string, string>>({});
  return <SimulacaoLoteWizard ficha={ficha} quantidade={q} onQuantidade={setQ} escolhas={e} onEscolhas={setE} materias={materias} maquinas={maquinas} operadores={{ maq: 2 }} erro={null} />;
}
const ir = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome }));

describe('simulação do lote por etapas', () => {
  it('mostra somente os usuários da máquina escolhida e acompanha a troca de alternativa', () => {
    function EquipeHabilitada() {
      const [escolhas, setEscolhas] = useState<Record<string, string>>({});
      const f = { ...ficha, etapas: [{ ...ficha.etapas[0], opcoes: [...ficha.etapas[0].opcoes, { id: 'alt', maquina_id: 'maq2', capacidade_minuto: 10 }] }] };
      return <><button onClick={() => setEscolhas({ e: 'alt' })}>Escolher alternativa no cenário</button><SimulacaoLoteWizard ficha={f} quantidade={100} onQuantidade={() => {}} escolhas={escolhas} onEscolhas={setEscolhas} materias={materias} maquinas={[...maquinas, { id: 'maq2', nome: 'Rebobinadeira 2', codigo: 'R2', ativo: true }]} operadores={{ maq: 1, maq2: 1 }} usuariosPorMaquina={{ maq: [{ id: 'ana', nome: 'Ana', grau: 'avancado' }], maq2: [{ id: 'bruno', nome: 'Bruno', grau: 'basico' }] }} erro={null} /></>;
    }
    render(<EquipeHabilitada />);
    ir('Simulação 4: Equipe');
    expect(screen.getByText('Ana')).toBeVisible();
    expect(screen.getByText('Avançado')).toBeVisible();
    expect(screen.queryByText('Bruno')).not.toBeInTheDocument();
    ir('Simulação 3: Máquinas');
    fireEvent.click(screen.getByRole('button', { name: 'Escolher alternativa no cenário' }));
    ir('Simulação 4: Equipe');
    expect(screen.getByText('Bruno')).toBeVisible();
    expect(screen.getByText('Básico')).toBeVisible();
    expect(screen.queryByText('Ana')).not.toBeInTheDocument();
  });
  it('percorre lote, matérias-primas, máquinas, equipe, check list e resultado sem citar saldo ou falta de estoque', () => {
    render(<Tela />);
    const tela = screen.getByRole('region', { name: 'Simulação do lote' });
    expect(screen.getByLabelText('Quantidade a produzir (un)')).toHaveValue(1000);
    ir('Continuar: Matérias-primas');
    expect(within(tela).getByText('200 kg')).toBeInTheDocument();
    expect(tela.textContent).not.toMatch(/faltam|Estoque:|estoque suficiente/i);
    ir('Continuar: Máquinas');
    expect(screen.getByLabelText('Reposições de matéria-prima no lote')).toHaveValue(3);
    ir('Continuar: Equipe');
    expect(within(tela).getByText('Apoio: Paletizar')).toBeInTheDocument();
    ir('Continuar: Check list');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Conferir item 1 do check list' }));
    expect(within(tela).getByText('1 de 1 verificações ensaiadas.')).toBeInTheDocument();
    ir('Continuar: Resultado');
    // 30 de setup + 3 × 15 de reposição + 100 de produção.
    expect(within(tela).getAllByText('2h 55min').length).toBeGreaterThan(0);
    expect(within(tela).getByText('Com estes parâmetros, 1.000 un podem ser produzidos.')).toBeInTheDocument();
    expect(tela.textContent).not.toMatch(/faltam|Estoque:|estoque suficiente/i);
  });
  it('simula sem troca de produto, com equipe reduzida, e guarda o cenário para comparar', () => {
    render(<Tela />);
    const tela = screen.getByRole('region', { name: 'Simulação do lote' });
    ir('Simulação 6: Resultado'); ir('Guardar cenário para comparar');
    ir('Simulação 3: Máquinas');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Troca de produto na etapa Rebobinar' }));
    ir('Simulação 4: Equipe');
    fireEvent.change(screen.getByLabelText('Pessoas disponíveis no turno (opcional)'), { target: { value: '2' } });
    ir('Simulação 6: Resultado');
    expect(within(tela).getAllByText('2h 25min').length).toBeGreaterThan(0);
    expect(within(tela).getByText(/Faltam 1 pessoa\(s\): o lote precisa de 3 e só 2 estão disponíveis/)).toBeInTheDocument();
    expect(within(tela).getByText('Cenário 1')).toBeInTheDocument();
    expect(within(tela).getByText('2h 55min')).toBeInTheDocument();
  });
});
