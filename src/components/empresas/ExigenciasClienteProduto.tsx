import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Save, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CAMPOS_ETIQUETA, descreverRegra, FORMAS_ENVIO, lerModeloEtiqueta, type CampoEtiqueta, type RegraEnvio } from "@/lib/orcamento/exigenciasCliente";

const sb = supabase as any;
const inteiro = (t: string) => (/^\d{1,4}$/.test(t.trim()) && Number(t) > 0 ? Number(t) : null);
const decimal = (t: string) => { const v = Number(t.trim().replace(/\./g, "").replace(",", ".")); return t.trim() && v > 0 ? v : null; };
const NOVA = { forma: "palete" as RegraEnvio["forma"], porCamada: "", camadas: "", porCaixa: "", codigo: "", orientacao: "" };
const quadro = "min-w-0 space-y-2 rounded-lg border border-border bg-card p-3", titulo = "text-[11px] font-semibold uppercase tracking-wide text-muted-foreground", campo = "h-8 text-xs";

/** Per-product shipping rules (pallet or box, stacking pattern) and the dispatch-label model of a saved customer. */
export function ExigenciasClienteProduto({ empresaId }: { empresaId?: string | null }) {
  const qc = useQueryClient(), chave = ["empresa-exigencias", empresaId];
  const { data, isLoading, isError } = useQuery({ queryKey: chave, enabled: !!empresaId, queryFn: async () => {
    const [regras, empresa] = await Promise.all([
      sb.from("empresa_regras_envio").select("*, produtos(nome, codigo)").eq("empresa_id", empresaId).order("created_at").limit(1000),
      sb.from("empresas").select("estabelecimento_id, etiqueta_despacho").eq("id", empresaId).maybeSingle(),
    ]);
    if (regras.error) throw regras.error; if (empresa.error) throw empresa.error;
    return { regras: regras.data as (RegraEnvio & { id: string; produtos: { nome: string; codigo: string | null } | null })[], estabelecimentoId: empresa.data?.estabelecimento_id as string | undefined, modelo: lerModeloEtiqueta(empresa.data?.etiqueta_despacho) };
  } });
  const [busca, setBusca] = useState(""), [produto, setProduto] = useState<{ id: string; nome: string } | null>(null), [nova, setNova] = useState(NOVA), [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<{ id: string; nome: string } | null>(null);
  const [campos, setCampos] = useState<CampoEtiqueta[]>([]), [texto, setTexto] = useState("");
  useEffect(() => { if (data) { setCampos(data.modelo.campos); setTexto(data.modelo.texto); } }, [data]);
  const termo = busca.trim();
  const { data: achados = [], isFetching } = useQuery({ queryKey: ["empresa-exigencias-produtos", data?.estabelecimentoId, termo], enabled: !!data?.estabelecimentoId && termo.length >= 2 && !produto, queryFn: async () => {
    const limpo = termo.replace(/[%,()]/g, " ");
    const { data: lista, error } = await sb.from("produtos").select("id, nome, codigo").eq("estabelecimento_id", data!.estabelecimentoId).or(`nome.ilike.%${limpo}%,codigo.ilike.%${limpo}%`).order("nome").limit(8);
    if (error) throw error; return lista as { id: string; nome: string; codigo: string | null }[];
  } });

  if (!empresaId) return <section className={quadro}><h4 className={titulo}>Exigências por produto e etiqueta de despacho</h4><p className="text-xs text-muted-foreground">Salve a empresa para informar o padrão de empilhamento por produto e o modelo da etiqueta de despacho.</p></section>;
  if (isLoading) return <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Carregando exigências...</p>;
  if (isError || !data) return <p className="text-xs text-destructive">Não foi possível carregar as exigências por produto.</p>;

  const executar = async (acao: () => PromiseLike<{ error: any }>, erro: string, sucesso: string) => {
    setSalvando(true);
    const { error } = await acao();
    setSalvando(false);
    if (error) { toast.error(error.code === "23505" ? "Este produto já tem uma regra para este cliente." : erro); return false; }
    toast.success(sucesso); await qc.invalidateQueries({ queryKey: chave }); return true;
  };
  const adicionar = async () => {
    if (!produto || !data.estabelecimentoId) { toast.error("Escolha o produto da regra."); return; }
    const feito = await executar(() => sb.from("empresa_regras_envio").insert({ estabelecimento_id: data.estabelecimentoId, empresa_id: empresaId, produto_id: produto.id, forma: nova.forma, por_camada: inteiro(nova.porCamada), camadas: inteiro(nova.camadas),
      quantidade_por_caixa: nova.forma === "caixa" ? decimal(nova.porCaixa) : null, codigo_no_cliente: nova.codigo.trim().slice(0, 40) || null, orientacao: nova.orientacao.trim().slice(0, 200) || null }), "Não foi possível salvar a regra.", "Regra do produto salva.");
    if (feito) { setProduto(null); setBusca(""); setNova(NOVA); }
  };
  const previa = descreverRegra({ forma: nova.forma, por_camada: inteiro(nova.porCamada), camadas: inteiro(nova.camadas), quantidade_por_caixa: nova.forma === "caixa" ? decimal(nova.porCaixa) : null, orientacao: nova.orientacao });

  return <div className="min-w-0 space-y-3" data-testid="exigencias-cliente-produto">
    <section className={quadro}>
      <h4 className={titulo}>Envio e empilhamento por produto</h4>
      <p className="text-[11px] text-muted-foreground">Quando o pedido tiver o produto, a produção vê na fila, no apontamento e no modo TV como este cliente exige o envio.</p>
      {!data.regras.length && <p className="text-xs text-muted-foreground">Nenhuma regra por produto.</p>}
      {data.regras.map(r => <div key={r.id} className="flex items-start gap-2 rounded-md border border-border p-2" data-testid="regra-envio">
        <p className="min-w-0 flex-1 text-xs"><strong className="break-words">{r.produtos?.nome ?? "Produto"}</strong>{r.codigo_no_cliente && <span className="text-muted-foreground"> · código no cliente {r.codigo_no_cliente}</span>}<span className="block text-muted-foreground">{descreverRegra(r)}</span></p>
        <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-destructive" aria-label={`Excluir regra de ${r.produtos?.nome ?? "produto"}`} onClick={() => setExcluir({ id: r.id, nome: r.produtos?.nome ?? "produto" })}><Trash2 className="h-3.5 w-3.5" /></Button>
      </div>)}
      <div className="space-y-2 rounded-md bg-muted/40 p-2">
        <p className="text-xs font-medium">Nova regra</p>
        {produto ? <p className="flex items-center gap-2 text-xs"><span className="min-w-0 flex-1 break-words font-medium">{produto.nome}</span><Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setProduto(null)}>Trocar produto</Button></p>
          : <div className="space-y-1">
            <div className="relative"><Search className="absolute left-2 top-2 h-4 w-4 text-muted-foreground" /><Input aria-label="Buscar produto" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar produto por nome ou código" className={`${campo} pl-8`} /></div>
            {isFetching && <p className="text-[11px] text-muted-foreground">Buscando...</p>}
            {termo.length >= 2 && !isFetching && !achados.length && <p className="text-[11px] text-muted-foreground">Nenhum produto encontrado.</p>}
            {achados.map(p => <button key={p.id} type="button" className="block w-full rounded-md border border-border bg-background px-2 py-1 text-left text-xs hover:bg-muted" onClick={() => setProduto({ id: p.id, nome: p.nome })}>{p.nome}{p.codigo && <span className="text-muted-foreground"> · {p.codigo}</span>}</button>)}
          </div>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="min-w-0 space-y-1"><Label className="text-[10px] text-muted-foreground">Envio</Label>
            <Select value={nova.forma} onValueChange={v => setNova({ ...nova, forma: v as RegraEnvio["forma"] })}><SelectTrigger className={campo} aria-label="Forma de envio"><SelectValue /></SelectTrigger><SelectContent>{FORMAS_ENVIO.map(f => <SelectItem key={f.id} value={f.id}>{f.rotulo}</SelectItem>)}</SelectContent></Select></div>
          {nova.forma === "caixa" && <div className="min-w-0 space-y-1"><Label htmlFor="regra-caixa" className="text-[10px] text-muted-foreground">Quantidade por caixa</Label><Input id="regra-caixa" inputMode="decimal" value={nova.porCaixa} onChange={e => setNova({ ...nova, porCaixa: e.target.value })} className={campo} /></div>}
          <div className="min-w-0 space-y-1"><Label htmlFor="regra-camada" className="text-[10px] text-muted-foreground">{nova.forma === "caixa" ? "Caixas por camada" : "Unidades por camada"}</Label><Input id="regra-camada" inputMode="numeric" value={nova.porCamada} onChange={e => setNova({ ...nova, porCamada: e.target.value.replace(/\D/g, "").slice(0, 4) })} className={campo} /></div>
          <div className="min-w-0 space-y-1"><Label htmlFor="regra-camadas" className="text-[10px] text-muted-foreground">Camadas no palete</Label><Input id="regra-camadas" inputMode="numeric" value={nova.camadas} onChange={e => setNova({ ...nova, camadas: e.target.value.replace(/\D/g, "").slice(0, 4) })} className={campo} /></div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="min-w-0 space-y-1"><Label htmlFor="regra-codigo" className="text-[10px] text-muted-foreground">Código do produto no cliente</Label><Input id="regra-codigo" value={nova.codigo} onChange={e => setNova({ ...nova, codigo: e.target.value })} className={campo} /></div>
          <div className="min-w-0 space-y-1"><Label htmlFor="regra-orientacao" className="text-[10px] text-muted-foreground">Orientação de empilhamento</Label><Input id="regra-orientacao" value={nova.orientacao} onChange={e => setNova({ ...nova, orientacao: e.target.value })} placeholder="Ex.: cruzar as camadas, não tombar" className={campo} /></div>
        </div>
        <p className="text-[11px] text-muted-foreground" data-testid="previa-regra">Como vai aparecer: {previa}</p>
        <Button type="button" size="sm" className="h-8 text-xs" disabled={salvando || !produto} onClick={adicionar}><Plus className="mr-1 h-3.5 w-3.5" />Adicionar regra</Button>
      </div>
    </section>

    <section className={quadro}>
      <h4 className={titulo}>Modelo da etiqueta de despacho</h4>
      <p className="text-[11px] text-muted-foreground">Informações que este cliente exige em toda etiqueta de volume e de palete. Ao gerar as etiquetas, o sistema avisa o que estiver faltando.</p>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {CAMPOS_ETIQUETA.map(c => <label key={c.id} className="flex cursor-pointer items-center gap-2 text-xs"><Checkbox checked={campos.includes(c.id)} onCheckedChange={v => setCampos(v === true ? [...campos, c.id] : campos.filter(x => x !== c.id))} /><span>{c.rotulo}</span></label>)}
      </div>
      <div className="space-y-1"><Label htmlFor="etiqueta-texto" className="text-[10px] text-muted-foreground">Texto fixo na etiqueta</Label>
        <Textarea id="etiqueta-texto" rows={2} maxLength={120} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Ex.: Entregar na doca 3 · Frágil" className="text-xs" /></div>
      <Button type="button" size="sm" className="h-8 text-xs" disabled={salvando} onClick={() => executar(() => sb.from("empresas").update({ etiqueta_despacho: { campos: CAMPOS_ETIQUETA.map(c => c.id).filter(id => campos.includes(id)), texto: texto.trim() } }).eq("id", empresaId), "Não foi possível salvar o modelo da etiqueta.", "Modelo da etiqueta salvo.")}><Save className="mr-1 h-3.5 w-3.5" />Salvar modelo da etiqueta</Button>
    </section>

    <DeleteConfirmDialog open={!!excluir} onOpenChange={a => !a && setExcluir(null)} itemName={excluir?.nome} isLoading={salvando}
      onConfirm={async () => { if (excluir && await executar(() => sb.from("empresa_regras_envio").delete().eq("id", excluir.id), "Não foi possível excluir a regra.", "Regra excluída.")) setExcluir(null); }} />
  </div>;
}
