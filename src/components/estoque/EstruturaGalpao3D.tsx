import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Color, InstancedMesh, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, type Texture } from "three";
import modelo from "@/assets/models/warehouse/racks.glb.asset.json";
import type { limitesGalpao } from "@/lib/estoque/digitalTwin";
import { PecasGalpaoGLB, type InstanciaPeca } from "./PecasGalpaoGLB";

type Limites = ReturnType<typeof limitesGalpao>;
const VAO = 6, MAX_PISOS = 900, MAX_LUMINARIAS = 160;
const semClique = () => null;

/** Instanced boxes that never intercept clicks meant for racks and addresses. */
function Caixas({ itens, cor, basico = false, sombras = false }: { itens: { p: [number, number, number]; s: [number, number, number] }[]; cor: Color; basico?: boolean; sombras?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree(s => s.invalidate);
  useLayoutEffect(() => {
    const malha = ref.current; if (!malha) return;
    const o = new Object3D();
    itens.forEach((item, i) => { o.position.set(...item.p); o.scale.set(...item.s); o.updateMatrix(); malha.setMatrixAt(i, o.matrix); });
    malha.instanceMatrix.needsUpdate = true; malha.computeBoundingSphere(); invalidate();
  }, [itens, invalidate]);
  if (!itens.length) return null;
  return <instancedMesh key={itens.length} ref={ref} args={[undefined, undefined, itens.length]} raycast={semClique} castShadow={sombras} receiveShadow={sombras && !basico}>
    <boxGeometry />
    {basico ? <meshBasicMaterial color={cor} toneMapped={false} /> : <meshStandardMaterial color={cor} roughness={0.6} metalness={0.35} />}
  </instancedMesh>;
}

/** Kit concrete tiles covering exactly the warehouse floor rectangle. */
export function PisoGalpao3D({ limites, sombras }: { limites: Limites; sombras: boolean }) {
  const pisos = useMemo(() => {
    let lado = 4;
    while ((limites.largura / lado) * (limites.comprimento / lado) > MAX_PISOS) lado *= 2;
    const nx = Math.max(1, Math.round(limites.largura / lado)), nz = Math.max(1, Math.round(limites.comprimento / lado));
    const lx = limites.largura / nx, lz = limites.comprimento / nz, saida: InstanciaPeca[] = [];
    for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) saida.push({ posicao: [limites.minX + lx * (x + .5), -.16, limites.minZ + lz * (z + .5)], dimensoes: [lx, .15, lz] });
    return saida;
  }, [limites]);
  return <PecasGalpaoGLB nome="wk_floor_concrete_4x4" instancias={pisos} sombras={sombras} lancaSombra={false} />;
}

/**
 * Warehouse shell around the floor: lane markings, steel columns and cladding walls.
 * Walls are single-sided and face inward, so from outside they never hide the racks.
 */
export function EstruturaGalpao3D({ limites, cobertura, sombras, corEstrutura, corFaixa, corLuz }: { limites: Limites; cobertura: boolean; sombras: boolean; corEstrutura: Color; corFaixa: Color; corLuz: Color }) {
  const { materials } = useGLTF(modelo.url, false, true);
  const { minX, maxX, minZ, maxZ, largura, comprimento, altura } = limites;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const revestimento = useMemo(() => {
    const base = materials.M_Cladding as MeshStandardMaterial | undefined;
    const material = base ? base.clone() : new MeshStandardMaterial({ color: corEstrutura, roughness: .8, metalness: .2 });
    for (const chave of ["map", "normalMap", "roughnessMap", "metalnessMap"] as const) {
      const textura = material[chave] as Texture | null; if (!textura) continue;
      const copia = textura.clone(); copia.wrapS = copia.wrapT = RepeatWrapping; copia.needsUpdate = true; material[chave] = copia;
    }
    return material;
  }, [materials, corEstrutura]);
  useEffect(() => () => revestimento.dispose(), [revestimento]);
  const paredes = useMemo(() => ([
    { p: [cx, altura / 2, minZ], r: 0, l: largura }, { p: [cx, altura / 2, maxZ], r: Math.PI, l: largura },
    { p: [minX, altura / 2, cz], r: Math.PI / 2, l: comprimento }, { p: [maxX, altura / 2, cz], r: -Math.PI / 2, l: comprimento },
  ] as const).map(parede => {
    const geometria = new PlaneGeometry(parede.l, altura);
    const uv = geometria.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * parede.l / 4, uv.getY(i) * altura / 4);
    return { ...parede, geometria };
  }), [cx, cz, minX, maxX, minZ, maxZ, largura, comprimento, altura]);
  useEffect(() => () => paredes.forEach(p => p.geometria.dispose()), [paredes]);
  const pecas = useMemo(() => {
    const nx = Math.max(1, Math.round(largura / VAO)), nz = Math.max(1, Math.round(comprimento / VAO));
    const xs = Array.from({ length: nx + 1 }, (_, i) => minX + largura * i / nx), zs = Array.from({ length: nz + 1 }, (_, i) => minZ + comprimento * i / nz);
    const pilar = (x: number, z: number) => ({ p: [x, altura / 2, z] as [number, number, number], s: [.3, altura, .3] as [number, number, number] });
    const recuo = .17, f = .6, e = .1;
    const pilares = [...xs.flatMap(x => [pilar(Math.min(maxX - recuo, Math.max(minX + recuo, x)), minZ + recuo), pilar(Math.min(maxX - recuo, Math.max(minX + recuo, x)), maxZ - recuo)]),
      ...zs.slice(1, -1).flatMap(z => [pilar(minX + recuo, z), pilar(maxX - recuo, z)])];
    const faixas = largura > 3 && comprimento > 3 ? [
      { p: [cx, .004, minZ + f], s: [largura - 2 * f, .008, e] }, { p: [cx, .004, maxZ - f], s: [largura - 2 * f, .008, e] },
      { p: [minX + f, .004, cz], s: [e, .008, comprimento - 2 * f] }, { p: [maxX - f, .004, cz], s: [e, .008, comprimento - 2 * f] },
    ] as { p: [number, number, number]; s: [number, number, number] }[] : [];
    const tesouras = zs.map(z => ({ p: [cx, altura - .25, Math.min(maxZ - recuo, Math.max(minZ + recuo, z))] as [number, number, number], s: [largura, .28, .18] as [number, number, number] }));
    const passo = Math.max(1, Math.ceil(Math.sqrt(nx * nz / MAX_LUMINARIAS)));
    const luminarias: { p: [number, number, number]; s: [number, number, number] }[] = [];
    for (let i = 0; i < nx; i += passo) for (let j = 0; j < nz; j += passo) luminarias.push({ p: [(xs[i] + xs[i + 1]) / 2, altura - .75, (zs[j] + zs[j + 1]) / 2], s: [.22, .06, 1.5] });
    return { pilares, faixas, tesouras, luminarias };
  }, [cx, cz, minX, maxX, minZ, maxZ, largura, comprimento, altura]);
  return <group>
    {paredes.map((parede, i) => <mesh key={i} geometry={parede.geometria} material={revestimento} position={parede.p as unknown as [number, number, number]} rotation={[0, parede.r, 0]} raycast={semClique} receiveShadow={sombras} />)}
    <Caixas itens={pecas.pilares} cor={corEstrutura} sombras={sombras} />
    <Caixas itens={pecas.faixas} cor={corFaixa} basico />
    {cobertura && <><Caixas itens={pecas.tesouras} cor={corEstrutura} /><Caixas itens={pecas.luminarias} cor={corLuz} basico /></>}
  </group>;
}
