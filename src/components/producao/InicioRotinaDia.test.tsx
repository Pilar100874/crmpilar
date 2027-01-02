import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFIG_PADRAO, type DadosProducao } from '@/lib/producao/dadosProducao';
import { InicioRotinaDia } from './InicioRotinaDia';

const { from, piloto, liberar } = vi.hoisted(() => ({ from: vi.fn(), piloto: vi.fn(), liberar: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from, auth: { getUser: async () => ({ data: { user: null } }) } } }));
vi.mock('@/hooks/useProducao', () => ({ rodarPilotoAutomatico: piloto }));
vi.mock('@/hooks/usePlanejamentoAutomatico', () => ({ gravarLiberacaoDoDia: liberar }));

// 2026-01-05 é segunda-feira, dia de trabalho.
const HOJE = '2026-01-05';
const dados = (): DadosProducao => ({
  config: { ...CONFIG_PADRAO, dias_semana: [1, 2, 3, 4, 5] }, maquinas: [{ id: 'm1', nome: 'Corte', setor_id: 's1', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }],
  habilitados: [{ maquina_id: 'm1', usuario_id: 'ana' }], operadores: [{ id: 'ana', nome: 'Ana' }], unidades: [], materias: [], produzidos: [], ordens: [], pedidos: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [],
});
const ocupada = () => ({ ...dados(), atividadesRotina: [{ id: 'a1', data: HOJE, funcionario_id: 'ana', servico_id: null, titulo: 'Limpeza do setor', setor_id: null, minutos: 1440, observacao: null }] }) as DadosProducao;
const conferido = () => ({ ...ocupada(), diasAprovados: [{ id: 'd1', data: HOJE, aprovado_em: `${HOJE}T10:00:00Z`, aprovado_por: null, aprovador: null, itens: [], automatico: true, assinatura: 'x', conferido_em: `${HOJE}T10:00:00Z` }] }) as DadosProducao;
let n = 0;
const abrir = (d = dados()) => { const recarregar = vi.fn(); render(<MemoryRouter initialEntries={['/producao/encarregado?aba=rotina']}><InicioRotinaDia dados={d} hoje={HOJE} estabelecimentoId={`est-${++n}`} recarregar={recarregar} irAba={vi.fn()}><div>Calendário da rotina</div></InicioRotinaDia></MemoryRouter>); return recarregar; };
beforeEach(() => {
  from.mockReset(); piloto.mockReset(); liberar.mockReset();
  piloto.mockResolvedValue({ ajustadas: 1 }); liberar.mockResolvedValue({ erro: null });
  from.mockReturnValue({ upsert: async () => ({ error: null }), insert: async () => ({ error: null }), select: () => ({ in: () => ({ is: async () => ({ data: [], error: null }) }) }) });
});
const continuar = () => fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

describe('abertura do dia', () => {
  it('abre sozinha enquanto hoje não foi liberado e, se adiada, deixa o aviso de pendência no calendário', async () => {
    abrir();
    expect(await screen.findByTestId('inicio-rotina')).toBeInTheDocument();
    expect(screen.queryByText('Calendário da rotina')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('fechar-inicio-rotina'));
    expect(await screen.findByTestId('abertura-pendente')).toBeInTheDocument();
    expect(screen.getByText('Calendário da rotina')).toBeInTheDocument();
    expect(from).not.toHaveBeenCalled(); expect(liberar).not.toHaveBeenCalled();
  });
  it('não abre sozinha quando a abertura de hoje já foi concluída', () => {
    abrir(conferido());
    expect(screen.getByText('Calendário da rotina')).toBeInTheDocument();
    expect(screen.queryByTestId('abertura-pendente')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Informar faltas/paradas e reprocessar' })).toBeInTheDocument();
  });
  it('registra faltas e reprocessa antes de conferir as equipes', async () => {
    const recarregar = abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'AnaPresente' }));
    continuar();
    expect(screen.getByTestId('inicio-impacto')).toHaveTextContent('1 nova(s) falta(s)');
    expect(from).not.toHaveBeenCalled(); expect(piloto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e reprocessar' }));
    expect(await screen.findByTestId('inicio-equipes')).toBeInTheDocument();
    expect(from).toHaveBeenCalledWith('producao_faltas'); expect(piloto).toHaveBeenCalledOnce(); expect(recarregar).toHaveBeenCalledOnce();
    expect(liberar).not.toHaveBeenCalled();
  });
  it('sem novidades, segue até o fim e libera a produção de hoje registrando a abertura', async () => {
    const recarregar = abrir(ocupada());
    await screen.findByTestId('inicio-rotina');
    continuar();
    fireEvent.click(screen.getByRole('button', { name: 'Sem novidades: continuar' }));
    continuar(); continuar();
    expect(from).not.toHaveBeenCalled(); expect(piloto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Liberar produção de hoje' }));
    await waitFor(() => expect(screen.getByText('Calendário da rotina')).toBeInTheDocument());
    expect(liberar).toHaveBeenCalledWith(expect.anything(), HOJE, expect.stringMatching(/^est-/), true);
    expect(recarregar).toHaveBeenCalledOnce();
  });
  it('não deixa liberar enquanto houver funcionário com tempo livre sem atividade', async () => {
    abrir();
    await screen.findByTestId('inicio-rotina');
    continuar();
    fireEvent.click(screen.getByRole('button', { name: 'Sem novidades: continuar' }));
    continuar(); continuar();
    expect(screen.getByTestId('inicio-situacao')).toHaveTextContent('Ainda há ajustes pendentes');
    expect(screen.getByRole('button', { name: 'Liberar produção de hoje' })).toBeDisabled();
  });
  it('identifica uma parada já informada: tocar nela marca para desfazer, nunca duplica', async () => {
    const d = dados(); d.paradas = [{ id: 'parada', maquina_id: 'm1', motivo: 'manutencao', descricao: null, inicio: '2026-01-05T08:00:00', previsao_retorno: null }]; abrir(d);
    await screen.findByTestId('inicio-rotina');
    continuar();
    fireEvent.click(screen.getByRole('button', { name: /Corte.*Parada já informada · toque para desfazer/ }));
    expect(screen.getByRole('button', { name: /Corte.*Parada será desfeita/ })).toBeInTheDocument();
    expect(screen.getByTestId('inicio-impacto')).toHaveTextContent('0 nova(s) parada(s) · 1 parada(s) desfeita(s)'); expect(from).not.toHaveBeenCalled();
  });
  it('permanece na etapa se não conseguir registrar, sem acionar o replanejamento', async () => {
    from.mockReturnValue({ upsert: async () => ({ error: new Error('Falha de teste') }) }); abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'AnaPresente' })); continuar();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e reprocessar' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Registrar e reprocessar' })).toBeEnabled());
    expect(screen.queryByTestId('inicio-equipes')).not.toBeInTheDocument(); expect(piloto).not.toHaveBeenCalled();
  });
  it('volta atrás em uma falta já informada: confirma, apaga a falta e reprocessa', async () => {
    const apagar = vi.fn(async () => ({ error: null }));
    from.mockReturnValue({ delete: () => ({ in: apagar }) });
    const recarregar = abrir({ ...dados(), faltas: [{ id: 'f1', funcionario_id: 'ana', data: HOJE, motivo: null }] });
    fireEvent.click(await screen.findByRole('button', { name: /Ana.*toque para desfazer/ }));
    expect(screen.getByRole('button', { name: /Ana.*Falta será desfeita/ })).toHaveAttribute('aria-pressed', 'false');
    continuar();
    expect(screen.getByTestId('inicio-impacto')).toHaveTextContent('1 falta(s) desfeita(s)');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e reprocessar' }));
    expect(apagar).not.toHaveBeenCalled(); expect(piloto).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer e reprocessar' }));
    expect(await screen.findByTestId('inicio-equipes')).toBeInTheDocument();
    expect(from).toHaveBeenCalledWith('producao_faltas'); expect(apagar).toHaveBeenCalledWith('id', ['f1']);
    expect(piloto).toHaveBeenCalledOnce(); expect(recarregar).toHaveBeenCalledOnce();
  });
  it('antecipa um dia futuro: grava a falta avisada nesse dia e não libera nada', async () => {
    const upsert = vi.fn(async () => ({ error: null }));
    from.mockReturnValue({ upsert });
    abrir(conferido());
    expect(screen.getByTestId('antecipar-dias')).toBeInTheDocument();
    expect(screen.queryByTestId('dia-antecipar-2026-01-05')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('dia-antecipar-2026-01-06'));
    expect(await screen.findByText('Preparar o dia 06/01/2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'AnaPresente' })); continuar();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e reprocessar' }));
    expect(await screen.findByTestId('inicio-equipes')).toBeInTheDocument();
    expect(upsert).toHaveBeenCalledWith([{ funcionario_id: 'ana', data: '2026-01-06', motivo: 'Avisada com antecedência' }], expect.anything());
    continuar(); continuar();
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    expect(await screen.findByText('Calendário da rotina')).toBeInTheDocument();
    expect(liberar).not.toHaveBeenCalled();
  });
  it('no dia da execução mostra o que foi antecipado e deixa desfazer a parada avisada antes de começar', async () => {
    const apagar = vi.fn(async () => ({ error: null }));
    from.mockReturnValue({ delete: () => ({ in: apagar }) });
    const d = { ...conferido(), paradasProgramadas: [{ id: 'p9', maquina_id: 'm1', motivo: 'manutencao', descricao: null, inicio: '2026-01-06T03:00:00+00:00', previsao_retorno: null }] } as DadosProducao;
    abrir(d);
    expect(screen.getByTestId('dia-antecipar-2026-01-06')).toHaveTextContent('1 parada(s)');
    fireEvent.click(screen.getByTestId('dia-antecipar-2026-01-06'));
    expect(await screen.findByTestId('inicio-ja-informado')).toHaveTextContent('1 máquina(s) parada(s)');
    continuar();
    fireEvent.click(screen.getByRole('button', { name: /Corte.*toque para desfazer/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e reprocessar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer e reprocessar' }));
    await waitFor(() => expect(apagar).toHaveBeenCalledWith('id', ['p9']));
    expect(from).toHaveBeenCalledWith('producao_paradas'); expect(piloto).toHaveBeenCalledOnce();
  });
  const AMANHA = '2026-01-06';
  const amanhaPronto = () => { const d = conferido(); return { ...d, atividadesRotina: [...d.atividadesRotina!, { id: 'a2', data: AMANHA, funcionario_id: 'ana', servico_id: null, titulo: 'Limpeza do setor', setor_id: null, minutos: 1440, observacao: null }] } as DadosProducao; };
  it('dia pronto abre direto no calendário do dia, com o botão para voltar ao passo a passo de quem faltou', async () => {
    const upsert = vi.fn(async () => ({ error: null }));
    from.mockReturnValue({ upsert });
    abrir(amanhaPronto());
    expect(screen.getByTestId(`dia-antecipar-${AMANHA}`)).toHaveAttribute('data-situacao', 'pronto');
    fireEvent.click(screen.getByTestId(`dia-antecipar-${AMANHA}`));
    expect(await screen.findByTestId('dia-escolhido')).toHaveAttribute('data-situacao', 'pronto');
    expect(screen.queryByTestId('inicio-rotina')).not.toBeInTheDocument();
    expect(screen.getByText('Calendário da rotina')).toBeInTheDocument();
    // O dia visto como pronto fica registrado para o sistema perceber mudanças depois.
    expect(from).toHaveBeenCalledWith('producao_dias_preparados');
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ data: AMANHA, retrato: { faltas: [], paradas: [], itens: {} } }), expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao passo a passo: quem faltou neste dia' }));
    expect(await screen.findByText('Quem já avisou que vai faltar neste dia?')).toBeInTheDocument();
  });
  it('dia que estava pronto e mudou (máquina parada depois) fica com alerta e volta obrigatoriamente ao passo a passo', async () => {
    const d = { ...amanhaPronto(), diasPreparados: [{ data: AMANHA, retrato: { faltas: [], paradas: [], itens: {} }, preparado_em: `${HOJE}T10:00:00Z` }],
      paradasProgramadas: [{ id: 'p9', maquina_id: 'm1', motivo: 'manutencao', descricao: null, inicio: `${AMANHA}T03:00:00+00:00`, previsao_retorno: null }] } as DadosProducao;
    abrir(d);
    expect(screen.getByTestId(`dia-antecipar-${AMANHA}`)).toHaveAttribute('data-situacao', 'mudou');
    expect(screen.getByTestId('dias-alterados')).toHaveTextContent('06/01/2026: máquina parada ou liberada (Corte)');
    fireEvent.click(screen.getByTestId(`dia-antecipar-${AMANHA}`));
    expect(await screen.findByTestId('inicio-dia-mudou')).toHaveTextContent('máquina parada ou liberada (Corte)');
    expect(screen.getByTestId('inicio-rotina')).toBeInTheDocument();
    expect(screen.queryByText('Calendário da rotina')).not.toBeInTheDocument();
  });
});
