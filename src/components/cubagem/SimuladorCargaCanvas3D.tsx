import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ACESFilmicToneMapping, SRGBColorSpace } from "three";
import { GalpaoIndustrial3D } from "./GalpaoIndustrial3D";
import { Veiculo3D, alturaPisoVeiculo } from "./Veiculo3D";
import { CargaAnimada3D } from "./Mercadorias3D";
import { CameraControlador3D, CuboNavegacao3D } from "./CameraENavegacao3D";
import { DistribuicaoPesoMetros3D } from "./DistribuicaoPesoMetros3D";
import { capacidadeEfetivaPesoKg, numeroPositivo, type DadosCubagemVeiculo } from "@/lib/cubagem/calculosCubagem";
import { CORES_NIVEL_PESO, calcularDistribuicaoPesoPorMetro } from "@/lib/cubagem/coresModos";
import { inferirTipoMercadoria, type PosicaoCarga, type VolumeCarga } from "@/lib/cubagem/planejamentoCarga";
import { useSimulador3DStore } from "@/lib/cubagem/simuladorStore";
import {
  inferirConfigVeiculo3D,
  obterModeloBiblioteca,
  type ConfigVeiculo3D,
} from "@/lib/cubagem/bibliotecaVeiculos3D";
import { cn } from "@/lib/utils";
import {
  AvisoRecuperacaoCanvas3D,
  LimiteErroCanvas3D,
  MonitorContextoCanvas3D,
  useRecuperacaoCanvas3D,
} from "./RecuperacaoCanvas3D";
import { usePerfilGraficoCanvas3D } from "./usePerfilGraficoCanvas3D";
import { useAtualizacaoAnimacao3D } from "./useAtualizacaoAnimacao3D";

export interface SimuladorCargaCanvas3DProps {
  veiculo?: DadosCubagemVeiculo | null;
  veiculoComparacao?: DadosCubagemVeiculo | null;
  linhas: VolumeCarga[];
  posicoes: PosicaoCarga[];
  posicoesComparacao?: PosicaoCarga[];
  selecionado?: string;
  onSelecionar?: (linhaId: string) => void;
  className?: string;
  hudOverlay?: ReactNode;
  ocultarControlesPadrao?: boolean;
  configVeiculo?: ConfigVeiculo3D | null;
  configVeiculoComparacao?: ConfigVeiculo3D | null;
  ignorarEstadoAvancadoStore?: boolean;
  apresentacaoEstatica?: boolean;
  permitirRotacaoEstatica?: boolean;
}

function normalizarBauMetros(v?: DadosCubagemVeiculo | null) {
  const c = numeroPositivo(v?.comprimento_interno_cm) ?? 600;
  const l = numeroPositivo(v?.largura_interna_cm) ?? 230;
  const a = numeroPositivo(v?.altura_interna_cm) ?? 220;
  const valido =
    numeroPositivo(v?.comprimento_interno_cm) !== null &&
    numeroPositivo(v?.largura_interna_cm) !== null &&
    numeroPositivo(v?.altura_interna_cm) !== null;
  // Escala real: 100 cm = 1 metro na cena (com limite seguro para veículos gigantes)
  const maior = Math.max(c, l, a);
  const escala = maior > 1500 ? 15 / maior : 0.01;
  return { w: l * escala, h: a * escala, d: c * escala, escala, valido };
}

/** Converte linhas ainda não simuladas em posições provisórias de espera no piso do galpão */
function expandirLinhasEspera(linhas: VolumeCarga[]): PosicaoCarga[] {
  const saida: PosicaoCarga[] = [];
  let seq = 1;
  for (const l of linhas) {
    const qtd = Math.min(Math.max(1, Math.floor(l.quantidade || 1)), 40);
    if (l.comprimento <= 0 || l.largura <= 0 || l.altura <= 0) continue;
    for (let i = 0; i < qtd; i++) {
      saida.push({
        id: `espera-${l.id}-${i}`,
        linhaId: l.id,
        nome: l.nome,
        x: 0,
        y: 0,
        z: 0,
        comprimento: l.comprimento,
        largura: l.largura,
        altura: l.altura,
        peso: l.peso,
        formato: l.formato,
        tipo: l.tipo,
        embalagem: inferirTipoMercadoria(l.formato, l.tipo, l.embalagem),
        destino: l.destino,
        cliente: l.cliente,
        fragil: l.fragil,
        ordemEntrega: l.ordemEntrega,
        sequencia: seq++,
      });
    }
  }
  return saida;
}

function StepperAnimacao({
  progressoRef,
  totalVolumes,
  aoDesenhar,
  estatico = false,
}: {
  progressoRef: React.MutableRefObject<number>;
  totalVolumes: number;
  aoDesenhar: () => void;
  estatico?: boolean;
}) {
  const desenhado = useRef(false);
  const ultimoSync = useRef(0);
  const invalidate = useThree((estado) => estado.invalidate);
  useAtualizacaoAnimacao3D(progressoRef, estatico);

  useFrame((_, delta) => {
    if (!desenhado.current) {
      desenhado.current = true;
      aoDesenhar();
    }
    if (estatico) {
      progressoRef.current = 1;
      return;
    }
    const estado = useSimulador3DStore.getState();
    if (!estado.reproduzindo || totalVolumes <= 0) {
      progressoRef.current = estado.progressoAnimacao;
      return;
    }
    invalidate();
    const dt = Math.min(delta, 0.05);
    // Duração base proporcional à quantidade de volumes (entre 4s e 16s em 1x)
    const duracaoBase = Math.max(4, Math.min(18, totalVolumes * 0.55));
    const proximo = Math.min(1, progressoRef.current + (dt * estado.velocidade) / duracaoBase);
    progressoRef.current = proximo;
    ultimoSync.current += dt;
    if (proximo >= 1) {
      estado.setProgressoAnimacao(1);
      estado.setReproduzindo(false);
    } else if (ultimoSync.current >= 0.08) {
      ultimoSync.current = 0;
      estado.setProgressoAnimacao(proximo);
    }
  }, -1);
  return null;
}

export function SimuladorCargaCanvas3D({
  veiculo,
  veiculoComparacao,
  linhas,
  posicoes,
  posicoesComparacao = [],
  selecionado,
  onSelecionar,
  className,
  hudOverlay,
  ocultarControlesPadrao = false,
  configVeiculo: configVeiculoProp = null,
  configVeiculoComparacao = null,
  ignorarEstadoAvancadoStore = false,
  apresentacaoEstatica = false,
  permitirRotacaoEstatica = false,
}: SimuladorCargaCanvas3DProps) {
  const [pronto, setPronto] = useState(false);
  const { chaveCena, contextoPerdido, recuperar, aoPerderContexto, aoRestaurarContexto } = useRecuperacaoCanvas3D();
  const modoVisualizacao = useSimulador3DStore((s) => apresentacaoEstatica ? "realista" : s.modoVisualizacao);
  const modoRaioX = useSimulador3DStore((s) => apresentacaoEstatica ? "sem_laterais" : s.modoRaioX);
  const transparencia = useSimulador3DStore((s) => apresentacaoEstatica ? 65 : s.transparencia);
  const planoCorteAtivo = useSimulador3DStore((s) => s.planoCorteAtivo);
  const planoCorte = useSimulador3DStore((s) => s.planoCorte);
  const portasAbertas = useSimulador3DStore((s) => apresentacaoEstatica ? false : s.portasAbertas);
  const entregaDestacada = useSimulador3DStore((s) => apresentacaoEstatica ? null : s.entregaDestacada);
  const idsDescarregadosStore = useSimulador3DStore((s) => s.idsDescarregados);
  const idsDescarregados = useMemo(() => apresentacaoEstatica ? [] : idsDescarregadosStore, [apresentacaoEstatica, idsDescarregadosStore]);
  const vista = useSimulador3DStore((s) => apresentacaoEstatica ? "isometrica" : s.vista);
  const projecao = useSimulador3DStore((s) => s.projecao);
  const qualidadeSelecionada = useSimulador3DStore((s) => s.qualidade);
  const perfilGrafico = usePerfilGraficoCanvas3D(qualidadeSelecionada);
  const qualidade = perfilGrafico.qualidadeEfetiva;
  const reinicioCamera = useSimulador3DStore((s) => s.reinicioCamera);
  const progressoAnimacao = useSimulador3DStore((s) => apresentacaoEstatica ? 1 : s.progressoAnimacao);
  const modeloGlbUrl = useSimulador3DStore((s) => s.modeloGlbUrl);
  const configVeiculoStore = useSimulador3DStore((s) => s.configVeiculo);
  const setVista = useSimulador3DStore((s) => s.setVista);

  const progressoRef = useRef(progressoAnimacao);
  useEffect(() => {
    progressoRef.current = apresentacaoEstatica ? 1 : posicoes.length > 0 ? progressoAnimacao : 0;
  }, [progressoAnimacao, posicoes.length, apresentacaoEstatica]);

  const bau = useMemo(() => normalizarBauMetros(veiculo), [veiculo]);
  const bauComp = useMemo(() => normalizarBauMetros(veiculoComparacao), [veiculoComparacao]);
  const pisoY = alturaPisoVeiculo(bau.h);
  const configEfetiva = useMemo(
    () =>
      configVeiculoProp ??
      (!ignorarEstadoAvancadoStore ? configVeiculoStore : null) ??
      inferirConfigVeiculo3D({
        comprimentoCm: numeroPositivo(veiculo?.comprimento_interno_cm) ?? 600,
      }),
    [configVeiculoProp, ignorarEstadoAvancadoStore, configVeiculoStore, veiculo?.comprimento_interno_cm],
  );
  const modeloGlbEfetivo = ignorarEstadoAvancadoStore ? null : modeloGlbUrl;
  const planoCorteAtivoEfetivo = ignorarEstadoAvancadoStore ? false : planoCorteAtivo;
  const projecaoEfetiva = ignorarEstadoAvancadoStore ? "perspectiva" : projecao;
  const modeloAtualBib = useMemo(() => obterModeloBiblioteca(configEfetiva.modeloCodigo), [configEfetiva.modeloCodigo]);
  const comparando = modoVisualizacao === "comparacao" && Boolean(veiculoComparacao);
  const offsetPrincipal = comparando ? -(bau.w / 2 + 1.2) : 0;
  const offsetComparacao = comparando ? bauComp.w / 2 + 1.2 : 0;

  const volumesCena = useMemo(
    () => (posicoes.length > 0 ? posicoes : expandirLinhasEspera(linhas)),
    [posicoes, linhas],
  );

  const resumoPesoMetros = useMemo(() => {
    if (modoVisualizacao !== "peso" || posicoes.length === 0) return null;
    const comprimentoCm = numeroPositivo(veiculo?.comprimento_interno_cm) ?? 600;
    const capacidadeKg = veiculo ? capacidadeEfetivaPesoKg(veiculo) : null;
    return calcularDistribuicaoPesoPorMetro(posicoes, comprimentoCm, capacidadeKg);
  }, [modoVisualizacao, posicoes, veiculo]);

  const distanciaCamera = Math.max(bau.d * 1.55, 8.6) * (comparando ? 1.35 : 1);

  return (
    <div
      className={cn("relative h-full min-h-[320px] w-full overflow-hidden bg-sim-canvasDark sm:min-h-[380px]", className)}
      data-scene-ready={pronto ? "true" : undefined}
    >
      <LimiteErroCanvas3D
        chaveCena={chaveCena}
        onRecuperar={recuperar}
        mensagem="Não foi possível manter a renderização 3D neste navegador. Os cálculos e dados da carga continuam disponíveis."
      >
        <Canvas
          key={chaveCena}
          frameloop={contextoPerdido ? "never" : "demand"}
          shadows={perfilGrafico.shadows ? "percentage" : false}
          dpr={perfilGrafico.dpr}
          gl={{
            antialias: perfilGrafico.antialias,
            alpha: false,
            preserveDrawingBuffer: false,
            powerPreference: "high-performance",
            toneMapping: ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
            outputColorSpace: SRGBColorSpace,
            localClippingEnabled: true,
          }}
        >
          <MonitorContextoCanvas3D aoPerder={aoPerderContexto} aoRestaurar={aoRestaurarContexto} />
          <GalpaoIndustrial3D
            qualidade={qualidade}
            centroLogistico={!apresentacaoEstatica}
            bauLargura={bau.w}
            bauComprimento={bau.d}
            posicoesEspera={volumesCena}
            escala={bau.escala}
            offsetX={offsetPrincipal}
          />

          <Veiculo3D
            largura={bau.w}
            altura={bau.h}
            comprimento={bau.d}
            modoRaioX={modoRaioX}
            transparencia={transparencia}
            planoCorteAtivo={planoCorteAtivoEfetivo}
            planoCorte={planoCorte}
            portasAbertas={portasAbertas}
            modeloGlbUrl={modeloGlbEfetivo}
            configVeiculo={configEfetiva}
            posicao={[offsetPrincipal, 0, 0]}
            valido={bau.valido}
          />

          {volumesCena.length > 0 && (
            <CargaAnimada3D
              posicoes={volumesCena}
              bauLargura={bau.w}
              bauComprimento={bau.d}
              pisoY={pisoY}
              escala={bau.escala}
              modoVisualizacao={modoVisualizacao}
              selecionado={selecionado}
              progressoRef={progressoRef}
              onSelecionar={onSelecionar}
              offsetX={offsetPrincipal}
              planoCorteAtivo={planoCorteAtivoEfetivo}
              planoCorte={planoCorte}
              entregaDestacada={entregaDestacada}
              idsDescarregados={idsDescarregados}
            />
          )}

          {resumoPesoMetros && (
            <DistribuicaoPesoMetros3D
              resumo={resumoPesoMetros}
              bauLargura={bau.w}
              bauAltura={bau.h}
              bauComprimento={bau.d}
              pisoY={pisoY}
              escala={bau.escala}
              offsetX={offsetPrincipal}
            />
          )}

          {comparando && (
            <>
              <Veiculo3D
                largura={bauComp.w}
                altura={bauComp.h}
                comprimento={bauComp.d}
                modoRaioX={modoRaioX}
                transparencia={transparencia}
                planoCorteAtivo={planoCorteAtivo}
                planoCorte={planoCorte}
                portasAbertas={portasAbertas}
                configVeiculo={configVeiculoComparacao}
                posicao={[offsetComparacao, 0, 0]}
                valido={bauComp.valido}
              />
              {posicoesComparacao.length > 0 && (
                <CargaAnimada3D
                  posicoes={posicoesComparacao}
                  bauLargura={bauComp.w}
                  bauComprimento={bauComp.d}
                  pisoY={alturaPisoVeiculo(bauComp.h)}
                  escala={bauComp.escala}
                  modoVisualizacao="realista"
                  progressoRef={progressoRef}
                  offsetX={offsetComparacao}
                />
              )}
            </>
          )}

          <CameraControlador3D
            vista={vista}
            projecao={projecaoEfetiva}
            reinicio={reinicioCamera}
            alvo={[0, pisoY + bau.h * 0.45, 0]}
            distancia={distanciaCamera}
            estatico={apresentacaoEstatica}
            permitirRotacaoEstatica={permitirRotacaoEstatica}
          />
          <StepperAnimacao
            progressoRef={progressoRef}
            totalVolumes={posicoes.length}
            aoDesenhar={() => setPronto(true)}
            estatico={apresentacaoEstatica}
          />
        </Canvas>
      </LimiteErroCanvas3D>
      {contextoPerdido && <AvisoRecuperacaoCanvas3D onRecuperar={recuperar} />}

      {/* Cubo de navegação 3D */}
      {!ocultarControlesPadrao && (
        <>
          <CuboNavegacao3D vista={vista} onSelecionarVista={setVista} className="absolute right-3 top-3 z-10" />
          <div className="pointer-events-none absolute left-3 top-3 z-10 flex max-w-[calc(100%-132px)] flex-wrap items-center gap-1.5">
            <span className="truncate rounded border border-sim-hudBorder bg-sim-hudBg/85 px-2 py-1 text-[11px] text-sim-hudMuted backdrop-blur-md">
              {modeloGlbEfetivo
                ? "Modelo GLB personalizado"
                : `${modeloAtualBib.nome} · Cabine GLB (${modeloAtualBib.licenca})`}
            </span>
            {posicoes.length === 0 && linhas.length > 0 && (
              <span className="rounded border border-primary/50 bg-sim-hudBg/90 px-2 py-1 text-[11px] text-sim-hudText backdrop-blur-md">
                Carga organizada ao lado do veículo aguardando simulação
              </span>
            )}
          </div>
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded border border-sim-hudBorder bg-sim-hudBg/80 px-2.5 py-1 text-[11px] text-sim-hudMuted backdrop-blur-md sm:block">
            Arraste para orbitar 360° · Botão direito para mover · Role para zoom
          </div>
        </>
      )}

      {/* Legenda de peso e distribuição a cada 1 metro — sempre visível quando o modo Peso estiver ativo */}
      {modoVisualizacao === "peso" && (
        <div className="absolute left-1/2 top-3 z-20 w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 rounded-xl border border-sim-hudBorder bg-sim-hudBg/90 px-3 py-2 text-sim-hudText shadow-xl backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-sim-hudText">
              Distribuição de peso a cada 1 m (frente → porta)
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[10px] text-sim-hudMuted">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CORES_NIVEL_PESO.leve }} /> Leve
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CORES_NIVEL_PESO.medio }} /> Médio
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CORES_NIVEL_PESO.pesado }} /> Pesado
              </span>
            </div>
          </div>
          {resumoPesoMetros ? (
            <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
              {resumoPesoMetros.faixas.map((f) => {
                const larguraPct =
                  resumoPesoMetros.pesoMaximoMetroKg > 0
                    ? Math.max(f.pesoKg > 0 ? 12 : 0, Math.round((f.pesoKg / resumoPesoMetros.pesoMaximoMetroKg) * 100))
                    : 0;
                return (
                  <div
                    key={f.indice}
                    className="flex min-w-[68px] flex-1 flex-col justify-between rounded-md border border-sim-hudBorder/80 bg-sim-canvasDark/70 px-2 py-1"
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] text-sim-hudMuted">
                      <span>{f.rotulo}</span>
                      <span>{Math.round(f.percentualCarga)}%</span>
                    </div>
                    <div className="my-1 h-1.5 w-full overflow-hidden rounded-full bg-sim-hudBorder/70">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${larguraPct}%`, backgroundColor: f.cor }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-sim-hudText">
                      {Math.round(f.pesoKg).toLocaleString("pt-BR")} kg
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-1 text-[11px] text-sim-hudMuted">
              Clique em Recalcular para ver o peso detalhado de cada metro do compartimento.
            </p>
          )}
        </div>
      )}

      {hudOverlay}
    </div>
  );
}