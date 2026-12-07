import { useEffect, useMemo, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resumoProdutoLocalizacoes, type LinhaProdutoLocalizacao } from "@/lib/estoque/localizarProduto";

export interface ProdutoLocalizado { id: string; nome: string; codigo: string | null; unidade: string | null }
interface Props {
  estabelecimentoId: string;
  setorId: string;
  /** Changes whenever links are saved or moved, so the table follows the stock. */
  versao: unknown;
  selecionado?: string;
  /** Kept by the screen so the painted addresses survive closing this panel. */
  produto: ProdutoLocalizado | null;
  onProduto: (produto: ProdutoLocalizado | null) => void;
  onDestacar: (ids: string[]) => void;
  onAbrir: (setorId: string, localizacaoId: string) => void;
}
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/** Type a product name or code, get its quantity per address with the total, and paint those addresses on the map. */
export function LocalizarProdutoPainel({ estabelecimentoId, setorId, versao, selecionado, produto, onProduto: setProduto, onDestacar, onAbrir }: Props) {
  const [texto, setTexto] = useState("");
  const [opcoes, setOpcoes] = useState<ProdutoLocalizado[]>([]);
  const [linhas, setLinhas] = useState<LinhaProdutoLocalizacao[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [carregando, setCarregando] = useState(!!produto);
  const [erro, setErro] = useState("");

  useEffect(() => {
    const termo = texto.replace(/[%_,()]/g, " ").trim();
    if (produto || termo.length < 2) { setOpcoes([]); setBuscando(false); return; }
    let ativo = true; setBuscando(true);
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.from("produtos").select("id,nome,codigo,unidade").eq("estabelecimento_id", estabelecimentoId)
        .or(`nome.ilike.%${termo}%,codigo.ilike.%${termo}%`).order("nome").limit(8);
      if (!ativo) return;
      setBuscando(false); setErro(error ? "Não foi possível buscar os produtos." : ""); setOpcoes((data as ProdutoLocalizado[] | null) || []);
    }, 250);
    return () => { ativo = false; clearTimeout(timer); };
  }, [texto, produto, estabelecimentoId]);

  useEffect(() => {
    if (!produto) { setLinhas([]); return; }
    let ativo = true; setCarregando(true);
    (async () => {
      const { data, error } = await supabase.from("estoque_produto_localizacoes")
        .select("localizacao_id,quantidade,estoque_localizacoes!inner(setor_id,rua,modulo,nivel,posicao,temporaria,estoque_setores!inner(nome))")
        .eq("estabelecimento_id", estabelecimentoId).eq("produto_id", produto.id).limit(1000);
      if (!ativo) return;
      setCarregando(false);
      if (error) { setErro("Não foi possível ler as localizações do produto."); setLinhas([]); return; }
      setErro("");
      setLinhas(((data as any[]) || []).map(d => ({
        localizacao_id: d.localizacao_id, quantidade: d.quantidade == null ? null : Number(d.quantidade),
        setor_id: d.estoque_localizacoes.setor_id, setor: d.estoque_localizacoes.estoque_setores?.nome || "Setor",
        endereco: d.estoque_localizacoes,
      })));
    })();
    return () => { ativo = false; };
  }, [produto, estabelecimentoId, versao]);

  const resumo = useMemo(() => resumoProdutoLocalizacoes(linhas), [linhas]);
  const idsDoSetor = useMemo(() => linhas.filter(l => l.setor_id === setorId).map(l => l.localizacao_id), [linhas, setorId]);
  useEffect(() => { if (!produto) onDestacar([]); else if (!carregando) onDestacar(idsDoSetor); }, [idsDoSetor, produto, carregando]);
  const variosSetores = new Set(resumo.linhas.map(l => l.setor_id)).size > 1 || resumo.linhas.some(l => l.setor_id !== setorId);
  const limpar = () => { setProduto(null); setTexto(""); setOpcoes([]); setErro(""); };

  return <div className="space-y-2 py-1 pr-1">
    <div className="relative">
      <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input className="h-8 border-0 bg-muted/60 pl-7 pr-8 text-xs shadow-sm" aria-label="Nome ou código do produto" placeholder="Nome ou código do produto..."
        value={produto ? produto.nome : texto} onChange={e => { setProduto(null); setTexto(e.target.value); }}
        onKeyDown={e => { if (e.key === "Enter" && !produto && opcoes[0]) setProduto(opcoes[0]); }} />
      {(texto || produto) && <Button type="button" variant="ghost" size="icon" className="absolute right-0.5 top-1/2 h-7 w-7 -translate-y-1/2" aria-label="Limpar produto localizado" onClick={limpar}><X className="h-3.5 w-3.5" /></Button>}
    </div>
    {erro && <p role="alert" className="px-1 text-[11px] text-destructive">{erro}</p>}
    {!produto && buscando && <p className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Buscando produtos...</p>}
    {!produto && !buscando && texto.trim().length >= 2 && !opcoes.length && !erro && <p className="px-1 text-[11px] text-muted-foreground">Nenhum produto encontrado.</p>}
    {!produto && opcoes.map(o => <Button key={o.id} type="button" variant="ghost" className="h-auto w-full justify-start whitespace-normal rounded-lg px-2 py-1.5 text-left" onClick={() => setProduto(o)}>
      <span className="min-w-0"><span className="block break-words text-xs">{o.nome}</span><span className="block truncate text-[10px] text-muted-foreground">{o.codigo || "Sem código"}</span></span>
    </Button>)}
    {produto && <div className="min-w-0 rounded-lg bg-muted/50 p-2">
      <p className="break-words text-xs font-semibold">{produto.nome}</p>
      <p className="truncate text-[10px] text-muted-foreground">{produto.codigo || "Sem código"}</p>
      {carregando ? <p className="flex items-center gap-1.5 py-2 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Carregando localizações...</p>
        : !resumo.linhas.length ? <p className="py-2 text-[11px] text-muted-foreground">Este produto não está em nenhum endereço.</p>
        : <table className="mt-2 w-full table-fixed text-[11px]" aria-label="Quantidade por localização">
          <thead><tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground"><th className="py-1 font-medium">Localização</th><th className="w-20 py-1 text-right font-medium">Quantidade</th></tr></thead>
          <tbody>{resumo.linhas.map(l => <tr key={l.localizacao_id} className={`cursor-pointer border-b border-border/50 hover:bg-accent ${selecionado === l.localizacao_id ? "bg-accent" : ""}`} tabIndex={0} title="Ver este endereço no mapa"
            onClick={() => onAbrir(l.setor_id, l.localizacao_id)} onKeyDown={e => { if (e.key === "Enter") onAbrir(l.setor_id, l.localizacao_id); }}>
            <td className="py-1.5 pr-1"><span className="flex min-w-0 items-center gap-1.5"><span className={`h-2 w-2 shrink-0 rounded-sm ${l.setor_id === setorId ? "bg-galpao-localizado" : "border border-muted-foreground"}`} /><span className="min-w-0"><span className="block break-words">{l.codigo}</span>{variosSetores && <span className="block truncate text-[10px] text-muted-foreground">Setor {l.setor}</span>}</span></span></td>
            <td className="py-1.5 text-right tabular-nums">{l.quantidade != null && l.quantidade > 0 ? numero(l.quantidade) : <span className="text-muted-foreground">sem quantidade</span>}</td>
          </tr>)}</tbody>
          <tfoot><tr className="font-semibold"><td className="py-1.5">Total · {resumo.linhas.length} {resumo.linhas.length === 1 ? "endereço" : "endereços"}</td><td className="py-1.5 text-right tabular-nums">{numero(resumo.total)}{produto.unidade ? ` ${produto.unidade}` : ""}</td></tr></tfoot>
        </table>}
      {!carregando && resumo.semQuantidade > 0 && <p className="pt-1 text-[10px] text-muted-foreground">{resumo.semQuantidade} {resumo.semQuantidade === 1 ? "endereço está" : "endereços estão"} sem quantidade registrada e não {resumo.semQuantidade === 1 ? "entra" : "entram"} no total.</p>}
      {!carregando && variosSetores && <p className="pt-1 text-[10px] text-muted-foreground">O mapa pinta os endereços do setor aberto; clique numa linha para ir ao setor dela.</p>}
    </div>}
  </div>;
}
