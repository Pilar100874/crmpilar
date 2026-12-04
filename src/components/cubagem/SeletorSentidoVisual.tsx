import { Lock, RotateCw } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { DropdownSentidoCarga } from "./DropdownSentidoCarga";
import { dimensoesNoSentido, type SentidoObrigatorioCarga, type VolumeCarga } from "@/lib/cubagem/planejamentoCarga";

export function rotuloSentidoObrigatorio(
  sentido: SentidoObrigatorioCarga | undefined,
  formato: VolumeCarga["formato"] = "retangular",
): string {
  if (!sentido || sentido === "livre") return "Automático";
  if (formato === "cilindrico") {
    if (sentido === "longitudinal" || sentido === "transversal") return "Em pé";
    if (sentido === "deitado_longitudinal") return "Deitado ao longo";
    return "Deitado atravessado";
  }
  if (sentido === "longitudinal") return "Ao longo do baú";
  if (sentido === "transversal") return "Atravessado";
  if (sentido === "deitado_longitudinal") return "Deitado ao longo";
  return "Deitado atravessado";
}


interface Props {
  volume: Pick<VolumeCarga, "comprimento" | "largura" | "altura" | "formato" | "permiteQualquerAngulo" | "sentidoObrigatorio">;
  onChange: (sentido: SentidoObrigatorioCarga) => void;
}
const fmt = (n: number) => Number.isFinite(n) ? n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "0";

export function SeletorSentidoVisual({ volume, onChange }: Props) {
  const atual = volume.sentidoObrigatorio ?? "livre";
  const travado = atual !== "livre";
  const dim = travado ? dimensoesNoSentido(volume, atual) : null;
  return (
    <div className="space-y-2.5 rounded-lg border border-sim-border bg-sim-panel/90 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <Label className="flex items-center gap-1.5 text-xs font-medium text-sim-text">
          {travado ? <Lock className="h-3.5 w-3.5 text-primary" /> : <RotateCw className="h-3.5 w-3.5 text-sim-muted" />}
          Sentido no baú
        </Label>
        <Badge variant={travado ? "default" : "outline"} className="h-5 px-1.5 text-[10px]">
          {rotuloSentidoObrigatorio(atual, volume.formato)}
        </Badge>
      </div>
      <DropdownSentidoCarga value={atual} onChange={onChange} cilindro={volume.formato === "cilindrico"} permiteDeitar={Boolean(volume.permiteQualquerAngulo)} ocultarDeitados ariaLabel="Sentido no baú" className="h-8 min-w-0 text-xs" />
      {dim && <div className="grid grid-cols-3 gap-1 border-t border-sim-border/60 pt-1.5 text-center">
        {[["Frente-fundo", dim.d], ["Lateral", dim.w], ["Altura", dim.h]].map(([nome, medida]) => <div key={nome}>
          <span className="block text-[9px] text-sim-muted">{nome}</span>
          <span className="text-[11px] font-semibold text-sim-text">{fmt(Number(medida))} cm</span>
        </div>)}
      </div>}
      {!volume.permiteQualquerAngulo && <p className="text-[11px] leading-snug text-sim-muted">Ative &quot;Qualquer ângulo&quot; para liberar as opções deitadas.</p>}
    </div>
  );
}
