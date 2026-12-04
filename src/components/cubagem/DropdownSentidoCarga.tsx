import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { lerSentidoCarga } from "@/lib/cubagem/sentidoCargaPedido";
import type { SentidoObrigatorioCarga } from "@/lib/cubagem/planejamentoCarga";
import { ExemploSentidoCarga } from "./ExemploSentidoCarga";

export function DropdownSentidoCarga({ value, onChange, cilindro, permiteDeitar, ocultarDeitados = false, ariaLabel, className }: {
  value: SentidoObrigatorioCarga;
  onChange: (sentido: SentidoObrigatorioCarga) => void;
  cilindro: boolean;
  permiteDeitar: boolean;
  ocultarDeitados?: boolean;
  ariaLabel: string;
  className?: string;
}) {
  const opcoes: { valor: SentidoObrigatorioCarga; titulo: string; detalhe: string; deitado?: boolean }[] = [
    { valor: "livre", titulo: "Automático", detalhe: "Melhor encaixe" },
    { valor: "longitudinal", titulo: cilindro ? "Em pé" : "Em pé · ao longo", detalhe: cilindro ? "Base apoiada no piso" : "Frente ↔ porta" },
    ...(!cilindro ? [{ valor: "transversal" as const, titulo: "Em pé · atravessado", detalhe: "Lateral ↔ lateral" }] : []),
    { valor: "deitado_longitudinal", titulo: "Deitado · ao longo", detalhe: "Frente ↔ porta", deitado: true },
    { valor: "deitado_transversal", titulo: "Deitado · atravessado", detalhe: "Lateral ↔ lateral", deitado: true },
  ];
  const selecionado = opcoes.find(op => op.valor === value);
  return (
    <Select value={value} onValueChange={v => onChange(lerSentidoCarga(v))}>
      <SelectTrigger aria-label={ariaLabel} className={className}>
        <SelectValue>{selecionado?.titulo ?? "Em pé"}</SelectValue>
      </SelectTrigger>
      <SelectContent className="w-80 max-w-[calc(100vw-2rem)] rounded-lg">
        {opcoes.filter(op => !op.deitado || permiteDeitar || !ocultarDeitados).map(op => (
          <SelectItem key={op.valor} value={op.valor} textValue={op.titulo} disabled={Boolean(op.deitado && !permiteDeitar)} className="rounded-md py-1.5 pl-7 pr-2">
            <span className="flex items-center gap-2">
              <ExemploSentidoCarga sentido={op.valor} cilindro={cilindro} />
              <span className="flex min-w-0 flex-col gap-1 whitespace-normal text-left">
                <span className="text-xs font-semibold leading-snug">{op.titulo}</span>
                <span className="text-[10px] font-normal leading-snug text-muted-foreground">{op.detalhe}</span>
              </span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}