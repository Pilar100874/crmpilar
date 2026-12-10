import { useMemo } from "react";
import {
  AlertTriangle,
  Boxes,
  Eye,
  GitCompareArrows,
  ListOrdered,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Scale,
  SkipBack,
  SkipForward,
  Sparkles,
  Users,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import {
  MODOS_VISUALIZACAO_3D,
  useSimulador3DStore,
  type ModoVisualizacao3D,
  type VelocidadeAnimacao,
} from "@/lib/cubagem/simuladorStore";
import type { EquilibrioCarga, PosicaoCarga } from "@/lib/cubagem/planejamentoCarga";
import type { AnalisePesoEixos } from "@/lib/cubagem/pesoPorEixo";
import { calcularMetricasCarregamentoAoVivo, montarResumoSimulacao } from "@/lib/cubagem/coresModos";
import type { ConfigVeiculo3D } from "@/lib/cubagem/bibliotecaVeiculos3D";
import type { MetricasColunaComparacao, OpcaoVeiculoComparacao } from "@/lib/cubagem/analiseSimulacao3D";
import { PainelModoSimulacao3D } from "./PainelModoSimulacao3D";
import { cn } from "@/lib/utils";

const VELOCIDADES: VelocidadeAnimacao[] = [0.5, 1, 2, 4];

const ORDEM_MENU_MODOS: { valor: ModoVisualizacao3D; rotulo: string; icone: typeof Sparkles }[] = [
  { valor: "realista", rotulo: "Realista", icone: Sparkles },
  { valor: "raiox", rotulo: "Raio-X", icone: Eye },
  { valor: "peso", rotulo: "Distribuição de peso", icone: Scale },
  { valor: "sequencia", rotulo: "Por pedido", icone: ListOrdered },
  { valor: "produto", rotulo: "Por produto", icone: Boxes },
  { valor: "destino", rotulo: "Destino", icone: MapPin },
  { valor: "cliente", rotulo: "Cliente", icone: Users },
  { valor: "fragilidade", rotulo: "Fragilidade", icone: AlertTriangle },
  { valor: "tecnico", rotulo: "Técnico", icone: Ruler },
  { valor: "comparacao", rotulo: "Comparação", icone: GitCompareArrows },
];

export interface HudSimulacao3DProps {
  posicoes: PosicaoCarga[];
  alocados: number;
  totalVolumes: number;
  pesoKg: number | null;
  capacidadeKg: number | null;
  volumeCompartimentoM3: number | null;
  ocupacao: number | null;
  pendentes: number;
  simulado: boolean;
  simulando: boolean;
  podeRecalcular: boolean;
  onRecalcular: () => void;
  nomeCompartimento?: string;
  equilibrio?: EquilibrioCarga | null;
  pesoEixos?: AnalisePesoEixos | null;
  maximizado?: boolean;
  onAlternarMaximizar?: () => void;
  veiculoDim?: { comprimento: number; largura: number; altura: number } | null;
  configVeiculo?: Pick<ConfigVeiculo3D, "ehCarreta" | "tipoCarroceria"> | null;
  comparacaoA?: MetricasColunaComparacao | null;
  comparacaoB?: MetricasColunaComparacao | null;
  comparacaoModoHeuristica?: boolean;
  veiculoCompId?: string;
  veiculosCompativeis?: OpcaoVeiculoComparacao[];
  carregandoCompativeis?: boolean;
  progressoCompativeisPct?: number;
  onSelecionarVeiculoComp?: (id: string) => void;
  onPromoverVeiculoComp?: () => void;
  onSelecionarVolume?: (linhaId: string) => void;
}

function formatarInteiro(valor: number): string {
  return Math.round(valor).toLocaleString("pt-BR");
}

function formatarVolumeM3(valor: number): string {
  return valor.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function HudSimulacao3DOverlay({
  posicoes,
  alocados,
  totalVolumes,
  pesoKg,
  capacidadeKg,
  volumeCompartimentoM3,
  ocupacao,
  pendentes,
  simulado,
  simulando,
  podeRecalcular,
  onRecalcular,
  nomeCompartimento = "no veículo",
  equilibrio,
  pesoEixos = null,
  maximizado = false,
  onAlternarMaximizar,
  veiculoDim = null,
  configVeiculo = null,
  comparacaoA = null,
  comparacaoB = null,
  comparacaoModoHeuristica = true,
  veiculoCompId = "",
  veiculosCompativeis = [],
  carregandoCompativeis = false,
  progressoCompativeisPct = 0,
  onSelecionarVeiculoComp,
  onPromoverVeiculoComp,
  onSelecionarVolume,
}: HudSimulacao3DProps) {
  const modoVisualizacao = useSimulador3DStore((s) => s.modoVisualizacao);
  const setModoVisualizacao = useSimulador3DStore((s) => s.setModoVisualizacao);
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

  const descricoes = useMemo(
    () => new Map(MODOS_VISUALIZACAO_3D.map((m) => [m.valor, m.descricao])),
    [],
  );

  const metricas = useMemo(
    () => calcularMetricasCarregamentoAoVivo(posicoes, etapaAtual, capacidadeKg, volumeCompartimentoM3, pendentes),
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

  const alternarPlay = () => {
    if (!simulado || totalEtapas === 0) return;
    if (!reproduzindo && progressoAnimacao >= 0.999) setProgressoAnimacao(0);
    setReproduzindo(!reproduzindo);
  };

  return (
    <>
      {/* Botão flutuante para maximizar/restaurar a área da simulação 3D */}
      {onAlternarMaximizar && (
        <button
          type="button"
          onClick={onAlternarMaximizar}
          title={maximizado ? "Restaurar tamanho da simulação (Esc)" : "Maximizar área da simulação 3D"}
          className={cn(
            "absolute left-3 top-3 z-30 items-center gap-1.5 rounded-lg border border-sim-hudBorder bg-sim-hudBg/90 px-2.5 py-1.5 text-xs font-medium text-sim-hudText shadow-xl backdrop-blur-md transition-colors hover:bg-sim-hudActiveBg hover:text-sim-hudActiveText",
            maximizado ? "flex" : "hidden lg:flex",
          )}
        >
          {maximizado ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          <span>{maximizado ? "Restaurar tela" : "Maximizar 3D"}</span>
        </button>
      )}

      {/* Menu lateral esquerdo flutuante (desktop) */}
      <nav
        aria-label="Modos de visualização 3D"
        className="absolute left-3 top-1/2 z-20 hidden w-48 -translate-y-1/2 flex-col gap-0.5 rounded-xl border border-sim-hudBorder bg-sim-hudBg/88 p-1.5 shadow-2xl backdrop-blur-md lg:flex"
      >
        {ORDEM_MENU_MODOS.map((item) => {
          const Icone = item.icone;
          const ativo = modoVisualizacao === item.valor;
          return (
            <button
              key={item.valor}
              type="button"
              title={descricoes.get(item.valor)}
              onClick={() => setModoVisualizacao(item.valor)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                ativo
                  ? "bg-sim-hudActiveBg font-semibold text-sim-hudActiveText shadow-sm"
                  : "text-sim-hudMuted hover:bg-sim-hudBorder/45 hover:text-sim-hudText",
              )}
            >
              <Icone className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{item.rotulo}</span>
            </button>
          );
        })}
      </nav>

      {/* Card superior direito flutuante: diagnóstico de equilíbrio, segurança e entregas (desktop) */}
      {modoVisualizacao === "peso" ||
      modoVisualizacao === "sequencia" ||
      modoVisualizacao === "raiox" ||
      modoVisualizacao === "comparacao" ? (
        <PainelModoSimulacao3D
          posicoes={posicoes}
          veiculoDim={veiculoDim}
          configVeiculo={configVeiculo}
          comparacaoA={comparacaoA}
          comparacaoB={comparacaoB}
          comparacaoModoHeuristica={comparacaoModoHeuristica}
          veiculoCompId={veiculoCompId}
          veiculosCompativeis={veiculosCompativeis}
          carregandoCompativeis={carregandoCompativeis}
          progressoCompativeisPct={progressoCompativeisPct}
          onSelecionarVeiculoComp={onSelecionarVeiculoComp}
          onPromoverVeiculoComp={onPromoverVeiculoComp}
          onSelecionarVolume={onSelecionarVolume}
        />
      ) : (
        simulado &&
        equilibrio &&
        alocados > 0 && (
        <div className="absolute right-3 top-3 z-20 hidden w-64 space-y-2 rounded-xl border border-sim-hudBorder bg-sim-hudBg/88 p-3 text-xs text-sim-hudText shadow-2xl backdrop-blur-md xl:block">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sim-hudMuted">Equilíbrio lateral</span>
            <span className="font-medium">
              Esq {Math.round(equilibrio.esquerdaPct)}% · Dir {Math.round(equilibrio.direitaPct)}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sim-hudMuted">Frente / Traseira</span>
            <span className="font-medium">
              {Math.round(equilibrio.frentePct)}% · {Math.round(equilibrio.traseiraPct)}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sim-hudMuted">Validador carga</span>
            <span
              className={cn(
                "font-semibold",
                equilibrio.seguranca.status === "segura"
                  ? "text-emerald-400"
                  : equilibrio.seguranca.status === "atencao"
                    ? "text-amber-400"
                    : "text-destructive",
              )}
            >
              {equilibrio.seguranca.status === "segura"
                ? "sem violações"
                : `${equilibrio.seguranca.travados}/${alocados} travados`}
            </span>
          </div>
          {pesoEixos && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sim-hudMuted">Peso por eixo</span>
              <span
                className={cn(
                  "font-semibold",
                  pesoEixos.status === "ok" ? "text-emerald-400" : pesoEixos.status === "tolerancia" ? "text-amber-400" : "text-destructive",
                )}
              >
                {pesoEixos.status === "ok" ? "dentro do limite" : pesoEixos.status === "tolerancia" ? "na tolerância" : "excesso"}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-sim-hudMuted">Não alocadas</span>
            <span className={cn("font-semibold", pendentes > 0 ? "text-destructive" : "text-sim-hudText")}>
              {formatarInteiro(pendentes)}
            </span>
          </div>
          <div className="rounded-lg border border-sim-hudBorder/70 bg-sim-canvasDark/60 p-2 text-[11px] leading-snug text-sim-hudMuted">
            {equilibrio.seguranca.mensagem}
            {equilibrio.resumoPedidos.length > 1 && (
              <span className="mt-1 block text-[10px] text-sim-hudMuted">
                {equilibrio.resumoPedidos.length} entregas em sequência LIFO (última no fundo, 1ª perto da porta).
              </span>
            )}
          </div>
        </div>
        )
      )}

      {/* Rodapé flutuante sobre a cena 3D (desktop) */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 hidden items-end justify-between gap-3 lg:flex">
        {/* Quadro 1 (Esquerda): Grade 3x2 de métricas ao vivo */}
        {simulado ? (
          <div className="pointer-events-auto grid w-[315px] shrink-0 grid-cols-3 gap-x-4 gap-y-2.5 rounded-xl border border-sim-hudBorder bg-sim-hudBg/88 px-3.5 py-3 text-sim-hudText shadow-2xl backdrop-blur-md">
            <div className="min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-wider text-sim-hudMuted">Carregados</p>
              <p className="truncate text-base font-bold leading-tight">{formatarInteiro(metricas.carregados)}</p>
              <p className="truncate text-[10px] text-sim-hudMuted">de {formatarInteiro(alocados)} vol.</p>
            </div>
            <div className="min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-wider text-sim-hudMuted">Restantes</p>
              <p className="truncate text-base font-bold leading-tight">{formatarInteiro(metricas.restantes)}</p>
              <p className="truncate text-[10px] text-sim-hudMuted">fora do veículo</p>
            </div>
            <div className="min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-wider text-sim-hudMuted">Peso</p>
              <p className="truncate text-base font-bold leading-tight">{formatarInteiro(metricas.pesoCarregadoKg)} kg</p>
              <p className="truncate text-[10px] text-sim-hudMuted">
                {capacidadeKg !== null ? `lim. ${formatarInteiro(capacidadeKg)} kg` : "sem limite"}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-wider text-sim-hudMuted">Volume</p>
              <p className="truncate text-base font-bold leading-tight">{formatarVolumeM3(metricas.volumeCarregadoM3)} m³</p>
              <p className="truncate text-[10px] text-sim-hudMuted">
                {metricas.volumeCompartimentoM3 !== null ? `de ${formatarVolumeM3(metricas.volumeCompartimentoM3)} m³` : "baú"}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-wider text-sim-hudMuted">Aproveit.</p>
              <p className="truncate text-base font-bold leading-tight">{Math.round(metricas.aproveitamentoPct)}%</p>
              <p className="truncate text-[10px] text-sim-hudMuted">do baú</p>
            </div>
            <div className="min-w-0">
              <p className="text-[9px] font-medium uppercase tracking-wider text-sim-hudMuted">Não aloc.</p>
              <p className={cn("truncate text-base font-bold leading-tight", pendentes > 0 ? "text-destructive" : "text-sim-hudText")}>
                {formatarInteiro(pendentes)}
              </p>
              <p className="truncate text-[10px] text-sim-hudMuted">{pendentes === 0 ? "tudo coube" : "fora"}</p>
            </div>
          </div>
        ) : (
          <div />
        )}

        {/* Quadro 2 (Centro): Resumo textual + linha do tempo */}
        <div className="pointer-events-auto min-w-0 max-w-md flex-1 rounded-xl border border-sim-hudBorder bg-sim-hudBg/88 px-3.5 py-2.5 text-sim-hudText shadow-2xl backdrop-blur-md">
          <p className="truncate text-[11px] text-sim-hudMuted">
            {!simulado
              ? "Carga organizada ao lado do veículo — clique em Recalcular para simular"
              : reproduzindo
                ? `Carregando volume ${Math.min(metricas.carregados + 1, alocados)} de ${alocados}...`
                : metricas.restantes > 0
                  ? "Pressione reproduzir para acompanhar o carregamento um a um"
                  : "Organização da carga concluída"}
          </p>
          {simulado && <p className="mt-0.5 text-xs font-semibold leading-snug text-sim-hudText">{textoResumo}</p>}
          {simulado && (
            <div className="mt-2 flex items-center gap-2">
              <Slider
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
              <span className="w-12 shrink-0 text-right font-mono text-[10px] text-sim-hudMuted">
                {etapaAtual}/{totalEtapas}
              </span>
            </div>
          )}
        </div>

        {/* Quadro 3 (Direita): Reprodução, velocidade e botão Recalcular */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-sim-hudBorder bg-sim-hudBg/88 p-1.5 text-sim-hudText shadow-2xl backdrop-blur-md">
            <button
              type="button"
              disabled={!simulado}
              onClick={reiniciarAnimacao}
              title="Reiniciar carregamento"
              className="flex h-7 w-7 items-center justify-center rounded-md text-sim-hudMuted transition-colors hover:bg-sim-hudBorder/50 hover:text-sim-hudText disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!simulado || etapaAtual <= 0}
              onClick={() => avancarEtapa(-1)}
              title="Etapa anterior"
              className="flex h-7 w-7 items-center justify-center rounded-md text-sim-hudMuted transition-colors hover:bg-sim-hudBorder/50 hover:text-sim-hudText disabled:opacity-40"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!simulado}
              onClick={alternarPlay}
              title={reproduzindo ? "Pausar carregamento" : "Reproduzir carregamento"}
              className="flex h-7 w-7 items-center justify-center rounded-md bg-sim-hudBorder/60 text-sim-hudText transition-colors hover:bg-sim-hudBorder disabled:opacity-40"
            >
              {reproduzindo ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              disabled={!simulado || etapaAtual >= totalEtapas}
              onClick={() => avancarEtapa(1)}
              title="Próxima etapa"
              className="flex h-7 w-7 items-center justify-center rounded-md text-sim-hudMuted transition-colors hover:bg-sim-hudBorder/50 hover:text-sim-hudText disabled:opacity-40"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
            <div className="mx-1 h-4 w-px bg-sim-hudBorder" />
            {VELOCIDADES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVelocidade(v)}
                className={cn(
                  "rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors",
                  velocidade === v
                    ? "bg-sim-hudBorder text-sim-hudText"
                    : "text-sim-hudMuted hover:text-sim-hudText",
                )}
              >
                {v}×
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={simulando || !podeRecalcular}
            onClick={onRecalcular}
            className="flex h-10 items-center gap-2 rounded-xl bg-sim-hudActiveBg px-3.5 text-xs font-semibold text-sim-hudActiveText shadow-2xl transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {simulando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Otimizar novamente
          </button>
        </div>
      </div>
    </>
  );
}