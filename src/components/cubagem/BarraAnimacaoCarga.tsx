import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useSimulador3DStore, type VelocidadeAnimacao } from "@/lib/cubagem/simuladorStore";
import { qtd } from "@/lib/estoque/contexto";
import { cn } from "@/lib/utils";

interface BarraAnimacaoCargaProps {
  alocados: number;
  totalVolumes: number;
  pesoKg: number | null;
  capacidadeKg: number | null;
  ocupacao: number | null;
  pendentes: number;
  simulado: boolean;
}

const VELOCIDADES: VelocidadeAnimacao[] = [0.5, 1, 2, 4];

export function BarraAnimacaoCarga({
  alocados,
  totalVolumes,
  pesoKg,
  capacidadeKg,
  ocupacao,
  pendentes,
  simulado,
}: BarraAnimacaoCargaProps) {
  const reproduzindo = useSimulador3DStore((s) => s.reproduzindo);
  const velocidade = useSimulador3DStore((s) => s.velocidade);
  const progressoAnimacao = useSimulador3DStore((s) => s.progressoAnimacao);
  const etapaAtual = useSimulador3DStore((s) => s.etapaAtual);
  const totalEtapas = useSimulador3DStore((s) => s.totalEtapas);

  const setReproduzindo = useSimulador3DStore((s) => s.setReproduzindo);
  const setVelocidade = useSimulador3DStore((s) => s.setVelocidade);
  const setProgressoAnimacao = useSimulador3DStore((s) => s.setProgressoAnimacao);
  const avancarEtapa = useSimulador3DStore((s) => s.avancarEtapa);
  const reiniciarAnimacao = useSimulador3DStore((s) => s.reiniciarAnimacao);

  const alternarPlay = () => {
    if (!simulado || totalEtapas === 0) return;
    if (!reproduzindo && progressoAnimacao >= 0.999) {
      setProgressoAnimacao(0);
    }
    setReproduzindo(!reproduzindo);
  };

  return (
    <div className="border-t border-sim-border bg-sim-panel px-3 py-2.5 text-sim-text">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Indicadores de carga */}
        <div className="grid grid-cols-2 gap-x-5 gap-y-1 sm:grid-cols-4">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-sim-muted">Alocados</p>
            <p className="truncate text-sm font-semibold">{simulado ? `${alocados} / ${totalVolumes}` : "—"}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-sim-muted">Peso carregado</p>
            <p className="truncate text-sm font-semibold">
              {simulado && pesoKg !== null ? `${qtd(pesoKg)} kg` : "—"}
              {capacidadeKg !== null && <span className="ml-1 text-[11px] font-normal text-sim-muted">/ {qtd(capacidadeKg)}</span>}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-sim-muted">Ocupação</p>
            <p className="truncate text-sm font-semibold">{simulado && ocupacao !== null ? `${qtd(ocupacao)}%` : "—"}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-sim-muted">Não alocados</p>
            <p className={cn("truncate text-sm font-semibold", pendentes > 0 && "text-destructive")}>
              {simulado ? pendentes : "—"}
            </p>
          </div>
        </div>

        {/* Controles de animação de carregamento */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={!simulado}
              onClick={reiniciarAnimacao}
              title="Reiniciar carregamento"
              className="h-8 w-8 border-sim-border bg-sim-bg text-sim-text hover:bg-sim-border"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={!simulado || etapaAtual <= 0}
              onClick={() => avancarEtapa(-1)}
              title="Etapa anterior"
              className="h-8 w-8 border-sim-border bg-sim-bg text-sim-text hover:bg-sim-border"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              disabled={!simulado}
              onClick={alternarPlay}
              title={reproduzindo ? "Pausar carregamento" : "Reproduzir carregamento"}
              className="h-8 w-8"
            >
              {reproduzindo ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={!simulado || etapaAtual >= totalEtapas}
              onClick={() => avancarEtapa(1)}
              title="Próxima etapa"
              className="h-8 w-8 border-sim-border bg-sim-bg text-sim-text hover:bg-sim-border"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="flex min-w-[130px] flex-1 items-center gap-2 sm:w-44 sm:flex-none">
            <Slider
              disabled={!simulado}
              value={[Math.round(progressoAnimacao * 100)]}
              min={0}
              max={100}
              step={1}
              onValueChange={([v]) => {
                setReproduzindo(false);
                setProgressoAnimacao((v ?? 0) / 100);
              }}
              aria-label="Linha do tempo do carregamento"
            />
            <span className="w-12 text-right font-mono text-[11px] text-sim-muted">
              {simulado ? `${etapaAtual}/${totalEtapas}` : "0/0"}
            </span>
          </div>

          <div className="flex items-center gap-1 rounded-md border border-sim-border bg-sim-bg p-0.5">
            {VELOCIDADES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVelocidade(v)}
                className={cn(
                  "rounded px-2 py-1 text-[11px] font-medium transition-colors",
                  velocidade === v ? "bg-primary text-primary-foreground" : "text-sim-muted hover:text-sim-text",
                )}
              >
                {v}x
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-sim-muted">
        Trajetória de entrada ilustrativa · Posição final validada pelo motor espacial (apoio no piso, sem empilhamento automático).
      </p>
    </div>
  );
}