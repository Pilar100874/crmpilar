import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { CanvasTexture, Color, InstancedMesh, LinearFilter, Matrix4, Object3D, SRGBColorSpace } from "three";
import { enderecoExibido, medidasModulo, numeroRua, posicaoNoChao, setorNoChao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { longarinasDoModulo, type AjusteLongarina } from "@/lib/estoque/longarinas";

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
/** Each rack line carries a plate with its line number above its entrance rack; the street name is painted on the floor of the aisle shared by each pair of lines (floor sectors only get the paint). */
export function PlacasRua3D({ config, modulos, corPlaca, corTexto }: { config: ConfigSetor; modulos: ModuloCena[]; corPlaca: Color; corTexto: Color }) {
  // Lines and positions as people read them: the user may have formed a line from racks of several creation lines.
  const cena = useMemo(() => modulos.map(m => { const e = enderecoExibido(config, m.rua, m.modulo); return { ...m, linha: e.linha, coluna: e.modulo }; }), [modulos, config]);
  const primeiros = useMemo(() => cena.filter(m => !cena.some(o => o.linha === m.linha && o.coluna > m.coluna)), [cena]);
  const chao = setorNoChao(config);
  const ruaDe = (m: { linha: number }) => chao ? m.linha : numeroRua(config, m.linha);
  // With racks a street is the aisle shared by two facing lines (1-2, 3-4, ...); floor sectors keep one street per row.
  const nomes = primeiros.map(m => `RUA ${String(ruaDe(m)).padStart(2, "0")}`);
  const linhas = primeiros.map(m => `LINHA ${String(m.linha).padStart(2, "0")}`);
  const texturas = useTexturasTexto(nomes, corPlaca);
  const placas = useTexturasTexto(chao ? [] : linhas, corTexto, corPlaca);
  const medidas = medidasModulo(config);
  return <>{primeiros.map((m, i) => {
    const t = texturas.get(nomes[i]); if (!t) return null;
    const dx = Math.sin(m.angulo), dz = Math.cos(m.angulo);
    const vizinho = cena.find(o => o.linha === m.linha && o.coluna === m.coluna - 1);
    // The plate faces away from the rest of the street.
    const lado = !vizinho || (m.x - vizinho.x) * dx + (m.z - vizinho.z) * dz > 0 ? 1 : -1;
    const largura = Math.min(medidas.profundidade, 1.2), altura = largura / (chao ? t : placas.get(linhas[i]) ?? t).proporcao;
    if (chao) {
      const d = lado * (medidas.largura / 2 + altura / 2 + 0.15);
      return <group key={m.linha} position={[m.x + dx * d, 0.014, m.z + dz * d]} rotation={[0, m.angulo + (lado > 0 ? 0 : Math.PI), 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={t.textura} transparent opacity={0.9} depthWrite={false} toneMapped={false}/></mesh>
      </group>;
    }
    const placa = placas.get(linhas[i]); if (!placa) return null;
    // The lowest line of each street owns the paint: its aisle is the one towards the nearest line of the same street (away from the nearest other line when it is alone).
    const px = Math.cos(m.angulo), pz = -Math.sin(m.angulo);
    const afastamento = (o: ModuloCena) => (o.x - m.x) * px + (o.z - m.z) * pz;
    const maisPerto = (lista: typeof primeiros) => lista.reduce<typeof primeiros[number] | undefined>((a, b) => !a || Math.hypot(b.x - m.x, b.z - m.z) < Math.hypot(a.x - m.x, a.z - m.z) ? b : a, undefined);
    const daRua = primeiros.filter(o => o !== m && ruaDe(o) === ruaDe(m));
    const parceira = maisPerto(daRua), outra = maisPerto(primeiros.filter(o => o !== m));
    const vao = parceira ? afastamento(parceira) : outra ? -afastamento(outra) : medidas.profundidade + 2.8;
    const meio = Math.abs(vao) < medidas.profundidade + 0.6 ? Math.sign(vao || 1) * (medidas.profundidade / 2 + 1.4) : vao / 2;
    const larguraPintura = Math.min(Math.max(Math.abs(meio) * 2 - medidas.profundidade - 0.9, 0.6), 1.4), alturaPintura = larguraPintura / t.proporcao;
    // Painted at the aisle mouth, right on the line where the racks end.
    const ao_longo = lado * (medidas.largura / 2 + alturaPintura / 2 + 0.05);
    const d = lado * (medidas.largura / 2 + 0.03);
    // Raised above the rack top so the plate reads from both ends of the street.
    const y = config.niveis * 1.25 + altura / 2 + 0.1;
    return <group key={m.linha}>
     {!daRua.some(o => o.linha < m.linha) && <mesh position={[m.x + dx * ao_longo + px * meio, 0.014, m.z + dz * ao_longo + pz * meio]} rotation={[-Math.PI / 2, 0, m.angulo + (lado > 0 ? 0 : Math.PI)]} raycast={() => null}><planeGeometry args={[larguraPintura, alturaPintura]}/><meshBasicMaterial map={t.textura} transparent opacity={0.9} depthWrite={false} toneMapped={false}/></mesh>}
     <group position={[m.x + dx * d, y, m.z + dz * d]} rotation={[0, m.angulo + (lado > 0 ? 0 : Math.PI), 0]}>
      <mesh raycast={() => null}><boxGeometry args={[largura + 0.04, altura + 0.04, 0.02]}/><meshStandardMaterial color={corTexto} roughness={0.6}/></mesh>
      <mesh position={[0, 0, 0.012]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={placa.textura} toneMapped={false}/></mesh>
      <mesh position={[0, 0, -0.012]} rotation={[0, Math.PI, 0]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={placa.textura} toneMapped={false}/></mesh>
      <mesh position={[0, -altura / 2 - 0.2, 0]} raycast={() => null}><boxGeometry args={[0.04, 0.4, 0.03]}/><meshStandardMaterial color={corTexto} roughness={0.6}/></mesh>
     </group>
    </group>;
  })}</>;
}

const MAX_TEXTOS_ETIQUETA = 400, ALTURA_ETIQUETA = 0.085;
const doisDigitos = (n: number) => String(n).padStart(2, "0");
function EtiquetasIguais({ textura, largura, matrizes }: { textura: CanvasTexture; largura: number; matrizes: Matrix4[] }) {
  const ref = useRef<InstancedMesh>(null), invalidate = useThree(s => s.invalidate);
  useLayoutEffect(() => {
    const malha = ref.current; if (!malha) return;
    matrizes.forEach((m, i) => malha.setMatrixAt(i, m));
    malha.instanceMatrix.needsUpdate = true; malha.computeBoundingSphere(); invalidate();
  }, [matrizes, invalidate]);
  return <instancedMesh key={matrizes.length} ref={ref} args={[undefined, undefined, matrizes.length]} raycast={() => null}>
    <planeGeometry args={[largura, ALTURA_ETIQUETA]}/><meshBasicMaterial map={textura} toneMapped={false}/>
  </instancedMesh>;
}
/** Column, level and position printed on each beam, on both aisle faces, like the address labels of a real rack. */
export function EtiquetasLongarinas3D({ config, modulos, locais, longarinas, corPlaca, corTexto }: { config: ConfigSetor; modulos: ModuloCena[]; locais: LocalizacaoEstoque[]; longarinas: AjusteLongarina[]; corPlaca: Color; corTexto: Color }) {
  const grupos = useMemo(() => {
    const mapa = new Map<string, Matrix4[]>();
    if (setorNoChao(config)) return mapa;
    const medidas = medidasModulo(config), objeto = new Object3D();
    // Too many distinct labels would need too many textures: fall back to one label per beam.
    const porPosicao = config.modulos * config.niveis * config.posicoes <= MAX_TEXTOS_ETIQUETA;
    const face = medidas.profundidade * 0.475 + 0.046;
    for (const m of modulos) {
      const primeiro = locais.find(l => l.rua === m.rua && l.modulo === m.modulo);
      if (!primeiro || posicaoNoChao(config, primeiro)) continue;
      for (const ajuste of longarinasDoModulo(config, primeiro, longarinas)) {
        if (ajuste.removida || ajuste.nivel > config.niveis) continue;
        const base = `M${doisDigitos(enderecoExibido(config, m.rua, m.modulo).modulo)} · N${doisDigitos(ajuste.nivel)}`;
        for (let posicao = 1; posicao <= (porPosicao ? config.posicoes : 1); posicao++) {
          const texto = porPosicao ? `${base} · P${doisDigitos(posicao)}` : base;
          const ao_longo = porPosicao ? ((posicao - 0.5) / config.posicoes - 0.5) * (medidas.largura - 0.1) : 0;
          for (const lado of [-1, 1]) {
            objeto.position.set(m.x + Math.sin(m.angulo) * ao_longo + Math.cos(m.angulo) * face * lado, ajuste.altura_cm / 100 + 0.05, m.z + Math.cos(m.angulo) * ao_longo - Math.sin(m.angulo) * face * lado);
            objeto.rotation.set(0, m.angulo + lado * Math.PI / 2, 0); objeto.updateMatrix();
            mapa.set(texto, [...(mapa.get(texto) ?? []), objeto.matrix.clone()]);
          }
        }
      }
    }
    return mapa;
  }, [config, modulos, locais, longarinas]);
  const textos = useMemo(() => [...grupos.keys()], [grupos]);
  const texturas = useTexturasTexto(textos, corTexto, corPlaca);
  const larguraMaxima = medidasModulo(config).largura / config.posicoes - 0.1;
  return <>{textos.map(texto => { const t = texturas.get(texto), matrizes = grupos.get(texto); if (!t || !matrizes) return null;
    return <EtiquetasIguais key={texto} textura={t.textura} largura={Math.min(ALTURA_ETIQUETA * t.proporcao, larguraMaxima)} matrizes={matrizes}/>; })}</>;
}
