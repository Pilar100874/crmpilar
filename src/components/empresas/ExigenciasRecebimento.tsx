import { useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ListaSuspensa } from '@/components/orcamento/ListaSuspensa';
import { lerRecebimentoPalete, OPCOES_RECEBIMENTO_PALETE, type RecebimentoPalete } from '@/lib/orcamento/exigenciasRecebimento';

export function ExigenciasRecebimento({ palete, aoMudarPalete, exigeOrdemCompra, aoMudarOrdemCompra, bloqueado }: {
  palete?: string | null; aoMudarPalete: (v: RecebimentoPalete) => void;
  exigeOrdemCompra?: boolean; aoMudarOrdemCompra?: (v: boolean) => void; bloqueado?: boolean;
}) {
  const id = useId();
  return <section className="min-w-0 space-y-2 rounded-lg border border-border bg-card p-3">
    <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Exigências de recebimento</h4>
    <div className="min-w-0 space-y-1">
      <Label htmlFor={`${id}-palete`} className="text-xs">Recebimento em paletes</Label>
      <ListaSuspensa id={`${id}-palete`} valor={lerRecebimentoPalete(palete)} aoEscolher={v => aoMudarPalete(lerRecebimentoPalete(v))}
        desabilitado={bloqueado} vazio="Selecione" opcoes={[...OPCOES_RECEBIMENTO_PALETE]} />
    </div>
    {aoMudarOrdemCompra && <>
      <label htmlFor={`${id}-oc`} className="flex cursor-pointer items-start gap-2 text-xs">
        <Checkbox id={`${id}-oc`} checked={!!exigeOrdemCompra} disabled={bloqueado} onCheckedChange={v => aoMudarOrdemCompra(v === true)} />
        <span>Exige número da ordem de compra para aprovar o pedido</span>
      </label>
      <p className="text-[11px] text-muted-foreground">A exigência de palete será preenchida nos novos orçamentos desta empresa.</p>
    </>}
  </section>;
}