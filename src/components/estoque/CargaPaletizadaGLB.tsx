import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { Box3, Color, Matrix4, Mesh, MeshStandardMaterial, Vector3, type BufferGeometry, type Material } from "three";
import modelo from "@/assets/models/warehouse/racks.glb.asset.json";

type Estado = "normal" | "selecionado" | "esmaecido";
interface Parte { geometria: BufferGeometry; matriz: Matrix4; material: Material; filme: boolean; sombra: boolean }

const PALETE = "M_Wood_Pallet", FILME = "M_Stretch_Film";

/** Splits the kit's wrapped pallet into the wooden pallet and its load, each normalised to a 1 × 1 × 1 box resting on y = 0. */
function usePartes() {
  const { scenes } = useGLTF(modelo.url, false, true);
  return useMemo(() => {
    const origem = scenes.map(cena => cena.getObjectByName("wk_pallet_wrapped_full")).find(Boolean);
    if (!origem) throw new Error("Peça do galpão indisponível: wk_pallet_wrapped_full");
    const copia = origem.clone(true); copia.updateMatrixWorld(true);
    const malhas: Mesh[] = [];
    copia.traverse(o => { if (o instanceof Mesh) malhas.push(o); });
    const nome = (m: Mesh) => (m.material as Material).name;
    const normalizar = (lista: Mesh[]): Parte[] => {
      const caixa = new Box3(); lista.forEach(m => caixa.union(new Box3().setFromObject(m)));
      const t = caixa.getSize(new Vector3()), c = caixa.getCenter(new Vector3());
      const n = new Matrix4().makeScale(1 / Math.max(t.x, .001), 1 / Math.max(t.y, .001), 1 / Math.max(t.z, .001)).multiply(new Matrix4().makeTranslation(-c.x, -caixa.min.y, -c.z));
      return lista.map(m => ({ geometria: m.geometry, matriz: n.clone().multiply(m.matrixWorld), material: m.material as Material, filme: nome(m) === FILME, sombra: nome(m) !== FILME }));
    };
    return { palete: normalizar(malhas.filter(m => nome(m) === PALETE)), carga: normalizar(malhas.filter(m => nome(m) !== PALETE)) };
  }, [scenes]);
}

/** Selected parts take the highlight colour and faded parts become 80% transparent; the kit's own materials are never mutated. */
function useMateriais(partes: Parte[], estado: Estado, cor?: Color) {
  return useMemo(() => partes.map(p => {
    if (estado === "normal") return p.material;
    const m = (p.material as MeshStandardMaterial).clone();
    if (estado === "selecionado" && cor) { m.map = null; m.emissiveMap = null; m.color = cor.clone(); m.emissive = cor.clone(); m.emissiveIntensity = .35; }
    else { m.transparent = true; m.opacity = .2; m.depthWrite = false; }
    return m;
  }), [partes, estado, cor]);
}

function Partes({ partes, dimensoes, estado, cor, sombras }: { partes: Parte[]; dimensoes: [number, number, number]; estado: Estado; cor?: Color; sombras: boolean }) {
  const materiais = useMateriais(partes, estado, cor);
  return <group scale={dimensoes}>{partes.map((p, i) => p.filme && estado !== "normal" ? null :
    <mesh key={i} geometry={p.geometria} material={materiais[i]} matrix={p.matriz} matrixAutoUpdate={false} dispose={null} castShadow={sombras && p.sombra && estado !== "esmaecido"} receiveShadow={sombras && p.sombra} />)}</group>;
}

const estadoDe = (selecionado: boolean, esmaecido: boolean): Estado => selecionado ? "selecionado" : esmaecido ? "esmaecido" : "normal";

/** Real wooden pallet from the kit, scaled to the address footprint. */
export function PaleteMadeira3D({ dimensoes, selecionado = false, esmaecido = false, cor, sombras = false }: { dimensoes: [number, number, number]; selecionado?: boolean; esmaecido?: boolean; cor?: Color; sombras?: boolean }) {
  return <Partes partes={usePartes().palete} dimensoes={dimensoes} estado={estadoDe(selecionado, esmaecido)} cor={cor} sombras={sombras} />;
}

/** Stacked cartons wrapped in stretch film, scaled to the product's own measures. */
export function CargaEmbalada3D({ dimensoes, selecionado = false, esmaecido = false, cor, sombras = true }: { dimensoes: [number, number, number]; selecionado?: boolean; esmaecido?: boolean; cor?: Color; sombras?: boolean }) {
  return <Partes partes={usePartes().carga} dimensoes={dimensoes} estado={estadoDe(selecionado, esmaecido)} cor={cor} sombras={sombras} />;
}
