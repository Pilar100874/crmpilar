import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ACESFilmicToneMapping, SRGBColorSpace } from "three";
import { Box, Expand, Eye, Minimize, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { numeroPositivo, type NumeroInformado } from "@/lib/cubagem/calculosCubagem";
import { inferirTipoMercadoria, type PosicaoCarga } from "@/lib/cubagem/planejamentoCarga";
import {
  MODOS_RAIOX_3D,
  TIPOS_MERCADORIA_3D,
  opacidadePadraoRaioX,
  type ModoRaioX3D,
  type TipoMercadoria3D,
  type TipoProjecao3D,
  type VistaCamera3D,
} from "@/lib/cubagem/simuladorStore";
import { GalpaoIndustrial3D } from "./GalpaoIndustrial3D";
import { Veiculo3D, alturaPisoVeiculo } from "./Veiculo3D";
import { PecaMercadoria3D } from "./Mercadorias3D";
import { CameraControlador3D, CuboNavegacao3D } from "./CameraENavegacao3D";
import type { ConfigVeiculo3D } from "@/lib/cubagem/bibliotecaVeiculos3D";
import { cn } from "@/lib/utils";

export type VistaCubagem = VistaCamera3D;

interface VisualizadorCubagem3DProps {
  comprimento?: NumeroInformado;
  largura?: NumeroInformado;
  altura?: NumeroInformado;
  diametro?: NumeroInformado;
  formato?: string;
  modo?: "produto" | "veiculo";
  tipoAgrupamento?: string;
  titulo?: string;
  className?: string;
  posicoes?: PosicaoCarga[];
  selecionado?: string;
  onSelecionar?: (linhaId: string) => void;
  configVeiculo?: ConfigVeiculo3D | null;
}

class LimiteErro3D extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false };
  static getDerivedStateFromError() {
    return { erro: true };
  }
  render() {
    if (this.state.erro) {
      return (
        <div className="flex h-full min-h-64 items-center justify-center bg-sim-bg p-6 text-center text-sm text-sim-muted">
          Não foi possível abrir a visualização 3D neste navegador. As medidas e os cálculos continuam disponíveis.
        </div>
      );
    }
    return this.props.children;
  }
}

function normalizarDimensoes(props: VisualizadorCubagem3DProps) {
  const consolidado = props.tipoAgrupamento === "caixa" || props.tipoAgrupamento === "palete";
  const cilindro = props.modo !== "veiculo" && !consolidado && props.formato === "cilindrico";
  const comprimento = numeroPositivo(props.comprimento);
  const largura = cilindro ? numeroPositivo(props.diametro) : numeroPositivo(props.largura);
  const altura = numeroPositivo(props.altura);
  const diametro = numeroPositivo(props.diametro);
  const profundidade = cilindro ? diametro : comprimento;
  const valido = largura !== null && altura !== null && profundidade !== null;

  if (props.modo === "veiculo") {
    const wReal = largura ?? 230;
    const hReal = altura ?? 220;
    const dReal = profundidade ?? 600;
    const escala = 0.01;
    return { w: wReal * escala, h: hReal * escala, d: dReal * escala, valido, cilindro: false };
  }

  const wReal = largura ?? 60;
  const hReal = altura ?? 50;
  const dReal = profundidade ?? (cilindro ? wReal : 80);
  const maximo = Math.max(wReal, hReal, dReal);
  const escala = 2.6 / maximo;
  return { w: wReal * escala, h: hReal * escala, d: dReal * escala, valido, cilindro };
}

function SinalPronto({ aoDesenhar }: { aoDesenhar: () => void }) {
  const desenhado = useRef(false);
  useFrame(() => {
    if (!desenhado.current) {
      desenhado.current = true;
      aoDesenhar();
    }
  });
  return null;
}

export function VisualizadorCubagem3D(props: VisualizadorCubagem3DProps) {
  const [vista, setVista] = useState<VistaCamera3D>("isometrica");
  const [projecao, setProjecao] = useState<TipoProjecao3D>("perspectiva");
  const [modoRaioX, setModoRaioX] = useState<ModoRaioX3D>("semitransparente");
  const [tipoPecaManual, setTipoPecaManual] = useState<TipoMercadoria3D | null>(null);
  const [reinicio, setReinicio] = useState(0);
  const [pronto, setPronto] = useState(false);
  const [telaCheia, setTelaCheia] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  const dimensoes = useMemo(
    () => normalizarDimensoes(props),
    [props.comprimento, props.largura, props.altura, props.diametro, props.formato, props.modo, props.tipoAgrupamento],
  );

  const tipoPadraoProduto = useMemo(
    () => inferirTipoMercadoria(props.formato || "retangular", props.tipoAgrupamento || "individual"),
    [props.formato, props.tipoAgrupamento],
  );

  useEffect(() => {
    setTipoPecaManual(null);
  }, [props.formato, props.tipoAgrupamento]);

  useEffect(() => {
    const mudou = () => setTelaCheia(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", mudou);
    return () => document.removeEventListener("fullscreenchange", mudou);
  }, []);

  const alternarTelaCheia = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await container.current?.requestFullscreen();
  };

  const tipoMercadoria = tipoPecaManual ?? tipoPadraoProduto;
  const ehVeiculo = props.modo === "veiculo";
  const pisoY = ehVeiculo ? alturaPisoVeiculo(dimensoes.h) : 0;
  const alvoY = ehVeiculo ? pisoY + dimensoes.h * 0.45 : dimensoes.h * 0.5;
  const distancia = ehVeiculo ? Math.max(dimensoes.d * 1.4, 7.2) : 5.4;

  return (
    <div
      ref={container}
      className={cn("overflow-hidden rounded-lg border border-sim-border bg-sim-bg text-sim-text", props.className)}
      data-scene-ready={pronto ? "true" : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sim-border bg-sim-panel px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium text-sim-text">
          <Box className="h-4 w-4 shrink-0 text-primary" />
          <span className="truncate">{props.titulo || "Prévia dimensional 3D"}</span>
        </div>
        <div className="flex items-center gap-2">
          {ehVeiculo ? (
            <Select value={modoRaioX} onValueChange={(v) => setModoRaioX(v as ModoRaioX3D)}>
              <SelectTrigger className="h-7 w-48 border-sim-border bg-sim-bg text-xs text-sim-text" aria-label="Modo raio-X do veículo">
                <Eye className="mr-1.5 h-3.5 w-3.5 text-primary" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODOS_RAIOX_3D.map((m) => (
                  <SelectItem key={m.valor} value={m.valor}>
                    {m.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Select value={tipoMercadoria} onValueChange={(v) => setTipoPecaManual(v as TipoMercadoria3D)}>
              <SelectTrigger className="h-7 w-40 border-sim-border bg-sim-bg text-xs text-sim-text" aria-label="Tipo visual da mercadoria">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIPOS_MERCADORIA_3D.map((t) => (
                  <SelectItem key={t.valor} value={t.valor}>
                    {t.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Badge variant={dimensoes.valido ? "secondary" : "outline"} className="border-sim-border bg-sim-bg text-[11px] text-sim-muted">
            {dimensoes.valido ? "Escala real" : "Aguardando medidas"}
          </Badge>
        </div>
      </div>

      <div className={cn("relative h-[340px] sm:h-[400px]", ehVeiculo && "bg-sim-canvasDark")}>
        <LimiteErro3D>
          <Canvas
            shadows="percentage"
            dpr={[1, 1.5]}
            gl={{
              antialias: true,
              alpha: false,
              preserveDrawingBuffer: true,
              toneMapping: ACESFilmicToneMapping,
              toneMappingExposure: 1.05,
              outputColorSpace: SRGBColorSpace,
              localClippingEnabled: true,
            }}
          >
            <GalpaoIndustrial3D qualidade="medio" compacto estudioEscuro={ehVeiculo} />
            {ehVeiculo ? (
              <Veiculo3D
                largura={dimensoes.w}
                altura={dimensoes.h}
                comprimento={dimensoes.d}
                modoRaioX={modoRaioX}
                transparencia={opacidadePadraoRaioX(modoRaioX)}
                portasAbertas={modoRaioX !== "fechado"}
                configVeiculo={props.configVeiculo ?? null}
                valido={dimensoes.valido}
              />
            ) : (
              <group position={[0, dimensoes.h / 2 + 0.005, 0]}>
                <PecaMercadoria3D
                  tipo={tipoMercadoria}
                  w={dimensoes.w}
                  h={dimensoes.h}
                  d={dimensoes.d}
                />
              </group>
            )}
            <CameraControlador3D
              vista={vista}
              projecao={projecao}
              reinicio={reinicio}
              alvo={[0, alvoY, 0]}
              distancia={distancia}
            />
            <SinalPronto aoDesenhar={() => setPronto(true)} />
          </Canvas>
        </LimiteErro3D>

        <CuboNavegacao3D vista={vista} onSelecionarVista={setVista} className="absolute right-2.5 top-2.5 z-10" />

        <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded border border-sim-border bg-sim-panel/90 px-2.5 py-1 text-[11px] text-sim-muted">
          Arraste para orbitar · Role para aproximar
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-sim-border bg-sim-panel p-2">
        <div className="flex flex-wrap gap-1">
          {(["perspectiva", "ortografica"] as const).map((p) => (
            <Button
              key={p}
              type="button"
              size="sm"
              variant={projecao === p ? "default" : "outline"}
              className={cn(
                "h-7 px-2 text-xs",
                projecao !== p && "border-sim-border bg-sim-bg text-sim-muted hover:bg-sim-border hover:text-sim-text",
              )}
              onClick={() => setProjecao(p)}
            >
              {p === "perspectiva" ? "Perspectiva" : "Ortográfica"}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-7 w-7 border-sim-border bg-sim-bg text-sim-muted hover:bg-sim-border hover:text-sim-text"
            title="Restaurar câmera"
            onClick={() => {
              setVista("isometrica");
              setReinicio((v) => v + 1);
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-7 w-7 border-sim-border bg-sim-bg text-sim-muted hover:bg-sim-border hover:text-sim-text"
            title={telaCheia ? "Sair da tela cheia" : "Tela cheia"}
            onClick={alternarTelaCheia}
          >
            {telaCheia ? <Minimize className="h-3.5 w-3.5" /> : <Expand className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
