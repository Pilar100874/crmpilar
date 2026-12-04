import { ArrowDownToLine, ArrowUpFromLine, Pause, Play, RotateCcw, Scale, ShieldAlert, ShieldCheck, SkipBack, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { useSimulador3DStore, type VelocidadeAnimacao } from "@/lib/cubagem/simuladorStore";
import type { EquilibrioCarga } from "@/lib/cubagem/planejamentoCarga";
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
  equilibrio?: EquilibrioCarga | null;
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
  equilibrio,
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
      {simulado && equilibrio && alocados > 0 ? (
        <div className="mt-2.5 grid gap-2.5 border-t border-sim-border/70 pt-2.5 lg:grid-cols-2">
          {/* Distribuição e equilíbrio de peso */}
          <div className="space-y-1.5 rounded-md border border-sim-border/70 bg-sim-bg/70 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-sim-text">
                <Scale className="h-3.5 w-3.5 text-primary" />
                Distribuição de peso no veículo
              </span>
              <Badge
                variant={equilibrio.status === "desbalanceada" ? "destructive" : equilibrio.status === "atencao" ? "secondary" : "default"}
                className="h-5 text-[10px]"
              >
                {equilibrio.status === "equilibrada"
                  ? "Carga equilibrada"
                  : equilibrio.status === "atencao"
                    ? "Atenção ao equilíbrio"
                    : "Carga desbalanceada"}
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-sim-muted">
                  <span>Esq. <strong className="text-sim-text">{Math.round(equilibrio.esquerdaPct)}%</strong></span>
                  <span>Dir. <strong className="text-sim-text">{Math.round(equilibrio.direitaPct)}%</strong></span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-sim-border">
                  <div className="bg-primary transition-all" style={{ width: `${Math.min(100, Math.max(0, equilibrio.esquerdaPct))}%` }} />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-sim-muted">
                  <span>Frente <strong className="text-sim-text">{Math.round(equilibrio.frentePct)}%</strong></span>
                  <span>Traseira <strong className="text-sim-text">{Math.round(equilibrio.traseiraPct)}%</strong></span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-sim-border">
                  <div className="bg-primary/75 transition-all" style={{ width: `${Math.min(100, Math.max(0, equilibrio.frentePct))}%` }} />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-sim-border/60 pt-1.5 text-[11px]">
              <span className="flex items-center gap-1.5 text-sim-text">
                {equilibrio.seguranca.status === "segura" ? (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
                ) : (
                  <ShieldAlert className={cn("h-3.5 w-3.5 shrink-0", equilibrio.seguranca.status === "instavel" ? "text-destructive" : "text-primary")} />
                )}
                <span>{equilibrio.seguranca.mensagem}</span>
              </span>
              <span className="text-[10px] text-sim-muted">
                {equilibrio.seguranca.travados}/{alocados} travados
              </span>
            </div>
          </div>

          {/* Sequenciamento de entrada e saída dos pedidos */}
          <div className="space-y-1.5 rounded-md border border-sim-border/70 bg-sim-bg/70 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-sim-text">
                <ArrowDownToLine className="h-3.5 w-3.5 text-primary" />
                Sequência de entrada e saída ({equilibrio.resumoPedidos.length} {equilibrio.resumoPedidos.length === 1 ? "entrega" : "entregas"})
              </span>
              <span className="text-[10px] text-sim-muted">Última entra 1º (fundo) · 1ª sai 1º (porta)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[...equilibrio.resumoPedidos].reverse().map((p) => (
                <div
                  key={p.ordemEntrega}
                  className="flex items-center gap-1.5 rounded border border-sim-border bg-sim-panel px-2 py-1 text-[11px]"
                >
                  <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-semibold">
                    {p.ordemEntrega}ª entrega
                  </Badge>
                  <span className="text-sim-muted">
                    Entra #{p.entradaDe === p.entradaAte ? p.entradaDe : `${p.entradaDe}–${p.entradaAte}`}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-medium text-primary">
                    <ArrowUpFromLine className="h-3 w-3" />
                    Sai #{p.saidaDe === p.saidaAte ? p.saidaDe : `${p.saidaDe}–${p.saidaAte}`}
                  </span>
                  <span className="text-sim-muted">({p.volumes} vol. · {qtd(p.pesoKg)} kg)</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-sim-muted">
          O motor equilibra o peso entre as laterais e sequencia os pedidos automaticamente (última entrega no fundo, 1ª entrega próxima à porta).
        </p>
      )}
    </div>
  );
}