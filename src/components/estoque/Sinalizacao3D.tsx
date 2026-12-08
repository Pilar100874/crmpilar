import { useEffect, useMemo } from "react";
import { CanvasTexture, Color, LinearFilter, SRGBColorSpace } from "three";
import { medidasModulo, setorNoChao, type ConfigSetor } from "@/lib/estoque/localizacoes";

const hex = (c: Color) => `#${c.getHexString()}`;
/** Text drawn into a texture: signs and floor paint belong to the scene, so they must not float over it like HTML labels. */
export function texturaTexto(texto: string, cor: string, fundo?: string) {
  const canvas = document.createElement("canvas"), altura = 128;
  const ctx = canvas.getContext("2d")!;
  const fonte = `800 ${fundo ? 84 : 104}px system-ui, sans-serif`;
  ctx.font = fonte;
  canvas.width = Math.ceil(ctx.measureText(texto).width) + (fundo ? 72 : 16); canvas.height = altura;
  if (fundo) { ctx.fillStyle = fundo; ctx.fillRect(0, 0, canvas.width, altura); ctx.strokeStyle = cor; ctx.lineWidth = 8; ctx.strokeRect(8, 8, canvas.width - 16, altura - 16); }
  ctx.font = fonte; ctx.fillStyle = cor; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(texto, canvas.width / 2, altura / 2 + 6);
  const textura = new CanvasTexture(canvas);
  textura.colorSpace = SRGBColorSpace; textura.minFilter = LinearFilter; textura.anisotropy = 4;
  return { textura, proporcao: canvas.width / altura };
}
export function useTexturasTexto(textos: string[], cor: Color, fundo?: Color) {
  const chave = textos.join("|");
  const mapa = useMemo(() => new Map([...new Set(textos)].map(t => [t, texturaTexto(t, hex(cor), fundo && hex(fundo))])), [chave, cor, fundo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => mapa.forEach(t => t.textura.dispose()), [mapa]);
  return mapa;
}

type ModuloCena = { rua: number; modulo: number; x: number; z: number; angulo: number };
/** Street name as a plate fixed to the outer end of the street's first rack (painted on the floor where there is no rack). */
export function PlacasRua3D({ config, modulos, corPlaca, corTexto }: { config: ConfigSetor; modulos: ModuloCena[]; corPlaca: Color; corTexto: Color }) {
  const primeiros = useMemo(() => modulos.filter(m => m.modulo === 1), [modulos]);
  const nomes = primeiros.map(m => `RUA ${String(m.rua).padStart(2, "0")}`);
  const chao = setorNoChao(config);
  const texturas = useTexturasTexto(nomes, chao ? corPlaca : corTexto, chao ? undefined : corPlaca);
  const medidas = medidasModulo(config);
  return <>{primeiros.map((m, i) => {
    const t = texturas.get(nomes[i]); if (!t) return null;
    const dx = Math.sin(m.angulo), dz = Math.cos(m.angulo);
    const vizinho = modulos.find(o => o.rua === m.rua && o.modulo === 2);
    // The plate faces away from the rest of the street.
    const lado = vizinho && (m.x - vizinho.x) * dx + (m.z - vizinho.z) * dz > 0 ? 1 : -1;
    const largura = Math.min(medidas.profundidade, 1.2), altura = largura / t.proporcao;
    if (chao) {
      const d = lado * (medidas.largura / 2 + altura / 2 + 0.15);
      return <group key={m.rua} position={[m.x + dx * d, 0.014, m.z + dz * d]} rotation={[0, m.angulo + (lado > 0 ? 0 : Math.PI), 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={t.textura} transparent opacity={0.9} depthWrite={false} toneMapped={false}/></mesh>
      </group>;
    }
    const d = lado * (medidas.largura / 2 + 0.03);
    // Raised above the rack top so the plate reads from both ends of the street.
    const y = config.niveis * 1.25 + altura / 2 + 0.1;
    return <group key={m.rua} position={[m.x + dx * d, y, m.z + dz * d]} rotation={[0, m.angulo + (lado > 0 ? 0 : Math.PI), 0]}>
      <mesh raycast={() => null}><boxGeometry args={[largura + 0.04, altura + 0.04, 0.02]}/><meshStandardMaterial color={corTexto} roughness={0.6}/></mesh>
      <mesh position={[0, 0, 0.012]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={t.textura} toneMapped={false}/></mesh>
      <mesh position={[0, 0, -0.012]} rotation={[0, Math.PI, 0]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={t.textura} toneMapped={false}/></mesh>
      <mesh position={[0, -altura / 2 - 0.2, 0]} raycast={() => null}><boxGeometry args={[0.04, 0.4, 0.03]}/><meshStandardMaterial color={corTexto} roughness={0.6}/></mesh>
    </group>;
  })}</>;
}
