import { AlertTriangle, CheckCircle2, Loader2, Sparkles, Truck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatarCubagem } from "@/lib/cubagem/calculosCubagem";
import type { ProgressoSugestaoVeiculos, SugestaoVeiculo, VeiculoParaSugestao } from "@/lib/cubagem/sugerirVeiculoCarga";
import { qtd } from "@/lib/estoque/contexto";
import { cn } from "@/lib/utils";

export interface EstadoProgressoEtapaVeiculo extends ProgressoSugestaoVeiculos {
  calculando: boolean;
}

interface Props<T extends VeiculoParaSugestao> {
  sugestoes: SugestaoVeiculo<T>[];
  vehicleId: string;
  progressoCalculo?: EstadoProgressoEtapaVeiculo;
  onSelecionarVeiculo: (sugestao: SugestaoVeiculo<T>) => void;
  onUsarRecomendado: () => void;
  onAbrirCubagemVeiculo: (id: string) => void;
}

export function EtapaVeiculoWizard<T extends VeiculoParaSugestao>({
  sugestoes,
  vehicleId,
  progressoCalculo,
  onSelecionarVeiculo,
  onUsarRecomendado,
  onAbrirCubagemVeiculo,
}: Props<T>) {
  if (progressoCalculo?.calculando) {
    const pct = Math.max(0, Math.min(100, Math.round(progressoCalculo.porcentagem)));
    return (
      <div className="p-4 sm:p-6">
        <div className="mx-auto max-w-xl space-y-4 rounded-xl border border-sim-border bg-sim-panel p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-sim-text">Analisando veículos para a carga...</p>
                <p className="truncate text-xs text-sim-muted">
                  {progressoCalculo.veiculoAtual
                    ? `Simulando: ${progressoCalculo.veiculoAtual}`
                    : "Preparando cálculo de cubagem e peso"}
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono text-lg font-bold text-primary">{pct}%</span>
          </div>
          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-sim-border"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progresso da análise de veículos"
          >
            <div className="h-full rounded-full bg-primary transition-all duration-200" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex items-center justify-between text-xs text-sim-muted">
            <span>
              {progressoCalculo.total > 0
                ? `Veículo ${Math.min(progressoCalculo.processados + (pct < 100 ? 1 : 0), progressoCalculo.total)} de ${progressoCalculo.total}`
                : "Carregando frota..."}
            </span>
            <span>Calculando espaço, peso e equilíbrio</span>
          </div>
        </div>
      </div>
    );
  }

  const recomendado = sugestoes.find((s) => s.recomendado) ?? null;

  return (
    <div className="space-y-4 p-3 sm:p-5">
      {/* Destaque de sugestão automática do sistema */}
      {recomendado ? (
        <div className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-primary/10 p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
          <div className="min-w-0 space-y-1 sm:flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="gap-1 bg-primary text-primary-foreground">
                <Sparkles className="h-3 w-3" />
                Sugestão do sistema
              </Badge>
              <span className="text-sm font-semibold text-sim-text">
                {recomendado.veiculo.plate} · {recomendado.veiculo.name}
              </span>
            </div>
            <p className="text-xs text-sim-muted">{recomendado.motivoRecomendacao}</p>
          </div>
          <Button type="button" size="sm" onClick={onUsarRecomendado} className="shrink-0 max-sm:w-full">
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            Usar veículo sugerido e simular 3D
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-sim-text">
          <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
          <span>Nenhum veículo cadastrado está pronto para simular esta carga. Verifique medidas internas, PBT e tara no cadastro de veículos.</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-sim-text">
          Escolha o veículo ({sugestoes.length} cadastrados)
        </h2>
        <span className="text-[11px] text-sim-muted">Clique em um veículo abaixo para escolher manualmente ou use a sugestão acima.</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sugestoes.map((s) => {
          const selecionado = s.veiculo.id === vehicleId;
          const v = s.veiculo;
          const pctPeso = s.capacidadeKg && s.capacidadeKg > 0 ? Math.min(100, Math.round((s.pesoCargaKg / s.capacidadeKg) * 100)) : 0;
          const pctEspaco = Math.min(100, Math.round(s.ocupacaoPct));

          return (
            <div
              key={v.id}
              onClick={() => s.disponivel && onSelecionarVeiculo(s)}
              role="button"
              tabIndex={s.disponivel ? 0 : -1}
              onKeyDown={(e) => {
                if (s.disponivel && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onSelecionarVeiculo(s);
                }
              }}
              className={cn(
                "flex flex-col justify-between gap-3 rounded-xl border p-3.5 text-left transition-all",
                !s.disponivel
                  ? "cursor-not-allowed border-sim-border/60 bg-sim-panel/40 opacity-75"
                  : selecionado
                    ? "cursor-pointer border-primary bg-primary/10 ring-2 ring-primary/30"
                    : "cursor-pointer border-sim-border bg-sim-panel hover:border-primary/50 hover:bg-sim-panel/80",
              )}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Truck className="h-4 w-4 shrink-0 text-primary" />
                      <p className="truncate text-sm font-semibold text-sim-text">{v.name}</p>
                    </div>
                    <p className="text-xs text-sim-muted">
                      {v.plate}
                      {s.volumeBauM3 !== null
                        ? ` · ${qtd(Number(v.comprimento_interno_cm) || 0)}×${qtd(Number(v.largura_interna_cm) || 0)}×${qtd(Number(v.altura_interna_cm) || 0)} cm (${formatarCubagem(s.volumeBauM3)})`
                        : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {s.recomendado && (
                      <Badge className="gap-1 bg-primary text-[10px] text-primary-foreground">
                        <Sparkles className="h-2.5 w-2.5" />
                        Recomendado
                      </Badge>
                    )}
                    {selecionado && (
                      <Badge variant="outline" className="border-primary text-[10px] text-primary">
                        Selecionado
                      </Badge>
                    )}
                  </div>
                </div>

                {s.disponivel ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {s.cabeTudo ? (
                        <span className="inline-flex items-center gap-1 font-medium text-success">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Cabe 100% ({s.alocados}/{s.totalVolumes} vol.)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-warning">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Cabem {s.alocados}/{s.totalVolumes} ({s.pendentes} fora)
                        </span>
                      )}
                      {s.soltos === 0 && s.alocados > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-sim-muted">
                          <ShieldCheck className="h-3 w-3 text-success" />
                          Carga apoiada
                        </span>
                      )}
                    </div>

                    {/* Barras de ocupação de espaço e peso */}
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="space-y-1 rounded-md border border-sim-border/70 bg-sim-bg/60 p-2">
                        <div className="flex justify-between text-sim-muted">
                          <span>Espaço</span>
                          <span className="font-semibold text-sim-text">{pctEspaco}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-sim-border">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${pctEspaco}%` }} />
                        </div>
                      </div>
                      <div className="space-y-1 rounded-md border border-sim-border/70 bg-sim-bg/60 p-2">
                        <div className="flex justify-between text-sim-muted">
                          <span>Peso</span>
                          <span className="font-semibold text-sim-text">{pctPeso}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-sim-border">
                          <div className={cn("h-full rounded-full", pctPeso >= 95 ? "bg-warning" : "bg-primary")} style={{ width: `${pctPeso}%` }} />
                        </div>
                        <p className="truncate text-[10px] text-sim-muted">
                          {qtd(s.pesoCargaKg)} / {qtd(s.capacidadeKg)} kg
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2 rounded-md border border-warning/40 bg-warning/10 p-2 text-[11px] text-sim-text">
                    <span className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                      {s.motivoIndisponivel}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="link"
                      className="h-auto shrink-0 p-0 text-[11px]"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAbrirCubagemVeiculo(v.id);
                      }}
                    >
                      Ajustar
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}