import { Lock, RotateCw } from "lucide-react";
import type { Produto } from "@/types/orcamento";
import type { SentidoObrigatorioCarga } from "@/lib/cubagem/planejamentoCarga";
import { DropdownSentidoCarga } from "@/components/cubagem/DropdownSentidoCarga";

export function SentidoCargaItem({ produto, value, onChange }: {
  produto: Produto;
  value?: SentidoObrigatorioCarga;
  onChange: (sentido: SentidoObrigatorioCarga) => void;
}) {
  const atual = value ?? "livre";
  const cilindro = produto.formato_geometrico === "cilindrico" && !["caixa", "palete"].includes(produto.tipo_agrupamento ?? "");
  const deitar = Boolean(produto.permite_girar_qualquer_angulo);
  return (
    <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5 border-t border-border/50 pt-2">
      <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
        {atual === "livre" ? <RotateCw className="h-3 w-3" /> : <Lock className="h-3 w-3 text-primary" />}
        Sentido no veículo
      </span>
      <DropdownSentidoCarga value={atual} onChange={onChange} cilindro={cilindro} permiteDeitar={deitar} ariaLabel={`Sentido no veículo: ${produto.nome}`} className="h-7 min-w-0 flex-1 basis-36 text-xs" />
      {atual !== "livre" && <span className="text-[10px] font-medium text-primary">Travado no pedido</span>}
    </div>
  );
}