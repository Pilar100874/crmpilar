import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useContextoInterno } from "@/lib/estoque/contexto";
import { hojeIso, type DadosProducao } from "@/lib/producao/dadosProducao";
import { carregarDadosProducao } from "../../supabase/functions/_shared/producao/carregar.ts";

const sb = supabase as any;

/** Produced items of released customer orders and the balances that serve them, read page by page. */
async function carregarPedidosAbertos(estabelecimentoId: string): Promise<Pick<DadosProducao, "pedidosAbertos" | "saldosAcabados">> {
  const itens: any[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from("orcamento_itens")
      .select("id, orcamento_id, produto_id, quantidade, produtos!inner(produzido, estoque_saldo), orcamentos!inner(id, etapa, created_at, unidade_id, data_entrega_cliente, estabelecimento_id, empresas:empresas!orcamentos_empresa_id_fkey(nome, nome_fantasia))")
      .eq("orcamentos.estabelecimento_id", estabelecimentoId).eq("orcamentos.etapa", "pedido").eq("produtos.produzido", true).order("id").range(de, de + 999);
    if (error) throw error;
    itens.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const pedidos = new Map<string, NonNullable<DadosProducao["pedidosAbertos"]>[number]>(), geral = new Map<string, number>();
  for (const i of itens) {
    const o = i.orcamentos;
    if (!pedidos.has(o.id)) pedidos.set(o.id, { id: o.id, criado: o.created_at, unidadeId: o.unidade_id ?? null, dataEntregaCliente: o.data_entrega_cliente ?? null, cliente: o.empresas?.nome_fantasia || o.empresas?.nome || "Cliente não informado", itens: [] });
    pedidos.get(o.id)!.itens.push({ produtoId: i.produto_id, quantidade: Number(i.quantidade) || 0 });
    geral.set(i.produto_id, Number(i.produtos?.estoque_saldo) || 0);
  }
  const ids = [...geral.keys()], porUnidade: any[] = [];
  for (let n = 0; n < ids.length; n += 100) {
    const lote = ids.slice(n, n + 100);
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from("estoque_saldos_unidade").select("produto_id, unidade_id, saldo").eq("estabelecimento_id", estabelecimentoId).in("produto_id", lote).order("produto_id").order("unidade_id").range(de, de + 999);
      if (error) throw error;
      porUnidade.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
  }
  return { pedidosAbertos: [...pedidos.values()], saldosAcabados: [...[...geral].map(([produtoId, saldo]) => ({ produtoId, saldo })), ...porUnidade.map(s => ({ produtoId: s.produto_id, unidadeId: s.unidade_id, saldo: Number(s.saldo) || 0 }))] };
}

async function carregar(estabelecimentoId: string): Promise<DadosProducao> {
  const [dados, comprometidos, abertos] = await Promise.all([carregarDadosProducao(sb, estabelecimentoId, hojeIso()), sb.rpc("producao_pedidos_comprometidos"), carregarPedidosAbertos(estabelecimentoId)]);
  if (comprometidos.error) throw comprometidos.error;
  return { ...dados, ...abertos, comprometidos: (comprometidos.data ?? []).map((c: any) => ({ produtoId: c.produto_id, unidadeId: c.unidade_id, quantidade: Number(c.quantidade) || 0, pedidos: Number(c.pedidos) || 0 })) };
}

let pilotoEmAndamento: Promise<{ ajustadas: number; erro?: string }> | null = null;
/** Asks the server autopilot to replan now; calls made while one is running share its answer, so a change is never applied twice. */
export function rodarPilotoAutomatico(): Promise<{ ajustadas: number; erro?: string }> {
  pilotoEmAndamento ??= supabase.functions.invoke("producao-piloto", { body: {} })
    .then(({ data, error }) => (error ? { ajustadas: 0, erro: "Não foi possível acionar o piloto automático" } : { ajustadas: Number(data?.ajustadas) || 0, erro: data?.resultados?.find((r: any) => r.erro)?.erro }))
    .finally(() => { pilotoEmAndamento = null; });
  return pilotoEmAndamento;
}

/** Everything the production screens plan with, in one read shared by all of them. */
export function useDadosProducao() {
  const { estabelecimentoId, usuarioId } = useContextoInterno();
  const consulta = useQuery({ queryKey: ["producao", "dados", estabelecimentoId], enabled: !!estabelecimentoId, queryFn: () => carregar(estabelecimentoId!), refetchInterval: 60000 });
  const cliente = useQueryClient();
  const atualizar = () => cliente.invalidateQueries({ queryKey: ["producao"] });
  // With the autopilot on, anything saved on a production screen (absence, stopped machine, note) makes the server replan right away.
  const recarregar = () => { const pronto = atualizar(); if (consulta.data?.config.piloto_automatico) void rodarPilotoAutomatico().then(r => r.ajustadas && atualizar()); return pronto; };
  return { ...consulta, estabelecimentoId, usuarioId, recarregar };
}
