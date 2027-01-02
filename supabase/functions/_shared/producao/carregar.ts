import { lerFicha } from './fichaProducao.ts';
import { CONFIG_PADRAO, type DadosProducao } from './dadosProducao.ts';

const ok = <T,>(r: { data: T | null; error: any }): T => { if (r.error) throw r.error; return (r.data ?? []) as T; };
const emLotes = async <T,>(ids: string[], buscar: (lote: string[]) => PromiseLike<{ data: T[] | null; error: any }>) => {
  const tudo: T[] = [];
  for (let i = 0; i < ids.length; i += 150) tudo.push(...ok(await buscar(ids.slice(i, i + 150))));
  return tudo;
};
const paginado = async <T,>(buscar: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: any }>) => {
  const tudo: T[] = [];
  for (let de = 0; ; de += 1000) { const lote = ok(await buscar(de, de + 999)); tudo.push(...lote); if (lote.length < 1000) return tudo; }
};

/**
 * The single read every production screen and the server autopilot plan with. `sb` is any Supabase client: the
 * signed-in user's on the screens, the service client on the server (always filtered by company here).
 */
export async function carregarDadosProducao(sb: any, estabelecimentoId: string, hoje: string): Promise<DadosProducao> {
  const e = (t: string) => sb.from(t).select('*').eq('estabelecimento_id', estabelecimentoId);
  const [config, maquinas, operadores, unidades, ordens, paradas, faltas, horasExtras, requisicoes, compras, produzidos, setores, ajudantes, escala, diasAprovados, ajustesItens, servicosAvulsos, atividadesRotina, auxiliosAdiados, funcionarios, diasCalendario, diasPreparados] = await Promise.all([
    sb.from('producao_config').select('*').eq('estabelecimento_id', estabelecimentoId).maybeSingle(),
    sb.from('producao_maquinas').select('id, nome, em_manutencao, unidade_id, setor_id, limpeza_minutos, limpeza_quando').eq('estabelecimento_id', estabelecimentoId).eq('ativo', true).order('nome'),
    paginado<any>((de, ate) => sb.from('usuarios').select('id, nome').eq('estabelecimento_id', estabelecimentoId).eq('ativo', true).eq('operador_maquina', true).order('id').range(de, ate)),
    sb.from('unidades').select('id, nome').eq('estabelecimento_id', estabelecimentoId).order('nome'),
    e('producao_ordens').in('status', ['aberta', 'em_producao']).order('sequencia').order('numero').limit(1000),
    e('producao_paradas').is('fim', null).order('inicio', { ascending: false }),
    e('producao_faltas').gte('data', hoje).order('data'),
    e('producao_horas_extras').gte('data', hoje).order('data'),
    e('producao_requisicoes').neq('status', 'cancelada').order('necessario_em').limit(1000),
    sb.from('compras_pedido_itens').select('produto_id, quantidade, quantidade_recebida, data_prevista, compras_pedidos!inner(numero, status)').eq('estabelecimento_id', estabelecimentoId).eq('compras_pedidos.status', 'aberto').limit(1000),
    paginado<any>((de, ate) => sb.from('produtos').select('id, nome, codigo, unidade, ficha_producao').eq('estabelecimento_id', estabelecimentoId).eq('produzido', true).order('id').range(de, ate)),
    sb.from('producao_setores').select('id, nome, unidade_id, encarregado_id, ativo, encarregado:usuarios!producao_setores_encarregado_id_fkey(nome)').eq('estabelecimento_id', estabelecimentoId).order('nome'),
    paginado<any>((de, ate) => sb.from('usuarios').select('id, nome, unidade_id').eq('estabelecimento_id', estabelecimentoId).eq('ativo', true).eq('setor_produtivo', true).order('id').range(de, ate)),
    e('producao_escala_dia').gte('data', hoje).order('data').limit(1000),
    sb.from('producao_dias_aprovados').select('id, data, aprovado_em, aprovado_por, itens, automatico, assinatura, conferido_em, aprovador:usuarios!producao_dias_aprovados_aprovado_por_fkey(nome)').eq('estabelecimento_id', estabelecimentoId).gte('data', hoje).order('data').limit(100),
    paginado<any>((de, ate) => e('producao_ajustes_itens').order('item_id').range(de, ate)),
    sb.from('producao_servicos_avulsos').select('id, nome, setor_id, duracao_padrao_minutos, descricao, ativo').eq('estabelecimento_id', estabelecimentoId).order('nome').limit(500),
    sb.from('producao_rotina_atividades').select('id, data, funcionario_id, servico_id, titulo, setor_id, minutos, observacao, hora_inicio').eq('estabelecimento_id', estabelecimentoId).gte('data', hoje).order('created_at').limit(1000),
    sb.from('producao_auxilios_adiados').select('id, data, ordem_id, maquina_id, etapa, titulo, funcionario_id, data_prevista, minutos, observacao, concluido_em').eq('estabelecimento_id', estabelecimentoId).or(`concluido_em.is.null,data.gte.${hoje}`).order('data_prevista').limit(500),
    paginado<any>((de, ate) => sb.from('usuarios').select('id, nome, unidade_id, operador_maquina, setor_produtivo').eq('estabelecimento_id', estabelecimentoId).eq('ativo', true).eq('setor_produtivo', true).order('id').range(de, ate)),
    sb.from('producao_dias_calendario').select('id, data, ativo, motivo').eq('estabelecimento_id', estabelecimentoId).gte('data', hoje).order('data').limit(500),
    sb.from('producao_dias_preparados').select('data, retrato, preparado_em').eq('estabelecimento_id', estabelecimentoId).gte('data', hoje).order('data').limit(500),
  ]);
  if (config.error) throw config.error;
  const listaMaquinas = ok<any[]>(maquinas), listaOrdens = ok<any[]>(ordens);
  const materiaIds = [...new Set(produzidos.flatMap((p: any) => (p.ficha_producao ? lerFicha(p.ficha_producao).materiais.flatMap(g => g.opcoes.map(o => o.produto_id)) : [])))].filter(Boolean) as string[];
  const pedidoIds = [...new Set(listaOrdens.map(o => o.orcamento_id).filter(Boolean))] as string[];
  const [habilitados, materias, pedidos, saldosUnidade] = await Promise.all([
    emLotes<any>(listaMaquinas.map(m => m.id), l => sb.from('producao_maquina_usuarios').select('maquina_id, usuario_id, grau_conhecimento').in('maquina_id', l)),
    emLotes<any>(materiaIds, l => sb.from('produtos').select('id, nome, codigo, unidade, estoque_saldo').in('id', l)),
    emLotes<any>(pedidoIds, l => sb.from('orcamentos').select('id, created_at, unidade_id, data_entrega_cliente, empresa_id, recebimento_palete, empresas:empresas!orcamentos_empresa_id_fkey(nome, nome_fantasia)').in('id', l)),
    emLotes<any>(produzidos.map((p: any) => p.id), l => sb.from('estoque_saldos_unidade').select('produto_id, unidade_id, saldo, estoque_minimo').in('produto_id', l).gt('estoque_minimo', 0)),
  ]);
  const regrasEnvio = await emLotes<any>([...new Set(pedidos.map(p => p.empresa_id).filter(Boolean))] as string[], l => sb.from('empresa_regras_envio').select('*').in('empresa_id', l).limit(1000));
  return {
    ajustesItens,
    funcionarios,
    config: { ...CONFIG_PADRAO, ...(config.data ?? {}) }, maquinas: listaMaquinas,
    setores: ok<any[]>(setores).map(x => ({ id: x.id, nome: x.nome, unidade_id: x.unidade_id, encarregado_id: x.encarregado_id, encarregado_nome: x.encarregado?.nome ?? null, ativo: x.ativo })),
    habilitados: habilitados.filter(h => operadores.some(o => o.id === h.usuario_id)), operadores, ajudantes, unidades: ok(unidades), produzidos, materias, ordens: listaOrdens,
    pedidos: pedidos.map(p => ({ id: p.id, created_at: p.created_at, data_entrega_cliente: p.data_entrega_cliente, cliente: p.empresas?.nome_fantasia || p.empresas?.nome || '—', empresaId: p.empresa_id, recebimentoPalete: p.recebimento_palete, unidadeId: p.unidade_id ?? null })), regrasEnvio,
    compras: ok<any[]>(compras).map(c => ({ produtoId: c.produto_id, quantidade: Number(c.quantidade) - Number(c.quantidade_recebida), data: c.data_prevista, numero: c.compras_pedidos?.numero })).filter(c => c.quantidade > 0),
    // A stop whose start is still ahead is planned maintenance: it is not a machine stopped now.
    paradas: ok<any[]>(paradas).filter(p => new Date(p.inicio).getTime() <= Date.now()), paradasProgramadas: ok<any[]>(paradas).filter(p => new Date(p.inicio).getTime() > Date.now()),
    escala: ok<any[]>(escala), diasAprovados: ok<any[]>(diasAprovados).map(a => ({ id: a.id, data: a.data, aprovado_em: a.aprovado_em, aprovado_por: a.aprovado_por, aprovador: a.aprovador?.nome ?? null, itens: a.itens, automatico: !!a.automatico, assinatura: a.assinatura ?? null, conferido_em: a.conferido_em ?? null })),
    faltas: ok(faltas), horasExtras: ok(horasExtras), requisicoes: ok<any[]>(requisicoes).filter(q => listaOrdens.some(o => o.id === q.ordem_id)), saldosUnidade,
    servicosAvulsos: ok(servicosAvulsos),
    // A deferred helper service reserves its time on the helper's day, so free-time checks count it like any activity.
    atividadesRotina: [...ok<any[]>(atividadesRotina), ...ok<any[]>(auxiliosAdiados).filter(a => a.data_prevista >= hoje).map(a => ({ id: `auxilio:${a.id}`, data: a.data_prevista, funcionario_id: a.funcionario_id, servico_id: null, titulo: a.titulo, setor_id: null, minutos: a.minutos, observacao: a.observacao, auxilio_id: a.id }))],
    auxiliosAdiados: ok(auxiliosAdiados),
    diasCalendario: ok(diasCalendario),
    diasPreparados: ok(diasPreparados),
  };
}

/** Produced items of released customer orders and the balances that serve them, read page by page. */
export async function carregarPedidosAbertos(sb: any, estabelecimentoId: string): Promise<Pick<DadosProducao, 'pedidosAbertos' | 'saldosAcabados'>> {
  const itens = await paginado<any>((de, ate) => sb.from('orcamento_itens')
    .select('id, orcamento_id, produto_id, quantidade, produtos!inner(produzido, estoque_saldo), orcamentos!inner(id, etapa, created_at, unidade_id, data_entrega_cliente, estabelecimento_id, empresas:empresas!orcamentos_empresa_id_fkey(nome, nome_fantasia))')
    .eq('orcamentos.estabelecimento_id', estabelecimentoId).eq('orcamentos.etapa', 'pedido').eq('produtos.produzido', true).order('id').range(de, ate));
  const pedidos = new Map<string, NonNullable<DadosProducao['pedidosAbertos']>[number]>(), geral = new Map<string, number>();
  for (const i of itens) {
    const o = i.orcamentos;
    if (!pedidos.has(o.id)) pedidos.set(o.id, { id: o.id, criado: o.created_at, unidadeId: o.unidade_id ?? null, dataEntregaCliente: o.data_entrega_cliente ?? null, cliente: o.empresas?.nome_fantasia || o.empresas?.nome || 'Cliente não informado', itens: [] });
    pedidos.get(o.id)!.itens.push({ produtoId: i.produto_id, quantidade: Number(i.quantidade) || 0 });
    geral.set(i.produto_id, Number(i.produtos?.estoque_saldo) || 0);
  }
  const ids = [...geral.keys()], porUnidade: any[] = [];
  for (let n = 0; n < ids.length; n += 100) {
    const lote = ids.slice(n, n + 100);
    porUnidade.push(...await paginado<any>((de, ate) => sb.from('estoque_saldos_unidade').select('produto_id, unidade_id, saldo').eq('estabelecimento_id', estabelecimentoId).in('produto_id', lote).order('produto_id').order('unidade_id').range(de, ate)));
  }
  return { pedidosAbertos: [...pedidos.values()], saldosAcabados: [...[...geral].map(([produtoId, saldo]) => ({ produtoId, saldo })), ...porUnidade.map(s => ({ produtoId: s.produto_id, unidadeId: s.unidade_id, saldo: Number(s.saldo) || 0 }))] };
}
export const lerComprometidos = (linhas: any[] | null): NonNullable<DadosProducao['comprometidos']> =>
  (linhas ?? []).map(c => ({ produtoId: c.produto_id, unidadeId: c.unidade_id, quantidade: Number(c.quantidade) || 0, pedidos: Number(c.pedidos) || 0 }));
