import { CheckCircle2, Handshake, Truck } from "lucide-react";
import type { OrigemVeiculoCarga } from "@/lib/cubagem/veiculoTerceiro";
import { cn } from "@/lib/utils";

interface Props {
  origem: OrigemVeiculoCarga | "";
  totalFrota: number;
  onEscolher: (origem: OrigemVeiculoCarga) => void;
}

const OPCOES: { valor: OrigemVeiculoCarga; titulo: string; descricao: string; Icone: typeof Truck }[] = [
  {
    valor: "frota",
    titulo: "Veículo da frota",
    descricao: "O sistema analisa os veículos cadastrados e sugere o mais adequado para a carga.",
    Icone: Truck,
  },
  {
    valor: "terceiro",
    titulo: "Veículo de terceiros",
    descricao: "Você informa os dados do caminhão: tipo, eixos, carroceria, medidas internas e capacidade.",
    Icone: Handshake,
  },
];

/** Pergunta, antes da escolha do veículo, se a carga vai em veículo da frota ou de terceiros. */
export function EtapaOrigemVeiculo({ origem, totalFrota, onEscolher }: Props) {
  return (
    <div className="space-y-4 p-3 sm:p-5">
      <div>
        <h2 className="text-sm font-semibold text-sim-text">A carga vai em veículo da frota ou de terceiros?</h2>
        <p className="text-xs text-sim-muted">Escolha uma opção para continuar.</p>
      </div>
      <div role="radiogroup" aria-label="Origem do veículo" className="grid gap-3 sm:grid-cols-2">
        {OPCOES.map(({ valor, titulo, descricao, Icone }) => {
          const marcado = origem === valor;
          return (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={marcado}
              onClick={() => onEscolher(valor)}
              className={cn(
                "flex min-w-0 items-start gap-3 rounded-xl border p-4 text-left transition-all",
                marcado
                  ? "border-primary bg-primary/10 ring-2 ring-primary/30"
                  : "border-sim-border bg-sim-panel hover:border-primary/50",
              )}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Icone className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex items-center gap-2 text-sm font-semibold text-sim-text">
                  {titulo}
                  {marcado && <CheckCircle2 className="h-4 w-4 text-primary" />}
                </span>
                <span className="block text-xs text-sim-muted">{descricao}</span>
                {valor === "frota" && (
                  <span className="block text-[11px] text-sim-muted">
                    {totalFrota === 1 ? "1 veículo com cubagem cadastrada" : `${totalFrota} veículos com cubagem cadastrada`}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
