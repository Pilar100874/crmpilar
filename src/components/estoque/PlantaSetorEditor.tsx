import { useMemo, useRef, type MutableRefObject } from "react";
import { codigoLocalizacao, geometriaChaoTemporario, geometriaModulo, medidasGalpao, medidasModulo, medidasVagaChao, moverModuloPlanta, moverVagaPlanta, POSICAO_CHAO_FIXA_INICIAL, setorNoChao, type ConfigSetor } from "@/lib/estoque/localizacoes";

export type SelecaoPlanta = { tipo: "modulo"; rua: number; modulo: number } | { tipo: "vaga"; posicao: number } | null;
export type ConversorPlanta = { converter: (x: number, y: number) => { x: number; z: number } | null; centro: { x: number; z: number } };
export const nomeVaga = (posicao: number) => codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao, temporaria: posicao < POSICAO_CHAO_FIXA_INICIAL });
export const geometriaSelecao = (c: ConfigSetor, s: Exclude<SelecaoPlanta, null>) => s.tipo === "vaga" ? geometriaChaoTemporario(c, { posicao: s.posicao }) : geometriaModulo(c, s.rua, s.modulo);
export function moverSelecao(c: ConfigSetor, s: Exclude<SelecaoPlanta, null>, x: number, z: number, angulo?: number) {
  return s.tipo === "vaga" ? moverVagaPlanta(c, s.posicao, x, z, angulo ?? geometriaSelecao(c, s).angulo) : moverModuloPlanta(c, s.rua, s.modulo, x, z, angulo);
}

interface Props { ocupados?: ReadonlySet<string>; config: ConfigSetor; vagas: number[]; selecao: SelecaoPlanta; zoom: number; destacarSoltura?: boolean; onChange: (c: ConfigSetor) => void; onSelecionar: (s: SelecaoPlanta) => void; conversor: MutableRefObject<ConversorPlanta | null> }

/** Top-view plan: click selects an object, dragging moves it on a 25 cm grid. */
export function PlantaSetorEditor({ config, vagas, selecao, zoom, destacarSoltura, onChange, onSelecionar, conversor, ocupados = new Set<string>() }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const arraste = useRef<{ s: Exclude<SelecaoPlanta, null>; dx: number; dz: number } | null>(null);
  const bloqueada = (s: Exclude<SelecaoPlanta, null>) => ocupados.has(s.tipo === "vaga" ? `chao:${s.posicao}` : `${s.rua}:${s.modulo}`);
  const medidas = medidasModulo(config);
  const chao = setorNoChao(config);
  const galpao = medidasGalpao(config);
  const modulos = useMemo(() => Array.from({ length: Math.max(1, Math.min(600, config.ruas * config.modulos)) }, (_, i) => ({ rua: Math.floor(i / config.modulos) + 1, modulo: i % config.modulos + 1 })), [config.ruas, config.modulos]);
  // Fixed bounds during a gesture prevent the drawing from moving under the pointer.
  const bounds = useMemo(() => {
    const pontos = modulos.map(m => geometriaModulo({ ...config, planta_modulos: {} }, m.rua, m.modulo));
    const xs = pontos.map(p => p.x), zs = pontos.map(p => p.z);
    const tamanho = Math.max(12, Math.max(...xs) - Math.min(...xs) + medidas.largura * 4, Math.max(...zs) - Math.min(...zs) + medidas.largura * 4);
    // An informed warehouse frames the drawing, so its whole outline stays visible.
    if (galpao) return { x: galpao.x, z: galpao.z, tamanho: Math.max(tamanho, Math.max(galpao.largura, galpao.comprimento) * 1.15 + 2) };
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, tamanho };
  }, [modulos, config.layout, config.largura_modulo_cm, config.profundidade_modulo_cm, galpao?.x, galpao?.z, galpao?.largura, galpao?.comprimento]);
  const tamanho = bounds.tamanho / zoom;
  const ponto = (x: number, y: number) => {
    const elemento = svg.current, matriz = elemento?.getScreenCTM();
    if (!elemento || !matriz) return null;
    const r = elemento.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    const p = elemento.createSVGPoint(); p.x = x; p.y = y;
    const q = p.matrixTransform(matriz.inverse()); return { x: q.x, z: q.y };
  };
  conversor.current = { converter: ponto, centro: { x: bounds.x, z: bounds.z } };
  const iniciar = (s: Exclude<SelecaoPlanta, null>, px: number, pz: number) => (e: React.PointerEvent<SVGGElement>) => {
    e.preventDefault(); e.stopPropagation(); const a = ponto(e.clientX, e.clientY); onSelecionar(s); if (!a || bloqueada(s)) return;
    arraste.current = { s, dx: a.x - px, dz: a.z - pz }; e.currentTarget.setPointerCapture(e.pointerId);
  };
  const teclas = (s: Exclude<SelecaoPlanta, null>, px: number, pz: number) => (e: React.KeyboardEvent) => {
    const d = ({ ArrowLeft: [-.25, 0], ArrowRight: [.25, 0], ArrowUp: [0, -.25], ArrowDown: [0, .25] } as Record<string, number[]>)[e.key];
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelecionar(s); }
    if (d) { e.preventDefault(); onSelecionar(s); if (bloqueada(s)) return; onChange(moverSelecao(config, s, px + d[0], pz + d[1])); }
  };
  return <svg ref={svg} role="img" aria-label="Planta do armazenamento" viewBox={`${bounds.x-tamanho/2} ${bounds.z-tamanho/2} ${tamanho} ${tamanho}`}
    className={`h-full min-h-[320px] w-full touch-none select-none bg-background ${destacarSoltura ? "outline outline-2 -outline-offset-2 outline-primary" : ""}`}
    onPointerDown={() => onSelecionar(null)}
    onPointerMove={e => { const a = arraste.current, p = ponto(e.clientX, e.clientY); if (a && p && !bloqueada(a.s)) onChange(moverSelecao(config, a.s, p.x - a.dx, p.z - a.dz)); }}
    onPointerUp={() => { arraste.current = null; }} onPointerCancel={() => { arraste.current = null; }}>
    <defs>
      <pattern id="grade-planta-fina" width=".25" height=".25" patternUnits="userSpaceOnUse"><path d="M.25 0H0V.25" className="stroke-border" fill="none" strokeWidth=".008"/></pattern>
      <pattern id="grade-planta" width="1" height="1" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="url(#grade-planta-fina)"/><path d="M1 0H0V1" className="stroke-border" fill="none" strokeWidth=".025"/></pattern>
    </defs>
    <rect x={bounds.x-tamanho} y={bounds.z-tamanho} width={tamanho*2} height={tamanho*2} fill="url(#grade-planta)"/>
    {galpao && <g className="pointer-events-none" aria-label="Limite do galpão">
      <rect x={galpao.x-galpao.largura/2} y={galpao.z-galpao.comprimento/2} width={galpao.largura} height={galpao.comprimento} className="fill-muted/40 stroke-foreground" strokeWidth={tamanho*.006}/>
      <text x={galpao.x} y={galpao.z-galpao.comprimento/2-tamanho*.015} textAnchor="middle" className="fill-foreground font-semibold" fontSize={tamanho*.028}>{galpao.largura.toLocaleString("pt-BR")} m</text>
      <text x={galpao.x-galpao.largura/2-tamanho*.015} y={galpao.z} textAnchor="middle" className="fill-foreground font-semibold" fontSize={tamanho*.028} transform={`rotate(-90 ${galpao.x-galpao.largura/2-tamanho*.015} ${galpao.z})`}>{galpao.comprimento.toLocaleString("pt-BR")} m</text>
    </g>}
    {modulos.map(m => { const p = geometriaModulo(config, m.rua, m.modulo); const ativo = selecao?.tipo === "modulo" && selecao.rua === m.rua && selecao.modulo === m.modulo; const s = { tipo: "modulo" as const, ...m };
      return <g key={`${m.rua}:${m.modulo}`} role="button" tabIndex={0} aria-pressed={ativo} aria-label={`${chao ? "Área" : "Porta-paletes"} R${m.rua} M${m.modulo}`} transform={`translate(${p.x} ${p.z}) rotate(${-p.angulo*180/Math.PI})`} className="cursor-grab outline-none active:cursor-grabbing" onPointerDown={iniciar(s, p.x, p.z)} onKeyDown={teclas(s, p.x, p.z)}>
        <rect x={-medidas.profundidade/2} y={-medidas.largura/2} width={medidas.profundidade} height={medidas.largura} rx=".06" className={ativo ? "fill-primary/25 stroke-primary" : chao ? "fill-muted stroke-muted-foreground/60" : "fill-primary/10 stroke-primary/50 hover:fill-primary/20"} strokeWidth={ativo ? .1 : .04}/>
        {!chao && [-1, 1].map(lado => <path key={lado} d={`M${lado*medidas.profundidade*.42} ${-medidas.largura*.47}V${medidas.largura*.47}`} className="stroke-warning" strokeWidth=".07"/>)}
        <text textAnchor="middle" dominantBaseline="central" className="pointer-events-none fill-foreground font-semibold" fontSize={Math.min(.3, medidas.profundidade*.28)} transform={`rotate(${p.angulo*180/Math.PI})`}>R{m.rua}·M{m.modulo}</text>
      </g>; })}
    {vagas.map(posicao => { const p = geometriaChaoTemporario(config, { posicao }); const mv = medidasVagaChao(config, posicao); const temp = posicao < POSICAO_CHAO_FIXA_INICIAL; const ativo = selecao?.tipo === "vaga" && selecao.posicao === posicao; const s = { tipo: "vaga" as const, posicao };
      return <g key={`vaga-${posicao}`} role="button" tabIndex={0} aria-pressed={ativo} aria-label={`Vaga ${temp ? "temporária" : "fixa"} ${nomeVaga(posicao)}`} transform={`translate(${p.x} ${p.z}) rotate(${-p.angulo*180/Math.PI})`} className="cursor-grab outline-none active:cursor-grabbing" onPointerDown={iniciar(s, p.x, p.z)} onKeyDown={teclas(s, p.x, p.z)}>
        <rect x={-mv.largura/2} y={-mv.profundidade/2} width={mv.largura} height={mv.profundidade} rx=".06" className={ativo ? "fill-primary/25 stroke-primary" : temp ? "fill-warning/15 stroke-warning" : "fill-accent stroke-foreground/60"} strokeWidth={ativo ? .1 : .04} strokeDasharray={temp ? ".18 .1" : undefined}/>
        <text textAnchor="middle" dominantBaseline="central" className="pointer-events-none fill-foreground font-semibold" fontSize=".24" transform={`rotate(${p.angulo*180/Math.PI})`}>{nomeVaga(posicao).replace("CHÃO · ", "")}</text>
      </g>; })}
  </svg>;
}
