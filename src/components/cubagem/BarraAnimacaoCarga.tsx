import { ArrowDownToLine, ArrowUpFromLine, Pause, Play, RotateCcw, Scale, ShieldAlert, ShieldCheck, SkipBack, SkipForward } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { useSimulador3DStore, type VelocidadeAnimacao } from "@/lib/cubagem/simuladorStore";
import type { EquilibrioCarga, PosicaoCarga } from "@/lib/cubagem/planejamentoCarga";
import type { AnalisePesoEixos } from "@/lib/cubagem/pesoPorEixo";
import { calcularMetricasCarregamentoAoVivo, montarResumoSimulacao } from "@/lib/cubagem/coresModos";
import { qtd } from "@/lib/estoque/contexto";
import { cn } from "@/lib/utils";

interface BarraAnimacaoCargaProps {
  posicoes: PosicaoCarga[];
  alocados: number;
  totalVolumes: number;
  pesoKg: number | null;
  capacidadeKg: number | null;
  volumeCompartimentoM3: number | null;
  ocupacao: number | null;
  pendentes: number;
  simulado: boolean;
  nomeCompartimento?: string;
  equilibrio?: EquilibrioCarga | null;
  pesoEixos?: AnalisePesoEixos | null;
}

const VELOCIDADES: VelocidadeAnimacao[] = [0.5, 1, 2, 4];

function formatarInteiro(valor: number): string {
  return Math.round(valor).toLocaleString("pt-BR");
}

function formatarVolumeM3(valor: number): string {
  return valor.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function BarraAnimacaoCarga({
  posicoes,
  alocados,
  totalVolumes,
  pesoKg,
  capacidadeKg,
  volumeCompartimentoM3,
  ocupacao,
  pendentes,
  simulado,
  nomeCompartimento = "no veículo",
  equilibrio,
  pesoEixos = null,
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

  const metricas = useMemo(
    () =>
      calcularMetricasCarregamentoAoVivo(
        posicoes,
        etapaAtual,
        capacidadeKg,
        volumeCompartimentoM3,
        pendentes,
      ),
    [posicoes, etapaAtual, capacidadeKg, volumeCompartimentoM3, pendentes],
  );

  const textoResumo = useMemo(() => {
    if (!simulado) return "";
    return montarResumoSimulacao({
      alocados,
      totalVolumes,
      nomeCompartimento,
      pesoTotalKg: pesoKg ?? metricas.pesoTotalKg,
      ocupacaoTotalPct: ocupacao ?? metricas.aproveitamentoTotalPct,
      naoAlocadas: pendentes,
    });
  }, [simulado, alocados, totalVolumes, nomeCompartimento, pesoKg, metricas.pesoTotalKg, ocupacao, metricas.aproveitamentoTotalPct, pendentes]);

  return (
    <div className="border-t border-sim-border bg-sim-panel px-2.5 py-2.5 text-sim-text sm:px-3">
      {simulado && (
        <div className="mb-2.5 grid grid-cols-1 gap-2 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          {/* Quadro 1: Métricas em tempo real do carregamento (grade 3x2) */}
          <div className="grid grid-cols-3 gap-x-2 gap-y-2.5 rounded-lg border border-sim-border bg-sim-bg px-2.5 py-2.5 text-sim-text sm:gap-x-4 sm:px-4 sm:py-3">
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-sim-muted">Carregados</p>
              <p className="truncate text-base font-bold leading-tight text-sim-text sm:text-lg">{formatarInteiro(metricas.carregados)}</p>
              <p className="truncate text-[10px] text-sim-muted sm:text-[11px]">de {formatarInteiro(alocados)} volumes</p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-sim-muted">Restantes</p>
              <p className="truncate text-base font-bold leading-tight text-sim-text sm:text-lg">{formatarInteiro(metricas.restantes)}</p>
              <p className="truncate text-[10px] text-sim-muted sm:text-[11px]">fora do veículo</p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-sim-muted">Peso</p>
              <p className="truncate text-base font-bold leading-tight text-sim-text sm:text-lg">{formatarInteiro(metricas.pesoCarregadoKg)} kg</p>
              <p className="truncate text-[10px] text-sim-muted sm:text-[11px]">
                {capacidadeKg !== null ? `limite ${formatarInteiro(capacidadeKg)} kg` : "sem limite informado"}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-sim-muted">Volume</p>
              <p className="truncate text-base font-bold leading-tight text-sim-text sm:text-lg">{formatarVolumeM3(metricas.volumeCarregadoM3)} m³</p>
              <p className="truncate text-[10px] text-sim-muted sm:text-[11px]">
                {metricas.volumeCompartimentoM3 !== null ? `de ${formatarVolumeM3(metricas.volumeCompartimentoM3)} m³` : "compartimento"}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-sim-muted">Aproveitamento</p>
              <p className="truncate text-base font-bold leading-tight text-sim-text sm:text-lg">{Math.round(metricas.aproveitamentoPct)}%</p>
              <p className="truncate text-[10px] text-sim-muted sm:text-[11px]">do compartimento</p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-sim-muted">Não alocadas</p>
              <p className={cn("truncate text-base font-bold leading-tight sm:text-lg", pendentes > 0 ? "text-destructive" : "text-sim-text")}>
                {formatarInteiro(pendentes)}
              </p>
              <p className="truncate text-[10px] text-sim-muted sm:text-[11px]">{pendentes === 0 ? "tudo coube" : "ficaram de fora"}</p>
            </div>
          </div>

          {/* Quadro 2: Resumo textual da simulação */}
          <div className="flex flex-col justify-center rounded-lg border border-sim-border bg-sim-bg px-3 py-2.5 text-sim-text sm:px-4 sm:py-3">
            <p className="text-xs font-medium text-sim-muted">
              {reproduzindo
                ? `Carregando volume ${Math.min(metricas.carregados + 1, alocados)} de ${alocados} do lado do veículo...`
                : metricas.restantes > 0
                  ? "Carga pronta ao lado do veículo — pressione reproduzir para carregar um a um"
                  : "Organização da carga concluída"}
            </p>
            <p className="mt-1 text-sm font-semibold leading-snug text-sim-text">{textoResumo}</p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="text-xs text-sim-muted">
          {simulado
            ? "Simulação de carregamento um a um (da lateral para dentro do veículo)"
            : "Aguardando cálculo da simulação para iniciar o carregamento"}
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

          {/* Peso por eixo */}
          {pesoEixos && (
            <div className="space-y-1.5 rounded-md border border-sim-border/70 bg-sim-bg/70 p-2.5 lg:col-span-2" data-testid="peso-por-eixo">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-sim-text">
                  <Scale className="h-3.5 w-3.5 text-primary" />
                  Peso por eixo
                </span>
                <Badge
                  variant={pesoEixos.status === "excedido" ? "destructive" : pesoEixos.status === "tolerancia" ? "secondary" : "default"}
                  className="h-5 text-[10px]"
                >
                  {pesoEixos.status === "ok" ? "Dentro do limite" : pesoEixos.status === "tolerancia" ? "Na tolerância" : "Excesso de peso"}
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {pesoEixos.grupos.map((g) => (
                  <div key={g.chave} className="min-w-0 space-y-1">
                    <div className="flex flex-wrap justify-between gap-x-2 text-[11px] text-sim-muted">
                      <span className="break-words">{g.nome}</span>
                      <span>
                        <strong className={cn("text-sim-text", g.status === "excedido" && "text-destructive")}>{qtd(Math.round(g.totalKg))} kg</strong>
                        {" "}de {qtd(g.limiteKg)} kg
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-sim-border">
                      <div
                        className={cn("h-full transition-all", g.status === "excedido" ? "bg-destructive" : g.status === "tolerancia" ? "bg-warning" : "bg-primary")}
                        style={{ width: `${Math.min(100, Math.max(0, g.usoPct))}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-sim-muted">
                      Carga {qtd(Math.round(g.cargaKg))} kg{pesoEixos.semTara ? "" : ` + veículo ${qtd(Math.round(g.taraKg))} kg`} · {Math.round(g.usoPct)}%
                    </p>
                  </div>
                ))}
              </div>
              <p className="border-t border-sim-border/60 pt-1.5 text-[11px] text-sim-text">{pesoEixos.mensagem}</p>
              <p className="text-[10px] text-sim-muted">
                {pesoEixos.medidasCadastradas
                  ? "Calculado pela posição dos volumes e pelas distâncias dos eixos do cadastro do veículo."
                  : "Estimativa pela posição dos volumes e pela distância típica entre eixos deste tipo de caminhão. Informe as distâncias dos eixos no cadastro do veículo para usar as medidas reais."}
                {pesoEixos.semTara ? " Tara do veículo não cadastrada: os pesos mostram só a carga." : ""}
              </p>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-sim-muted">
          O motor equilibra o peso entre as laterais e sequencia os pedidos automaticamente (última entrega no fundo, 1ª entrega próxima à porta).
        </p>
      )}
    </div>
  );
}