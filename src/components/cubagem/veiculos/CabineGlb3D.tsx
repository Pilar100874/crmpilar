import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { Box3, Material, Mesh, Plane, Vector3 } from "three";
import { SkeletonUtils } from "three-stdlib";
import type { DefinicaoCabineGlb } from "@/lib/cubagem/bibliotecaVeiculos3D";

interface CabineGlb3DProps {
  cabine: DefinicaoCabineGlb;
  /** Posição Z da parede frontal da carroceria (ex: -d / 2) */
  zFrenteCarroceria: number;
  /** Largura útil da carroceria (para referência de alinhamento, nunca distorce o GLB) */
  larguraCarroceria: number;
  /** Se true, renderiza o GLB completo sem recorte (usado no catálogo/miniatura) */
  completo?: boolean;
  /** Offset X da cena (usado no modo comparação lado a lado) */
  offsetX?: number;
}

function clonarMaterialComCorte(mat: Material, planes: Plane[]): Material {
  const clone = mat.clone();
  clone.clippingPlanes = planes;
  clone.clipShadows = true;
  return clone;
}

/**
 * Renderiza a cabine (ou cavalo mecânico completo) a partir de um modelo GLB real
 * sem nunca deformar suas proporções quando as medidas da carroceria mudam.
 */
export function CabineGlb3D({
  cabine,
  zFrenteCarroceria,
  larguraCarroceria,
  completo = false,
  offsetX = 0,
}: CabineGlb3DProps) {
  const { scene } = useGLTF(cabine.glbUrl);

  const { clone, materiaisClonados } = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    // Os modelos vinish.dev têm frente em +Z; rotacionamos 180° para alinhar frente em -Z
    c.rotation.set(0, Math.PI, 0);
    c.updateMatrixWorld(true);

    const box = new Box3().setFromObject(c);
    const tamanho = new Vector3();
    const centro = new Vector3();
    box.getSize(tamanho);
    box.getCenter(centro);

    // Escala uniforme preservando 100% das proporções originais da cabine e rodas
    const larguraAlvo = Math.min(Math.max(cabine.larguraCabineM, larguraCarroceria * 0.92), 2.75);
    const escala = tamanho.x > 0.01 ? larguraAlvo / tamanho.x : 1;
    c.scale.setScalar(escala);
    c.updateMatrixWorld(true);

    const boxEsc = new Box3().setFromObject(c);
    const tamEsc = new Vector3();
    const centroEsc = new Vector3();
    boxEsc.getSize(tamEsc);
    boxEsc.getCenter(centroEsc);

    // Apoia rodas exatamente em y = 0 e centraliza em X
    c.position.x -= centroEsc.x;
    c.position.y -= boxEsc.min.y;

    const planes: Plane[] = [];

    if (completo) {
      c.position.z -= centroEsc.z;
    } else if (cabine.cavaloCompleto) {
      // Cavalo mecânico inteiro acoplado sob a dianteira do semirreboque (5ª roda sob zFrenteCarroceria + 1.15m)
      const zTraseiraCavaloDesejada = zFrenteCarroceria + Math.min(2.15, tamEsc.z * 0.42);
      c.position.z += zTraseiraCavaloDesejada - boxEsc.max.z;
    } else {
      // Cabine recortada cirurgicamente atrás do encosto para acoplar à carroceria modular
      const compCabine = tamEsc.z * cabine.fracaoCabineFrente;
      const folga = 0.08;
      const zFrenteCabineDesejada = zFrenteCarroceria - folga - compCabine;
      c.position.z += zFrenteCabineDesejada - boxEsc.min.z;
      // Plano em coordenadas de mundo: mantém tudo com z <= zFrenteCarroceria - 0.04
      // Normal (0, 0, -1) e constante +zCorte => (-z + zCorte >= 0 => z <= zCorte)
      const zCorte = zFrenteCarroceria - 0.04;
      planes.push(new Plane(new Vector3(0, 0, -1), zCorte));
    }

    const mats: Material[] = [];
    c.traverse((obj) => {
      if ((obj as Mesh).isMesh) {
        const mesh = obj as Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (planes.length > 0 && mesh.material) {
          if (Array.isArray(mesh.material)) {
            const novos = mesh.material.map((m) => clonarMaterialComCorte(m, planes));
            mats.push(...novos);
            mesh.material = novos;
          } else {
            const novo = clonarMaterialComCorte(mesh.material, planes);
            mats.push(novo);
            mesh.material = novo;
          }
        }
      }
    });

    return { clone: c, materiaisClonados: mats };
  }, [scene, cabine.fracaoCabineFrente, cabine.larguraCabineM, cabine.cavaloCompleto, zFrenteCarroceria, larguraCarroceria, completo]);

  useEffect(() => {
    return () => {
      for (const m of materiaisClonados) m.dispose();
    };
  }, [materiaisClonados]);

  return (
    <group position={[offsetX, 0, 0]}>
      <primitive object={clone} />
    </group>
  );
}