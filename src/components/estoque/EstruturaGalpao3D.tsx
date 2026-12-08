import { useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { Color, InstancedMesh, Object3D } from "three";
import type { limitesGalpao } from "@/lib/estoque/digitalTwin";
import { PecasGalpaoGLB, type InstanciaPeca } from "./PecasGalpaoGLB";

type Limites = ReturnType<typeof limitesGalpao>;
const VAO = 6, MAX_PISOS = 900, MAX_LUMINARIAS = 160, MAX_FAIXAS = 400;
const semClique = () => null;

/** Instanced boxes that never intercept clicks meant for racks and addresses. */
export function Caixas({ itens, cor, basico = false, sombras = false }: { itens: { p: [number, number, number]; s: [number, number, number]; r?: number }[]; cor: Color; basico?: boolean; sombras?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree(s => s.invalidate);
  useLayoutEffect(() => {
    const malha = ref.current; if (!malha) return;
    const o = new Object3D();
    itens.forEach((item, i) => { o.position.set(...item.p); o.rotation.set(0, item.r ?? 0, 0); o.scale.set(...item.s); o.updateMatrix(); malha.setMatrixAt(i, o.matrix); });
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
  return <PecasGalpaoGLB nome="wk_floor_concrete_4x4" instancias={pisos} sombras={sombras} lancaSombra={false} polido />;
}

/** Instanced flat panels that face one way only, so wall details vanish with the wall when seen from outside. */
function Planos({ itens, cor, basico = false, sombras = false }: { itens: { p: [number, number, number]; r: number; s: [number, number] }[]; cor: Color; basico?: boolean; sombras?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree(s => s.invalidate);
  useLayoutEffect(() => {
    const malha = ref.current; if (!malha) return;
    const o = new Object3D();
    itens.forEach((item, i) => { o.position.set(...item.p); o.rotation.set(0, item.r, 0); o.scale.set(item.s[0], item.s[1], 1); o.updateMatrix(); malha.setMatrixAt(i, o.matrix); });
    malha.instanceMatrix.needsUpdate = true; malha.computeBoundingSphere(); invalidate();
  }, [itens, invalidate]);
  if (!itens.length) return null;
  return <instancedMesh key={itens.length} ref={ref} args={[undefined, undefined, itens.length]} raycast={semClique} receiveShadow={sombras && !basico}>
    <planeGeometry />
    {basico ? <meshBasicMaterial color={cor} toneMapped={false} /> : <meshStandardMaterial color={cor} roughness={0.92} metalness={0} />}
  </instancedMesh>;
}

/**
 * Warehouse shell around the floor: painted walls with a light lower band and high windows,
 * dashed lane markings, steel columns and, with the roof on, trusses, skylights and lamps.
 * Walls are single-sided and face inward, so from outside they never hide the racks.
 */
export function EstruturaGalpao3D({ limites, cobertura, sombras, corEstrutura, corFaixa, corLuz, corParede, corRodape, corJanela }: { limites: Limites; cobertura: boolean; sombras: boolean; corEstrutura: Color; corFaixa: Color; corLuz: Color; corParede: Color; corRodape: Color; corJanela: Color }) {
  const { minX, maxX, minZ, maxZ, largura, comprimento, altura } = limites;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const pecas = useMemo(() => {
    const nx = Math.max(1, Math.round(largura / VAO)), nz = Math.max(1, Math.round(comprimento / VAO));
    const xs = Array.from({ length: nx + 1 }, (_, i) => minX + largura * i / nx), zs = Array.from({ length: nz + 1 }, (_, i) => minZ + comprimento * i / nz);
    type Plano = { p: [number, number, number]; r: number; s: [number, number] };
    type Caixa = { p: [number, number, number]; s: [number, number, number] };
    // Each wall: centre, inward rotation, length and the bay centres along it.
    const meios = (v: number[]) => v.slice(0, -1).map((a, i) => (a + v[i + 1]) / 2);
    const lados = [
      { x: cx, z: minZ, r: 0, l: largura, vaos: meios(xs).map(x => [x, minZ + .02] as const), passo: largura / nx },
      { x: cx, z: maxZ, r: Math.PI, l: largura, vaos: meios(xs).map(x => [x, maxZ - .02] as const), passo: largura / nx },
      { x: minX, z: cz, r: Math.PI / 2, l: comprimento, vaos: meios(zs).map(z => [minX + .02, z] as const), passo: comprimento / nz },
      { x: maxX, z: cz, r: -Math.PI / 2, l: comprimento, vaos: meios(zs).map(z => [maxX - .02, z] as const), passo: comprimento / nz },
    ];
    const rodapeAltura = Math.min(2.2, altura * .4);
    const paredes: Plano[] = lados.map(l => ({ p: [l.x, altura / 2, l.z], r: l.r, s: [l.l, altura] }));
    const rodapes: Plano[] = lados.map(l => ({ p: [l.x + Math.sin(l.r) * .01, rodapeAltura / 2, l.z + Math.cos(l.r) * .01], r: l.r, s: [l.l, rodapeAltura] }));
    const janelaAltura = Math.min(1.3, altura * .2);
    const janelas: Plano[] = altura < 3.5 ? [] : lados.flatMap(l => l.vaos.map(([x, z]) => ({ p: [x, altura - janelaAltura / 2 - Math.min(1, altura * .12), z] as [number, number, number], r: l.r, s: [Math.min(2.4, l.passo * .45), janelaAltura] as [number, number] }))).slice(0, MAX_LUMINARIAS);
    const pilar = (x: number, z: number): Caixa => ({ p: [x, altura / 2, z], s: [.3, altura, .3] });
    const recuo = .17, f = .6, e = .1;
    const pilares = [...xs.flatMap(x => [pilar(Math.min(maxX - recuo, Math.max(minX + recuo, x)), minZ + recuo), pilar(Math.min(maxX - recuo, Math.max(minX + recuo, x)), maxZ - recuo)]),
      ...zs.slice(1, -1).flatMap(z => [pilar(minX + recuo, z), pilar(maxX - recuo, z)])];
    // Dashed yellow lane line around the storage area, as painted on real warehouse floors.
    const faixas: Caixa[] = [];
    if (largura > 3 && comprimento > 3) {
      const perimetro = 2 * (largura + comprimento - 4 * f);
      const traco = Math.max(.8, perimetro / MAX_FAIXAS / 2);
      const linha = (inicio: number, fim: number, fixo: number, emX: boolean) => {
        for (let t = inicio + traco / 2; t + traco / 2 <= fim; t += traco * 2) faixas.push(emX ? { p: [t, .004, fixo], s: [traco, .008, e] } : { p: [fixo, .004, t], s: [e, .008, traco] });
      };
      linha(minX + f, maxX - f, minZ + f, true); linha(minX + f, maxX - f, maxZ - f, true);
      linha(minZ + f, maxZ - f, minX + f, false); linha(minZ + f, maxZ - f, maxX - f, false);
    }
    const tesouras: Caixa[] = zs.map(z => ({ p: [cx, altura - .25, Math.min(maxZ - recuo, Math.max(minZ + recuo, z))], s: [largura, .28, .18] }));
    const tercas: Caixa[] = xs.map(x => ({ p: [Math.min(maxX - recuo, Math.max(minX + recuo, x)), altura - .12, cz], s: [.1, .12, comprimento] }));
    const passo = Math.max(1, Math.ceil(Math.sqrt(nx * nz / MAX_LUMINARIAS)));
    const luminarias: Caixa[] = [], hastes: Caixa[] = [], claraboias: Caixa[] = [];
    for (let i = 0; i < nx; i += passo) for (let j = 0; j < nz; j += passo) {
      const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2;
      if ((i / passo + j / passo) % 2) { claraboias.push({ p: [x, altura - .03, z], s: [Math.min(2.4, largura / nx * .5), .04, Math.min(3.2, comprimento / nz * .6)] }); continue; }
      luminarias.push({ p: [x, altura - 1, z], s: [.5, .06, .5] }); hastes.push({ p: [x, altura - .5, z], s: [.03, 1, .03] }, { p: [x, altura - .94, z], s: [.56, .12, .56] });
    }
    return { paredes, rodapes, janelas, pilares, faixas, tesouras: [...tesouras, ...tercas, ...hastes], luminarias: [...luminarias, ...claraboias] };
  }, [cx, cz, minX, maxX, minZ, maxZ, largura, comprimento, altura]);
  return <group>
    <Planos itens={pecas.paredes} cor={corParede} sombras={sombras} />
    <Planos itens={pecas.rodapes} cor={corRodape} sombras={sombras} />
    <Planos itens={pecas.janelas} cor={corJanela} basico />
    <Caixas itens={pecas.pilares} cor={corEstrutura} sombras={sombras} />
    <Caixas itens={pecas.faixas} cor={corFaixa} basico />
    {cobertura && <><Caixas itens={pecas.tesouras} cor={corEstrutura} /><Caixas itens={pecas.luminarias} cor={corLuz} basico /></>}
  </group>;
}
