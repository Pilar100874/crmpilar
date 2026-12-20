import { descreverAjuste } from "@/lib/estoque/ajusteSeparacao";
import { useMemo, useState } from "react";
import { Ban, ChevronDown, Loader2, Printer, RefreshCw } from "lucide-react";
import { CancelarSeparacao } from "@/components/estoque/CancelarSeparacao";
import { motivoNaoCancelarSeparacao } from "@/lib/orcamento/separacaoPedido";
import { Button } from "@/components/ui/button";
import { EtiquetaSeparacaoForm } from "@/components/estoque/EtiquetaSeparacaoForm";
import { useVagasSeparacao } from "@/hooks/useVagasSeparacao";
import type { SetorEstoque } from "@/lib/estoque/localizacoes";
import { ROTULO_SITUACAO_VAGA, type SituacaoVaga } from "@/lib/estoque/vagasSeparacao";
import { EtapasSeparacao } from "./EtapasSeparacao";

const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const COR: Record<SituacaoVaga, string> = {
  livre: "border-border bg-muted text-muted-foreground",
  em_separacao: "border-primary/40 bg-primary/10 text-primary",
  separado: "border-success/40 bg-success/10 text-success",
  sem_pedido: "border-destructive/40 bg-destructive/10 text-destructive",
};

/** Every picking slot in large cards: what is in it, whose order it is, who picked it and who did each step. Read-only. */
export function VagasSeparacaoSimples({ estabelecimentoId, setores, cancelamento = false }: { estabelecimentoId: string; setores: SetorEstoque[]; cancelamento?: boolean }) {
  const { vagas, erro, recarregar } = useVagasSeparacao(estabelecimentoId, setores);
  const [aberta, setAberta] = useState("");
  const [etiqueta, setEtiqueta] = useState("");
  const produtos = useMemo(() => new Map((vagas ?? []).flatMap(v => v.itens.map(i => [i.produtoId, i.nome] as [string, string]))), [vagas]);

  if (!vagas) return <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Lendo as vagas...</p>;
  const ocupadas = vagas.filter(v => v.situacao !== "livre").length;
  const visiveis = cancelamento ? vagas.filter(v => v.pedidoId && !motivoNaoCancelarSeparacao({ etapa: v.etapa })) : vagas;
  return <div className="mx-auto w-full max-w-3xl space-y-3" data-testid="vagas-separacao-simples">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-muted-foreground">{cancelamento ? "Escolha o pedido e informe onde ficaram os produtos antes de confirmar o cancelamento." : `${vagas.length} ${vagas.length === 1 ? "vaga" : "vagas"} · ${ocupadas} com material · ${vagas.length - ocupadas} ${vagas.length - ocupadas === 1 ? "livre" : "livres"}`}</p>
      <Button type="button" variant="outline" size="sm" className="h-9 text-sm" onClick={recarregar}><RefreshCw className="mr-2 h-4 w-4" />Atualizar</Button>
    </div>
    {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}
    {!erro && !visiveis.length && <p className="rounded-lg bg-muted p-3 text-muted-foreground">{cancelamento ? "Nenhum pedido com separação disponível para cancelar nesta unidade." : "Nenhuma vaga de separação foi marcada no galpão. Avise o responsável pelo estoque."}</p>}
    <ul className="space-y-2">{visiveis.map(v => { const expandida = aberta === v.id, temDetalhe = v.itens.length > 0 || !!v.pedidoId; return <li key={v.id} className="rounded-lg border border-border bg-card" data-testid="vaga-simples">
      <button type="button" disabled={!temDetalhe} aria-expanded={temDetalhe ? expandida : undefined} onClick={() => setAberta(a => a === v.id ? "" : v.id)} className="flex w-full items-start gap-3 p-3 text-left disabled:cursor-default">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2"><strong className="text-base">{v.codigo.replace("CHÃO · ", "Vaga ")}</strong><span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${COR[v.situacao]}`}>{ROTULO_SITUACAO_VAGA[v.situacao]}</span></span>
          <span className="block text-sm text-muted-foreground">Depósito {v.setor}</span>
          {v.pedidoId && <span className="mt-1 block break-words text-sm font-semibold">{v.cliente}</span>}
          {v.pedidoId && <span className="block text-sm text-muted-foreground">Pedido #{v.pedidoId.slice(0, 8)} · {(n => `${n} ${n === 1 ? "item" : "itens"}`)(v.itens.filter(i => i.pedido !== null).length)}</span>}
          {v.pedidoId && v.separadoPor.length > 0 && <span className="block break-words text-sm text-muted-foreground">{v.situacao === "separado" ? "Separado por" : "Separando:"} {v.separadoPor.join(", ")}</span>}
          {v.situacao === "sem_pedido" && <span className="mt-1 block text-sm text-muted-foreground">Há material aqui sem pedido em separação.</span>}
        </span>
        {temDetalhe && <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform ${expandida ? "rotate-180" : ""}`} />}
      </button>
      {cancelamento && v.pedidoId && <div className="px-3 pb-3"><CancelarSeparacao pedidoId={v.pedidoId} cliente={v.cliente} onFeito={recarregar}>{(abrir, cancelando) =>
        <Button type="button" variant="outline" className="h-9 w-full text-sm text-destructive" disabled={cancelando} onClick={abrir}><Ban className="mr-2 h-4 w-4" />Cancelar separação</Button>}</CancelarSeparacao></div>}
      {expandida && <div className="space-y-3 border-t border-border p-3">
        {v.itens.length > 0 && <ul className="space-y-2">{v.itens.map(i => <li key={i.produtoId} className="min-w-0">
          <span className="block break-words text-sm">{i.codigo ? `${i.codigo} · ` : ""}{i.nome}</span>
          <span className={`block text-sm tabular-nums ${i.pedido !== null && i.naVaga < i.pedido ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
            {i.pedido !== null ? `Pedido: ${numero(i.pedido)} ${i.unidade ?? ""} · na vaga: ${numero(i.naVaga)}` : `Na vaga: ${numero(i.naVaga)} ${i.unidade ?? ""} · não é deste pedido`}</span>
          {i.pedido !== null && descreverAjuste(i.original, i.pedido, i.unidade) && <span className="mt-0.5 block text-sm font-semibold text-warning" data-testid="ajuste-separacao">Alterado na separação · {descreverAjuste(i.original, i.pedido, i.unidade)}</span>}
        </li>)}</ul>}
        {v.pedidoId && <div><p className="pb-1 text-sm font-semibold">Quem fez cada etapa</p><EtapasSeparacao pedidoId={v.pedidoId} produtos={produtos} /></div>}
        {v.pedidoId && <Button type="button" variant="outline" className="h-9 w-full text-sm" aria-expanded={etiqueta === v.id} onClick={() => setEtiqueta(e => e === v.id ? "" : v.id)}><Printer className="mr-2 h-4 w-4" />Emitir etiquetas dos volumes</Button>}
        {!cancelamento && v.pedidoId && !motivoNaoCancelarSeparacao({ etapa: v.etapa }) && <CancelarSeparacao pedidoId={v.pedidoId} cliente={v.cliente} onFeito={recarregar}>{(abrir, cancelando) =>
          <Button type="button" variant="ghost" className="h-9 w-full text-sm text-destructive hover:text-destructive" disabled={cancelando} onClick={abrir}><Ban className="mr-2 h-4 w-4" />Cancelar separação</Button>}</CancelarSeparacao>}
        {etiqueta === v.id && v.pedidoId && <EtiquetaSeparacaoForm key={v.pedidoId} pedidoId={v.pedidoId} cliente={v.cliente ?? ""} vaga={v.codigo.replace("CHÃO · ", "")} />}
      </div>}
    </li>; })}</ul>
  </div>;
}
