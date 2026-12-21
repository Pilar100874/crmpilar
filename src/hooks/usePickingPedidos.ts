import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { carregarTodosPaginado } from "@/lib/estoque/contexto";
import { POSICAO_CHAO_INICIAL, codigoLocalizacao, ehChaoFixo, ehVagaChao, geometriaModulo, geometriaPosicao, modulosAtivos, vagaDeSeparacao, type SetorEstoque } from "@/lib/estoque/localizacoes";
import { chaveVaga, planejarPicking, pontoEntrada, type ColetaFeita, type EstoqueEndereco, type PedidoPicking, type VagaSeparacao } from "@/lib/estoque/picking";
import { obstaculosDoSetor, type Obstaculo } from "@/lib/estoque/rotaPicking";
import { codigosDoProduto } from "@/lib/estoque/leituraProduto";
import { chaveItem } from "@/lib/estoque/travasSeparacao";
import { useQuery } from '@tanstack/react-query';
import type { OrdemProducaoAberta } from '@/lib/estoque/previsaoProducao';
import type { CompraEntrada } from '@/lib/orcamento/atendimentoPedido';
import { recortarPicking, type ItemDeposito } from '@/lib/estoque/depositosPicking';

/** Stages in which an order is released for picking (the confirm function checks the same list). */
export const ETAPAS_PICKING = ["pedido", "a_faturar"] as const;
export interface PedidoOpcao { id: string; etapa: string | null; created_at: string; cliente: string }
export interface SeparacaoAtiva { id: string; orcamento_id: string; vaga_id: string | null; status: string }
type Separacao = SeparacaoAtiva;
export interface DadosPicking { /** Open production orders of the in-house items of these orders. */ producao?: OrdemProducaoAberta[]; /** Open purchase orders awaiting receipt. */ compras?: CompraEntrada[]; pedidos: PedidoPicking[]; coletas: ColetaFeita[]; estoque: EstoqueEndereco[]; vagas: VagaSeparacao[]; /** Sector → racks and floor slots the walk goes around. */ obstaculos: Record<string, Obstaculo[]> }
type Dados = DadosPicking;
interface Entrada {
  estabelecimentoId: string; setores: SetorEstoque[];
  depositos?: string[];
  /** Sector whose stops come first; none when the screen has no open map. */
  setorId?: string;
  /** Changes whenever links are saved or moved, so the plan follows the stock. */
  versao?: unknown;
  /** Orders marked to be picked together. */
  escolhidos: string[];
  /** Order × sector (chaveVaga) → picking slot the user chose instead of the suggested one. */
  escolhidas?: Record<string, string>;
  /** Items (chaveItem) locked by other operators: left out of the plan. */
  travados?: Set<string>;
  /** Address + product (chaveEndereco) the operator took less from than suggested: the rest is looked for elsewhere. */
  evitar?: Set<string>;
}
/** Key of one product at one address. */
export const chaveEndereco = (localizacaoId: string, produtoId: string) => `${localizacaoId}:${produtoId}`;
const numeroPedido = (id: string) => `#${id.slice(0, 8)}`;
const emLotes = <T,>(lista: T[], tamanho = 100) => Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));

/** Reads the orders released for picking and plans the walk of the chosen ones. Shared by the 3D panel and the step-by-step screen. */
export function usePickingPedidos({ estabelecimentoId, setores, setorId, versao, escolhidos, escolhidas, travados, evitar, depositos }: Entrada) {
  const [opcoes, setOpcoes] = useState<PedidoOpcao[] | null>(null);
  const [separacoes, setSeparacoes] = useState<Separacao[]>([]);
  /** Picking slot of each order in each sector. */
  const [vagasSeparacao, setVagasSeparacao] = useState<{ separacao_id: string; setor_id: string; vaga_id: string }[]>([]);
  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [recarga, setRecarga] = useState(0);
  const recarregar = useCallback(() => setRecarga(v => v + 1), []);
  const porDeposito = useQuery({
    queryKey: ['pedidos-itens-depositos', estabelecimentoId, recarga, opcoes?.map(p => p.id).join(',')],
    enabled: opcoes !== null,
    queryFn: async () => {
      const itens: ItemDeposito[] = [];
      for (const lote of emLotes((opcoes ?? []).map(p => p.id))) {
        itens.push(...await carregarTodosPaginado<ItemDeposito>((a, b) => supabase.from('pedidos_itens_depositos').select('orcamento_id,produto_id,setor_id').in('orcamento_id', lote).order('orcamento_id').order('produto_id').order('setor_id').range(a, b)));
      }
      return itens;
    },
  });

  useEffect(() => {
    let ativo = true;
    (async () => {
      let data: any[] = [], error: unknown = null;
      try {
        data = await carregarTodosPaginado<any>((a, b) => supabase.from("orcamentos").select("id,etapa,created_at,customers(nome),empresas!orcamentos_empresa_id_fkey(nome_fantasia,nome)")
          .eq("estabelecimento_id", estabelecimentoId).in("etapa", [...ETAPAS_PICKING]).order("created_at", { ascending: false }).order('id').range(a, b));
      } catch (e) { error = e; }
      const lista = ((data as any[]) || []).map(o => ({ id: o.id, etapa: o.etapa, created_at: o.created_at, cliente: o.empresas?.nome_fantasia || o.empresas?.nome || o.customers?.nome || "Cliente não informado" }));
      const ativas = await supabase.from("estoque_separacoes").select("id,orcamento_id,vaga_id,status").eq("estabelecimento_id", estabelecimentoId).eq("status", "em_separacao").limit(1000);
      const daLista: Separacao[] = [];
      let falhou = !!error || !!ativas.error;
      for (const lote of emLotes(lista.map(p => p.id))) {
        const r = await supabase.from("estoque_separacoes").select("id,orcamento_id,vaga_id,status").in("orcamento_id", lote);
        if (r.error) falhou = true; else daLista.push(...(r.data as Separacao[]));
      }
      if (!ativo) return;
      if (falhou) { setErro("Não foi possível ler os pedidos."); setOpcoes([]); return; }
      const todas = new Map<string, Separacao>([...(ativas.data as Separacao[]), ...daLista].map(s => [s.id, s]));
      const vagasLidas: { separacao_id: string; setor_id: string; vaga_id: string }[] = [];
      for (const lote of emLotes([...todas.keys()])) {
        const r = await supabase.from("estoque_separacao_vagas").select("id,separacao_id,setor_id,vaga_id").in("separacao_id", lote).order("id").limit(1000);
        if (r.error) { if (ativo) { setErro("Não foi possível ler os pedidos."); setOpcoes([]); } return; }
        vagasLidas.push(...(r.data as typeof vagasLidas));
      }
      if (!ativo) return;
      setVagasSeparacao(vagasLidas); setSeparacoes([...todas.values()]); setOpcoes(lista);
    })();
    return () => { ativo = false; };
  }, [estabelecimentoId, recarga]);

  const concluidos = useMemo(() => new Set(separacoes.filter(s => s.status === "concluida").map(s => s.orcamento_id)), [separacoes]);
  const abertos = useMemo(() => (opcoes || []).filter(p => !concluidos.has(p.id)), [opcoes, concluidos]);
  // An order finished meanwhile leaves the selection on its own.
  const ativos = useMemo(() => escolhidos.filter(id => abertos.some(p => p.id === id)), [escolhidos, abertos]);
  const chave = ativos.join(",");
  const configs = useMemo(() => new Map(setores.map(s => [s.id, s])), [setores]);

  useEffect(() => {
    if (!chave) { setDados(null); setCarregando(false); return; }
    let ativo = true; setCarregando(true);
    (async () => {
      try {
        const ids = chave.split(",");
        const itens = await carregarTodosPaginado<any>((a, b) => supabase.from("orcamento_itens").select("id,orcamento_id,quantidade,quantidade_original,produtos(id,nome,codigo,unidade,foto_url,produzido,exige_leitura_separacao,sku_secundario,ean_13,ean_14_1,ean_14_2,gtin)").in("orcamento_id", ids).order("id").range(a, b));
        const pedidos: PedidoPicking[] = ids.map(id => {
          const o = abertos.find(p => p.id === id);
          return { id, rotulo: `${numeroPedido(id)} · ${o?.cliente ?? ""}`, itens: itens.filter(i => i.orcamento_id === id && i.produtos).map(i => ({ produtoId: i.produtos.id, nome: i.produtos.nome, codigo: i.produtos.codigo, unidade: i.produtos.unidade, quantidade: Number(i.quantidade) || 0, original: i.quantidade_original == null ? null : Number(i.quantidade_original), exigeLeitura: !!i.produtos.exige_leitura_separacao, codigos: codigosDoProduto(i.produtos), foto: i.produtos.foto_url, produzido: !!i.produtos.produzido })) };
        });
        const doPedido = separacoes.filter(s => ids.includes(s.orcamento_id));
        const coletas: ColetaFeita[] = [];
        for (const lote of emLotes(doPedido.map(s => s.id))) {
          const linhas = await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_separacao_coletas").select("id,separacao_id,produto_id,quantidade").in("separacao_id", lote).order("id").range(a, b));
          coletas.push(...linhas.map(c => ({ pedidoId: doPedido.find(s => s.id === c.separacao_id)!.orcamento_id, produtoId: c.produto_id, quantidade: Number(c.quantidade) || 0 })));
        }
        const produtoIds = [...new Set(pedidos.flatMap(p => p.itens.map(i => i.produtoId)))];
        // Open production orders of in-house items: a shortage then shows when production should end.
        const producao: OrdemProducaoAberta[] = [];
        for (const lote of emLotes([...new Set(pedidos.flatMap(p => p.itens.filter(i => i.produzido).map(i => i.produtoId)))])) {
          const linhas = await carregarTodosPaginado<any>((a, b) => supabase.from("producao_ordens").select("id,numero,produto_id,orcamento_id,quantidade,data_prevista")
            .eq("estabelecimento_id", estabelecimentoId).in("status", ["aberta", "em_producao"]).in("produto_id", lote).order("id").range(a, b));
          producao.push(...linhas.map(o => ({ id: o.id, numero: o.numero, produtoId: o.produto_id, pedidoId: o.orcamento_id, quantidade: Number(o.quantidade) || 0, dataPrevista: o.data_prevista })));
        }
        const compras: CompraEntrada[] = [];
        for (const lote of emLotes(produtoIds)) {
          const linhas = await carregarTodosPaginado<any>((a, b) => supabase.from("compras_pedido_itens")
            .select("id,produto_id,quantidade,quantidade_recebida,data_prevista,compras_pedidos!inner(numero,status)")
            .eq("estabelecimento_id", estabelecimentoId).eq("compras_pedidos.status", "aberto").in("produto_id", lote).order("id").range(a, b));
          compras.push(...linhas.map(c => ({ id: c.id, numero: c.compras_pedidos?.numero, produtoId: c.produto_id, quantidade: Math.max(0, Number(c.quantidade) - Number(c.quantidade_recebida || 0)), dataPrevista: c.data_prevista })));
        }
        const estoque: EstoqueEndereco[] = [];
        for (const lote of emLotes(produtoIds)) {
          const linhas = await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_produto_localizacoes")
            .select("id,produto_id,localizacao_id,quantidade,estoque_localizacoes!inner(setor_id,rua,modulo,nivel,posicao,temporaria)").eq("estabelecimento_id", estabelecimentoId).in("produto_id", lote).order("id").range(a, b));
          for (const l of linhas) {
            const config = configs.get(l.estoque_localizacoes.setor_id), quantidade = Number(l.quantidade);
            // Material already in a fixed floor slot belongs to an order being picked; it is never taken again.
            if (!config || !(quantidade > 0) || ehChaoFixo(l.estoque_localizacoes)) continue;
            const g = geometriaPosicao(config, l.estoque_localizacoes);
            estoque.push({ localizacaoId: l.localizacao_id, setorId: config.id, setor: config.nome, codigo: codigoLocalizacao(l.estoque_localizacoes, config), produtoId: l.produto_id, quantidade, x: g.x, z: g.z });
          }
        }
        // Every floor slot (temporary and fixed) is read: all of them are obstacles of the walk, only the marked fixed ones are picking slots.
        const noChao = (await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_localizacoes").select("id,setor_id,rua,modulo,nivel,posicao,temporaria")
          .eq("estabelecimento_id", estabelecimentoId).gte("posicao", POSICAO_CHAO_INICIAL).order("id").range(a, b))).filter(ehVagaChao);
        const obstaculos = Object.fromEntries([...configs.values()].map(c => [c.id, obstaculosDoSetor(c, noChao.filter(l => l.setor_id === c.id).map(l => l.posicao as number))]));
        const fixas = noChao.filter(l => ehChaoFixo(l) && vagaDeSeparacao(configs.get(l.setor_id), l.posicao));
        const ocupadas = new Set<string>();
        for (const lote of emLotes(fixas.map(l => l.id as string))) {
          const linhas = await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_produto_localizacoes").select("id,localizacao_id").in("localizacao_id", lote).order("id").range(a, b));
          linhas.forEach(l => ocupadas.add(l.localizacao_id));
        }
        const emAberto = new Set(separacoes.filter(s => s.status === "em_separacao").map(s => s.id));
        const reservadas = new Set<string | null>([...separacoes.filter(s => emAberto.has(s.id) && s.vaga_id).map(s => s.vaga_id), ...vagasSeparacao.filter(v => emAberto.has(v.separacao_id)).map(v => v.vaga_id)]);
        const vagas: VagaSeparacao[] = fixas.map(l => {
          const config = configs.get(l.setor_id)!, g = geometriaPosicao(config, l);
          return { id: l.id, setorId: config.id, setor: config.nome, codigo: codigoLocalizacao(l, config), x: g.x, z: g.z, livre: !ocupadas.has(l.id) && !reservadas.has(l.id) };
        });
        if (!ativo) return;
        setErro(""); setDados({ pedidos, coletas, estoque, vagas, obstaculos, producao, compras });
      } catch { if (ativo) { setErro("Não foi possível montar o trajeto. Tente novamente."); setDados(null); } }
      finally { if (ativo) setCarregando(false); }
    })();
    return () => { ativo = false; };
  }, [chave, estabelecimentoId, versao, separacoes, vagasSeparacao, configs]);

  /** Order × sector (chaveVaga) → slot that already holds material of the order in that sector. */
  const reservas = useMemo(() => {
    const pedidoDe = new Map(separacoes.filter(s => s.status === "em_separacao").map(s => [s.id, s.orcamento_id]));
    return Object.fromEntries(vagasSeparacao.filter(v => pedidoDe.has(v.separacao_id)).map(v => [chaveVaga(pedidoDe.get(v.separacao_id)!, v.setor_id), v.vaga_id])) as Record<string, string>;
  }, [separacoes, vagasSeparacao]);
  const recorte = useMemo(() => dados ? recortarPicking(dados.pedidos, dados.coletas, dados.estoque, depositos) : null, [dados, depositos]);
  const plano = useMemo(() => {
    if (!dados) return null;
    const entradas = Object.fromEntries(setores.map(s => [s.id, pontoEntrada(modulosAtivos(s).map(m => geometriaModulo(s, m.rua, m.modulo)))]));
    // Items another operator is picking right now are left out of this plan.
    const pedidos = travados?.size ? recorte.pedidos.map(p => ({ ...p, itens: p.itens.filter(i => !travados.has(chaveItem(p.id, i.produtoId))) })) : recorte.pedidos;
    const estoque = evitar?.size ? recorte.estoque.filter(e => !evitar.has(chaveEndereco(e.localizacaoId, e.produtoId))) : recorte.estoque;
    return planejarPicking({ ...dados, estoque, pedidos, reservas, escolhidas, setorAberto: setorId, entradas });
  }, [dados, recorte, reservas, setores, setorId, escolhidas, travados, evitar]);
  return { opcoes, separacoes, reservas, concluidos, abertos, ativos, dados, plano, carregando, erro, recarregar, itensDepositos: porDeposito.data ?? [], carregandoDepositos: porDeposito.isLoading, erroDepositos: porDeposito.isError, externos: recorte?.externos ?? [] };
}
