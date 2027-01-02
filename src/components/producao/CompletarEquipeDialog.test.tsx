import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFIG_PADRAO, type DadosProducao } from '@/lib/producao/dadosProducao';
import type { EquipeIncompleta } from '@/lib/producao/liberacaoRotina';
import { CompletarEquipeDialog } from './CompletarEquipeDialog';

const { upsert } = vi.hoisted(() => ({ upsert: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ upsert }), auth: { getUser: async () => ({ data: { user: null } }) } } }));

const HOJE = '2026-01-05';
const dadosBase = (): DadosProducao => ({
  config: { ...CONFIG_PADRAO, dias_semana: [1, 2, 3, 4, 5] },
  maquinas: [{ id: 'm1', nome: 'Corte', setor_id: 's1', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }],
  habilitados: [
    { maquina_id: 'm1', usuario_id: 'ana', grau_conhecimento: 'basico' },
    { maquina_id: 'm1', usuario_id: 'bruno', grau_conhecimento: 'avancado' },
  ],
  operadores: [{ id: 'ana', nome: 'Ana' }, { id: 'bruno', nome: 'Bruno' }],
  funcionarios: [
    { id: 'ana', nome: 'Ana', unidade_id: 'u1', operador_maquina: true, setor_produtivo: true },
    { id: 'bruno', nome: 'Bruno', unidade_id: 'u1', operador_maquina: true, setor_produtivo: true },
    { id: 'carla', nome: 'Carla', unidade_id: 'u1', operador_maquina: false, setor_produtivo: true },
  ],
  unidades: [], materias: [], produzidos: [], ordens: [], pedidos: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
});

const itemOperador: EquipeIncompleta = {
  ordemId: 'o1', numero: 10, produtoId: 'p1', maquinaId: 'm1', etapa: 'Corte',
  inicio: '08:00', fim: '12:00', faltam: 1, faltamAjudantes: 0,
};

const itemAjudante: EquipeIncompleta = { ...itemOperador, faltam: 1, faltamAjudantes: 1 };

beforeEach(() => {
  upsert.mockReset();
  upsert.mockResolvedValue({ error: null });
});

describe('CompletarEquipeDialog', () => {
  it('pré-seleciona o operador mais indicado ao abrir e permite salvar sem precisar escolher', async () => {
    const recarregar = vi.fn(), aoFechar = vi.fn();
    render(<CompletarEquipeDialog item={itemOperador} aoFechar={aoFechar} dados={dadosBase()} dia={HOJE} hoje={HOJE} estabelecimentoId="est-1" livres={new Map([['ana', 480], ['bruno', 480]])} recarregar={recarregar} />);
    expect(await screen.findByTestId('completar-equipe-pessoa')).toHaveTextContent('Bruno');
    expect(screen.getByTestId('completar-equipe-previa')).toBeInTheDocument();
    const salvar = screen.getByTestId('completar-equipe-salvar');
    expect(salvar).toBeEnabled();
    fireEvent.click(salvar);
    await waitFor(() => expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ funcionario_id: 'bruno', papel: 'operador', maquina_id: 'm1', data: HOJE }), { onConflict: 'funcionario_id,data' }));
  });

  it('pré-seleciona quem não é operador quando falta ajudante', async () => {
    render(<CompletarEquipeDialog item={itemAjudante} aoFechar={vi.fn()} dados={dadosBase()} dia={HOJE} hoje={HOJE} estabelecimentoId="est-1" livres={new Map([['ana', 480], ['bruno', 480], ['carla', 480]])} recarregar={vi.fn()} />);
    expect(await screen.findByTestId('completar-equipe-pessoa')).toHaveTextContent('Carla');
  });

  it('mantém o botão desabilitado quando não há nenhum candidato disponível', async () => {
    const semGente: DadosProducao = { ...dadosBase(), faltas: [{ id: 'f1', funcionario_id: 'ana', data: HOJE, motivo: 'Falta' }, { id: 'f2', funcionario_id: 'bruno', data: HOJE, motivo: 'Falta' }, { id: 'f3', funcionario_id: 'carla', data: HOJE, motivo: 'Falta' }] };
    render(<CompletarEquipeDialog item={itemAjudante} aoFechar={vi.fn()} dados={semGente} dia={HOJE} hoje={HOJE} estabelecimentoId="est-1" livres={new Map()} recarregar={vi.fn()} />);
    expect(await screen.findByTestId('completar-equipe-salvar')).toBeDisabled();
  });
});