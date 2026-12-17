import { descreverAjuste } from "@/lib/estoque/ajusteSeparacao";
import { useEffect, useMemo, useState } from "react";
import { Ban, ChevronDown, Loader2, MapPin, Printer } from "lucide-react";
import { CancelarSeparacao } from "./CancelarSeparacao";
import { motivoNaoCancelarSeparacao } from "@/lib/orcamento/separacaoPedido";
import { useVagasSeparacao } from "@/hooks/useVagasSeparacao";
import { EtiquetaSeparacaoForm } from "./EtiquetaSeparacaoForm";
import { supabase } from "@/integrations/supabase/client";
import { carregarTodosPaginado } from "@/lib/estoque/contexto";
import { lerQuemSeparou } from "@/lib/estoque/quemSeparou";
import { POSICAO_CHAO_FIXA_INICIAL, codigoLocalizacao, ehChaoFixo, vagaDeSeparacao, type SetorEstoque } from "@/lib/estoque/localizacoes";
import { ROTULO_SITUACAO_VAGA, resumirVagas, type ItemDoPedido, type MaterialNaVaga, type ResumoVaga, type SeparacaoDaVaga, type SituacaoVaga } from "@/lib/estoque/vagasSeparacao";
import { rotuloEstagio } from "@/lib/orcamento/estagiosPedido";

interface Props {
  estabelecimentoId: string;
  setores: SetorEstoque[];
  /** Changes whenever stock links are saved or moved. */
  versao: unknown;
  selecionado?: string;
  onAbrir: (setorId: string, localizacaoId: string) => void;
  onTotal: (ocupadas: number) => void;
}
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const COR: Record<SituacaoVaga, string> = {
  livre: "border-border bg-muted text-muted-foreground",
  em_separacao: "border-primary/40 bg-primary/10 text-primary",
  separado: "border-success/40 bg-success/10 text-success",
  sem_pedido: "border-destructive/40 bg-destructive/10 text-destructive",
};

/** Every picking slot with what it holds: order number, customer and the order items, read-only. */
export function VagasSeparacaoPainel({ estabelecimentoId, setores, versao, selecionado, onAbrir, onTotal }: Props) {
  const [abertas, setAbertas] = useState<string[]>([]);
  const [etiqueta, setEtiqueta] = useState<string | null>(null);

  const { vagas, erro, recarregar } = useVagasSeparacao(estabelecimentoId, setores, versao);
  const ocupadas = vagas ? vagas.filter(v => v.situacao !== "livre").length : null;
  useEffect(() => { if (ocupadas !== null) onTotal(ocupadas); }, [ocupadas]);

  if (!vagas) return <p className="flex items-center gap-1.5 px-1 py-1 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Lendo as vagas...</p>;
  return <div className="space-y-1.5 py-1 pr-1" data-testid="vagas-separacao">
    {erro && <p role="alert" className="px-1 text-[11px] text-destructive">{erro}</p>}
    {!erro && !vagas.length && <p className="px-1 text-[11px] text-muted-foreground">Nenhuma vaga de separação. Marque uma vaga fixa como "Vaga de separação" no Editar.</p>}
    {vagas.map(v => {
      const aberta = abertas.includes(v.id), temItens = v.itens.length > 0;
      return <div key={v.id} data-testid="vaga-separacao" className={`min-w-0 rounded-lg border bg-card ${selecionado === v.id ? "border-primary" : "border-border"}`}>
        <div className="flex items-start gap-1 p-1.5">
          <button type="button" disabled={!temItens} aria-expanded={temItens ? aberta : undefined} aria-label={`${aberta ? "Ocultar" : "Ver"} itens da vaga ${v.codigo}`}
            onClick={() => setAbertas(a => a.includes(v.id) ? a.filter(x => x !== v.id) : [...a, v.id])} className="min-w-0 flex-1 text-left disabled:cursor-default">
            <span className="flex flex-wrap items-center gap-1">
              <strong className="text-xs text-foreground">{v.codigo}</strong>
              <span className="text-[10px] text-muted-foreground">{v.setor}</span>
              <span className={`rounded-full border px-1.5 py-px text-[10px] font-medium ${COR[v.situacao]}`}>{ROTULO_SITUACAO_VAGA[v.situacao]}</span>
              {temItens && <ChevronDown className={`ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${aberta ? "rotate-180" : ""}`} />}
            </span>
            {v.pedidoId && <span className="mt-0.5 block break-words text-[11px] text-foreground">Pedido #{v.pedidoId.slice(0, 8)} · {v.cliente}</span>}
            {v.pedidoId && <span className="block text-[10px] text-muted-foreground">{rotuloEstagio(v.etapa)} · {(n => `${n} ${n === 1 ? "item" : "itens"}`)(v.itens.filter(i => i.pedido !== null).length)}</span>}
            {v.pedidoId && v.separadoPor.length > 0 && <span className="block break-words text-[10px] text-muted-foreground" data-testid="quem-separou">{v.situacao === "separado" ? "Separado por" : "Separando:"} {v.separadoPor.join(", ")}</span>}
            {v.situacao === "sem_pedido" && <span className="mt-0.5 block text-[10px] text-muted-foreground">Há material aqui sem pedido em separação.</span>}
          </button>
          {v.pedidoId && <button type="button" aria-pressed={etiqueta === v.id} aria-label={`Emitir etiquetas do pedido da vaga ${v.codigo}`} title="Emitir etiquetas" onClick={() => setEtiqueta(e => e === v.id ? null : v.id)} className={`shrink-0 rounded-md p-1 hover:bg-accent hover:text-foreground ${etiqueta === v.id ? "bg-accent text-foreground" : "text-muted-foreground"}`}><Printer className="h-3.5 w-3.5" /></button>}
          {v.pedidoId && !motivoNaoCancelarSeparacao({ etapa: v.etapa }) && <CancelarSeparacao pedidoId={v.pedidoId} cliente={v.cliente} onFeito={recarregar}>{(abrir, cancelando) =>
            <button type="button" disabled={cancelando} aria-label={`Cancelar a separação do pedido da vaga ${v.codigo}`} title="Cancelar separação" onClick={abrir} className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Ban className="h-3.5 w-3.5" /></button>}</CancelarSeparacao>}
          <button type="button" aria-label={`Ver a vaga ${v.codigo} no mapa`} title="Ver no mapa" onClick={() => onAbrir(v.setorId, v.id)} className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"><MapPin className="h-3.5 w-3.5" /></button>
        </div>
        {aberta && temItens && <ul className="space-y-1 border-t border-border p-1.5">
          {v.itens.map(i => <li key={i.produtoId} className="min-w-0 text-[11px]">
            <span className="block break-words text-foreground">{i.codigo ? `${i.codigo} · ` : ""}{i.nome}</span>
            <span className={`block tabular-nums ${i.pedido !== null && i.naVaga < i.pedido ? "text-destructive" : "text-muted-foreground"}`}>
              {i.pedido !== null ? `Pedido: ${numero(i.pedido)} ${i.unidade ?? ""} · na vaga: ${numero(i.naVaga)}` : `Na vaga: ${numero(i.naVaga)} ${i.unidade ?? ""} · não é deste pedido`}
            </span>
            {i.pedido !== null && descreverAjuste(i.original, i.pedido, i.unidade) && <span className="block font-medium text-warning" data-testid="ajuste-separacao">Alterado na separação · {descreverAjuste(i.original, i.pedido, i.unidade)}</span>}
          </li>)}
        </ul>}
        {etiqueta === v.id && v.pedidoId && <EtiquetaSeparacaoForm key={v.pedidoId} pedidoId={v.pedidoId} cliente={v.cliente ?? ""} vaga={v.codigo.replace("CHÃO · ", "")} />}
      </div>;
    })}
  </div>;
}
