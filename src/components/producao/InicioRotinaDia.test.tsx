import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFIG_PADRAO, type DadosProducao } from '@/lib/producao/dadosProducao';
import { InicioRotinaDia } from './InicioRotinaDia';

const { from, piloto } = vi.hoisted(() => ({ from: vi.fn(), piloto: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from, auth: { getUser: async () => ({ data: { user: null } }) } } }));
vi.mock('@/hooks/useProducao', () => ({ rodarPilotoAutomatico: piloto }));
const dados = (): DadosProducao => ({
  config: { ...CONFIG_PADRAO, piloto_automatico: false }, maquinas: [{ id: 'm1', nome: 'Corte', setor_id: 's1', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }],
  habilitados: [{ maquina_id: 'm1', usuario_id: 'ana' }], operadores: [{ id: 'ana', nome: 'Ana' }], unidades: [], materias: [], produzidos: [], ordens: [], pedidos: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
});
const abrir = (d = dados()) => { const recarregar = vi.fn(); render(<MemoryRouter initialEntries={['/producao/encarregado?aba=rotina']}><InicioRotinaDia dados={d} hoje="2026-01-05" estabelecimentoId="est" recarregar={recarregar} irAba={vi.fn()}><div>Calendário da rotina</div></InicioRotinaDia></MemoryRouter>); return recarregar; };
beforeEach(() => { from.mockReset(); piloto.mockReset(); piloto.mockResolvedValue({ ajustadas: 1 }); from.mockReturnValue({ upsert: async () => ({ error: null }), insert: async () => ({ error: null }), select: () => ({ in: () => ({ is: async () => ({ data: [], error: null }) }) }) }); });
const ateImpacto = () => { fireEvent.click(screen.getByRole('button', { name: 'Continuar' })); fireEvent.click(screen.getByRole('button', { name: 'Continuar' })); fireEvent.click(screen.getByRole('button', { name: 'Ver mudanças previstas' })); };
describe('assistente de início do dia', () => {
  it('mostra o calendário primeiro e só grava e reprocessa quando o usuário abrir e confirmar o passo a passo', async () => {
    const recarregar = abrir();
    expect(screen.getByText('Calendário da rotina')).toBeInTheDocument();
    expect(from).not.toHaveBeenCalled(); expect(piloto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('abrir-inicio-rotina'));
    fireEvent.click(screen.getByRole('button', { name: 'AnaPresente' }));
    ateImpacto();
    expect(screen.getByTestId('inicio-impacto')).toHaveTextContent('1 nova(s) falta(s)');
    expect(from).not.toHaveBeenCalled(); expect(piloto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e reprocessar' }));
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument());
    expect(screen.getByText('Calendário da rotina')).toBeInTheDocument();
    expect(from).toHaveBeenCalledWith('producao_faltas'); expect(piloto).toHaveBeenCalledOnce(); expect(recarregar).toHaveBeenCalledOnce();
  });
  it('identifica uma parada já informada e não permite duplicá-la', () => {
    const d = dados(); d.paradas = [{ id: 'parada', maquina_id: 'm1', motivo: 'manutencao', descricao: null, inicio: '2026-01-05T08:00:00', previsao_retorno: null }]; abrir(d);
    fireEvent.click(screen.getByTestId('abrir-inicio-rotina'));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' })); fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('button', { name: 'CorteParada já informada' })).toBeDisabled(); expect(from).not.toHaveBeenCalled();
  });
  it('mantém o assistente aberto se não conseguir registrar, sem acionar o piloto', async () => {
    from.mockReturnValue({ upsert: async () => ({ error: new Error('Falha de teste') }) }); abrir();
    fireEvent.click(screen.getByTestId('abrir-inicio-rotina'));
    fireEvent.click(screen.getByRole('button', { name: 'AnaPresente' })); ateImpacto();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e reprocessar' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Registrar e reprocessar' })).toBeEnabled());
    expect(screen.queryByText('Calendário da rotina')).not.toBeInTheDocument(); expect(piloto).not.toHaveBeenCalled();
  });
});