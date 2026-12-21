import { useMemo, useState } from "react";
import { PackageCheck, PackageSearch, ScanLine, X } from "lucide-react";
import { QRScanner } from "@/components/ferramentas/QRScanner";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { requisicoesDaOrdem } from "@/lib/producao/chaoDeFabrica";
import { montarEntrada, type DadosProducao } from "@/lib/producao/dadosProducao";
import { planejar } from "@/lib/producao/planejamento";
import { Chip, mensagemErro, nomesDe, numero, sb, Titulo, Vazio } from "./comum";

const STATUS: Record<string, { rotulo: string; tom: "neutro" | "aviso" | "bom" }> = { solicitada: { rotulo: "Solicitada", tom: "neutro" }, entregue: { rotulo: "No local, aguardando conferência", tom: "aviso" }, conferida: { rotulo: "Conferida", tom: "bom" } };

/** Raw materials are asked for ahead of time and checked at the machine before the order may start. */
export function MateriaPrimaProducao({ dados, hoje, recarregar, maquinaId }: { dados: DadosProducao; hoje: string; recarregar: () => void; /** Sector routine: only what goes to this machine. */ maquinaId?: string }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const plano = useMemo(() => planejar(montarEntrada(dados, hoje)), [dados, hoje]);
  const ordem = (id: string) => dados.ordens.find(o => o.id === id);
  const aSolicitar = useMemo(() => plano.ordens.flatMap(o => requisicoesDaOrdem(o, dados.config.antecedencia_materia_horas, id => nomes.maquina(id), hoje)
    .filter(r => !dados.requisicoes.some(q => q.ordem_id === o.id && q.produto_id === r.produtoId)).map(r => ({ ...r, ordemId: o.id, inicio: o.inicio! }))).filter(r => !maquinaId || r.maquinaId === maquinaId), [plano, dados, hoje, nomes, maquinaId]);
  const solicitadas = dados.requisicoes.filter(q => !maquinaId || q.maquina_id === maquinaId);
  const [lendo, setLendo] = useState<string | null>(null);
  const [conferencia, setConferencia] = useState<Record<string, { quantidade?: string; codigo?: string }>>({}), [cancelar, setCancelar] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const fim = (erro: any, certo: string) => { setOcupado(false); if (erro) return toast.error(mensagemErro(erro, "Não foi possível salvar")); toast.success(certo); recarregar(); };

  const solicitar = async (lista: typeof aSolicitar) => {
    setOcupado(true);
    const { error } = await sb.from("producao_requisicoes").upsert(lista.map(r => ({ ordem_id: r.ordemId, maquina_id: r.maquinaId, produto_id: r.produtoId, quantidade: Number(r.quantidade.toFixed(3)), unidade: r.unidade || "un", necessario_em: r.necessarioEm, local_entrega: r.localEntrega })), { onConflict: "ordem_id,produto_id", ignoreDuplicates: true });
    fim(error, "Matéria-prima solicitada ao estoque");
  };
  const conferir = async (q: DadosProducao["requisicoes"][number]) => {
    const c = conferencia[q.id] ?? {}, quantidade = numero(c.quantidade ?? String(q.quantidade).replace(".", ","));
    if (!(quantidade >= Number(q.quantidade))) return toast.error("A quantidade no local é menor que a solicitada");
    setOcupado(true);
    if (c.codigo?.trim()) {
      const { data, error } = await sb.rpc("estoque_produto_confere_codigo", { p_produto: q.produto_id, p_codigo: c.codigo.trim() });
      if (error || !data) { setOcupado(false); return toast.error("O código lido não é desta matéria-prima"); }
    }
    fim((await sb.from("producao_requisicoes").update({ status: "conferida", quantidade_conferida: quantidade }).eq("id", q.id)).error, "Matéria-prima conferida no local");
  };

  return <div className="grid gap-3 lg:grid-cols-2" data-testid="materia-prima-producao">
    <Card><CardContent className="space-y-2 p-3">
      <Titulo lado={aSolicitar.length > 1 && <Button size="sm" disabled={ocupado} onClick={() => solicitar(aSolicitar)}>Solicitar todas</Button>}><PackageSearch className="mr-1 inline h-4 w-4" />A solicitar com antecedência</Titulo>
      <p className="text-xs text-muted-foreground">Pelo plano atual, com {dados.config.antecedencia_materia_horas} h de antecedência do início de cada ordem.</p>
      {!aSolicitar.length ? <Vazio>Nenhuma matéria-prima a solicitar.</Vazio> : aSolicitar.map(r => <div key={r.ordemId + r.produtoId} className="flex flex-wrap items-center gap-2 rounded-md border p-2" data-testid="requisicao-sugerida">
        <p className="min-w-0 flex-1 text-sm"><strong>{nomes.produto(r.produtoId)}</strong> · {qtd(r.quantidade)} {r.unidade}<span className="block text-xs text-muted-foreground">OP nº {ordem(r.ordemId)?.numero} · {nomes.motivo(ordem(r.ordemId)!)} · levar até {dataBr(r.necessarioEm)} para {r.localEntrega} (produção inicia {dataBr(r.inicio)})</span></p>
        <Button size="sm" variant="outline" disabled={ocupado} onClick={() => solicitar([r])}>Solicitar</Button>
      </div>)}
    </CardContent></Card>

    <Card><CardContent className="space-y-2 p-3">
      <Titulo><PackageCheck className="mr-1 inline h-4 w-4" />Solicitadas e conferência no local</Titulo>
      <p className="text-xs text-muted-foreground">A ordem só entra em produção depois que todas as suas matérias-primas foram conferidas no local.</p>
      {!solicitadas.length ? <Vazio>Nenhuma solicitação em andamento.</Vazio> : solicitadas.map(q => {
        const c = conferencia[q.id] ?? {}, mudar = (campo: "quantidade" | "codigo", v: string) => setConferencia({ ...conferencia, [q.id]: { ...c, [campo]: v } });
        return <div key={q.id} className="space-y-2 rounded-md border p-2" data-testid="requisicao">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 text-sm"><strong>{nomes.produto(q.produto_id)}</strong> · {qtd(q.quantidade)} {q.unidade}<span className="block text-xs text-muted-foreground">OP nº {ordem(q.ordem_id)?.numero ?? "—"} · até {dataBr(q.necessario_em)} · {q.local_entrega}</span></p>
            <Chip tom={STATUS[q.status]?.tom}>{STATUS[q.status]?.rotulo}</Chip>
            {q.status !== "conferida" && <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Cancelar solicitação" onClick={() => setCancelar(q.id)}><X className="h-4 w-4" /></Button>}
          </div>
          {q.status === "solicitada" && <div className="flex justify-end"><Button size="sm" variant="outline" disabled={ocupado} onClick={async () => { setOcupado(true); fim((await sb.from("producao_requisicoes").update({ status: "entregue" }).eq("id", q.id)).error, "Marcada como entregue no local"); }}>Entregue no local</Button></div>}
          {q.status === "entregue" && <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1 text-xs text-muted-foreground">Quantidade no local<Input className="h-8 w-28" inputMode="decimal" value={c.quantidade ?? String(q.quantidade).replace(".", ",")} onChange={e => mudar("quantidade", e.target.value)} /></label>
            <label className="min-w-0 flex-1 basis-40 space-y-1 text-xs text-muted-foreground">Código lido (opcional)<Input className="h-8" value={c.codigo ?? ""} onChange={e => mudar("codigo", e.target.value)} placeholder="Leia o código de barras ou QR" /></label>
            <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Ler código com a câmera" onClick={() => setLendo(q.id)}><ScanLine className="h-4 w-4" /></Button>
            <Button size="sm" disabled={ocupado} onClick={() => conferir(q)}>Conferir</Button>
          </div>}
        </div>;
      })}
    </CardContent></Card>
    {lendo && <QRScanner onClose={() => setLendo(null)} onScan={codigo => { setConferencia(c => ({ ...c, [lendo]: { ...c[lendo], codigo } })); setLendo(null); }} />}
    <DeleteConfirmDialog open={!!cancelar} onOpenChange={a => !a && setCancelar(null)} itemName="solicitação de matéria-prima" description="A solicitação será cancelada e deixará de bloquear o início da ordem."
      onConfirm={async () => { const id = cancelar; setCancelar(null); setOcupado(true); fim((await sb.from("producao_requisicoes").delete().eq("id", id)).error, "Solicitação cancelada"); }} />
  </div>;
}
