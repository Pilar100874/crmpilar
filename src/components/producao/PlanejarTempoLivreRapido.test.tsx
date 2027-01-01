import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CONFIG_PADRAO, type DadosProducao } from '@/lib/producao/dadosProducao';
import { PlanejarTempoLivreRapido } from './PlanejarTempoLivreRapido';

const { insertMock, updateMock, upsertMock } = vi.hoisted(() => ({
  insertMock: vi.fn(() => Promise.resolve({ error: null })),
  upsertMock: vi.fn(() => Promise.resolve({ error: null })),
  updateMock: vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) })),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({ insert: insertMock, update: updateMock, upsert: upsertMock })),
    auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: null } })) },
  },
}));

const dados = (): DadosProducao => ({
  config: { ...CONFIG_PADRAO, hora_inicio: '07:00', hora_fim: '17:00', intervalo_minutos: 60, dias_semana: [1, 2, 3, 4, 5] },
  maquinas: [], habilitados: [], operadores: [{ id: 'f1', nome: 'Angelo' }, { id: 'f2', nome: 'Alexandre' }], unidades: [{ id: 'u1', nome: 'Matriz' }],
  produzidos: [], materias: [], ordens: [], pedidos: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
  servicosAvulsos: [{ id: 's1', nome: 'Limpeza do setor de rebobinagem', setor_id: 'set1', duracao_padrao_minutos: 60, descricao: null, ativo: true }],
  setores: [{ id: 'set1', nome: 'Rebobinagem', unidade_id: 'u1', encarregado_id: null }, { id: 'set2', nome: 'Interfolha', unidade_id: 'u1', encarregado_id: null }],
});
const pessoa = (id: string, livres: number) => ({ id, itensProducao: [], minutosProducao: 540 - livres, atividades: [], minutosAvulsos: 0, capacidade: 540, minutosLivres: livres, livreAPartirDe: null });

describe('PlanejarTempoLivreRapido', () => {
  it('mostra todos os funcionários e permite escolher um serviço e tocar no horário para adicionar', async () => {
    insertMock.mockClear();
    const recarregar = vi.fn();
    render(<MemoryRouter><PlanejarTempoLivreRapido dados={dados()} dia="2026-12-29" hoje="2026-12-29" estabelecimentoId="est1" usuarioId="u1" pessoas={[pessoa('f1', 256), pessoa('f2', 0)]} recarregar={recarregar} /></MemoryRouter>);

    expect(screen.getByTestId('agenda-visual-pessoa-f1')).toBeInTheDocument();
    expect(screen.getByTestId('agenda-visual-pessoa-f2')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('servico-arrastavel-s1'));
    fireEvent.click(screen.getByTestId('slot-f1-420'));

    await waitFor(() => expect(insertMock).toHaveBeenCalledTimes(1));
    expect(insertMock).toHaveBeenCalledWith(expect.objectContaining({ funcionario_id: 'f1', servico_id: 's1', titulo: 'Limpeza do setor de rebobinagem', minutos: 60, hora_inicio: '07:00', data: '2026-12-29', setor_id: 'set1' }));
    expect(recarregar).toHaveBeenCalled();
  });

  it('abre o ajuste de uma atividade já posicionada para alterar horário e duração', async () => {
    updateMock.mockClear();
    const d = dados();
    d.atividadesRotina = [{ id: 'a1', data: '2026-12-29', funcionario_id: 'f1', servico_id: 's1', titulo: 'Limpeza', setor_id: 'set1', minutos: 60, hora_inicio: '09:00', observacao: null }];
    const p = { ...pessoa('f1', 480), atividades: d.atividadesRotina, minutosAvulsos: 60 };
    render(<MemoryRouter><PlanejarTempoLivreRapido dados={d} dia="2026-12-29" hoje="2026-12-29" estabelecimentoId="est1" usuarioId="u1" pessoas={[p]} recarregar={vi.fn()} /></MemoryRouter>);

    fireEvent.click(screen.getByTestId('atividade-visual-a1'));
    expect(within(screen.getByTestId('agenda-visual-pessoa-f1')).getByTestId('editor-atividade')).toBeInTheDocument();
    expect(screen.getByLabelText('Início da atividade')).toHaveValue('09:00');
    expect(screen.getByLabelText('Duração da atividade')).toHaveValue(60);
    expect(screen.getByTestId('redimensionar-inicio-a1')).toBeInTheDocument();
    expect(screen.getByTestId('redimensionar-fim-a1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar ajustes' }));
    await waitFor(() => expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ setor_id: 'set1', funcionario_id: 'f1', hora_inicio: '09:00', minutos: 60 })));
  });
  it('usa o setor escolhido na agenda mesmo quando o serviço tem outro setor no cadastro', async () => {
    insertMock.mockClear();
    const d = dados();
    const atividades = [{ id: 'a2', data: '2026-12-29', funcionario_id: 'f1', servico_id: null, titulo: 'Organizar', setor_id: 'set2', minutos: 60, hora_inicio: '09:00', observacao: null }];
    const p = { ...pessoa('f1', 480), atividades, minutosAvulsos: 60 };
    render(<MemoryRouter><PlanejarTempoLivreRapido dados={d} dia="2026-12-29" hoje="2026-12-29" estabelecimentoId="est1" usuarioId="u1" pessoas={[p]} recarregar={vi.fn()} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Interfolha(1)' }));
    fireEvent.click(screen.getByTestId('servico-arrastavel-s1'));
    fireEvent.click(screen.getByTestId('slot-f1-900'));
    await waitFor(() => expect(insertMock).toHaveBeenCalledWith(expect.objectContaining({ setor_id: 'set2', funcionario_id: 'f1', hora_inicio: '15:00' })));
  });
});

 describe('cessão na agenda visual', () => {
  it('salva parte do dia com destino não produtivo sem vinculá-lo a um setor de máquinas', async () => {
    insertMock.mockClear();
    render(<MemoryRouter><PlanejarTempoLivreRapido dados={dados()} dia="2026-12-29" hoje="2026-12-29" estabelecimentoId="est1" usuarioId="u1" pessoas={[pessoa('f1', 540)]} recarregar={vi.fn()} /></MemoryRouter>);
    fireEvent.click(screen.getByTestId('servico-arrastavel-ceder'));
    fireEvent.click(screen.getByTestId('slot-f1-900'));
    fireEvent.change(screen.getByLabelText('Setor não produtivo de destino'), { target: { value: 'Expedição' } });
    fireEvent.change(screen.getByLabelText('Duração (minutos)'), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar na rotina' }));
    await waitFor(() => expect(insertMock).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Cedido para: Expedição', setor_id: null, servico_id: null, minutos: 120, hora_inicio: '15:00', funcionario_id: 'f1' })));
  });
  it('exige informar o destino antes de ceder o funcionário', async () => {
    insertMock.mockClear();
    render(<MemoryRouter><PlanejarTempoLivreRapido dados={dados()} dia="2026-12-29" hoje="2026-12-29" estabelecimentoId="est1" usuarioId="u1" pessoas={[pessoa('f1', 540)]} recarregar={vi.fn()} /></MemoryRouter>);
    fireEvent.click(screen.getByTestId('servico-arrastavel-ceder'));
    fireEvent.click(screen.getByTestId('slot-f1-900'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar na rotina' }));
    expect(insertMock).not.toHaveBeenCalled();
  });
  it('permite editar o destino de uma cessão sem exigir setor produtivo', async () => {
    updateMock.mockClear();
    const d = dados();
    d.atividadesRotina = [{ id: 'ced1', data: '2026-12-29', funcionario_id: 'f1', servico_id: null, titulo: 'Cedido para: Expedição', setor_id: null, minutos: 60, hora_inicio: '09:00', observacao: null }];
    const p = { ...pessoa('f1', 480), atividades: d.atividadesRotina, minutosAvulsos: 60 };
    render(<MemoryRouter><PlanejarTempoLivreRapido dados={d} dia="2026-12-29" hoje="2026-12-29" estabelecimentoId="est1" usuarioId="u1" pessoas={[p]} recarregar={vi.fn()} /></MemoryRouter>);
    fireEvent.click(screen.getByTestId('atividade-visual-ced1'));
    fireEvent.change(screen.getByLabelText('Setor não produtivo de destino'), { target: { value: 'Administrativo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar ajustes' }));
    await waitFor(() => expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Cedido para: Administrativo', setor_id: null })));
  });
});

 describe('consulta da OP na agenda', () => {
  it('explica a falta de substitutos sem abrir seletores vazios ou gravar uma troca', () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    upsertMock.mockClear(); updateMock.mockClear();
    const d = dados();
    d.maquinas = [{ id: 'm1', nome: 'Máquina 1', unidade_id: 'u1' }] as any;
    d.habilitados = [{ maquina_id: 'm1', usuario_id: 'f1', grau_conhecimento: 'intermediario' }];
    d.funcionarios = [
      { id: 'f2', nome: 'Alexandre', unidade_id: 'u1', setor_produtivo: true },
      { id: 'f3', nome: 'Bruno', unidade_id: 'u1', setor_produtivo: true },
    ] as any;
    const item = { ordemId: 'o1', numero: 15, produtoId: 'p1', maquinaId: 'm1', etapa: 'Produção', inicio: '09:00', fim: '11:00', parte: 1, equipe: ['f1'], apoios: [{ id: 'f2', servico: 'Embalar' }] } as any;
    const cedido = { ...pessoa('f3', 0), atividades: [{ id: 'c1', data: '2026-12-29', funcionario_id: 'f3', titulo: 'Cedido para: Logística', hora_inicio: '07:00', minutos: 540, servico_id: null, setor_id: null, observacao: null }] };
    render(<MemoryRouter><PlanejarTempoLivreRapido dados={d} dia="2026-12-29" hoje="2026-12-29" estabelecimentoId="est1" usuarioId="u1" pessoas={[{ ...pessoa('f1', 420), itensProducao: [{ item, responsavel: true }] }, cedido]} recarregar={vi.fn()} /></MemoryRouter>);
    fireEvent.click(screen.getByTestId('op-visual-producao:o1:Produção:1:0:unica'));
    fireEvent.click(screen.getByRole('button', { name: 'Trocar operador: Angelo' }));
    expect(screen.getByText(/Não há outro operador habilitado cadastrado/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Novo operador' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar troca do operador' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar auxiliar: Alexandre' }));
    expect(screen.getByText(/Confira a opção Pertence ao setor produtivo/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Novo auxiliar' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar troca do auxiliar' })).toBeDisabled();
    expect(upsertMock).not.toHaveBeenCalled(); expect(updateMock).not.toHaveBeenCalled();
  });
  it('confirma a troca do operador e preserva seu colega em uma única gravação', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    upsertMock.mockClear();
    const d = dados();
    d.maquinas = [{ id: 'm1', nome: 'Máquina 1', unidade_id: 'u1' }] as any;
    d.operadores.push({ id: 'f3', nome: 'Bruno' });
    d.habilitados = [{ maquina_id: 'm1', usuario_id: 'f3', grau_conhecimento: 'instrutor' }];
    d.escala = [{ id: 'esc1', data: '2026-12-29', maquina_id: 'm1', funcionario_id: 'f1', papel: 'operador' }, { id: 'esc2', data: '2026-12-29', maquina_id: 'm1', funcionario_id: 'f2', papel: 'operador' }];
    const item = { ordemId: 'o1', numero: 15, produtoId: 'p1', maquinaId: 'm1', etapa: 'Produção', inicio: '09:00', fim: '11:00', parte: 1, equipe: ['f1', 'f2'], apoios: [] } as any;
    const recarregar = vi.fn();
    render(<MemoryRouter><PlanejarTempoLivreRapido dados={d} dia="2026-12-29" hoje="2026-12-29" estabelecimentoId="est1" usuarioId="u1" pessoas={[{ ...pessoa('f1', 420), itensProducao: [{ item, responsavel: true }] }, pessoa('f3', 540)]} recarregar={recarregar} /></MemoryRouter>);
    fireEvent.click(screen.getByTestId('op-visual-producao:o1:Produção:1:0:unica'));
    fireEvent.click(screen.getByRole('button', { name: 'Trocar operador: Angelo' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Novo operador' }));
    fireEvent.click(screen.getByRole('option', { name: 'Bruno · habilitado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar troca do operador' }));
    await waitFor(() => expect(upsertMock).toHaveBeenCalledWith([
      { id: 'esc1', estabelecimento_id: 'est1', data: '2026-12-29', maquina_id: 'm1', funcionario_id: 'f3', papel: 'operador' },
      { id: 'esc2', estabelecimento_id: 'est1', data: '2026-12-29', maquina_id: 'm1', funcionario_id: 'f2', papel: 'operador' },
    ], { onConflict: 'id' }));
    expect(recarregar).toHaveBeenCalled();
    expect(screen.queryByTestId('detalhes-op-agenda')).not.toBeInTheDocument();
  });
  it('permite escolher e confirmar outro auxiliar pela OP sem trocar o operador', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    upsertMock.mockClear();
    const d = dados();
    d.maquinas = [{ id: 'm1', nome: 'Máquina 1', unidade_id: 'u1' }] as any;
    d.funcionarios = [{ id: 'f2', nome: 'Alexandre', unidade_id: 'u1', setor_produtivo: true }, { id: 'f3', nome: 'Bruno', unidade_id: 'u1', setor_produtivo: true }] as any;
    const item = { ordemId: 'o1', numero: 15, produtoId: 'p1', maquinaId: 'm1', etapa: 'Produção', inicio: '09:00', fim: '11:00', parte: 1, equipe: ['f1'], apoios: [{ id: 'f2', servico: 'Embalar' }] } as any;
    const recarregar = vi.fn();
    render(<MemoryRouter><PlanejarTempoLivreRapido dados={d} dia="2026-12-29" hoje="2026-12-29" estabelecimentoId="est1" usuarioId="u1" pessoas={[{ ...pessoa('f1', 420), itensProducao: [{ item, responsavel: true }] }, pessoa('f3', 540)]} recarregar={recarregar} /></MemoryRouter>);
    fireEvent.click(screen.getByTestId('op-visual-producao:o1:Produção:1:0:unica'));
    fireEvent.click(screen.getByRole('button', { name: 'Trocar auxiliar: Alexandre' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Novo auxiliar' }));
    fireEvent.click(screen.getByRole('option', { name: 'Bruno · auxiliar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar troca do auxiliar' }));
    await waitFor(() => expect(upsertMock).toHaveBeenCalledWith({ estabelecimento_id: 'est1', data: '2026-12-29', maquina_id: 'm1', funcionario_id: 'f3', papel: 'extra' }, { onConflict: 'funcionario_id,data' }));
    expect(recarregar).toHaveBeenCalled();
    expect(screen.queryByTestId('detalhes-op-agenda')).not.toBeInTheDocument();
  });
  it('abre o item correto antes e depois do intervalo sem gravar alterações', () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    insertMock.mockClear(); updateMock.mockClear();
    const d = dados();
    d.produzidos = [{ id: 'prod1', nome: 'Papel interfolhado', unidade: 'cx' }] as any;
    d.ordens = [{ id: 'o1', numero: 15, produto_id: 'prod1', quantidade: 100, quantidade_produzida: 20, motivo: 'uso_interno', data_prevista: '2026-12-30', observacoes: 'Separar para teste' }] as any;
    const item = { ordemId: 'o1', numero: 15, produtoId: 'prod1', maquinaId: 'm1', etapa: 'Produção', inicio: '10:00', fim: '14:00', parte: 1, equipe: ['f1'], quantidade: 40, materiais: [] } as any;
    const p = { ...pessoa('f1', 360), itensProducao: [{ item, responsavel: true }] };
    render(<MemoryRouter><PlanejarTempoLivreRapido dados={d} dia="2026-12-29" hoje="2026-12-29" estabelecimentoId="est1" usuarioId="u1" pessoas={[p]} recarregar={vi.fn()} /></MemoryRouter>);
    fireEvent.click(screen.getByTestId('op-visual-producao:o1:Produção:1:0:antes'));
    expect(screen.getByTestId('detalhes-op-agenda')).toHaveTextContent('Papel interfolhado');
    expect(screen.getByTestId('detalhes-op-agenda')).toHaveTextContent('100 / 20');
    const linha = screen.getByTestId('agenda-visual-pessoa-f1');
    const timeline = screen.getByTestId('agenda-timeline-f1');
    const detalhes = screen.getByTestId('detalhes-op-agenda');
    expect(linha).toContainElement(detalhes);
    expect(timeline.compareDocumentPosition(detalhes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('op-visual-producao:o1:Produção:1:0:antes')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Fechar detalhes da OP' }));
    expect(screen.queryByTestId('detalhes-op-agenda')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('op-visual-producao:o1:Produção:1:0:depois'));
    expect(screen.getByTestId('detalhes-op-agenda')).toHaveTextContent('Papel interfolhado');
    expect(insertMock).not.toHaveBeenCalled(); expect(updateMock).not.toHaveBeenCalled();
  });
});
