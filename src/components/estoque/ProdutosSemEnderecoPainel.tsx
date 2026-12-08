import { useEffect, useMemo, useState } from "react";
import { Loader2, MapPin, PackagePlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { prepararAlocacao, produtosSemEndereco, type ProdutoSemEndereco } from "@/lib/estoque/produtosSemEndereco";

const POR_PAGINA = 30, TODOS = "todos";
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/** Reads a whole table in pages and fails instead of returning a partial list. */
async function lerTudo<T>(consulta: (inicio: number, fim: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const lista: T[] = [];
  for (let i = 0; ; i += 1000) { const { data, error } = await consulta(i, i + 999); if (error || !data) throw error ?? new Error("Leitura incompleta"); lista.push(...data); if (data.length < 1000) return lista; }
}

interface Props {
  estabelecimentoId: string;
  /** Changes whenever product links are saved, so the list is read again. */
  versao: unknown;
  /** Code of the address selected on the map or list: where the chosen products go. */
  destino?: string;
  salvando: boolean;
  /** Saves the chosen products into the selected address; resolves true when saved. */
  onAlocar: (itens: { produto_id: string; quantidade: number }[]) => Promise<boolean>;
  onTotal?: (total: number) => void;
}

/** Products without an address in any sector: filter, tick one or several, give each a quantity and allocate them to the selected address. */
export function ProdutosSemEnderecoPainel({ estabelecimentoId, versao, destino, salvando, onAlocar, onTotal }: Props) {
  const [produtos, setProdutos] = useState<ProdutoSemEndereco[]>([]), [comEndereco, setComEndereco] = useState<Set<string>>(() => new Set());
  const [grupos, setGrupos] = useState<{ id: string; nome: string }[]>([]);
  const [carregando, setCarregando] = useState(true), [falha, setFalha] = useState(false), [tentativa, setTentativa] = useState(0);
  const [texto, setTexto] = useState(""), [grupo, setGrupo] = useState(TODOS), [exibidos, setExibidos] = useState(POR_PAGINA);
  const [quantidades, setQuantidades] = useState<Record<string, string>>({}), [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true; setCarregando(true); setFalha(false);
    Promise.all([
      lerTudo<ProdutoSemEndereco>((a, b) => supabase.from("produtos").select("id,nome,codigo,unidade,estoque,grupo_id").eq("estabelecimento_id", estabelecimentoId).or("ativo.is.null,ativo.eq.true").order("nome").order("id").range(a, b)),
      lerTudo<{ produto_id: string }>((a, b) => supabase.from("estoque_produto_localizacoes").select("produto_id").eq("estabelecimento_id", estabelecimentoId).order("id").range(a, b)),
      lerTudo<{ id: string; nome: string }>((a, b) => supabase.from("produto_grupos").select("id,nome").eq("estabelecimento_id", estabelecimentoId).order("nome").order("id").range(a, b)),
    ]).then(([lista, vinculos, listaGrupos]) => { if (!ativo) return; setProdutos(lista); setComEndereco(new Set(vinculos.map(v => v.produto_id))); setGrupos(listaGrupos); })
      .catch(() => { if (ativo) setFalha(true); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [estabelecimentoId, versao, tentativa]);

  const semEndereco = useMemo(() => produtosSemEndereco(produtos, comEndereco), [produtos, comEndereco]);
  const filtrados = useMemo(() => produtosSemEndereco(produtos, comEndereco, { texto, grupo: grupo === TODOS ? undefined : grupo }), [produtos, comEndereco, texto, grupo]);
  useEffect(() => { if (!carregando && !falha) onTotal?.(semEndereco.length); }, [semEndereco.length, carregando, falha]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setExibidos(POR_PAGINA), [texto, grupo]);
  // A product that received an address leaves the selection with the list.
  useEffect(() => setQuantidades(q => Object.fromEntries(Object.entries(q).filter(([id]) => !comEndereco.has(id)))), [comEndereco]);

  const selecionados = Object.keys(quantidades).length;
  const marcar = (p: ProdutoSemEndereco, marcado: boolean) => { setErro(""); setQuantidades(q => { const { [p.id]: _fora, ...resto } = q; return marcado ? { ...resto, [p.id]: p.estoque && p.estoque > 0 ? String(p.estoque) : "" } : resto; }); };
  const alocar = async () => {
    const r = prepararAlocacao(quantidades);
    if (r.erro) { setErro(r.erro); return; }
    if (await onAlocar(r.itens!)) { setQuantidades({}); setErro(""); }
  };

  if (carregando && !produtos.length) return <div className="flex items-center gap-2 px-1 py-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Carregando produtos…</div>;
  if (falha) return <div className="space-y-2 px-1 py-2 text-xs"><p className="text-destructive">Não foi possível ler todos os produtos. A lista não é mostrada incompleta.</p><Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setTentativa(t => t + 1)}>Tentar novamente</Button></div>;
  return <div className="min-w-0 space-y-2 py-1 pr-1">
    <Input aria-label="Filtrar produtos sem endereço" className="h-8 text-xs" placeholder="Nome ou código" value={texto} onChange={e => setTexto(e.target.value)} />
    <Select value={grupo} onValueChange={setGrupo}><SelectTrigger aria-label="Grupo de produtos" className="h-8 min-w-0 text-xs"><SelectValue /></SelectTrigger><SelectContent className="max-w-[calc(100vw-2rem)]"><SelectItem value={TODOS}>Todos os grupos</SelectItem>{grupos.map(g => <SelectItem key={g.id} value={g.id}><span className="block max-w-56 truncate">{g.nome}</span></SelectItem>)}</SelectContent></Select>
    <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground"><span>{filtrados.length} de {semEndereco.length} sem endereço</span>{selecionados > 0 && <button type="button" className="underline" onClick={() => { setQuantidades({}); setErro(""); }}>Desmarcar {selecionados}</button>}</div>
    {!filtrados.length ? <p className="px-1 text-[11px] text-muted-foreground">{semEndereco.length ? "Nenhum produto com esse filtro." : "Todos os produtos já têm endereço."}</p>
      : <ul className="space-y-1" aria-label="Produtos sem endereço">{filtrados.slice(0, exibidos).map(p => { const marcado = p.id in quantidades; return <li key={p.id} className={`rounded-lg px-1.5 py-1.5 ${marcado ? "bg-muted/60" : ""}`}>
        <label className="flex cursor-pointer items-start gap-2"><Checkbox className="mt-0.5" checked={marcado} disabled={salvando} onCheckedChange={v => marcar(p, v === true)} aria-label={`Selecionar ${p.nome}`} />
          <span className="min-w-0 flex-1 text-xs"><span className="block break-words">{p.nome}</span><span className="block truncate text-[10px] text-muted-foreground">{p.codigo || "Sem código"} · saldo {numero(p.estoque ?? 0)}{p.unidade ? ` ${p.unidade}` : ""}</span></span></label>
        {marcado && <Input type="number" min={0} step="any" required disabled={salvando} aria-label={`Quantidade de ${p.nome}`} className="ml-6 mt-1 h-8 w-[calc(100%-1.5rem)] text-xs" placeholder="Quantidade (maior que zero)" value={quantidades[p.id]} onChange={e => { setErro(""); setQuantidades(q => ({ ...q, [p.id]: e.target.value })); }} />}
      </li>; })}</ul>}
    {filtrados.length > exibidos && <Button type="button" size="sm" variant="ghost" className="h-7 w-full text-[11px]" onClick={() => setExibidos(n => n + POR_PAGINA)}>Mostrar mais {Math.min(POR_PAGINA, filtrados.length - exibidos)}</Button>}
    {selecionados > 0 && <div className="sticky bottom-0 space-y-1.5 rounded-lg border bg-card p-2">
      <p className="flex items-start gap-1.5 text-[11px]"><MapPin className="mt-px h-3.5 w-3.5 shrink-0 text-primary" /><span className="min-w-0 break-words">{destino ? <>Destino: <strong>{destino}</strong></> : "Selecione no mapa ou na lista o endereço de destino."}</span></p>
      {erro && <p className="text-[11px] text-destructive" role="alert">{erro}</p>}
      <Button type="button" size="sm" className="h-8 w-full text-xs" disabled={!destino || salvando} onClick={alocar}>{salvando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <PackagePlus className="mr-1.5 h-4 w-4" />}Alocar {selecionados} {selecionados === 1 ? "produto" : "produtos"}</Button>
    </div>}
  </div>;
}
