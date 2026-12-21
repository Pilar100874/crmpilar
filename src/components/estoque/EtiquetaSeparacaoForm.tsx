import { aplicarModeloDoCliente, avisoDoModelo } from "@/lib/estoque/modeloEtiquetaPedido";
import { origemEtiqueta } from "@/components/separacao/comum";
import { useEffect, useState } from "react";
import { Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MAX_VOLUMES_ETIQUETA, etiquetasDaSeparacao, etiquetasDosVolumes, type VolumeEmbalado, gerarPdfEtiquetasSeparacao, numeroNfeDoPedido, volumesValidos, type FormatoEtiquetaSeparacao } from "@/lib/estoque/etiquetaSeparacao";
import { resumoCarga } from "@/lib/orcamento/transporteFob";

const FORMATOS: { id: FormatoEtiquetaSeparacao; nome: string }[] = [{ id: "termica", nome: "Etiqueta 100 × 75 mm" }, { id: "a4", nome: "Folha A4 · 8 por folha" }];
const numeroPedido = (id: string) => `#${id.slice(0, 8).toUpperCase()}`;

/** Volume labels of the order placed in a picking slot; the suggested values can be corrected before printing. */
export function EtiquetaSeparacaoForm({ pedidoId, cliente, vaga }: { pedidoId: string; cliente: string; vaga: string }) {
  const [carregando, setCarregando] = useState(true);
  const [volumes, setVolumes] = useState("");
  const [ordemCompra, setOrdemCompra] = useState("");
  const [nfe, setNfe] = useState("");
  const [formato, setFormato] = useState<FormatoEtiquetaSeparacao>("termica");
  const [gerando, setGerando] = useState(false);
  /** Volumes closed at the packing bench: when the number typed matches them, the labels carry their weight and package. */
  const [embalados, setEmbalados] = useState<VolumeEmbalado[]>([]);

  useEffect(() => {
    let ativo = true;
    (async () => {
      const [pedido, notas, fechados] = await Promise.all([
        supabase.from("orcamentos").select("ordem_compra_cliente,orcamento_itens(quantidade,sentido_carga,produtos(*))").eq("id", pedidoId).maybeSingle(),
        supabase.from("notas_fiscais").select("numero,serie,situacao,volumes,created_at").eq("orcamento_id", pedidoId).eq("tipo", "saida"),
        (supabase as any).from("estoque_separacao_volumes").select("numero,peso_kg,embalagem_nome,fechado_em,estoque_separacao_volume_itens(produto_id)").eq("orcamento_id", pedidoId).not("fechado_em", "is", null).order("numero").limit(500),
      ]);
      if (!ativo) return;
      if (pedido.error) toast.warning("Não foi possível ler os dados do pedido. Preencha os campos da etiqueta.");
      const p: any = pedido.data, lista: any[] = notas.data ?? [];
      const numero = numeroNfeDoPedido(lista);
      // Volumes typed in the invoice win over the estimate from the order items.
      const daNota = lista.find(n => n.situacao !== "cancelada" && Number(n.volumes) > 0)?.volumes;
      let estimado = 0;
      try { estimado = resumoCarga((p?.orcamento_itens ?? []).filter((i: any) => i.produtos).map((i: any) => ({ produto: i.produtos, quantidade: Number(i.quantidade), sentidoCarga: i.sentido_carga }))).volumes; } catch { estimado = 0; }
      const daBancada: VolumeEmbalado[] = ((fechados.data as any[]) ?? []).map(v => ({ pesoKg: v.peso_kg, embalagem: v.embalagem_nome, itens: (v.estoque_separacao_volume_itens ?? []).length, numero: v.numero ?? undefined }));
      setEmbalados(daBancada);
      // Volumes closed at the packing bench win; then the invoice; then the estimate from the order items.
      const sugerido = volumesValidos(daBancada.length) ?? volumesValidos(daNota) ?? volumesValidos(Math.ceil(estimado));
      setVolumes(sugerido ? String(sugerido) : ""); setOrdemCompra(p?.ordem_compra_cliente ?? ""); setNfe(numero); setCarregando(false);
    })();
    return () => { ativo = false; };
  }, [pedidoId]);

  const total = volumesValidos(volumes);
  const gerar = () => {
    if (!total) return;
    setGerando(true);
    setTimeout(async () => {
      try {
        const dados = { pedido: numeroPedido(pedidoId), cliente, ordemCompra, nfe, vaga };
        const base = embalados.length === total ? etiquetasDosVolumes(dados, embalados, `${origemEtiqueta()}/separacao?tela=embalar&pedido=${pedidoId}`) : etiquetasDaSeparacao({ ...dados, volumes: total });
        const { etiquetas, faltas } = await aplicarModeloDoCliente(pedidoId, base, { ordemCompra, nfe });
        if (faltas.length) toast.warning(avisoDoModelo(faltas));
        gerarPdfEtiquetasSeparacao(etiquetas, formato).save(`etiquetas-pedido-${pedidoId.slice(0, 8)}.pdf`);
        toast.success(total === 1 ? "1 etiqueta gerada." : `${total} etiquetas geradas.`);
      } catch { toast.error("Não foi possível gerar as etiquetas."); }
      finally { setGerando(false); }
    }, 30);
  };

  const campo = "h-8 text-xs", rotulo = "text-[10px] text-muted-foreground", id = `etq-${pedidoId.slice(0, 8)}`;
  if (carregando) return <p className="flex items-center gap-1.5 border-t border-border p-1.5 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Lendo o pedido...</p>;
  return <div className="space-y-1.5 border-t border-border p-1.5" data-testid="etiqueta-separacao">
    <div className="grid grid-cols-2 gap-1.5">
      <div className="min-w-0 space-y-1"><Label htmlFor={`${id}-vol`} className={rotulo}>Volumes</Label>
        <Input id={`${id}-vol`} inputMode="numeric" value={volumes} onChange={e => setVolumes(e.target.value.replace(/\D/g, "").slice(0, 3))} aria-invalid={!total} className={campo} /></div>
      <div className="min-w-0 space-y-1"><Label htmlFor={`${id}-nfe`} className={rotulo}>Número da NF-e</Label>
        <Input id={`${id}-nfe`} value={nfe} onChange={e => setNfe(e.target.value.slice(0, 30))} placeholder="Ainda não emitida" className={campo} /></div>
    </div>
    <div className="space-y-1"><Label htmlFor={`${id}-oc`} className={rotulo}>Ordem de compra do cliente</Label>
      <Input id={`${id}-oc`} value={ordemCompra} onChange={e => setOrdemCompra(e.target.value.slice(0, 40))} placeholder="Não informada" className={campo} /></div>
    <div className="space-y-1"><Label className={rotulo}>Formato</Label>
      <Select value={formato} onValueChange={v => setFormato(v as FormatoEtiquetaSeparacao)}><SelectTrigger className={campo} aria-label="Formato da etiqueta"><SelectValue /></SelectTrigger><SelectContent>{FORMATOS.map(f => <SelectItem key={f.id} value={f.id}>{f.nome}</SelectItem>)}</SelectContent></Select></div>
    {!total && <p role="alert" className="text-[10px] text-destructive">Informe o número de volumes (1 a {MAX_VOLUMES_ETIQUETA}).</p>}
    {embalados.length > 0 && <p className="text-[10px] text-muted-foreground">{embalados.length === total ? "Volumes montados na embalagem: as etiquetas saem com o peso e a embalagem de cada um." : `A embalagem fechou ${embalados.length} ${embalados.length === 1 ? "volume" : "volumes"}; com outro número as etiquetas saem sem peso.`}</p>}
    {!!total && <p className="text-[10px] text-muted-foreground">{total === 1 ? "Uma etiqueta, sem numeração." : `${total} etiquetas, numeradas de 1/${total} a ${total}/${total}.`}</p>}
    <Button type="button" size="sm" className="h-8 w-full text-xs" disabled={!total || gerando} onClick={gerar}>{gerando ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Printer className="mr-1.5 h-3.5 w-3.5" />}Gerar etiquetas</Button>
  </div>;
}
