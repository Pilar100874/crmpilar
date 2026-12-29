import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PrevisoesProducao } from './PrevisoesProducao';
import type { DadosProducao } from '@/lib/producao/dadosProducao';

vi.mock('@/lib/producao/dadosProducao', () => ({ montarEntrada: () => ({}) }));
vi.mock('@/lib/producao/planejamento', () => ({ planejar: () => ({
  ordens: [1, 2, 3, 4].map(i => ({ id: `o${i}`, dataNecessaria: '2026-12-28', bloqueio: i === 2 ? 'sem_maquina' : null })),
  alertas: [{ tipo: 'funcionario', ordemId: 'o1', maquinaId: 'm', datas: ['2026-12-28'] }, { tipo: 'maquina_parada', ordemId: 'o2', maquinaId: 'm' }, { tipo: 'atraso', ordemId: 'o3', dias: 2 }, { tipo: 'sem_ficha', ordemId: 'o4' }],
}) }));
vi.mock('./comum', () => ({ nomesDe: () => ({ produto: () => 'Produto', maquina: () => 'Máquina', motivo: () => 'Pedido' }), Titulo: ({ children }: any) => <h2>{children}</h2>, Vazio: ({ children }: any) => <p>{children}</p> }));

describe('soluções nos avisos da Mesa', () => {
  it('mostra soluções por motivo e oferece atalhos sem executar mudanças', () => {
    const dados = { ordens: [1, 2, 3, 4].map(i => ({ id: `o${i}`, numero: i, produto_id: 'p' })), compras: [], pedidos: [] } as unknown as DadosProducao;
    render(<MemoryRouter><PrevisoesProducao dados={dados} hoje="2026-12-28" /></MemoryRouter>);
    const equipe = within(screen.getByTestId('previsao-funcionario'));
    expect(equipe.getByText(/temporário habilitado/)).toBeInTheDocument();
    expect(equipe.getByRole('link', { name: 'Ajustar equipe' })).toHaveAttribute('href', '/producao/encarregado?aba=rotina');
    const atraso = within(screen.getByTestId('previsao-atraso'));
    expect(atraso.getByRole('link', { name: 'Simular horas extras' })).toHaveAttribute('href', '/producao/encarregado?aba=horas');
    expect(atraso.getByText(/agrupar produtos/)).toBeInTheDocument();
    expect(within(screen.getByTestId('previsao-maquina_parada')).getByText(/retorno da manutenção/)).toBeInTheDocument();
    expect(within(screen.getByTestId('previsao-sem_ficha')).getByText('Completar a ficha de produção')).toBeInTheDocument();
    expect(screen.getByText(/Soluções sugeridas, ainda não simuladas/)).toBeInTheDocument();
  });
});