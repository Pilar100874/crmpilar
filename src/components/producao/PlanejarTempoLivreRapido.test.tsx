import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CONFIG_PADRAO, type DadosProducao } from '@/lib/producao/dadosProducao';
import { PlanejarTempoLivreRapido } from './PlanejarTempoLivreRapido';

const { insertMock } = vi.hoisted(() => ({
  insertMock: vi.fn(() => Promise.resolve({ error: null })),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({ insert: insertMock })),
    auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: null } })) },
  },
}));

const dados = (): DadosProducao => ({
  config: { ...CONFIG_PADRAO },
  maquinas: [],
  habilitados: [],
  operadores: [{ id: 'f1', nome: 'Angelo' }, { id: 'f2', nome: 'Alexandre' }],
  unidades: [{ id: 'u1', nome: 'Matriz' }],
  produzidos: [],
  materias: [],
  ordens: [],
  pedidos: [],
  compras: [],
  paradas: [],
  faltas: [],
  horasExtras: [],
  requisicoes: [],
  saldosUnidade: [],
  servicosAvulsos: [
    { id: 's1', nome: 'Limpeza do setor de rebobinagem', setor_id: 'set1', duracao_padrao_minutos: 60, descricao: null, ativo: true },
  ],
});

describe('PlanejarTempoLivreRapido', () => {
  it('permite selecionar vários funcionários e aplicar um serviço cadastrado de uma só vez usando todo o tempo livre', async () => {
    insertMock.mockClear();
    const recarregar = vi.fn();
    render(
      <MemoryRouter>
        <PlanejarTempoLivreRapido
          dados={dados()}
          dia="2026-12-29"
          hoje="2026-12-29"
          estabelecimentoId="est1"
          usuarioId="u1"
          pessoasComTempoLivre={[
            { id: 'f1', itensProducao: [], minutosProducao: 284, atividades: [], minutosAvulsos: 0, capacidade: 540, minutosLivres: 256, livreAPartirDe: '12:44' },
            { id: 'f2', itensProducao: [], minutosProducao: 337, atividades: [], minutosAvulsos: 0, capacidade: 540, minutosLivres: 203, livreAPartirDe: '13:37' },
          ]}
          totalMinutosLivres={459}
          recarregar={recarregar}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Selecionar todos' }));
    const aplicar = screen.getByTestId('aplicar-tempo-livre');
    expect(aplicar).toHaveTextContent('Aplicar para 2');
    fireEvent.click(aplicar);

    await waitFor(() => expect(insertMock).toHaveBeenCalledTimes(1));
    expect(insertMock).toHaveBeenCalledWith([
      expect.objectContaining({ funcionario_id: 'f1', servico_id: 's1', titulo: 'Limpeza do setor de rebobinagem', minutos: 256, data: '2026-12-29' }),
      expect.objectContaining({ funcionario_id: 'f2', servico_id: 's1', titulo: 'Limpeza do setor de rebobinagem', minutos: 203, data: '2026-12-29' }),
    ]);
    expect(recarregar).toHaveBeenCalled();
  });
});