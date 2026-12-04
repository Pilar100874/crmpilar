import { Lock, RotateCw } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ExemploSentidoCarga } from "./ExemploSentidoCarga";
import {
  dimensoesNoSentido,
  type SentidoObrigatorioCarga,
  type VolumeCarga,
} from "@/lib/cubagem/planejamentoCarga";

interface OpcaoSentido {
  valor: SentidoObrigatorioCarga;
  rotulo: string;
  subtitulo: string;
}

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

function MiniIconeSentido({
  sentido,
  cilindro,
  ativo,
}: {
  sentido: SentidoObrigatorioCarga;
  cilindro: boolean;
  ativo: boolean;
}) {
  const corItem = ativo ? "hsl(var(--primary))" : "currentColor";
  const corFundo = ativo ? "hsl(var(--primary) / 0.18)" : "currentColor";
  return (
    <svg viewBox="0 0 44 36" className="h-8 w-10 shrink-0" aria-hidden="true">
      {/* Contorno do baú (frente no topo, porta embaixo) */}
      <rect x="6" y="4" width="32" height="28" rx="3" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.3" />
      <rect x="14" y="1" width="16" height="3" rx="1" fill="currentColor" fillOpacity="0.45" />
      {sentido === "livre" ? (
        <>
          <rect x="16" y="11" width="12" height="14" rx="1.5" fill={corFundo} fillOpacity={ativo ? 1 : 0.14} stroke={corItem} strokeWidth="1.4" strokeDasharray="2 1.5" />
          <path d="M13 18a9 9 0 0 1 15-6.5M31 18a9 9 0 0 1-15 6.5" fill="none" stroke={corItem} strokeWidth="1.3" strokeLinecap="round" />
        </>
      ) : cilindro && (sentido === "longitudinal" || sentido === "transversal") ? (
        <circle cx="22" cy="18" r="7.5" fill={corFundo} fillOpacity={ativo ? 1 : 0.14} stroke={corItem} strokeWidth="1.6" />
      ) : sentido === "longitudinal" || sentido === "deitado_longitudinal" ? (
        <>
          <rect
            x="16.5"
            y="8"
            width="11"
            height="20"
            rx={cilindro ? "5" : "1.5"}
            fill={corFundo}
            fillOpacity={ativo ? 1 : 0.14}
            stroke={corItem}
            strokeWidth="1.6"
          />
          <path d="M22 10.5v15M19.5 13l2.5-2.5 2.5 2.5M19.5 23l2.5 2.5 2.5-2.5" fill="none" stroke={corItem} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <rect
            x="10"
            y="12.5"
            width="24"
            height="11"
            rx={cilindro ? "5" : "1.5"}
            fill={corFundo}
            fillOpacity={ativo ? 1 : 0.14}
            stroke={corItem}
            strokeWidth="1.6"
          />
          <path d="M13 18h18M15.5 15.5 13 18l2.5 2.5M28.5 15.5 31 18l-2.5 2.5" fill="none" stroke={corItem} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

interface Props {
  volume: Pick<VolumeCarga, "comprimento" | "largura" | "altura" | "formato" | "permiteQualquerAngulo" | "sentidoObrigatorio">;
  onChange: (sentido: SentidoObrigatorioCarga) => void;
}

const fmt = (n: number) => (Number.isFinite(n) ? n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "0");

export function SeletorSentidoVisual({ volume, onChange }: Props) {
  const cilindro = volume.formato === "cilindrico";
  const atual: SentidoObrigatorioCarga = volume.sentidoObrigatorio ?? "livre";
  const travado = atual !== "livre";
  const dim = travado ? dimensoesNoSentido(volume, atual) : null;

  const opcoes: OpcaoSentido[] = cilindro
    ? [
        { valor: "livre", rotulo: "Automático", subtitulo: "Melhor encaixe" },
        { valor: "longitudinal", rotulo: "Em pé", subtitulo: "Base no piso" },
        ...(volume.permiteQualquerAngulo
          ? [
              { valor: "deitado_longitudinal" as const, rotulo: "Deitado ao longo", subtitulo: "Frente ↔ fundo" },
              { valor: "deitado_transversal" as const, rotulo: "Deitado atravessado", subtitulo: "Lateral ↔ lateral" },
            ]
          : []),
      ]
    : [
        { valor: "livre", rotulo: "Automático", subtitulo: "Melhor encaixe" },
        { valor: "longitudinal", rotulo: "Ao longo", subtitulo: "Frente ↔ fundo" },
        { valor: "transversal", rotulo: "Atravessado", subtitulo: "Lateral ↔ lateral" },
        ...(volume.permiteQualquerAngulo
          ? [
              { valor: "deitado_longitudinal" as const, rotulo: "Deitado ao longo", subtitulo: "Altura frente-fundo" },
              { valor: "deitado_transversal" as const, rotulo: "Deitado atravessado", subtitulo: "Altura na lateral" },
            ]
          : []),
      ];

  // Proporção do volume desenhado dentro da vista superior do baú (área útil 88x84 no SVG)
  const wReal = dim ? dim.w : Math.max(1, volume.largura || 1);
  const dReal = dim ? dim.d : Math.max(1, volume.comprimento || 1);
  const maxLado = Math.max(wReal, dReal, 1);
  const boxW = Math.max(26, Math.min(82, (wReal / maxLado) * 74));
  const boxD = Math.max(24, Math.min(64, (dReal / maxLado) * 60));
  const boxX = 100 - boxW / 2;
  const boxY = 60 - boxD / 2;
  const deitado = atual === "deitado_longitudinal" || atual === "deitado_transversal";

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

      {/* Prévia visual da vista superior do baú */}
      <div className="space-y-1.5 rounded-md border border-sim-border/80 bg-sim-bg p-2">
        <svg viewBox="0 0 200 108" className="mx-auto block h-24 w-full max-w-[210px]" role="img" aria-label={`Prévia visual do sentido: ${rotuloSentidoObrigatorio(atual, volume.formato)}`}>
          {/* Cabine (Frente) */}
          <rect x="56" y="4" width="88" height="14" rx="4" fill="hsl(var(--muted))" stroke="hsl(var(--border))" strokeWidth="1.2" />
          <text x="100" y="13.5" textAnchor="middle" fontSize="7.5" fontWeight="600" fill="hsl(var(--muted-foreground))">
            FRENTE / CABINE
          </text>

          {/* Baú do veículo */}
          <rect x="34" y="21" width="132" height="78" rx="5" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1.5" />

          {/* Linhas guias sutis */}
          <line x1="100" y1="23" x2="100" y2="97" stroke="hsl(var(--border))" strokeDasharray="3 3" strokeOpacity="0.6" />
          <line x1="36" y1="60" x2="164" y2="60" stroke="hsl(var(--border))" strokeDasharray="3 3" strokeOpacity="0.6" />

          {/* Volume posicionado no baú */}
          {cilindro && (!travado || atual === "longitudinal" || atual === "transversal") ? (
            <circle
              cx="100"
              cy="60"
              r={Math.min(boxW, boxD) / 2}
              fill="hsl(var(--primary) / 0.2)"
              stroke="hsl(var(--primary))"
              strokeWidth="2"
              strokeDasharray={travado ? undefined : "4 3"}
            />
          ) : (
            <rect
              x={boxX}
              y={boxY}
              width={boxW}
              height={boxD}
              rx={cilindro ? Math.min(boxW, boxD) / 2.2 : 3}
              fill="hsl(var(--primary) / 0.2)"
              stroke="hsl(var(--primary))"
              strokeWidth="2"
              strokeDasharray={travado ? undefined : "4 3"}
            />
          )}

          {/* Seta indicando o sentido obrigatório */}
          {atual === "livre" ? (
            <text x="100" y="63" textAnchor="middle" fontSize="9" fontWeight="700" fill="hsl(var(--primary))">
              AUTO
            </text>
          ) : atual === "longitudinal" || atual === "deitado_longitudinal" ? (
            <g stroke="hsl(var(--primary))" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <line x1="100" y1={boxY + 5} x2="100" y2={boxY + boxD - 5} />
              <polyline points={`95,${boxY + 10} 100,${boxY + 5} 105,${boxY + 10}`} />
              <polyline points={`95,${boxY + boxD - 10} 100,${boxY + boxD - 5} 105,${boxY + boxD - 10}`} />
            </g>
          ) : (
            <g stroke="hsl(var(--primary))" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <line x1={boxX + 6} y1="60" x2={boxX + boxW - 6} y2="60" />
              <polyline points={`${boxX + 11},55 ${boxX + 6},60 ${boxX + 11},65`} />
              <polyline points={`${boxX + boxW - 11},55 ${boxX + boxW - 6},60 ${boxX + boxW - 11},65`} />
            </g>
          )}
          <text x="100" y="106.5" textAnchor="middle" fontSize="7" fontWeight="600" fill="hsl(var(--muted-foreground))">
            PORTA / TRASEIRA
          </text>
        </svg>

        {dim ? (
          <div className="grid grid-cols-3 gap-1 border-t border-sim-border/60 pt-1.5 text-center">
            <div className="rounded bg-sim-panel/80 px-1 py-1">
              <span className="block text-[9px] text-sim-muted">Frente-fundo</span>
              <span className="text-[11px] font-semibold text-sim-text">{fmt(dim.d)} cm</span>
            </div>
            <div className="rounded bg-sim-panel/80 px-1 py-1">
              <span className="block text-[9px] text-sim-muted">Lateral</span>
              <span className="text-[11px] font-semibold text-sim-text">{fmt(dim.w)} cm</span>
            </div>
            <div className="rounded bg-sim-panel/80 px-1 py-1">
              <span className="block text-[9px] text-sim-muted">Altura</span>
              <span className="text-[11px] font-semibold text-sim-text">{fmt(dim.h)} cm</span>
            </div>
          </div>
        ) : (
          <p className="border-t border-sim-border/60 pt-1.5 text-center text-[11px] text-sim-muted">
            O simulador gira o item para o melhor encaixe
          </p>
        )}
        {deitado && (
          <p className="text-center text-[11px] font-medium text-primary">
            Item posicionado deitado nesta direção
          </p>
        )}
      </div>

      {/* Grade visual de seleção */}
      <ExemploSentidoCarga sentido={atual} cilindro={cilindro} />
      <div className="grid grid-cols-2 gap-1.5">
        {opcoes.map((op) => {
          const ativo = atual === op.valor;
          return (
            <button
              key={op.valor}
              type="button"
              aria-pressed={ativo}
              onClick={() => onChange(op.valor)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-md border px-2 py-2 text-center transition-colors",
                ativo
                  ? "border-primary bg-primary/15 text-sim-text"
                  : "border-sim-border bg-sim-bg/70 text-sim-muted hover:border-primary/50 hover:text-sim-text",
              )}
            >
              <MiniIconeSentido sentido={op.valor} cilindro={cilindro} ativo={ativo} />
              <span className="text-[11px] font-medium leading-tight text-sim-text">{op.rotulo}</span>
              <span className="text-[10px] leading-tight text-sim-muted">{op.subtitulo}</span>
            </button>
          );
        })}
      </div>

      {!volume.permiteQualquerAngulo && (
        <p className="text-[11px] leading-snug text-sim-muted">
          Ative &quot;Qualquer ângulo&quot; para liberar as opções deitadas.
        </p>
      )}
    </div>
  );
}