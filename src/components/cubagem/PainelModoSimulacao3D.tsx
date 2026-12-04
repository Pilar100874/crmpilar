import { useMemo } from "react";
import { ArrowLeftRight, DoorOpen, Loader2, RotateCcw } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  calcularAnalisePesoCarga,
  calcularEntregasEAcessibilidade,
  type MetricasColunaComparacao,
  type OpcaoVeiculoComparacao,
} from "@/lib/cubagem/analiseSimulacao3D";
import type { ConfigVeiculo3D } from "@/lib/cubagem/bibliotecaVeiculos3D";
import type { PosicaoCarga } from "@/lib/cubagem/planejamentoCarga";
import { useSimulador3DStore } from "@/lib/cubagem/simuladorStore";
import { cn } from "@/lib/utils";

export interface PainelModoSimulacao3DProps {
  posicoes: PosicaoCarga[];
  veiculoDim: { comprimento: number; largura: number; altura: number } | null;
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

function fmtInt(v: number): string {
  return Math.round(v).toLocaleString("pt-BR");
}

function fmtDec(v: number, casas = 2): string {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function PainelModoSimulacao3D({
  posicoes,
  veiculoDim,
  configVeiculo,
  comparacaoA,
  comparacaoB,
  comparacaoModoHeuristica = true,
  veiculoCompId = "",
  veiculosCompativeis = [],
  carregandoCompativeis = false,
  progressoCompativeisPct = 0,
  onSelecionarVeiculoComp,
  onPromoverVeiculoComp,
  onSelecionarVolume,
}: PainelModoSimulacao3DProps) {
  const modoVisualizacao = useSimulador3DStore((s) => s.modoVisualizacao);
  const modoRaioX = useSimulador3DStore((s) => s.modoRaioX);
  const transparencia = useSimulador3DStore((s) => s.transparencia);
  const planoCorteAtivo = useSimulador3DStore((s) => s.planoCorteAtivo);
  const planoCorte = useSimulador3DStore((s) => s.planoCorte);
  const portasAbertas = useSimulador3DStore((s) => s.portasAbertas);
  const entregaDestacada = useSimulador3DStore((s) => s.entregaDestacada);
  const idsDescarregados = useSimulador3DStore((s) => s.idsDescarregados);

  const setModoRaioX = useSimulador3DStore((s) => s.setModoRaioX);
  const setTransparencia = useSimulador3DStore((s) => s.setTransparencia);
  const setPlanoCorteAtivo = useSimulador3DStore((s) => s.setPlanoCorteAtivo);
  const setPlanoCorte = useSimulador3DStore((s) => s.setPlanoCorte);
  const setPortasAbertas = useSimulador3DStore((s) => s.setPortasAbertas);
  const setEntregaDestacada = useSimulador3DStore((s) => s.setEntregaDestacada);
  const descarregarVolumes = useSimulador3DStore((s) => s.descarregarVolumes);
  const restaurarDescargaVirtual = useSimulador3DStore((s) => s.restaurarDescargaVirtual);

  const analisePeso = useMemo(() => {
    if (modoVisualizacao !== "peso" || !veiculoDim || posicoes.length === 0) return null;
    return calcularAnalisePesoCarga(veiculoDim, posicoes, configVeiculo);
  }, [modoVisualizacao, veiculoDim, posicoes, configVeiculo]);

  const analiseEntregas = useMemo(() => {
    if (modoVisualizacao !== "sequencia" || posicoes.length === 0) return null;
    return calcularEntregasEAcessibilidade(posicoes, idsDescarregados, entregaDestacada);
  }, [modoVisualizacao, posicoes, idsDescarregados, entregaDestacada]);

  const cardBase =
    "absolute right-3 top-3 z-20 hidden max-h-[calc(100%-7.5rem)] w-80 flex-col gap-3 overflow-y-auto rounded-xl border border-sim-hudBorder bg-sim-hudBg/92 p-3.5 text-xs text-sim-hudText shadow-2xl backdrop-blur-md lg:flex";

  if (modoVisualizacao === "peso" && analisePeso) {
    return (
      <aside aria-label="Distribuição de peso" className={cardBase}>
        <div>
          <h3 className="text-sm font-semibold text-sim-hudText">Distribuição de peso</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-sim-hudMuted">
            Mapa térmico da pressão sobre o piso e centro de massa estimado da carga.
          </p>
        </div>

        <div className="space-y-2 border-b border-sim-hudBorder/70 pb-3 text-[11px]">
          <div className="flex items-start justify-between gap-2">
            <span className="text-sim-hudMuted">Centro de massa, comprimento</span>
            <span className="text-right font-semibold text-sim-hudText">
              {fmtDec(analisePeso.centroMassaComprimentoM)} m da frente ({analisePeso.centroMassaComprimentoPct}%)
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sim-hudMuted">Centro de massa, largura</span>
            <span className="font-semibold text-sim-hudText">
              {analisePeso.centroMassaLarguraPct}% ({analisePeso.ladoCentroMassa})
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sim-hudMuted">Altura do centro de massa</span>
            <span className="font-semibold text-sim-hudText">{fmtDec(analisePeso.alturaCentroMassaM)} m</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sim-hudMuted">Lado esquerdo / direito</span>
            <span className="font-semibold text-sim-hudText">
              {fmtInt(analisePeso.pesoEsquerdoKg)} kg / {fmtInt(analisePeso.pesoDireitoKg)} kg
            </span>
          </div>
        </div>

        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-sim-hudMuted">
            Peso por seção, da cabine às portas
          </p>
          <div className="grid items-end gap-1.5" style={{ gridTemplateColumns: `repeat(${analisePeso.secoes.length}, minmax(0, 1fr))` }}>
            {analisePeso.secoes.map((sec) => (
              <div key={sec.indice} className="flex flex-col items-center gap-1">
                <div className="flex h-12 w-full items-end">
                  <div
                    className="w-full rounded-sm transition-all"
                    style={{ height: `${sec.percentualAltura}%`, backgroundColor: sec.cor }}
                    title={`Seção ${sec.indice + 1}: ${fmtInt(sec.pesoKg)} kg`}
                  />
                </div>
                <span className="text-[10px] text-sim-hudMuted">
                  {sec.pesoToneladas >= 0.1 ? `${sec.pesoToneladas.toFixed(1)}t` : `${sec.pesoKg}kg`}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 border-t border-sim-hudBorder/70 pt-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-sim-hudMuted">
            Parcela da carga por grupo de eixos (estimativa)
          </p>
          {analisePeso.gruposEixos.map((g) => (
            <div key={g.rotulo} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-sim-hudMuted">{g.rotulo}</span>
              <span className="font-semibold text-sim-hudText">
                {fmtInt(g.pesoKg)} kg · {g.percentual}%
              </span>
            </div>
          ))}
        </div>

        {analisePeso.volumesMaisPesados.length > 0 && (
          <div className="space-y-1.5 border-t border-sim-hudBorder/70 pt-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-sim-hudMuted">
              Volumes mais pesados
            </p>
            <div className="flex flex-wrap gap-1.5">
              {analisePeso.volumesMaisPesados.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelecionarVolume?.(v.linhaId)}
                  className="rounded-lg border border-sim-hudBorder bg-sim-canvasDark/70 px-2.5 py-1 text-[11px] font-medium text-sim-hudText transition-colors hover:border-sim-hudText/50 hover:bg-sim-hudBorder/40"
                >
                  {v.rotulo} · {fmtInt(v.pesoKg)} kg
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="rounded-lg border border-sim-hudBorder/70 bg-sim-canvasDark/50 p-2.5 text-[10px] leading-relaxed text-sim-hudMuted">
          Estimativa simplificada, só da mercadoria, sem a tara do veículo. Não é certificação de segurança rodoviária. A validação operacional exige dados reais do veículo, limites legais por eixo, características das embalagens e sistemas de fixação.
        </p>
      </aside>
    );
  }

  if (modoVisualizacao === "sequencia" && analiseEntregas) {
    const rotuloDestaque =
      entregaDestacada !== null
        ? analiseEntregas.entregas.find((e) => e.ordemEntrega === entregaDestacada)?.rotuloDestino ?? null
        : null;

    return (
      <aside aria-label="Ordem de entrega" className={cardBase}>
        {rotuloDestaque && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-sim-hudBorder bg-sim-canvasDark/75 px-2.5 py-1.5 text-[11px]">
            <span className="truncate font-medium text-sim-hudText">Em destaque: {rotuloDestaque}</span>
            <button
              type="button"
              onClick={() => setEntregaDestacada(null)}
              className="shrink-0 text-sim-hudMuted transition-colors hover:text-sim-hudText"
            >
              limpar
            </button>
          </div>
        )}

        <div>
          <h3 className="text-sm font-semibold text-sim-hudText">Ordem de entrega</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-sim-hudMuted">
            Primeiras entregas perto das portas. Selecione um destino para destacar a carga dele.
          </p>
        </div>

        <div className="space-y-1.5">
          {analiseEntregas.entregas.map((e) => {
            const selecionada = entregaDestacada === e.ordemEntrega;
            return (
              <button
                key={e.ordemEntrega}
                type="button"
                onClick={() => setEntregaDestacada(selecionada ? null : e.ordemEntrega)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors",
                  selecionada
                    ? "border-sim-hudText/70 bg-sim-hudBorder/40"
                    : "border-sim-hudBorder/70 bg-sim-canvasDark/50 hover:border-sim-hudBorder hover:bg-sim-hudBorder/25",
                )}
              >
                <span className="h-7 w-1 shrink-0 rounded-full" style={{ backgroundColor: e.cor }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-sim-hudText">
                    {e.ordemEntrega}ª entrega · {e.rotuloDestino}
                  </p>
                  <p className="text-[11px] text-sim-hudMuted">
                    {fmtInt(e.volumesABordo)} {e.volumesABordo === 1 ? "volume" : "volumes"} a bordo
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-sim-hudBorder/70 pt-2.5">
          <span className="text-[11px] text-sim-hudMuted">Portas traseiras abertas</span>
          <Switch
            checked={portasAbertas}
            onCheckedChange={setPortasAbertas}
            aria-label="Portas traseiras abertas"
          />
        </div>

        <div className="space-y-2 rounded-lg border border-sim-hudBorder/70 bg-sim-canvasDark/55 p-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-sim-hudMuted">Acessíveis sem mover outra carga</span>
            <span className="font-semibold text-emerald-400">{fmtInt(analiseEntregas.acessiveisIds.length)}</span>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-sim-hudMuted">Exigem movimentação adicional</span>
            <span className="font-semibold text-sim-hudText">{fmtInt(analiseEntregas.exigemMovimentacao)}</span>
          </div>
          <button
            type="button"
            disabled={analiseEntregas.acessiveisIds.length === 0}
            onClick={() => descarregarVolumes(analiseEntregas.acessiveisIds)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sim-hudActiveBg px-3 py-2 text-xs font-semibold text-sim-hudActiveText transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <DoorOpen className="h-3.5 w-3.5" />
            Descarregar {fmtInt(analiseEntregas.acessiveisIds.length)} volumes acessíveis
          </button>
          {analiseEntregas.totalDescarregados > 0 && (
            <button
              type="button"
              onClick={restaurarDescargaVirtual}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-sim-hudBorder px-2.5 py-1.5 text-[11px] font-medium text-sim-hudMuted transition-colors hover:bg-sim-hudBorder/40 hover:text-sim-hudText"
            >
              <RotateCcw className="h-3 w-3" />
              Restaurar carga ({fmtInt(analiseEntregas.totalDescarregados)} fora)
            </button>
          )}
        </div>

        <p className="rounded-lg border border-sim-hudBorder/70 bg-sim-canvasDark/50 p-2.5 text-[10px] leading-relaxed text-sim-hudMuted">
          Critério: um volume sai se nada estiver apoiado nele e se o caminho reto até as portas estiver livre. Considera que as entregas anteriores já saíram. Descarga virtual, para planejamento.
        </p>
      </aside>
    );
  }

  if (modoVisualizacao === "raiox") {
    const transparenteAtivo = modoRaioX !== "fechado";
    const comprimentoM = (veiculoDim?.comprimento ?? 600) / 100;
    const posicaoCorteM = (comprimentoM * planoCorte) / 100;

    return (
      <aside aria-label="Raio-X" className={cardBase}>
        <div>
          <h3 className="text-sm font-semibold text-sim-hudText">Raio-X</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-sim-hudMuted">
            As paredes ficam translúcidas e a estrutura continua visível. Gire o veículo livremente.
          </p>
        </div>

        <div className="space-y-3 border-b border-sim-hudBorder/70 pb-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-sim-hudMuted">Carroceria transparente</span>
            <Switch
              checked={transparenteAtivo}
              onCheckedChange={(checked) => setModoRaioX(checked ? "semitransparente" : "fechado")}
              aria-label="Carroceria transparente"
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-sim-hudMuted">Transparência da carroceria</span>
              <span className="font-semibold text-sim-hudText">{transparencia}%</span>
            </div>
            <Slider
              value={[transparencia]}
              min={0}
              max={100}
              step={1}
              disabled={!transparenteAtivo}
              onValueChange={([v]) => setTransparencia(v ?? 62)}
              aria-label="Transparência da carroceria"
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-sim-hudMuted">Plano de corte</span>
            <Switch
              checked={planoCorteAtivo}
              onCheckedChange={setPlanoCorteAtivo}
              aria-label="Plano de corte"
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-sim-hudMuted">Posição do corte</span>
              <span className="font-semibold text-sim-hudText">{fmtDec(posicaoCorteM)} m da frente</span>
            </div>
            <Slider
              value={[planoCorte]}
              min={5}
              max={100}
              step={1}
              disabled={!planoCorteAtivo}
              onValueChange={([v]) => setPlanoCorte(v ?? 100)}
              aria-label="Posição do corte"
            />
          </div>
        </div>

        <p className="rounded-lg border border-sim-hudBorder/70 bg-sim-canvasDark/50 p-2.5 text-[10px] leading-relaxed text-sim-hudMuted">
          Deslize o plano das portas até a cabine para ver cada seção da carga.
        </p>
      </aside>
    );
  }

  if (modoVisualizacao === "comparacao" && comparacaoA && comparacaoB) {
    const linhasTabela: {
      rotulo: string;
      valA: string;
      valB: string;
      melhor: "a" | "b" | "empate";
    }[] = [
      {
        rotulo: "Volumes transportados",
        valA: fmtInt(comparacaoA.volumesTransportados),
        valB: fmtInt(comparacaoB.volumesTransportados),
        melhor:
          comparacaoA.volumesTransportados > comparacaoB.volumesTransportados
            ? "a"
            : comparacaoB.volumesTransportados > comparacaoA.volumesTransportados
              ? "b"
              : "empate",
      },
      {
        rotulo: "Volumes restantes",
        valA: fmtInt(comparacaoA.volumesRestantes),
        valB: fmtInt(comparacaoB.volumesRestantes),
        melhor:
          comparacaoA.volumesRestantes < comparacaoB.volumesRestantes
            ? "a"
            : comparacaoB.volumesRestantes < comparacaoA.volumesRestantes
              ? "b"
              : "empate",
      },
      {
        rotulo: "Peso total",
        valA: `${fmtInt(comparacaoA.pesoTotalKg)} kg`,
        valB: `${fmtInt(comparacaoB.pesoTotalKg)} kg`,
        melhor: "empate",
      },
      {
        rotulo: "Aproveitamento",
        valA: `${comparacaoA.aproveitamentoPct}%`,
        valB: `${comparacaoB.aproveitamentoPct}%`,
        melhor:
          comparacaoA.aproveitamentoPct > comparacaoB.aproveitamentoPct
            ? "a"
            : comparacaoB.aproveitamentoPct > comparacaoA.aproveitamentoPct
              ? "b"
              : "empate",
      },
      {
        rotulo: "Espaço disponível",
        valA: `${fmtDec(comparacaoA.espacoDisponivelM3, 1)} m³`,
        valB: `${fmtDec(comparacaoB.espacoDisponivelM3, 1)} m³`,
        melhor: "empate",
      },
      {
        rotulo: "Piso livre até as portas",
        valA: `${fmtDec(comparacaoA.pisoLivrePortasM)} m`,
        valB: `${fmtDec(comparacaoB.pisoLivrePortasM)} m`,
        melhor:
          comparacaoA.pisoLivrePortasM > comparacaoB.pisoLivrePortasM
            ? "a"
            : comparacaoB.pisoLivrePortasM > comparacaoA.pisoLivrePortasM
              ? "b"
              : "empate",
      },
      {
        rotulo: "Volumes em conflito com a ordem de entrega",
        valA: fmtInt(comparacaoA.conflitosOrdemEntrega),
        valB: fmtInt(comparacaoB.conflitosOrdemEntrega),
        melhor:
          comparacaoA.conflitosOrdemEntrega < comparacaoB.conflitosOrdemEntrega
            ? "a"
            : comparacaoB.conflitosOrdemEntrega < comparacaoA.conflitosOrdemEntrega
              ? "b"
              : "empate",
      },
      {
        rotulo: "Desvio lateral do centro de massa",
        valA: `${fmtInt(comparacaoA.desvioLateralCm)} cm`,
        valB: `${fmtInt(comparacaoB.desvioLateralCm)} cm`,
        melhor:
          comparacaoA.desvioLateralCm < comparacaoB.desvioLateralCm
            ? "a"
            : comparacaoB.desvioLateralCm < comparacaoA.desvioLateralCm
              ? "b"
              : "empate",
      },
      {
        rotulo: "Veículos para levar tudo",
        valA: fmtInt(comparacaoA.veiculosParaLevarTudo),
        valB: fmtInt(comparacaoB.veiculosParaLevarTudo),
        melhor:
          comparacaoA.veiculosParaLevarTudo < comparacaoB.veiculosParaLevarTudo
            ? "a"
            : comparacaoB.veiculosParaLevarTudo < comparacaoA.veiculosParaLevarTudo
              ? "b"
              : "empate",
      },
      {
        rotulo: "Violações no validador",
        valA: fmtInt(comparacaoA.violacoesValidador),
        valB: fmtInt(comparacaoB.violacoesValidador),
        melhor:
          comparacaoA.violacoesValidador < comparacaoB.violacoesValidador
            ? "a"
            : comparacaoB.violacoesValidador < comparacaoA.violacoesValidador
              ? "b"
              : "empate",
      },
      {
        rotulo: "Tempo de cálculo",
        valA: `${fmtInt(comparacaoA.tempoMs)} ms`,
        valB: `${fmtInt(comparacaoB.tempoMs)} ms`,
        melhor: "empate",
      },
    ];

    return (
      <aside aria-label="Comparação" className={cardBase}>
        <div>
          <h3 className="text-sm font-semibold text-sim-hudText">Comparação</h3>
          <p className="mt-0.5 text-[11px] leading-snug text-sim-hudMuted">
            Mesmas mercadorias, mesmas dimensões e mesmas restrições nos dois veículos.
          </p>
        </div>

        {onSelecionarVeiculoComp && (
          <div className="space-y-2 border-b border-sim-hudBorder/70 pb-3">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-sim-hudMuted">
              Comparar com outro veículo compatível
            </span>
            {carregandoCompativeis ? (
              <div className="flex items-center gap-2 rounded-lg border border-sim-hudBorder/70 bg-sim-canvasDark/60 px-2.5 py-2 text-[11px] text-sim-hudMuted">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span>Buscando veículos compatíveis ({progressoCompativeisPct}%)...</span>
              </div>
            ) : veiculosCompativeis.length > 0 ? (
              <Select
                value={veiculoCompId || "__heuristica__"}
                onValueChange={(v) => onSelecionarVeiculoComp(v === "__heuristica__" ? "" : v)}
              >
                <SelectTrigger
                  aria-label="Selecionar veículo compatível para comparação"
                  className="h-8 border-sim-hudBorder bg-sim-canvasDark/80 text-[11px] text-sim-hudText"
                >
                  <SelectValue placeholder="Escolha outro veículo" />
                </SelectTrigger>
                <SelectContent className="z-[10050]">
                  <SelectItem value="__heuristica__">Mesmo veículo (Simples × Avançado)</SelectItem>
                  {veiculosCompativeis.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.placa} · {v.nome} ({v.ocupacaoPct}%){v.recomendado ? " · Ideal" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="rounded-lg border border-sim-hudBorder/70 bg-sim-canvasDark/50 px-2.5 py-1.5 text-[11px] text-sim-hudMuted">
                Nenhum outro veículo cadastrado comporta 100% desta carga.
              </p>
            )}

            {!comparacaoModoHeuristica && veiculoCompId && onPromoverVeiculoComp && (
              <button
                type="button"
                onClick={onPromoverVeiculoComp}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sim-hudActiveBg px-3 py-2 text-xs font-semibold text-sim-hudActiveText transition-opacity hover:opacity-90"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                <span>Usar {comparacaoB.rotulo} como principal</span>
              </button>
            )}
          </div>
        )}

        <div className="space-y-1.5 text-[11px]">
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2 border-b border-sim-hudBorder/70 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-sim-hudMuted">
            <span />
            <span className="w-16 truncate text-right">{comparacaoA.rotulo}</span>
            <span className="w-20 truncate text-right">{comparacaoB.rotulo}</span>
          </div>
          {linhasTabela.map((l) => (
            <div key={l.rotulo} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
              <span className="leading-snug text-sim-hudMuted">{l.rotulo}</span>
              <span
                className={cn(
                  "w-16 text-right font-semibold",
                  l.melhor === "a" ? "text-emerald-400" : "text-sim-hudText",
                )}
              >
                {l.valA}
              </span>
              <span
                className={cn(
                  "w-20 text-right font-semibold",
                  l.melhor === "b" ? "text-emerald-400" : "text-sim-hudText",
                )}
              >
                {l.valB}
              </span>
            </div>
          ))}
        </div>

        <div className="space-y-1 border-t border-sim-hudBorder/70 pt-2.5 text-[10px] leading-snug text-sim-hudMuted">
          {comparacaoModoHeuristica ? (
            <>
              <p>
                <strong className="text-sim-hudText">A (à esquerda):</strong> ordem original do manifesto, primeiro encaixe viável.
              </p>
              <p>
                <strong className="text-sim-hudText">B (à direita):</strong> otimização avançada com equilíbrio lateral, empilhamento e ordem de entrega LIFO.
              </p>
            </>
          ) : (
            <>
              <p>
                <strong className="text-sim-hudText">A (à esquerda):</strong> {comparacaoA.rotulo}
              </p>
              <p>
                <strong className="text-sim-hudText">B (à direita):</strong> {comparacaoB.rotulo}
              </p>
            </>
          )}
        </div>

        <p className="rounded-lg border border-sim-hudBorder/70 bg-sim-canvasDark/50 p-2.5 text-[10px] leading-relaxed text-sim-hudMuted">
          Resultado produzido pelos dois algoritmos reais, sem ajuste. Heurísticas não garantem o ótimo global.
        </p>
      </aside>
    );
  }

  return null;
}