import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { rotuloEstagio, tipoDoDocumento, type TipoDocumento } from "@/lib/orcamento/estagiosPedido";
import { SinalizadoresPendencias } from "./SinalizadoresPendencias";
import type { PendenciaAprovacao } from "@/lib/orcamento/pendenciasAprovacao";

interface Props {
  id: string;
  tipo: TipoDocumento;
  aoMudarTipo: (tipo: TipoDocumento) => void;
  /** Etapa já gravada; `null` em documento novo. */
  etapaSalva?: string | null;
  ordemCompra: string;
  aoSalvarOrdemCompra: (valor: string) => void;
  dataEntrega: string;
  aoSalvarDataEntrega: (valor: string) => void;
  /** Motivos que mandarão o pedido para aprovação (prévia) ou que já estão gravados. */
  pendencias: PendenciaAprovacao[];
  bloqueado?: boolean;
}

const TIPOS: { id: TipoDocumento; rotulo: string }[] = [{ id: "orcamento", rotulo: "Orçamento" }, { id: "pedido", rotulo: "Pedido" }];

/** Tipo do documento (orçamento ou pedido), ordem de compra do cliente e data de entrega pedida. */
export function DadosPedidoOrcamento({ id, tipo, aoMudarTipo, etapaSalva, ordemCompra, aoSalvarOrdemCompra, dataEntrega, aoSalvarDataEntrega, pendencias, bloqueado }: Props) {
  const [oc, setOc] = useState(ordemCompra);
  useEffect(() => { setOc(ordemCompra); }, [ordemCompra]);
  const jaEhPedido = !!etapaSalva && tipoDoDocumento(etapaSalva) === "pedido";

  return (
    <div className="space-y-1.5 rounded border border-border/60 bg-muted/30 p-2" data-testid="dados-pedido-orcamento">
      <div className="flex flex-wrap items-center gap-1.5">
        <div role="radiogroup" aria-label="Tipo do documento" className="flex rounded-md border border-border bg-background p-0.5">
          {TIPOS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={tipo === t.id}
              disabled={bloqueado}
              onClick={() => tipo !== t.id && aoMudarTipo(t.id)}
              className={cn("rounded px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60",
                tipo === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {t.rotulo}
            </button>
          ))}
        </div>
        {jaEhPedido && <Badge variant="outline" className="text-[10px]" data-testid="estagio-pedido">{rotuloEstagio(etapaSalva)}</Badge>}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="min-w-0">
          <Label htmlFor={`${id}-oc`} className="text-[10px] text-muted-foreground">Ordem de compra do cliente</Label>
          <Input id={`${id}-oc`} className="h-7 text-xs" maxLength={60} placeholder="Nº da OC" value={oc} disabled={bloqueado}
            onChange={(e) => setOc(e.target.value)} onBlur={() => oc.trim() !== ordemCompra && aoSalvarOrdemCompra(oc.trim())} />
        </div>
        <div className="min-w-0">
          <Label htmlFor={`${id}-entrega`} className="text-[10px] text-muted-foreground">Entrega pedida pelo cliente</Label>
          <Input id={`${id}-entrega`} type="date" className="h-7 text-xs" value={dataEntrega} disabled={bloqueado}
            onChange={(e) => aoSalvarDataEntrega(e.target.value)} />
        </div>
      </div>
      {tipo === "pedido" && pendencias.length > 0 && (
        <div className="space-y-1" role="status">
          <p className="text-[10px] text-muted-foreground">
            {etapaSalva === "aguardando_aprovacao" ? "Aguardando aprovação por:" : jaEhPedido ? "Aprovado com exceções:" : "Este pedido irá para aprovação por:"}
          </p>
          <SinalizadoresPendencias pendencias={pendencias} />
        </div>
      )}
    </div>
  );
}
