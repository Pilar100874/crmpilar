import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Box, Loader2, MapPin, Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { carregarTodosPaginado } from "@/lib/estoque/contexto";
import { codigoLocalizacao, geometriaPosicao, type SetorEstoque } from "@/lib/estoque/localizacoes";
import { partesEndereco } from "@/lib/estoque/travasSeparacao";
import { Mapa3DSeparacao } from "./Mapa3DSeparacao";

interface Produto { id: string; nome: string; codigo: string | null; unidade: string | null }
interface Endereco { id: string; setorId: string; setor: string; codigo: string; quantidade: number | null; x: number; z: number }
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/** Finds a product by name or code and shows every address that holds it, with the quantity and the place on the map. Read-only. */
export function LocalizarProdutoSimples({ estabelecimentoId, setores }: { estabelecimentoId: string; setores: SetorEstoque[] }) {
  const [parametros, setParametros] = useSearchParams();
  const texto = parametros.get("q") ?? "";
  const [opcoes, setOpcoes] = useState<Produto[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [produto, setProduto] = useState<Produto | null>(null);
  const [enderecos, setEnderecos] = useState<Endereco[] | null>(null);
  const [erro, setErro] = useState("");
  const [aberto, setAberto] = useState("");
  const [mapaAberto, setMapaAberto] = useState(false);
  const configs = useMemo(() => new Map(setores.map(s => [s.id, s])), [setores]);
  const digitar = (valor: string) => setParametros(p => { const novo = new URLSearchParams(p); if (valor) novo.set("q", valor); else novo.delete("q"); return novo; }, { replace: true });

  useEffect(() => {
    const termo = texto.replace(/[%_,()]/g, " ").trim();
    if (produto || termo.length < 2) { setOpcoes([]); setBuscando(false); return; }
    let ativo = true; setBuscando(true);
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.from("produtos").select("id,nome,codigo,unidade").eq("estabelecimento_id", estabelecimentoId).or(`nome.ilike.%${termo}%,codigo.ilike.%${termo}%`).order("nome").limit(12);
      if (!ativo) return;
      setBuscando(false); setErro(error ? "Não foi possível buscar os produtos. Tente novamente." : ""); setOpcoes((data as Produto[] | null) ?? []);
    }, 300);
    return () => { ativo = false; clearTimeout(timer); };
  }, [texto, produto, estabelecimentoId]);

  useEffect(() => {
    if (!produto) { setEnderecos(null); return; }
    let ativo = true; setEnderecos(null);
    (async () => {
      try {
        const linhas = await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_produto_localizacoes").select("id,localizacao_id,quantidade,estoque_localizacoes!inner(setor_id,rua,modulo,nivel,posicao,temporaria)")
          .eq("estabelecimento_id", estabelecimentoId).eq("produto_id", produto.id).order("id").range(a, b));
        if (!ativo) return;
        const lista: Endereco[] = linhas.filter(l => configs.has(l.estoque_localizacoes.setor_id)).map(l => {
          const config = configs.get(l.estoque_localizacoes.setor_id)!, g = geometriaPosicao(config, l.estoque_localizacoes);
          return { id: l.localizacao_id, setorId: config.id, setor: config.nome, codigo: codigoLocalizacao(l.estoque_localizacoes, config), quantidade: l.quantidade === null ? null : Number(l.quantidade), x: g.x, z: g.z };
        }).sort((a, b) => a.setor.localeCompare(b.setor, "pt-BR") || a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
        setErro(""); setEnderecos(lista); setAberto(lista[0]?.id ?? "");
      } catch { if (ativo) { setErro("Não foi possível ler os endereços deste produto. Tente novamente."); setEnderecos([]); } }
    })();
    return () => { ativo = false; };
  }, [produto, estabelecimentoId, configs]);

  const total = (enderecos ?? []).reduce((s, e) => s + (e.quantidade ?? 0), 0);
  const escolhido = enderecos?.find(e => e.id === aberto);

  return <div className="mx-auto w-full max-w-5xl space-y-3" data-testid="localizar-produto-simples">
    {!produto && <>
      <div><Label htmlFor="busca-produto" className="text-sm">Qual produto você procura?</Label>
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="busca-produto" autoFocus className="h-9 pl-9 text-sm" placeholder="Digite o nome ou o código" value={texto} onChange={e => digitar(e.target.value)} /></div></div>
      {buscando && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Procurando...</p>}
      {!buscando && texto.trim().length >= 2 && !opcoes.length && !erro && <p className="rounded-lg bg-muted p-3 text-muted-foreground">Nenhum produto com esse nome ou código.</p>}
      <ul className="space-y-2">{opcoes.map(p => <li key={p.id}><button type="button" onClick={() => setProduto(p)} className="flex min-h-0 w-full flex-col justify-center rounded-lg border border-border bg-card p-3 text-left hover:border-primary focus-visible:border-primary focus-visible:outline-none">
        <span className="break-words text-sm font-semibold">{p.nome}</span>{p.codigo && <span className="text-sm text-muted-foreground">Código {p.codigo}</span>}</button></li>)}</ul>
    </>}
    {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}
    {produto && <>
      <div className="flex items-start gap-3 rounded-lg border border-primary bg-primary/10 p-3">
        <span className="min-w-0 flex-1"><span className="block break-words text-base font-bold">{produto.nome}</span>{produto.codigo && <span className="block text-sm text-muted-foreground">Código {produto.codigo}</span>}
          {enderecos && <span className="mt-1 block text-sm font-semibold text-primary">{enderecos.length ? `${numero(total)}${produto.unidade ? ` ${produto.unidade}` : ""} em ${enderecos.length} ${enderecos.length === 1 ? "endereço" : "endereços"}` : "Este produto não está em nenhum endereço"}</span>}</span>
        <Button type="button" variant="outline" className="h-9 shrink-0" onClick={() => setProduto(null)}><X className="mr-2 h-4 w-4" />Outro produto</Button>
      </div>
      {!enderecos && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Procurando nos endereços...</p>}
      {enderecos && enderecos.length > 0 && <>
        <ul className="grid gap-2 lg:grid-cols-2">{enderecos.map(e => { const partes = partesEndereco(e.codigo), marcado = e.id === aberto; return <li key={e.id} className={`flex items-center gap-2 rounded-lg border p-3 ${marcado ? "border-primary bg-primary/10" : "border-border bg-card"}`}>
          <button type="button" aria-pressed={marcado} onClick={() => setAberto(e.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <MapPin className={`h-4 w-4 shrink-0 ${marcado ? "text-primary" : "text-muted-foreground"}`} />
            <span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold">{e.codigo}</span>
              <span className="block break-words text-sm text-muted-foreground">Setor {e.setor}{partes ? ` · ${partes.map(p => `${p.rotulo} ${p.valor}`).join(" · ")}` : ""}</span></span>
            <span className="shrink-0 text-right text-sm font-bold tabular-nums">{e.quantidade === null ? "sem quantidade" : `${numero(e.quantidade)}${produto.unidade ? ` ${produto.unidade}` : ""}`}</span>
          </button>
          <Button type="button" variant="outline" size="sm" className="shrink-0" aria-label={`Ver o endereço ${e.codigo} no mapa 3D`} onClick={() => { setAberto(e.id); setMapaAberto(true); }}><Box className="mr-1.5 h-4 w-4" />Mapa 3D</Button></li>; })}</ul>
        <Mapa3DSeparacao aberto={mapaAberto && !!escolhido} onFechar={() => setMapaAberto(false)} setor={escolhido ? configs.get(escolhido.setorId) : undefined} titulo={`Endereço ${escolhido?.codigo ?? ""}`} descricao={`Lugar do endereço no setor ${escolhido?.setor ?? ""}. Use os botões do mapa para aproximar, afastar e mudar a vista.`} selecionado={escolhido?.id} />
      </>}
    </>}
  </div>;
}
