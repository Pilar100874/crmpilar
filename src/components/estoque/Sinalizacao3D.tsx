import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CanvasTexture, Color, InstancedMesh, LinearFilter, Matrix4, Object3D, SRGBColorSpace } from "three";
import { enderecoExibido, nivelExibido, posicaoExibida, medidasModulo, numeroRua, placasRua, posicaoNoChao, setorNoChao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { linhasChao, textosChao, trechosLinha } from "@/lib/estoque/marcacoesChao";
import { corredoresDasRuas } from "@/lib/estoque/sinalizacao";
import { longarinasDoModulo, numerosNiveisDoModulo, temLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";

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

const arredondado = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
const finalizar = (canvas: HTMLCanvasElement) => { const textura = new CanvasTexture(canvas); textura.colorSpace = SRGBColorSpace; textura.minFilter = LinearFilter; textura.anisotropy = 4; return { textura, proporcao: canvas.width / canvas.height }; };
/** Line plate fixed on the end frame of a rack: dark header "LINHA", light body with the line code and a coloured base strip. */
export function texturaPlacaLinha(codigo: string, escuro: string, claro: string, faixa: string) {
  const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 400;
  const ctx = canvas.getContext("2d")!;
  arredondado(ctx, 0, 0, 512, 400, 28); ctx.clip();
  ctx.fillStyle = claro; ctx.fillRect(0, 0, 512, 400);
  ctx.fillStyle = escuro; ctx.fillRect(0, 0, 512, 140);
  ctx.fillStyle = faixa; ctx.beginPath(); ctx.moveTo(0, 400); ctx.lineTo(0, 362); ctx.quadraticCurveTo(360, 372, 512, 318); ctx.lineTo(512, 400); ctx.closePath(); ctx.fill();
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = claro; ctx.font = "800 84px system-ui, sans-serif"; ctx.fillText("LINHA", 256, 76);
  ctx.fillStyle = escuro; ctx.font = "800 168px system-ui, sans-serif"; ctx.fillText(codigo, 256, 240);
  return finalizar(canvas);
}
/** Hanging street sign: dark board with a coloured border, the street name between two arrows pointing into the aisle. */
export function texturaPlacaRua(nome: string, escuro: string, claro: string, faixa: string) {
  const canvas = document.createElement("canvas"); canvas.width = 1024; canvas.height = 208;
  const ctx = canvas.getContext("2d")!;
  arredondado(ctx, 6, 6, 1012, 196, 30); ctx.fillStyle = escuro; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = faixa; ctx.stroke();
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = claro;
  ctx.font = "800 112px system-ui, sans-serif"; ctx.fillText(nome, 512, 110);
  ctx.strokeStyle = claro; ctx.lineWidth = 12; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const x of [110, 914]) { ctx.beginPath(); ctx.moveTo(x, 150); ctx.lineTo(x, 60); ctx.moveTo(x - 30, 92); ctx.lineTo(x, 60); ctx.lineTo(x + 30, 92); ctx.stroke(); }
  ctx.strokeStyle = faixa; ctx.lineWidth = 4;
  for (const x of [210, 814]) { ctx.beginPath(); ctx.moveTo(x, 62); ctx.lineTo(x, 148); ctx.stroke(); }
  return finalizar(canvas);
}
function usePlacas(textos: string[], desenhar: (texto: string) => ReturnType<typeof finalizar>, dependencias: unknown[]) {
  const mapa = useMemo(() => new Map([...new Set(textos)].map(t => [t, desenhar(t)])), [textos.join("|"), ...dependencias]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => mapa.forEach(t => t.textura.dispose()), [mapa]);
  return mapa;
}

type ModuloCena = { rua: number; modulo: number; x: number; z: number; angulo: number };
/** Board hanging from two cables, readable from both sides. */
function PlacaSuspensa({ textura, largura, altura, posicao, giro, corPlaca, corTexto }: { textura: CanvasTexture; largura: number; altura: number; posicao: [number, number, number]; giro: number; corPlaca: Color; corTexto: Color }) {
  const cabo = 1.4;
  return <group position={posicao} rotation={[0, giro, 0]}>
    <mesh raycast={() => null}><boxGeometry args={[largura, altura, 0.03]}/><meshStandardMaterial color={corPlaca} roughness={0.6}/></mesh>
    <mesh position={[0, 0, 0.017]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={textura} transparent toneMapped={false}/></mesh>
    <mesh position={[0, 0, -0.017]} rotation={[0, Math.PI, 0]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={textura} transparent toneMapped={false}/></mesh>
    {[-1, 1].map(s => <mesh key={s} position={[s * largura * 0.32, altura / 2 + cabo / 2, 0]} raycast={() => null}><boxGeometry args={[0.015, cabo, 0.015]}/><meshStandardMaterial color={corTexto} roughness={0.5}/></mesh>)}
  </group>;
}
const LARGURA_PLACA_RUA = 2.4;
/** Each rack line carries its plate on the end frame of its entrance rack, and each street a board hanging over the mouth of its aisle, between the lines that share it; floor sectors, without racks to hang from, keep the street painted on the floor. */
export function PlacasRua3D({ config, modulos, corFaixa, corPlaca, corTexto }: { config: ConfigSetor; modulos: ModuloCena[]; /** Accent: floor paint, plate base strip and board border. */ corFaixa: Color; /** Dark board colour. */ corPlaca: Color; /** Light text and plate body. */ corTexto: Color }) {
  // Lines and positions as people read them: the user may have formed a line from racks of several creation lines.
  const cena = useMemo(() => modulos.map(m => { const e = enderecoExibido(config, m.rua, m.modulo); return { ...m, linha: e.linha, coluna: e.modulo }; }), [modulos, config]);
  // The plate hangs where the line starts: on its position 1.
  const primeiros = useMemo(() => cena.filter(m => !cena.some(o => o.linha === m.linha && o.coluna < m.coluna)), [cena]);
  const chao = setorNoChao(config);
  const ruaDe = (m: { linha: number }) => chao ? m.linha : numeroRua(config, m.linha);
  // The aisle each street board hangs over: halfway between the two facing lines of that street.
  const corredores = useMemo(() => corredoresDasRuas(primeiros.map(m => ({ linha: m.linha, rua: chao ? m.linha : numeroRua(config, m.linha), racks: cena.filter(o => o.linha === m.linha), entrada: m })), medidasModulo(config)), [primeiros, cena, config, chao]);
  // With racks a street is the aisle shared by two facing lines (1-2, 3-4, ...); floor sectors keep one street per row.
  const nomes = primeiros.map(m => `RUA ${String(ruaDe(m)).padStart(2, "0")}`);
  const linhas = primeiros.map(m => `L${String(m.linha).padStart(2, "0")}`);
  const cores = [hex(corPlaca), hex(corTexto), hex(corFaixa)] as const;
  // Street signs the user placed replace the automatic ones: the streets are then exactly where the user put them.
  const colocadas = useMemo(() => placasRua(config), [config]);
  const nomesColocadas = colocadas.map(p => `RUA ${String(p.numero).padStart(2, "0")}`);
  const automatica = !colocadas.length;
  const texturas = useTexturasTexto(chao && automatica ? nomes : [], corFaixa);
  const placas = usePlacas(chao ? [] : linhas, t => texturaPlacaLinha(t, ...cores), cores as unknown as unknown[]);
  const suspensas = usePlacas([...(chao || !automatica ? [] : nomes), ...nomesColocadas], t => texturaPlacaRua(t, ...cores), cores as unknown as unknown[]);
  const medidas = medidasModulo(config);
  const topoRacks = chao ? 0 : config.niveis * 1.25;
  return <>{colocadas.map((p, i) => { const t = suspensas.get(nomesColocadas[i]); if (!t) return null;
    const altura = LARGURA_PLACA_RUA / t.proporcao;
    return <PlacaSuspensa key={`placa-${p.id}`} textura={t.textura} largura={LARGURA_PLACA_RUA} altura={altura} posicao={[p.x, Math.max(topoRacks - altura / 2 - 0.25, 2.5), p.z]} giro={p.angulo} corPlaca={corPlaca} corTexto={corTexto}/>; })}
  {primeiros.map((m, i) => {
    const t = texturas.get(nomes[i]);
    const dx = Math.sin(m.angulo), dz = Math.cos(m.angulo);
    const vizinho = cena.filter(o => o.linha === m.linha && o !== m).sort((a, b) => a.coluna - b.coluna)[0];
    // The plate faces away from the rest of the street.
    const lado = !vizinho || (m.x - vizinho.x) * dx + (m.z - vizinho.z) * dz > 0 ? 1 : -1;
    const largura = Math.min(medidas.profundidade * 0.92, 1.2), altura = largura / (chao ? t : placas.get(linhas[i]))!.proporcao;
    if (chao) {
      if (!t) return null;
      const d = lado * (medidas.largura / 2 + altura / 2 + 0.15);
      return <group key={m.linha} position={[m.x + dx * d, 0.014, m.z + dz * d]} rotation={[0, m.angulo + (lado > 0 ? 0 : Math.PI), 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={t.textura} transparent opacity={0.9} depthWrite={false} toneMapped={false}/></mesh>
      </group>;
    }
    const placa = placas.get(linhas[i]), suspensa = automatica ? suspensas.get(nomes[i]) : undefined; if (!placa) return null;
    // The lowest line of each street owns the paint: its aisle is the one towards the nearest line of the same street (away from the nearest other line when it is alone).
    const px = Math.cos(m.angulo), pz = -Math.sin(m.angulo);
    const afastamento = (o: ModuloCena) => (o.x - m.x) * px + (o.z - m.z) * pz;
    const maisPerto = (lista: typeof primeiros) => lista.reduce<typeof primeiros[number] | undefined>((a, b) => !a || Math.hypot(b.x - m.x, b.z - m.z) < Math.hypot(a.x - m.x, a.z - m.z) ? b : a, undefined);
    const daRua = primeiros.filter(o => o !== m && ruaDe(o) === ruaDe(m));
    const parceira = maisPerto(daRua), outra = maisPerto(primeiros.filter(o => o !== m));
    const vao = parceira ? afastamento(parceira) : outra ? -afastamento(outra) : medidas.profundidade + 2.8;
    const corredor = corredores.get(ruaDe(m));
    const meio = corredor?.linha === m.linha ? corredor.meio : Math.abs(vao) < medidas.profundidade + 0.6 ? Math.sign(vao || 1) * (medidas.profundidade / 2 + 1.4) : vao / 2;
    const topo = config.niveis * 1.25;
    // The board spans the aisle between the two lines, hung at the mouth of the street just below the rack tops.
    const larguraRua = Math.min(Math.max(Math.abs(meio) * 2 - medidas.profundidade - 0.3, 1.2), 3.4), alturaRua = larguraRua / (suspensa?.proporcao ?? 5);
    const d = lado * (medidas.largura / 2 + 0.03), yRua = Math.max(topo - alturaRua / 2 - 0.25, 2.3);
    // On the end frame, at the top of the rack, like the plate of a real rack.
    const y = Math.max(topo - altura / 2 - 0.12, altura / 2 + 0.3);
    const giro = m.angulo + (lado > 0 ? 0 : Math.PI);
    return <group key={m.linha}>
     {suspensa && (corredor ? corredor.linha === m.linha : !daRua.some(o => o.linha < m.linha)) && <PlacaSuspensa textura={suspensa.textura} largura={larguraRua} altura={alturaRua} posicao={[m.x + dx * d + px * meio, yRua, m.z + dz * d + pz * meio]} giro={giro} corPlaca={corPlaca} corTexto={corTexto}/>}
     <group position={[m.x + dx * d, y, m.z + dz * d]} rotation={[0, giro, 0]}>
      <mesh raycast={() => null}><boxGeometry args={[largura, altura, 0.02]}/><meshStandardMaterial color={corTexto} roughness={0.6}/></mesh>
      <mesh position={[0, 0, 0.012]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={placa.textura} transparent toneMapped={false}/></mesh>
      <mesh position={[0, 0, -0.012]} rotation={[0, Math.PI, 0]} raycast={() => null}><planeGeometry args={[largura, altura]}/><meshBasicMaterial map={placa.textura} transparent toneMapped={false}/></mesh>
     </group>
    </group>;
  })}</>;
}

const ALTURA_ETIQUETA = 0.085;
const doisDigitos = (n: number) => String(n).padStart(2, "0");
function EtiquetasIguais({ textura, largura, altura, matrizes }: { textura: CanvasTexture; largura: number; altura: number; matrizes: Matrix4[] }) {
  const ref = useRef<InstancedMesh>(null), invalidate = useThree(s => s.invalidate);
  useLayoutEffect(() => {
    const malha = ref.current; if (!malha) return;
    matrizes.forEach((m, i) => malha.setMatrixAt(i, m));
    malha.instanceMatrix.needsUpdate = true; malha.computeBoundingSphere(); invalidate();
  }, [matrizes, invalidate]);
  return <instancedMesh key={matrizes.length} ref={ref} args={[undefined, undefined, matrizes.length]} raycast={() => null}>
    <planeGeometry args={[largura, altura]}/><meshBasicMaterial map={textura} toneMapped={false}/>
  </instancedMesh>;
}
/** Modules whose beam labels are shown: the selected one and those the camera is close to, so the overview only carries street and line signs. */
const DISTANCIA_ETIQUETAS = 9, MAX_MODULOS_ETIQUETADOS = 8;
/** Module, level and position on each beam, on both aisle faces, shown only for the selected rack and the racks near the camera. */
export function EtiquetasLongarinas3D({ config, modulos, locais, longarinas, selecionado, corPlaca, corTexto }: { config: ConfigSetor; modulos: ModuloCena[]; locais: LocalizacaoEstoque[]; longarinas: AjusteLongarina[]; /** Selected address: its rack is always labelled. */ selecionado?: string | null; corPlaca: Color; corTexto: Color }) {
  const chao = setorNoChao(config), altura = config.niveis * 0.6;
  const escolhido = useMemo(() => { const l = selecionado ? locais.find(x => x.id === selecionado) : undefined; return l && !posicaoNoChao(config, l) ? `${l.rua}:${l.modulo}` : ""; }, [selecionado, locais, config]);
  const [perto, setPerto] = useState("");
  useFrame(({ camera }) => {
    if (chao) return;
    const chaves = modulos.map(m => ({ k: `${m.rua}:${m.modulo}`, d: Math.hypot(camera.position.x - m.x, camera.position.y - altura, camera.position.z - m.z) }))
      .filter(m => m.d <= DISTANCIA_ETIQUETAS).sort((a, b) => a.d - b.d).slice(0, MAX_MODULOS_ETIQUETADOS).map(m => m.k).sort().join("|");
    if (chaves !== perto) setPerto(chaves);
  });
  const grupos = useMemo(() => {
    const mapa = new Map<string, Matrix4[]>();
    if (chao) return mapa;
    const mostrar = new Set([...perto.split("|"), escolhido].filter(Boolean));
    const medidas = medidasModulo(config), objeto = new Object3D();
    objeto.rotation.order = "YXZ";
    const face = medidas.profundidade * 0.475 + 0.046;
    for (const m of modulos) {
      if (!mostrar.has(`${m.rua}:${m.modulo}`)) continue;
      const primeiro = locais.find(l => l.rua === m.rua && l.modulo === m.modulo);
      if (!primeiro || posicaoNoChao(config, primeiro)) continue;
      // A beam added to an existing rack has no stored level: its number comes from the bottom-to-top count of the rack.
      const adicionadas = numerosNiveisDoModulo(config, primeiro, longarinas);
      for (const ajuste of longarinasDoModulo(config, primeiro, longarinas)) {
        if (ajuste.removida) continue;
        const noPiso = !temLongarina(ajuste);
        // Full address on each position: street and line first, like the code shown everywhere else.
        const e = enderecoExibido(config, m.rua, m.modulo);
        const base = `R${doisDigitos(numeroRua(config, e.linha))}-L${doisDigitos(e.linha)}-M${doisDigitos(e.modulo)}-N${doisDigitos(ajuste.nivel > config.niveis ? adicionadas.get(ajuste.nivel) ?? ajuste.nivel : nivelExibido(config, m.rua, m.modulo, ajuste.nivel))}`;
        for (let posicao = 1; posicao <= config.posicoes; posicao++) {
          // The label sits on the physical place of the address and shows the number people read for it.
          const texto = `${base}-P${doisDigitos(posicaoExibida(config, m.rua, m.modulo, posicao))}`;
          const ao_longo = ((posicao - 0.5) / config.posicoes - 0.5) * (medidas.largura - 0.1);
          for (const lado of [-1, 1]) {
            // The floor level has no beam: its label lies on the ground just outside the rack, read from the aisle.
            const fora = noPiso ? medidas.profundidade / 2 + 0.03 + ALTURA_ETIQUETA / 2 : face;
            objeto.position.set(m.x + Math.sin(m.angulo) * ao_longo + Math.cos(m.angulo) * fora * lado, noPiso ? 0.014 : ajuste.altura_cm / 100 + 0.05, m.z + Math.cos(m.angulo) * ao_longo - Math.sin(m.angulo) * fora * lado);
            objeto.rotation.set(noPiso ? -Math.PI / 2 : 0, m.angulo + lado * Math.PI / 2, 0); objeto.updateMatrix();
            mapa.set(texto, [...(mapa.get(texto) ?? []), objeto.matrix.clone()]);
          }
        }
      }
    }
    return mapa;
  }, [config, modulos, locais, longarinas, perto, escolhido, chao]);
  const textos = useMemo(() => [...grupos.keys()], [grupos]);
  const texturas = useTexturasTexto(textos, corTexto, corPlaca);
  const larguraMaxima = medidasModulo(config).largura / config.posicoes - 0.1;
  return <>{textos.map(texto => { const t = texturas.get(texto), matrizes = grupos.get(texto); if (!t || !matrizes) return null;
    // Narrow positions shrink the whole label instead of squeezing its text.
    const largura = Math.min(ALTURA_ETIQUETA * t.proporcao, larguraMaxima);
    return <EtiquetasIguais key={`${texto}:${largura}`} textura={t.textura} largura={largura} altura={largura / t.proporcao} matrizes={matrizes}/>; })}</>;
}

/** Floor paint the user wrote or drew in the editor: texts and lines lying on the floor, part of the scene like the slot markings. */
export function MarcacoesChao3D({ config, corAmarela, corBranca }: { config: ConfigSetor; corAmarela: Color; corBranca: Color }) {
  const textos = useMemo(() => textosChao(config).filter(t => t.texto.trim()), [config]);
  const linhas = useMemo(() => linhasChao(config), [config]);
  const amarelos = useTexturasTexto(textos.filter(t => t.cor !== "branca").map(t => t.texto), corAmarela);
  const brancos = useTexturasTexto(textos.filter(t => t.cor === "branca").map(t => t.texto), corBranca);
  const invalidate = useThree(s => s.invalidate);
  useEffect(() => { invalidate(); }, [textos, linhas, invalidate]);
  if (!textos.length && !linhas.length) return null;
  return <>
    {linhas.map(l => <group key={`linha-${l.id}`} position={[l.x, 0.014, l.z]} rotation={[0, l.angulo, 0]}>
      {trechosLinha(l).map((t, i) => <mesh key={i} position={[t.inicio + t.tamanho / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[t.tamanho, l.espessura_cm / 100]}/><meshBasicMaterial color={l.cor === "branca" ? corBranca : corAmarela} toneMapped={false}/>
      </mesh>)}
    </group>)}
    {textos.map(t => { const tx = (t.cor === "branca" ? brancos : amarelos).get(t.texto); if (!tx) return null; const h = t.altura_cm / 100 * 1.25;
      return <group key={`texto-${t.id}`} position={[t.x, 0.016, t.z]} rotation={[0, t.angulo, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}><planeGeometry args={[h * tx.proporcao, h]}/><meshBasicMaterial map={tx.textura} transparent depthWrite={false} toneMapped={false}/></mesh>
      </group>; })}
  </>;
}
