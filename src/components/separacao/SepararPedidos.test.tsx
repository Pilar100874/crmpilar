import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chaveVaga } from '@/lib/estoque/picking';
import { SepararPedidos } from './SepararPedidos';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), insert: vi.fn(), recarregar: vi.fn(), travar: vi.fn(), liberar: vi.fn(), escolhas: {} as Record<string, string>, externos: [] as any[], faltas: [] as any[], producao: [] as any[], estoqueP1: 10 }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getUser: async () => ({ data: { user: null } }) }, rpc: mocks.rpc, from: () => ({ insert: mocks.insert }) } }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));
vi.mock('@/hooks/useSeparacaoOffline', () => ({ useSeparacaoOffline: () => ({ online: true, preparacao: null, carregado: true }) }));
vi.mock('@/components/estoque/CancelarSeparacao', () => ({ BotaoCancelarPreparacao: () => null }));
vi.mock('./FaturarParcialDialog', () => ({ FaturarParcialDialog: () => null }));
vi.mock('./Mapa3DSeparacao', () => ({ MapaSeparacaoConteudo: () => null, Mapa3DSeparacao: (p: any) => p.aberto ? <button onClick={() => p.onSelecionar?.('vaga2')}>Escolher vaga no desenho</button> : null }));
vi.mock('@/hooks/useTravasSeparacao', () => ({ useTravasSeparacao: () => ({ travados: new Set(), deOutros: new Map(), travar: mocks.travar, liberar: mocks.liberar }) }));
vi.mock('@/hooks/usePickingPedidos', () => ({ chaveEndereco: (a: string, b: string) => a + b, usePickingPedidos: ({ escolhidas }: any) => {
  mocks.escolhas = escolhidas;
  const vagas = ['vaga1', 'vaga2'].map((id, i) => ({ id, setorId: 'dep', setor: 'SL', codigo: `SEP ${i + 1}`, livre: true, x: i + 1, z: 2 }));
  const itens = ['p1', 'p2'].map((produtoId, i) => ({ produtoId, nome: `Produto ${i + 1}`, codigo: null, unidade: 'UN', quantidade: 2, produzido: i === 0 }));
  const paradas = [{ localizacaoId: 'origem', setorId: 'dep', setor: 'SL', codigo: 'R01', x: 0, z: 0, linhas: itens.map(i => ({ pedidoId: 'pedido01', produtoId: i.produtoId, quantidade: 2 })) }];
  return { externos: mocks.externos, opcoes: [{ id: 'pedido01', cliente: 'Cliente teste', created_at: '2026-12-21', etapa: 'pedido' }], abertos: [{ id: 'pedido01', cliente: 'Cliente teste', created_at: '2026-12-21', etapa: 'pedido' }], ativos: ['pedido01'], separacoes: [], reservas: {}, concluidos: new Set(), carregando: false, erro: null, recarregar: mocks.recarregar, dados: { vagas, pedidos: [{ id: 'pedido01', itens }], coletas: [], estoque: itens.map(i => ({ localizacaoId: 'origem', produtoId: i.produtoId, quantidade: i.produtoId === 'p1' ? mocks.estoqueP1 : 10, setorId: 'dep', x: 0, z: 0 })), obstaculos: {}, producao: mocks.producao }, plano: { paradas, vagas: { [chaveVaga('pedido01', 'dep')]: escolhidas[chaveVaga('pedido01', 'dep')] ?? 'vaga1' }, faltas: mocks.faltas, distancia: 2, distanciaSeparada: 2 } };
} }));
function abrir() { render(<MemoryRouter><SepararPedidos estabelecimentoId="est" usuarioId="user" setores={[]} onInicio={() => {}} /></MemoryRouter>); }
async function escolherPedido() {
  fireEvent.click(screen.getByRole('button', { name: /Um pedido/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Separar o pedido #pedido01 de Cliente teste' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar (1)' }));
  await screen.findByRole('heading', { name: 'Onde colocar o pedido separado' });
}
beforeEach(() => { vi.clearAllMocks(); mocks.externos = []; mocks.faltas = []; mocks.producao = []; mocks.estoqueP1 = 10; mocks.rpc.mockResolvedValue({ data: { vaga_id: 'vaga1' }, error: null }); mocks.insert.mockResolvedValue({ error: null }); mocks.travar.mockResolvedValue(undefined); });
describe('separação por item', () => {
  it('avisa a data provável de término da produção só no item em falta de produção interna', async () => {
    mocks.faltas = [{ pedidoId: 'pedido01', produtoId: 'p1', quantidade: 2 }, { pedidoId: 'pedido01', produtoId: 'p2', quantidade: 1 }];
    mocks.producao = [{ numero: 7, produtoId: 'p1', pedidoId: 'pedido01', quantidade: 2, dataPrevista: '2099-01-15' }];
    abrir(); await escolherPedido();
    const avisos = screen.getAllByTestId('previsao-producao');
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toHaveTextContent('término previsto para 15/01/2099 (ordem nº 7)');
  });
  it('não fecha o item com menos quando o restante pertence a outro depósito', async () => {
    mocks.externos = [{ pedidoId: 'pedido01', produtoId: 'p1', quantidade: 2 }];
    abrir(); await escolherPedido();
    fireEvent.click(screen.getByRole('button', { name: 'Começar a separar' }));
    const botao = await screen.findByRole('button', { name: 'Confirmar item Produto 1 do pedido A' });
    await waitFor(() => expect(botao).toBeEnabled());
    fireEvent.change(screen.getByRole('textbox', { name: 'Quantidade que você pegou de Produto 1 do pedido A' }), { target: { value: '1' } });
    expect(screen.getByRole('radio', { name: /É só isso: fechar este item/ })).toBeDisabled();
    fireEvent.click(botao);
    await screen.findByRole('button', { name: 'Coloquei na vaga' });
    expect(mocks.rpc).toHaveBeenCalledWith('estoque_confirmar_coleta', expect.objectContaining({ p_produto: 'p1', p_quantidade: 1, p_fechar: false }));
  });
  it('escolhe a mesma vaga pelo mapa sem gravar coleta', async () => {
    abrir(); await escolherPedido();
    fireEvent.click(screen.getByRole('button', { name: 'Escolher no mapa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Escolher vaga no desenho' }));
    expect(mocks.escolhas[chaveVaga('pedido01', 'dep')]).toBe('vaga2');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('confirma somente o item clicado e permite pausar sem confirmar o outro', async () => {
    abrir(); await escolherPedido();
    fireEvent.click(screen.getByRole('button', { name: 'Começar a separar' }));
    const botao = await screen.findByRole('button', { name: 'Confirmar item Produto 1 do pedido A' });
    await waitFor(() => expect(botao).toBeEnabled());
    expect(screen.queryByRole('button', { name: 'Confirmar o que peguei' })).not.toBeInTheDocument();
    fireEvent.click(botao);
    await screen.findByRole('button', { name: 'Coloquei na vaga' });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith('estoque_confirmar_coleta', expect.objectContaining({ p_produto: 'p1', p_quantidade: 2 }));
    fireEvent.click(screen.getByRole('button', { name: 'Coloquei na vaga' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Parar agora e continuar depois' }));
    await screen.findByText(/Para continuar em outro momento/);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
  it('colore os itens disponíveis e alterna entre cartões e lista', async () => {
    abrir(); await escolherPedido();
    fireEvent.click(screen.getByRole('button', { name: 'Começar a separar' }));
    const painel = await screen.findByTestId('lista-separacao');
    expect(painel).toHaveAttribute('data-visualizacao', 'cards');
    expect(screen.getAllByTestId('linha-coleta')[0]).toHaveAttribute('data-situacao', 'em_estoque');
    expect(screen.getAllByTestId('situacao-item')[0]).toHaveTextContent('Totalmente disponível para separar');
    fireEvent.click(screen.getByRole('button', { name: 'Ver em lista' }));
    expect(painel).toHaveAttribute('data-visualizacao', 'lista');
    fireEvent.click(screen.getByRole('button', { name: 'Ver em cartões' }));
    expect(painel).toHaveAttribute('data-visualizacao', 'cards');
  });
  it('mantém a quantidade digitada se a coleta falhar', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'Falha de rede' } });
    abrir(); await escolherPedido();
    fireEvent.click(screen.getByRole('button', { name: 'Começar a separar' }));
    const botao = await screen.findByRole('button', { name: 'Confirmar item Produto 1 do pedido A' });
    await waitFor(() => expect(botao).toBeEnabled());
    const quantidade = screen.getByRole('textbox', { name: 'Quantidade que você pegou de Produto 1 do pedido A' });
    fireEvent.change(quantidade, { target: { value: '1' } });
    fireEvent.click(botao);
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(botao).toBeEnabled());
    expect(quantidade).toHaveValue('1');
    expect(screen.queryByRole('button', { name: 'Coloquei na vaga' })).not.toBeInTheDocument();
  });
  it('separa o que há do item em produção, mas não deixa fechar o item nem finalizar o pedido', async () => {
    mocks.estoqueP1 = 1;
    abrir(); await escolherPedido();
    fireEvent.click(screen.getByRole('button', { name: 'Começar a separar' }));
    const botao = await screen.findByRole('button', { name: 'Confirmar item Produto 1 do pedido A' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Quantidade que você pegou de Produto 1 do pedido A' }), { target: { value: '1' } });
    await waitFor(() => expect(botao).toBeEnabled());
    // The other item of the order stays free to pick.
    expect(screen.getByRole('button', { name: 'Confirmar item Produto 2 do pedido A' })).toBeEnabled();
    expect(screen.getByRole('radio', { name: /É só isso: fechar este item/ })).toBeDisabled();
    expect(screen.getByText(/só pode ser finalizada quando ele estiver disponível/)).toBeInTheDocument();
    fireEvent.click(botao);
    await screen.findByRole('button', { name: 'Coloquei na vaga' });
    expect(mocks.rpc).toHaveBeenCalledWith('estoque_confirmar_coleta', expect.objectContaining({ p_produto: 'p1', p_quantidade: 1, p_fechar: false }));
    expect(mocks.rpc).not.toHaveBeenCalledWith('estoque_fechar_item_separacao', expect.anything());
  });

});
