import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { Color, InstancedMesh, Object3D } from "three";
import { codigoLocalizacao, ehChaoTemporario, ehVagaChao, geometriaPosicao, medidasPosicao, posicaoNoChao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";

const FAIXA = 0.08, MAX_ROTULOS = 40;
/** Painted floor markings: without them a floor address is a flat tile lost on the grey floor. */
export function VagasChao3D({ config, locais, selecionado, corFixa, corTemporaria }: { config: ConfigSetor; locais: LocalizacaoEstoque[]; selecionado?: string; corFixa: Color; corTemporaria: Color }) {
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree(s => s.invalidate);
  const vagas = useMemo(() => locais.filter(l => posicaoNoChao(config, l)), [config, locais]);
  useEffect(() => {
    const malha = ref.current; if (!malha) return;
    const objeto = new Object3D();
    vagas.forEach((local, i) => {
      const p = geometriaPosicao(config, local), m = medidasPosicao(config, local);
      const cos = Math.cos(p.angulo), sin = Math.sin(p.angulo), cor = ehChaoTemporario(local) ? corTemporaria : corFixa;
      // Four strips: two across the width, two along the depth.
      ([[0, -m.profundidade / 2, m.largura, FAIXA], [0, m.profundidade / 2, m.largura, FAIXA], [-m.largura / 2, 0, FAIXA, m.profundidade], [m.largura / 2, 0, FAIXA, m.profundidade]] as const).forEach(([lx, lz, sx, sz], lado) => {
        objeto.position.set(p.x + lx * cos + lz * sin, 0.012, p.z - lx * sin + lz * cos);
        objeto.rotation.set(0, p.angulo, 0); objeto.scale.set(sx + (lz ? FAIXA : 0), 0.02, sz); objeto.updateMatrix();
        malha.setMatrixAt(i * 4 + lado, objeto.matrix); malha.setColorAt(i * 4 + lado, cor);
      });
    });
    malha.instanceMatrix.needsUpdate = true;
    if (malha.instanceColor) malha.instanceColor.needsUpdate = true;
    malha.computeBoundingSphere(); invalidate();
  }, [vagas, config, corFixa, corTemporaria, invalidate]);
  if (!vagas.length) return null;
  return <>
    <instancedMesh key={vagas.length} ref={ref} args={[undefined, undefined, vagas.length * 4]} raycast={() => null}>
      <boxGeometry/><meshBasicMaterial toneMapped={false}/>
    </instancedMesh>
    {vagas.filter(l => ehVagaChao(l) && l.id !== selecionado).slice(0, MAX_ROTULOS).map(l => { const p = geometriaPosicao(config, l);
      return <Html key={l.id} position={[p.x, 0.3, p.z]} center zIndexRange={[1, 0]} style={{ pointerEvents: "none" }}><span className="whitespace-nowrap rounded-sm border bg-background/90 px-1 text-[10px] font-semibold">{codigoLocalizacao(l).replace("CHÃO · ", "")}</span></Html>; })}
  </>;
}
