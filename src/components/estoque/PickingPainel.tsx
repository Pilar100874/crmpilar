import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, MapPin, PackageCheck, Route, Search, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { carregarTodosPaginado } from "@/lib/estoque/contexto";
import { POSICAO_CHAO_INICIAL, codigoLocalizacao, ehChaoFixo, ehVagaChao, geometriaModulo, geometriaPosicao, modulosAtivos, vagaDeSeparacao, type SetorEstoque } from "@/lib/estoque/localizacoes";
import { coletasPorPedido, letraPedido, planejarPicking, pontoEntrada, vagasPorProximidade, type ColetaFeita, type EstoqueEndereco, type ParadaPicking, type PedidoPicking, type Ponto, type VagaSeparacao } from "@/lib/estoque/picking";
import { obstaculosDoSetor, type Obstaculo } from "@/lib/estoque/rotaPicking";
import { rotuloEstagio } from "@/lib/orcamento/estagiosPedido";

/** Stages in which an order is released for picking (the confirm function checks the same list). */
export const ETAPAS_PICKING = ["pedido", "a_faturar"] as const;
export interface TrajetoPicking { ids: string[]; pontos: Ponto[] }
interface PedidoOpcao { id: string; etapa: string | null; created_at: string; cliente: string }
interface Separacao { id: string; orcamento_id: string; vaga_id: string | null; status: string }
interface Dados { pedidos: PedidoPicking[]; coletas: ColetaFeita[]; estoque: EstoqueEndereco[]; vagas: VagaSeparacao[]; /** Sector → racks and floor slots the walk goes around. */ obstaculos: Record<string, Obstaculo[]> }
interface Props {
  estabelecimentoId: string;
  setorId: string;
  setores: SetorEstoque[];
  /** Changes whenever links are saved or moved, so the plan follows the stock. */
  versao: unknown;
  selecionado?: string;
  onIniciar: () => void;
  onTrajeto: (trajeto: TrajetoPicking | null) => void;
  onAbrir: (setorId: string, localizacaoId: string) => void;
  /** Reloads the map after a confirmed pick moved material to a picking slot. */
  onAtualizar: () => void;
}
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const numeroPedido = (id: string) => `#${id.slice(0, 8)}`;
const metros = (valor: number) => `${Math.round(valor).toLocaleString("pt-BR")} m`;
const curto = (codigo: string) => codigo.replace("CHÃO · ", "");
const emLotes = <T,>(lista: T[], tamanho = 100) => Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));

/** Picks one or several orders together: shortest walk through the addresses, the order of every item and the picking slot it goes to. */
export function PickingPainel({ estabelecimentoId, setorId, setores, versao, selecionado, onIniciar, onTrajeto, onAbrir, onAtualizar }: Props) {
  const [texto, setTexto] = useState("");
  const [opcoes, setOpcoes] = useState<PedidoOpcao[] | null>(null);
  const [separacoes, setSeparacoes] = useState<Separacao[]>([]);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [recarga, setRecarga] = useState(0);
  const [confirmando, setConfirmando] = useState("");
  const [encerrar, setEncerrar] = useState<string | null>(null);
  // Order → picking slot the user chose instead of the suggested (closest) one.
  const [escolhidas, setEscolhidas] = useState<Record<string, string>>({});

  useEffect(() => {
    let ativo = true;
    (async () => {
      const { data, error } = await supabase.from("orcamentos").select("id,etapa,created_at,customers(nome),empresas!orcamentos_empresa_id_fkey(nome_fantasia,nome)")
        .eq("estabelecimento_id", estabelecimentoId).in("etapa", [...ETAPAS_PICKING]).order("created_at", { ascending: false }).limit(200);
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
      setSeparacoes([...todas.values()]); setOpcoes(lista);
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
        const itens = await carregarTodosPaginado<any>((a, b) => supabase.from("orcamento_itens").select("id,orcamento_id,quantidade,produtos(id,nome,codigo,unidade)").in("orcamento_id", ids).order("id").range(a, b));
        const pedidos: PedidoPicking[] = ids.map(id => {
          const o = abertos.find(p => p.id === id);
          return { id, rotulo: `${numeroPedido(id)} · ${o?.cliente ?? ""}`, itens: itens.filter(i => i.orcamento_id === id && i.produtos).map(i => ({ produtoId: i.produtos.id, nome: i.produtos.nome, codigo: i.produtos.codigo, unidade: i.produtos.unidade, quantidade: Number(i.quantidade) || 0 })) };
        });
        const doPedido = separacoes.filter(s => ids.includes(s.orcamento_id));
        const coletas: ColetaFeita[] = [];
        for (const lote of emLotes(doPedido.map(s => s.id))) {
          const linhas = await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_separacao_coletas").select("id,separacao_id,produto_id,quantidade").in("separacao_id", lote).order("id").range(a, b));
          coletas.push(...linhas.map(c => ({ pedidoId: doPedido.find(s => s.id === c.separacao_id)!.orcamento_id, produtoId: c.produto_id, quantidade: Number(c.quantidade) || 0 })));
        }
        const produtoIds = [...new Set(pedidos.flatMap(p => p.itens.map(i => i.produtoId)))];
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
        const reservadas = new Set(separacoes.filter(s => s.status === "em_separacao" && s.vaga_id).map(s => s.vaga_id));
        const vagas: VagaSeparacao[] = fixas.map(l => {
          const config = configs.get(l.setor_id)!, g = geometriaPosicao(config, l);
          return { id: l.id, setorId: config.id, setor: config.nome, codigo: codigoLocalizacao(l, config), x: g.x, z: g.z, livre: !ocupadas.has(l.id) && !reservadas.has(l.id) };
        });
        if (!ativo) return;
        setErro(""); setDados({ pedidos, coletas, estoque, vagas, obstaculos });
      } catch { if (ativo) { setErro("Não foi possível montar o trajeto. Tente novamente."); setDados(null); } }
      finally { if (ativo) setCarregando(false); }
    })();
    return () => { ativo = false; };
  }, [chave, estabelecimentoId, versao, separacoes, configs]);

  const plano = useMemo(() => {
    if (!dados) return null;
    const reservas = Object.fromEntries(separacoes.filter(s => s.status === "em_separacao").map(s => [s.orcamento_id, s.vaga_id]));
    const entradas = Object.fromEntries(setores.map(s => [s.id, pontoEntrada(modulosAtivos(s).map(m => geometriaModulo(s, m.rua, m.modulo)))]));
    return planejarPicking({ ...dados, reservas, escolhidas, setorAberto: setorId, entradas });
  }, [dados, separacoes, setores, setorId, escolhidas]);

  // The open sector's stops and picking slots are painted and the walk is drawn on its map.
  const trajeto = useMemo<TrajetoPicking | null>(() => {
    if (!plano || !dados) return null;
    const vagasDoSetor = dados.vagas.filter(v => v.setorId === setorId && Object.values(plano.vagas).includes(v.id)).map(v => v.id);
    return { ids: [...plano.paradas.filter(p => p.setorId === setorId).map(p => p.localizacaoId), ...vagasDoSetor], pontos: plano.caminhos[setorId] ?? [] };
  }, [plano, dados, setorId]);
  const chaveTrajeto = JSON.stringify(trajeto);
  useEffect(() => { onTrajeto(trajeto); }, [chaveTrajeto]);

  const proximas = useMemo(() => coletasPorPedido(plano?.paradas ?? []), [plano]);
  const letra = (pedidoId: string) => letraPedido(ativos.indexOf(pedidoId));
  const produto = (pedidoId: string, produtoId: string) => dados?.pedidos.find(p => p.id === pedidoId)?.itens.find(i => i.produtoId === produtoId);
  const vagaDe = (pedidoId: string) => dados?.vagas.find(v => v.id === plano?.vagas[pedidoId]);
  const separacaoDe = (pedidoId: string) => separacoes.find(s => s.orcamento_id === pedidoId && s.status === "em_separacao");
  const alternar = (id: string) => { onIniciar(); setEscolhidos(a => a.includes(id) ? a.filter(x => x !== id) : [...a, id]); };

  async function confirmar(parada: ParadaPicking) {
    if (!plano) return;
    setConfirmando(parada.localizacaoId);
    // Items of an order that has no picking slot yet stay in the plan for later.
    const linhas = parada.linhas.filter(l => plano.vagas[l.pedidoId]);
    let feitas = 0;
    try {
      for (const l of linhas) {
        const { error } = await supabase.rpc("estoque_confirmar_coleta", { p_orcamento: l.pedidoId, p_produto: l.produtoId, p_origem: parada.localizacaoId, p_quantidade: l.quantidade, p_vaga: plano.vagas[l.pedidoId] ?? undefined });
        if (error) throw error;
        feitas++;
      }
      toast.success(`Coleta de ${parada.codigo} confirmada. Material levado para a vaga de separação.`);
    } catch (e) {
      toast.error(`${feitas} de ${linhas.length} itens coletados. ${e && typeof e === "object" && "message" in e ? String(e.message) : "Tente novamente."}`);
    } finally { setConfirmando(""); setRecarga(v => v + 1); onAtualizar(); }
  }
  async function encerrarSeparacao() {
    const id = encerrar; setEncerrar(null);
    const separacao = id && separacaoDe(id); if (!separacao) return;
    const { error } = await supabase.from("estoque_separacoes").update({ status: "concluida", concluida_em: new Date().toISOString() }).eq("id", separacao.id);
    if (error) { toast.error("Não foi possível encerrar a separação."); return; }
    toast.success("Separação encerrada."); setRecarga(v => v + 1);
  }

  const filtro = texto.toLocaleLowerCase("pt-BR").trim();
  const visiveis = abertos.filter(p => ativos.includes(p.id) || !filtro || `${numeroPedido(p.id)} ${p.cliente}`.toLocaleLowerCase("pt-BR").includes(filtro)).slice(0, 30);
  const semVaga = plano ? ativos.filter(id => !plano.vagas[id]) : [];
  const economia = plano ? plano.distanciaSeparada - plano.distancia : 0;

  return <div className="space-y-2 py-1 pr-1">
    <div className="relative">
      <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input className="h-8 border-0 bg-muted/60 pl-7 text-xs shadow-sm" aria-label="Número do pedido ou cliente" placeholder="Número do pedido ou cliente..." value={texto} onChange={e => setTexto(e.target.value)} />
    </div>
    {erro && <p role="alert" className="px-1 text-[11px] text-destructive">{erro}</p>}
    {!opcoes && <p className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Buscando pedidos...</p>}
    {opcoes && !abertos.length && !erro && <p className="px-1 text-[11px] text-muted-foreground">Nenhum pedido liberado para separar. Entram aqui os pedidos em Pedido e A faturar.</p>}
    {opcoes && !!abertos.length && <p className="px-1 text-[10px] text-muted-foreground">Marque um ou mais pedidos para separar juntos.</p>}
    {visiveis.map(p => { const marcado = ativos.includes(p.id), separacao = separacaoDe(p.id); return <label key={p.id} className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-accent ${marcado ? "bg-accent" : ""}`}>
      <Checkbox className="mt-0.5" checked={marcado} onCheckedChange={() => alternar(p.id)} aria-label={`Separar pedido ${numeroPedido(p.id)} de ${p.cliente}`} />
      <span className="min-w-0 flex-1"><span className="block break-words text-xs">{marcado && <span className="mr-1 rounded bg-primary px-1 text-[10px] font-bold text-primary-foreground">{letra(p.id)}</span>}{numeroPedido(p.id)} · {p.cliente}</span>
        <span className="block text-[10px] text-muted-foreground">{new Date(p.created_at).toLocaleDateString("pt-BR")} · {rotuloEstagio(p.etapa)}{separacao ? " · em separação" : ""}</span></span>
    </label>; })}
    {opcoes && concluidos.size > 0 && <p className="px-1 text-[10px] text-muted-foreground">{concluidos.size} {concluidos.size === 1 ? "pedido já separado não aparece" : "pedidos já separados não aparecem"} na lista.</p>}

    {carregando && <p className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Montando o trajeto...</p>}
    {plano && dados && !carregando && <div className="min-w-0 space-y-2">
      <div className="rounded-lg bg-primary/10 p-2 text-[11px]">
        <p className="flex items-center gap-1.5 font-semibold text-primary"><Route className="h-3.5 w-3.5 shrink-0" />{plano.paradas.length} {plano.paradas.length === 1 ? "parada" : "paradas"} · cerca de {metros(plano.distancia)}</p>
        {economia >= 1 && <p className="pt-0.5 text-muted-foreground">{metros(economia)} a menos do que separar um pedido por vez.</p>}
        {!plano.paradas.length && <p className="pt-0.5 text-muted-foreground">Nada a coletar: não há material destes pedidos nos endereços.</p>}
      </div>
      <div className="rounded-lg bg-muted/50 p-2">
        <p className="pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Vaga de separação de cada pedido</p>
        {ativos.map(id => { const v = vagaDe(id), separacao = separacaoDe(id); return <div key={id} className="flex items-center gap-1.5 py-0.5 text-[11px]">
          <span className="shrink-0 rounded bg-primary px-1 text-[10px] font-bold text-primary-foreground">{letra(id)}</span>
          <span className="min-w-0 flex-1 truncate">{numeroPedido(id)}</span>
          {!v ? <span className="shrink-0 font-medium text-destructive">sem vaga livre</span>
            // A slot already reserved for the order holds its material, so it can no longer change.
            : separacao ? <span className="shrink-0 font-semibold">{curto(v.codigo)}{v.setorId !== setorId ? ` · ${v.setor}` : ""}</span>
            : (() => { const outras = new Set(ativos.filter(x => x !== id).map(x => plano.vagas[x])), opcoes = vagasPorProximidade(dados.vagas, proximas[id] ?? [], setorId).filter(o => !outras.has(o.id));
              return <Select value={v.id} onValueChange={valor => setEscolhidas(a => ({ ...a, [id]: valor }))}>
                <SelectTrigger className="h-7 w-auto min-w-0 max-w-[60%] shrink-0 gap-1 px-2 text-[11px] font-semibold" aria-label={`Vaga de separação do pedido ${numeroPedido(id)}`}><SelectValue>{curto(v.codigo)}{v.setorId !== setorId ? ` · ${v.setor}` : ""}</SelectValue></SelectTrigger>
                <SelectContent>{opcoes.map((o, n) => <SelectItem key={o.id} value={o.id} className="text-xs">{curto(o.codigo)}{o.setorId !== setorId ? ` · ${o.setor}` : ""}{n === 0 ? " · mais próxima" : ""}</SelectItem>)}</SelectContent>
              </Select>; })()}
          {v && <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" title="Ver a vaga no mapa" aria-label={`Ver a vaga do pedido ${numeroPedido(id)} no mapa`} onClick={() => onAbrir(v.setorId, v.id)}><MapPin className="h-3 w-3" /></Button>}
          {separacao && <Button type="button" variant="ghost" size="sm" className="h-6 shrink-0 px-1.5 text-[10px]" onClick={() => setEncerrar(id)}>Encerrar</Button>}
        </div>; })}
        {ativos.some(id => vagaDe(id) && !separacaoDe(id)) && <p className="pt-1 text-[10px] text-muted-foreground">O sistema sugere a vaga livre mais próxima da coleta; troque na lista se quiser outra.</p>}
        {semVaga.length > 0 && <p role="alert" className="flex gap-1.5 pt-1 text-[10px] text-destructive"><TriangleAlert className="h-3 w-3 shrink-0" />{dados.vagas.length ? "Todas as vagas de separação estão ocupadas. Libere uma vaga para coletar estes pedidos." : "Nenhuma vaga fixa está marcada como separação. Marque no Editar, nas propriedades da vaga fixa."}</p>}
      </div>
      {plano.faltas.length > 0 && <div role="alert" className="rounded-lg bg-destructive/10 p-2 text-[11px] text-destructive">
        <p className="font-semibold">Falta material nos endereços</p>
        {plano.faltas.map(f => { const p = produto(f.pedidoId, f.produtoId); return <p key={`${f.pedidoId}${f.produtoId}`} className="break-words">Pedido {letra(f.pedidoId)} · {p?.nome}: faltam {numero(f.quantidade)}{p?.unidade ? ` ${p.unidade}` : ""}</p>; })}
      </div>}
      {plano.paradas.map((parada, i) => { const semVagaNaParada = parada.linhas.filter(l => !plano.vagas[l.pedidoId]).length, bloqueada = semVagaNaParada === parada.linhas.length; return <div key={parada.localizacaoId} className={`min-w-0 rounded-lg border p-2 ${selecionado === parada.localizacaoId ? "border-primary bg-accent" : "border-transparent bg-muted/50"}`}>
        <button type="button" className="flex w-full items-center gap-2 text-left" title="Ver este endereço no mapa" onClick={() => onAbrir(parada.setorId, parada.localizacaoId)}>
          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-bold text-background">{i + 1}</span>
          <span className="min-w-0 flex-1"><span className="block break-words text-xs font-semibold">{parada.codigo}</span>{parada.setorId !== setorId && <span className="block truncate text-[10px] text-muted-foreground">Setor {parada.setor}</span>}</span>
          {i === 0 && <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">Próxima</span>}
        </button>
        <ul className="mt-1.5 space-y-1">{parada.linhas.map(l => { const p = produto(l.pedidoId, l.produtoId), v = vagaDe(l.pedidoId); return <li key={`${l.pedidoId}${l.produtoId}`} className="flex items-start gap-1.5 text-[11px]">
          <span className="mt-0.5 shrink-0 rounded bg-primary px-1 text-[10px] font-bold text-primary-foreground" title={`Pedido ${numeroPedido(l.pedidoId)}`}>{letra(l.pedidoId)}</span>
          <span className="min-w-0 flex-1"><span className="block break-words"><strong>{numero(l.quantidade)}{p?.unidade ? ` ${p.unidade}` : ""}</strong> · {p?.nome}</span>
            <span className="block text-[10px] text-muted-foreground">Pedido {numeroPedido(l.pedidoId)} → colocar em {v ? curto(v.codigo) : "— sem vaga"}</span></span>
        </li>; })}</ul>
        <Button type="button" size="sm" className="mt-2 h-8 w-full text-xs" disabled={!!confirmando || bloqueada} onClick={() => void confirmar(parada)}>
          {confirmando === parada.localizacaoId ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />}Confirmar coleta
        </Button>
        {semVagaNaParada > 0 && <p className="pt-1 text-[10px] text-destructive">{bloqueada ? "Sem vaga de separação para os pedidos desta parada." : "Os itens de pedido sem vaga ficam para depois."}</p>}
      </div>; })}
      {plano.paradas.some(p => p.setorId !== setorId) && <p className="px-1 text-[10px] text-muted-foreground">O mapa mostra o trajeto do setor aberto; clique numa parada para ir ao setor dela.</p>}
      <p className="flex gap-1.5 px-1 text-[10px] text-muted-foreground"><PackageCheck className="h-3 w-3 shrink-0" />Ao confirmar, o material sai do endereço e passa para a vaga de separação do pedido.</p>
    </div>}
    <AlertDialog open={!!encerrar} onOpenChange={aberto => { if (!aberto) setEncerrar(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Encerrar a separação deste pedido?</AlertDialogTitle><AlertDialogDescription>O pedido sai da lista de separação e não poderá mais receber coletas. O material já colocado na vaga continua lá até ser retirado.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction onClick={() => void encerrarSeparacao()}>Encerrar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
