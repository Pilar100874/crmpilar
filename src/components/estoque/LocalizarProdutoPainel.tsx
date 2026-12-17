import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, Loader2, Package, Printer, Search, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { produtosDoPedido, resumoSeparacao, type LinhaProdutoLocalizacao, type ProdutoProcurado } from "@/lib/estoque/localizarProduto";

export interface PedidoLocalizado { id: string; rotulo: string }
interface PedidoOpcao { id: string; etapa: string | null; created_at: string; cliente: string }
interface Props {
  estabelecimentoId: string;
  setorId: string;
  /** Changes whenever links are saved or moved, so the table follows the stock. */
  versao: unknown;
  selecionado?: string;
  /** Kept by the screen so the painted addresses survive closing this panel. */
  produtos: ProdutoProcurado[];
  pedido: PedidoLocalizado | null;
  onProdutos: (produtos: ProdutoProcurado[], pedido: PedidoLocalizado | null) => void;
  onDestacar: (ids: string[]) => void;
  onAbrir: (setorId: string, localizacaoId: string) => void;
  onIniciar: () => void;
}
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const numeroPedido = (id: string) => `#${id.slice(0, 8)}`;

/** Pick several products, or an order, and see each one's quantity per address, its total and the addresses painted on the map. */
export function LocalizarProdutoPainel({ estabelecimentoId, setorId, versao, selecionado, produtos, pedido, onProdutos, onDestacar, onAbrir, onIniciar }: Props) {
  const [modo, setModo] = useState<"produto" | "pedido">(pedido ? "pedido" : "produto");
  const [texto, setTexto] = useState("");
  const [opcoes, setOpcoes] = useState<ProdutoProcurado[]>([]);
  const [pedidos, setPedidos] = useState<PedidoOpcao[] | null>(null);
  const [linhas, setLinhas] = useState<LinhaProdutoLocalizacao[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [carregando, setCarregando] = useState(produtos.length > 0);
  const [erro, setErro] = useState("");
  const [gerandoPicking, setGerandoPicking] = useState(false);
  const [idsCarregados, setIdsCarregados] = useState("");
  const ids = produtos.map(p => p.id).join(",");
  const consultaPedido=useRef(0);
  useEffect(()=>()=>{consultaPedido.current+=1;},[]);

  useEffect(() => {
    const termo = texto.replace(/[%_,()]/g, " ").trim();
    if (modo !== "produto" || termo.length < 2) { setOpcoes([]); setBuscando(false); return; }
    let ativo = true; setBuscando(true);
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.from("produtos").select("id,nome,codigo,unidade").eq("estabelecimento_id", estabelecimentoId)
        .or(`nome.ilike.%${termo}%,codigo.ilike.%${termo}%`).order("nome").limit(8);
      if (!ativo) return;
      setBuscando(false); setErro(error ? "Não foi possível buscar os produtos." : ""); setOpcoes((data as ProdutoProcurado[] | null) || []);
    }, 250);
    return () => { ativo = false; clearTimeout(timer); };
  }, [texto, modo, estabelecimentoId]);

  useEffect(() => {
    if (modo !== "pedido" || pedidos) return;
    let ativo = true; setBuscando(true);
    (async () => {
      const { data, error } = await supabase.from("orcamentos").select("id,etapa,created_at,customers(nome),empresas!orcamentos_empresa_id_fkey(nome_fantasia,nome)")
        .eq("estabelecimento_id", estabelecimentoId).neq("etapa", "perdido").order("created_at", { ascending: false }).limit(200);
      if (!ativo) return;
      setBuscando(false); setErro(error ? "Não foi possível ler os pedidos." : "");
      setPedidos(((data as any[]) || []).map(o => ({ id: o.id, etapa: o.etapa, created_at: o.created_at, cliente: o.empresas?.nome_fantasia || o.empresas?.nome || o.customers?.nome || "Cliente não informado" })));
    })();
    return () => { ativo = false; };
  }, [modo, pedidos, estabelecimentoId]);

  useEffect(() => {
    if (!ids) { setLinhas([]); setIdsCarregados(""); setCarregando(false); return; }
    let ativo = true; setCarregando(true);
    (async () => {
      const data: any[] = [];
      let error: unknown = null;
      for (let inicio = 0; ; inicio += 1000) {
        const pagina = await supabase.from("estoque_produto_localizacoes")
        .select("produto_id,localizacao_id,quantidade,estoque_localizacoes!inner(setor_id,rua,modulo,nivel,posicao,temporaria,estoque_setores!inner(nome,planta_modulos,posicoes,modulos,tipo_armazenagem))")
        .eq("estabelecimento_id", estabelecimentoId).in("produto_id", ids.split(",")).order("id").range(inicio, inicio + 999);
        if (!ativo) return;
        if (pagina.error || !pagina.data) { error = pagina.error ?? new Error("Leitura incompleta"); break; }
        data.push(...pagina.data);
        if (pagina.data.length < 1000) break;
      }
      if (!ativo) return;
      setCarregando(false);
      if (error) { setErro("Não foi possível ler as localizações."); setLinhas([]); setIdsCarregados(""); return; }
      setIdsCarregados(ids);
      setErro("");
      setLinhas(((data as any[]) || []).map(d => ({
        produto_id: d.produto_id, localizacao_id: d.localizacao_id, quantidade: d.quantidade == null ? null : Number(d.quantidade),
        setor_id: d.estoque_localizacoes.setor_id, setor: d.estoque_localizacoes.estoque_setores?.nome || "Depósito",
        endereco: d.estoque_localizacoes, planta: d.estoque_localizacoes.estoque_setores?.planta_modulos ?? undefined, posicoesPorNivel: d.estoque_localizacoes.estoque_setores?.posicoes ?? undefined, modulosPorLinha: d.estoque_localizacoes.estoque_setores?.modulos ?? undefined, tipo: d.estoque_localizacoes.estoque_setores?.tipo_armazenagem ?? undefined,
      })));
    })();
    return () => { ativo = false; };
  }, [ids, estabelecimentoId, versao]);

  const separacao = useMemo(() => resumoSeparacao(produtos, linhas), [produtos, linhas]);
  const idsDoSetor = useMemo(() => [...new Set(linhas.filter(l => l.setor_id === setorId).map(l => l.localizacao_id))], [linhas, setorId]);
  useEffect(() => { if (!ids) onDestacar([]); else if (!carregando) onDestacar(idsDoSetor); }, [idsDoSetor, ids, carregando]);
  const outrosSetores = linhas.some(l => l.setor_id !== setorId);
  const filtroPedido = texto.toLocaleLowerCase("pt-BR").trim();
  const pedidosVisiveis = (pedidos || []).filter(p => !filtroPedido || `${numeroPedido(p.id)} ${p.cliente}`.toLocaleLowerCase("pt-BR").includes(filtroPedido)).slice(0, 12);

  const adicionar = (p: ProdutoProcurado) => { onProdutos(pedido ? [p] : produtos.some(x => x.id === p.id) ? produtos : [...produtos, p], null); setTexto(""); };
  const remover = (id: string) => onProdutos(produtos.filter(p => p.id !== id), produtos.length > 1 ? pedido : null);
  async function imprimirPicking() {
    if (carregando || buscando || erro || idsCarregados !== ids || !produtos.length) return;
    setGerandoPicking(true);
    try {
      const { gerarPdfPicking } = await import("@/lib/estoque/impressaoPicking");
      gerarPdfPicking(produtos, linhas, pedido).save(`separacao-${pedido ? pedido.id.slice(0, 8) : "produtos"}.pdf`);
      toast.success("Lista de separação gerada em PDF.");
    } catch { toast.error("Não foi possível gerar a lista de separação."); }
    finally { setGerandoPicking(false); }
  }
  async function escolherPedido(p: PedidoOpcao) {
    onIniciar();
    const consulta=++consultaPedido.current;
    setBuscando(true);
    const { data, error } = await supabase.from("orcamento_itens").select("quantidade,produtos(id,nome,codigo,unidade)").eq("orcamento_id", p.id).limit(1000);
    if(consulta!==consultaPedido.current)return;
    setBuscando(false);
    if (error) { setErro("Não foi possível ler os itens do pedido."); return; }
    const itens = produtosDoPedido(((data as any[]) || []).map(i => ({ produto: i.produtos, quantidade: i.quantidade })));
    setErro(itens.length ? "" : "Este pedido não tem produtos."); setTexto("");
    onProdutos(itens, itens.length ? { id: p.id, rotulo: `Pedido ${numeroPedido(p.id)} · ${p.cliente}` } : null);
  }

  return <div className="space-y-2 py-1 pr-1">
    <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted/60 p-0.5" role="group" aria-label="Localizar por">
      {([["produto", "Produtos", Package], ["pedido", "Pedido", ClipboardList]] as const).map(([id, nome, Icone]) => <Button key={id} type="button" size="sm" className="h-7 text-xs" variant={modo === id ? "secondary" : "ghost"} aria-pressed={modo === id} onClick={() => { onIniciar(); if(modo!==id){consultaPedido.current+=1;onProdutos([],null);setLinhas([]);setBuscando(false);} setModo(id); setTexto(""); setErro(""); }}><Icone className="mr-1.5 h-3.5 w-3.5" />{nome}</Button>)}
    </div>
    <div className="relative">
      <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input className="h-8 border-0 bg-muted/60 pl-7 text-xs shadow-sm" aria-label={modo === "produto" ? "Nome ou código do produto" : "Número do pedido ou cliente"} placeholder={modo === "produto" ? "Nome ou código do produto..." : "Número do pedido ou cliente..."}
        value={texto} onFocus={onIniciar} onChange={e => {onIniciar();setTexto(e.target.value);}} onKeyDown={e => { if (e.key !== "Enter") return; if (modo === "produto" && opcoes[0]) adicionar(opcoes[0]); else if (modo === "pedido" && pedidosVisiveis.length === 1) void escolherPedido(pedidosVisiveis[0]); }} />
    </div>
    {erro && <p role="alert" className="px-1 text-[11px] text-destructive">{erro}</p>}
    {buscando && <p className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Buscando...</p>}
    {modo === "produto" && !buscando && texto.trim().length >= 2 && !opcoes.length && !erro && <p className="px-1 text-[11px] text-muted-foreground">Nenhum produto encontrado.</p>}
    {modo === "produto" && opcoes.map(o => <Button key={o.id} type="button" variant="ghost" disabled={!pedido && produtos.some(p => p.id === o.id)} className="h-auto w-full justify-start whitespace-normal rounded-lg px-2 py-1.5 text-left" onClick={() => adicionar(o)}>
      <span className="min-w-0"><span className="block break-words text-xs">{o.nome}</span><span className="block truncate text-[10px] text-muted-foreground">{o.codigo || "Sem código"}{!pedido && produtos.some(p => p.id === o.id) ? " · já na lista" : ""}</span></span>
    </Button>)}
    {modo === "pedido" && !pedido && pedidos && !buscando && (pedidosVisiveis.length ? pedidosVisiveis.map(p => <Button key={p.id} type="button" variant="ghost" className="h-auto w-full justify-start whitespace-normal rounded-lg px-2 py-1.5 text-left" onClick={() => void escolherPedido(p)}>
      <span className="min-w-0"><span className="block break-words text-xs">{numeroPedido(p.id)} · {p.cliente}</span><span className="block truncate text-[10px] text-muted-foreground">{new Date(p.created_at).toLocaleDateString("pt-BR")}{p.etapa ? ` · ${p.etapa}` : ""}</span></span>
    </Button>) : <p className="px-1 text-[11px] text-muted-foreground">Nenhum pedido encontrado.</p>)}

    {!!produtos.length && <div className="min-w-0 space-y-2">
      <div className="flex items-start justify-between gap-2 px-1">
        <p className="min-w-0 break-words text-[11px] font-semibold">{pedido ? pedido.rotulo : `${produtos.length} ${produtos.length === 1 ? "produto selecionado" : "produtos selecionados"}`}</p>
        <Button type="button" variant="ghost" size="sm" className="h-6 shrink-0 px-1.5 text-[10px]" onClick={() => onProdutos([], null)}>Limpar</Button>
      </div>
      <Button type="button" size="sm" variant="outline" className="h-8 w-full text-xs" disabled={gerandoPicking || carregando || buscando || !!erro || idsCarregados !== ids} onClick={imprimirPicking}>
        {gerandoPicking ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Printer className="mr-1.5 h-4 w-4" />}Imprimir separação (PDF)
      </Button>
      {carregando && <p className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Carregando localizações...</p>}
      {!carregando && separacao.map(s => <div key={s.produto.id} className="min-w-0 rounded-lg bg-muted/50 p-2">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1"><p className="break-words text-xs font-semibold">{s.produto.nome}</p><p className="truncate text-[10px] text-muted-foreground">{s.produto.codigo || "Sem código"}</p></div>
          <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" aria-label={`Remover ${s.produto.nome} da busca`} onClick={() => remover(s.produto.id)}><X className="h-3 w-3" /></Button>
        </div>
        {s.produto.necessario != null && <p className={`mt-1 rounded-md px-1.5 py-1 text-[11px] font-medium ${s.falta > 0 ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>Separar {numero(s.produto.necessario)}{s.produto.unidade ? ` ${s.produto.unidade}` : ""}{s.falta > 0 ? ` · faltam ${numero(s.falta)} nos endereços` : " · disponível"}</p>}
        {!s.linhas.length ? <p className="py-1.5 text-[11px] text-muted-foreground">Este produto não está em nenhum endereço.</p>
          : <table className="mt-1.5 w-full table-fixed text-[11px]" aria-label={`Quantidade por localização de ${s.produto.nome}`}>
            <thead><tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground"><th className="py-1 font-medium">Localização</th><th className="w-20 py-1 text-right font-medium">Quantidade</th></tr></thead>
            <tbody>{s.linhas.map(l => <tr key={l.localizacao_id} className={`cursor-pointer border-b border-border/50 hover:bg-accent ${selecionado === l.localizacao_id ? "bg-accent" : ""}`} tabIndex={0} title="Ver este endereço no mapa"
              onClick={() => onAbrir(l.setor_id, l.localizacao_id)} onKeyDown={e => { if (e.key === "Enter") onAbrir(l.setor_id, l.localizacao_id); }}>
              <td className="py-1.5 pr-1"><span className="flex min-w-0 items-center gap-1.5"><span className={`h-2 w-2 shrink-0 rounded-sm ${l.setor_id === setorId ? "bg-galpao-localizado" : "border border-muted-foreground"}`} /><span className="min-w-0"><span className="block break-words">{l.codigo}</span>{outrosSetores && <span className="block truncate text-[10px] text-muted-foreground">Depósito {l.setor}</span>}</span></span></td>
              <td className="py-1.5 text-right tabular-nums">{l.quantidade != null && l.quantidade > 0 ? numero(l.quantidade) : <span className="text-muted-foreground">sem quantidade</span>}</td>
            </tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td className="py-1.5">Total · {s.linhas.length} {s.linhas.length === 1 ? "endereço" : "endereços"}</td><td className="py-1.5 text-right tabular-nums">{numero(s.total)}{s.produto.unidade ? ` ${s.produto.unidade}` : ""}</td></tr></tfoot>
          </table>}
        {s.semQuantidade > 0 && <p className="pt-1 text-[10px] text-muted-foreground">{s.semQuantidade} {s.semQuantidade === 1 ? "endereço sem quantidade registrada não entra" : "endereços sem quantidade registrada não entram"} no total.</p>}
      </div>)}
      {!carregando && outrosSetores && <p className="px-1 text-[10px] text-muted-foreground">O mapa pinta os endereços do depósito aberto; clique numa linha para ir ao depósito dela.</p>}
    </div>}
  </div>;
}
