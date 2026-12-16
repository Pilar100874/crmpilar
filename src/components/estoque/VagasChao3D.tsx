import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { useTexturasTexto } from "./Sinalizacao3D";
import { Color, InstancedMesh, Object3D } from "three";
import { codigoLocalizacao, vagaDeSeparacao, ehChaoTemporario, ehVagaChao, geometriaPosicao, medidasPosicao, posicaoNoChao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";

const FAIXA = 0.08, MAX_ROTULOS = 300;
/** Picking slots carry SEP after their code, so the picker finds them on the floor. */
const rotulo = (l: LocalizacaoEstoque, c: ConfigSetor) => codigoLocalizacao(l, c).replace("CHÃO · ", "") + (!l.temporaria && vagaDeSeparacao(c, l.posicao) ? " SEP" : "");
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
  const rotuladas = useMemo(() => vagas.filter(l => ehVagaChao(l)).slice(0, MAX_ROTULOS), [vagas]);
  const fixas = useTexturasTexto(rotuladas.filter(l => !ehChaoTemporario(l)).map(l => rotulo(l, config)), corFixa);
  const temporarias = useTexturasTexto(rotuladas.filter(l => ehChaoTemporario(l)).map(l => rotulo(l, config)), corTemporaria);
  if (!vagas.length) return null;
  return <>
    <instancedMesh key={vagas.length} ref={ref} args={[undefined, undefined, vagas.length * 4]} raycast={() => null}>
      <boxGeometry/><meshBasicMaterial toneMapped={false}/>
    </instancedMesh>
    {rotuladas.map(l => { const p = geometriaPosicao(config, l), m = medidasPosicao(config, l), t = (ehChaoTemporario(l) ? temporarias : fixas).get(rotulo(l, config)); if (!t) return null;
      // Painted on the floor inside the spot, along its front line, so a stored load does not hide it completely.
      const altura = Math.min(0.6, m.profundidade * 0.4, (m.largura - 0.3) / t.proporcao), largura = altura * t.proporcao;
      return <group key={l.id} position={[p.x, 0.013, p.z]} rotation={[0, p.angulo, 0]}>
        <mesh position={[0, 0, m.profundidade / 2 - altura / 2 - 0.1]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={t.textura} transparent opacity={0.9} depthWrite={false} toneMapped={false}/></mesh>
      </group>; })}
  </>;
}
