import { Suspense, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { Box3, Plane, Vector3 } from "three";
import { SkeletonUtils } from "three-stdlib";
import { obterTexturaPbr } from "@/lib/cubagem/texturasPbr";
import type { ModoRaioX3D } from "@/lib/cubagem/simuladorStore";
import {
  CABINES_GLB,
  inferirConfigVeiculo3D,
  obterModeloBiblioteca,
  type ConfigVeiculo3D,
} from "@/lib/cubagem/bibliotecaVeiculos3D";
import { CabineGlb3D } from "./veiculos/CabineGlb3D";
import { ChassiEEixos3D } from "./veiculos/ChassiEEixos3D";
import { CarroceriaModular3D } from "./veiculos/CarroceriaModular3D";

export interface Veiculo3DProps {
  /** Dimensões internas do compartimento em metros (escala da cena) */
  largura: number;
  altura: number;
  comprimento: number;
  modoRaioX: ModoRaioX3D;
  transparencia: number;
  planoCorteAtivo?: boolean;
  planoCorte?: number;
  portasAbertas?: boolean;
  modeloGlbUrl?: string | null;
  configVeiculo?: ConfigVeiculo3D | null;
  posicao?: [number, number, number];
  valido?: boolean;
}

function ModeloGlbImportado({ url, comprimento }: { url: string; comprimento: number }) {
  const { scene } = useGLTF(url);
  const clone = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    const box = new Box3().setFromObject(c);
    const tamanho = new Vector3();
    const centro = new Vector3();
    box.getSize(tamanho);
    box.getCenter(centro);
    const maior = Math.max(tamanho.x, tamanho.y, tamanho.z, 0.001);
    const fator = (comprimento * 1.25) / maior;
    c.scale.setScalar(fator);
    c.position.set(-centro.x * fator, -box.min.y * fator, -centro.z * fator);
    c.traverse((obj: any) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return c;
  }, [scene, comprimento]);
  return <primitive object={clone} />;
}

export function alturaPisoVeiculo(alturaBau: number): number {
  return Math.max(0.55, Math.min(1.05, alturaBau * 0.34));
}

export function Veiculo3D({
  largura: w,
  altura: h,
  comprimento: d,
  modoRaioX,
  transparencia,
  planoCorteAtivo = false,
  planoCorte = 100,
  portasAbertas = true,
  modeloGlbUrl = null,
  configVeiculo = null,
  posicao = [0, 0, 0],
  valido = true,
}: Veiculo3DProps) {
  const pisoBau = useMemo(() => obterTexturaPbr("piso_bau"), []);
  const chapaBau = useMemo(() => obterTexturaPbr("chapa_bau"), []);
  const refletiva = useMemo(() => obterTexturaPbr("refletiva"), []);

  const pisoY = alturaPisoVeiculo(h);
  const raioRoda = Math.min(pisoY * 0.44, 0.46);

  // Plano de corte longitudinal 3D (corta da traseira em direção à cabine)
  const clippingPlanes = useMemo(() => {
    if (!planoCorteAtivo) return [];
    const zCorte = -d / 2 + (d * planoCorte) / 100;
    return [new Plane(new Vector3(0, 0, -1), zCorte)];
  }, [planoCorteAtivo, planoCorte, d]);

  const opacidadeParede = useMemo(() => {
    if (!valido) return 0.16;
    if (modoRaioX === "somente_piso") return 0;
    if (modoRaioX === "fechado") return Math.max(0.08, 1 - transparencia / 100);
    if (modoRaioX === "transparente") return Math.min(0.14, Math.max(0.04, 1 - transparencia / 100));
    if (modoRaioX === "estrutura") return 0.06;
    return Math.max(0.05, Math.min(0.95, 1 - transparencia / 100));
  }, [modoRaioX, transparencia, valido]);

  const mostrarCabineEChassi = modoRaioX !== "somente_piso";

  const config = useMemo(
    () => configVeiculo ?? inferirConfigVeiculo3D({ comprimentoCm: d * 100 }),
    [configVeiculo, d],
  );
  const modeloBib = useMemo(() => obterModeloBiblioteca(config.modeloCodigo), [config.modeloCodigo]);
  const cabineGlb = useMemo(() => {
    if (config.ehCarreta) return CABINES_GLB[config.cavaloCodigo] ?? CABINES_GLB.sleeper_4x2;
    return CABINES_GLB[modeloBib.cabinePadraoId] ?? CABINES_GLB.caminhao_urbano;
  }, [config.ehCarreta, config.cavaloCodigo, modeloBib.cabinePadraoId]);
  const rodagemSimples = config.modeloCodigo === "van_furgao" || config.modeloCodigo === "van_aberta";
  const glbCustomAtivo = modeloGlbUrl ?? config.modeloCustomGlbUrl ?? null;

  if (glbCustomAtivo) {
    return (
      <group position={posicao}>
        <Suspense fallback={null}>
          <ModeloGlbImportado url={glbCustomAtivo} comprimento={d} />
        </Suspense>
      </group>
    );
  }

  return (
    <group position={posicao}>
      {/* 1. CARROCERIA MODULAR NAS DIMENSÕES INTERNAS EXATAS (Baú, Aberta ou Sider) */}
      <CarroceriaModular3D
        largura={w}
        altura={h}
        comprimento={d}
        pisoY={pisoY}
        tipoCarroceria={config.tipoCarroceria}
        tipoPiso={config.tipoPiso}
        modoRaioX={modoRaioX}
        opacidadeParede={opacidadeParede}
        portasAbertas={portasAbertas}
        clippingPlanes={clippingPlanes}
        pisoMap={pisoBau.map}
        pisoBump={pisoBau.bumpMap}
        chapaMap={chapaBau.map}
        chapaBump={chapaBau.bumpMap}
        refletivaMap={refletiva.map}
      />

      {/* 2. CHASSI, EIXOS TRASEIROS, RODAS, PNEUS, LANTERNAS E PARA-CHOQUE */}
      {mostrarCabineEChassi && (
        <ChassiEEixos3D
          largura={w}
          comprimento={d}
          pisoY={pisoY}
          raioRoda={raioRoda}
          eixosTraseiros={config.eixosTraseiros}
          ehCarreta={config.ehCarreta}
          ehBitrem={config.tipoCarroceria === "bitrem"}
          rodagemSimples={rodagemSimples}
          refletivaMap={refletiva.map}
        />
      )}

      {/* 3. CABINE OU CAVALO MECÂNICO GLB REAL (nunca deforma ao redimensionar a carroceria) */}
      {mostrarCabineEChassi && (
        <Suspense fallback={null}>
          <CabineGlb3D
            cabine={cabineGlb}
            zFrenteCarroceria={-d / 2}
            larguraCarroceria={w}
          />
        </Suspense>
      )}
    </group>
  );
}