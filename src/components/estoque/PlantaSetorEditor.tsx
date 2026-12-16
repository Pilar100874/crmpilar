import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { MEDIDA_PLACA_RUA, alternarSelecao, chaveObjeto, deslocarGrupo, mesmoObjeto, objetosNoRetangulo, type ObjetoPlanta } from "@/lib/estoque/selecaoMultipla";
import { modulosAtivos, codigoLocalizacao, geometriaChaoTemporario, geometriaModulo, medidasGalpao, medidasModulo, medidasVagaChao, placasRua, enderecoExibido, type ComPlanta, moverModuloPlanta, moverVagaPlanta, POSICAO_CHAO_FIXA_INICIAL, setorNoChao, type ConfigSetor } from "@/lib/estoque/localizacoes";
import { larguraTextoChao, linhasChao, textosChao } from "@/lib/estoque/marcacoesChao";

export type SelecaoPlanta = { tipo: "modulo"; rua: number; modulo: number } | { tipo: "vaga"; posicao: number } | null;
export type ConversorPlanta = { converter: (x: number, y: number) => { x: number; z: number } | null; centro: { x: number; z: number } };
export const nomeVaga = (posicao: number, c?: ComPlanta) => codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao, temporaria: posicao < POSICAO_CHAO_FIXA_INICIAL }, c);
export const geometriaSelecao = (c: ConfigSetor, s: Exclude<SelecaoPlanta, null>) => s.tipo === "vaga" ? geometriaChaoTemporario(c, { posicao: s.posicao }) : geometriaModulo(c, s.rua, s.modulo);
export function moverSelecao(c: ConfigSetor, s: Exclude<SelecaoPlanta, null>, x: number, z: number, angulo?: number) {
  return s.tipo === "vaga" ? moverVagaPlanta(c, s.posicao, x, z, angulo ?? geometriaSelecao(c, s).angulo) : moverModuloPlanta(c, s.rua, s.modulo, x, z, angulo);
}

interface Props { ocupados?: ReadonlySet<string>; config: ConfigSetor; vagas: number[]; selecionados: ObjetoPlanta[]; /** Tap adds to the selection (touch devices have no Shift key). */ aditivo?: boolean; zoom: number; /** Wheel and pinch ask for a new zoom; the parent owns the value. */ onZoom?: (zoom: number) => void; /** Changing this number brings the drawing back to the centre. */ enquadrar?: number; /** Narrow screens frame the drawn racks and floor slots instead of the whole warehouse outline; zooming out still shows it. */ enquadrarObjetos?: boolean; destacarSoltura?: boolean; onChange: (c: ConfigSetor) => void; onSelecionar: (lista: ObjetoPlanta[]) => void; onExcluir?: () => void; onCopiar?: () => void; onColar?: () => void; /** Line drawing mode: pressing and dragging on the plan traces a floor line from the first point to the release point. */ desenhando?: boolean; onDesenhar?: (a: { x: number; z: number }, b: { x: number; z: number }) => void; onSairDesenho?: () => void; conversor: MutableRefObject<ConversorPlanta | null> }

export const ZOOM_PLANTA = { min: 0.1, max: 8 };
const limitarZoom = (z: number) => Math.min(ZOOM_PLANTA.max, Math.max(ZOOM_PLANTA.min, z));

/** Top-view plan: the wheel or a pinch zooms at the pointer, the middle/right button, one finger on empty space or two fingers pan, click selects, Shift+click or dragging over empty space selects several, dragging moves the selection on a 25 cm grid. */
export function PlantaSetorEditor({ config, vagas, selecionados, aditivo, zoom, onZoom, enquadrar, enquadrarObjetos, destacarSoltura, onChange, onSelecionar, onExcluir, onCopiar, onColar, desenhando, onDesenhar, onSairDesenho, conversor, ocupados = new Set<string>() }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  // The gesture keeps the layout it started from, so the offset never accumulates rounding.
  const arraste = useRef<{ grupo: ObjetoPlanta[]; base: ConfigSetor; x: number; z: number } | null>(null);
  const laco = useRef<{ x: number; z: number; somar: boolean } | null>(null);
  const tracado = useRef<{ x: number; z: number } | null>(null);
  const [previa, setPrevia] = useState<{ a: { x: number; z: number }; b: { x: number; z: number } } | null>(null);
  const [area, setArea] = useState<{ x: number; z: number; w: number; h: number } | null>(null);
  const bloqueada = (s: ObjetoPlanta) => ocupados.has(chaveObjeto(s));
  const marcado = (s: ObjetoPlanta) => selecionados.some(o => mesmoObjeto(o, s));
  const grade = (v: number) => Math.round(v * 4) / 4;
  const medidas = medidasModulo(config);
  const chao = setorNoChao(config);
  const galpao = medidasGalpao(config);
  const placas = placasRua(config);
  const textos = textosChao(config), linhas = linhasChao(config);
  const modulos = useMemo(() => modulosAtivos(config).slice(0, 600), [config.ruas, config.modulos, config.planta_modulos]); // eslint-disable-line react-hooks/exhaustive-deps
  // Fixed bounds during a gesture prevent the drawing from moving under the pointer.
  const bounds = useMemo(() => {
    const pontos = modulos.map(m => geometriaModulo({ ...config, planta_modulos: {} }, m.rua, m.modulo));
    const xs = pontos.map(p => p.x), zs = pontos.map(p => p.z);
    const tamanho = Math.max(12, Math.max(...xs) - Math.min(...xs) + medidas.largura * 4, Math.max(...zs) - Math.min(...zs) + medidas.largura * 4);
    // An informed warehouse frames the drawing, so its whole outline stays visible.
    if (enquadrarObjetos) {
      // Posições reais na abertura: módulos movidos e vagas no chão entram no enquadramento.
      const itens = [...modulos.map(m => geometriaModulo(config, m.rua, m.modulo)), ...vagas.map(posicao => geometriaChaoTemporario(config, { posicao }))];
      const ax = itens.map(p => p.x), az = itens.map(p => p.z), folga = medidas.largura * 2;
      return { x: (Math.min(...ax) + Math.max(...ax)) / 2, z: (Math.min(...az) + Math.max(...az)) / 2, tamanho: Math.max(8, Math.max(...ax) - Math.min(...ax) + folga, Math.max(...az) - Math.min(...az) + folga) };
    }
    if (galpao) return { x: galpao.x, z: galpao.z, tamanho: Math.max(tamanho, Math.max(galpao.largura, galpao.comprimento) * 1.15 + 2) };
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, tamanho };
  }, [modulos, config.layout, config.largura_modulo_cm, config.profundidade_modulo_cm, galpao?.x, galpao?.z, galpao?.largura, galpao?.comprimento, enquadrarObjetos, enquadrar]);
  const tamanho = bounds.tamanho / zoom;
  // Pan offset of the view, in metres from the drawing centre.
  const [desvio, setDesvio] = useState({ x: 0, z: 0 });
  useEffect(() => { setDesvio({ x: 0, z: 0 }); }, [enquadrar]);
  const cx = bounds.x + desvio.x, cz = bounds.z + desvio.z;
  const vistaAtual = useRef({ zoom, cx, cz, base: bounds.tamanho, bx: bounds.x, bz: bounds.z, onZoom });
  vistaAtual.current = { zoom, cx, cz, base: bounds.tamanho, bx: bounds.x, bz: bounds.z, onZoom };
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ tipo: "pinca"; distancia: number; zoom: number; x: number; z: number } | { tipo: "mover"; x: number; y: number; cx: number; cz: number; toque?: boolean; moveu?: boolean } | null>(null);
  /** Metres per screen pixel and the screen centre of the drawing, for a given zoom. */
  const escala = (z: number) => { const r = svg.current!.getBoundingClientRect(); return { m: vistaAtual.current.base / z / Math.max(1, Math.min(r.width, r.height)), mx: r.left + r.width / 2, my: r.top + r.height / 2 }; };
  /** Applies a zoom keeping the world point (x, z) under the screen point (sx, sy). */
  const ancorar = (novo: number, x: number, z: number, sx: number, sy: number) => {
    const v = vistaAtual.current, e = escala(novo);
    setDesvio({ x: x - (sx - e.mx) * e.m - v.bx, z: z - (sy - e.my) * e.m - v.bz });
    if (novo !== v.zoom) v.onZoom?.(novo);
  };
  const mundo = (sx: number, sy: number) => { const v = vistaAtual.current, e = escala(v.zoom); return { x: v.cx + (sx - e.mx) * e.m, z: v.cz + (sy - e.my) * e.m }; };
  // React registers wheel listeners as passive, so the page would scroll behind the plan.
  useEffect(() => {
    const el = svg.current; if (!el) return;
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const p = mundo(e.clientX, e.clientY);
      ancorar(limitarZoom(vistaAtual.current.zoom * Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015))), p.x, p.z, e.clientX, e.clientY);
    };
    el.addEventListener("wheel", roda, { passive: false });
    return () => el.removeEventListener("wheel", roda);
  }, []);
  const soltarGesto = () => { const a = arraste.current; if (a) onChange(a.base); arraste.current = null; laco.current = null; tracado.current = null; setPrevia(null); setArea(null); };
  const iniciarGesto = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) {
      // Middle or right button drags the view, like panning the 3D map.
      e.preventDefault(); e.stopPropagation(); soltarGesto();
      gesto.current = { tipo: "mover", x: e.clientX, y: e.clientY, cx: vistaAtual.current.cx, cz: vistaAtual.current.cz }; e.currentTarget.setPointerCapture(e.pointerId); return;
    }
    if (e.pointerType !== "touch") return;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.current.size !== 2) return;
    e.stopPropagation(); soltarGesto();
    const [a, b] = [...dedos.current.values()], p = mundo((a.x + b.x) / 2, (a.y + b.y) / 2);
    gesto.current = { tipo: "pinca", distancia: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), zoom: vistaAtual.current.zoom, x: p.x, z: p.z };
  };
  const moverGesto = (e: React.PointerEvent) => {
    const g = gesto.current; if (!g) return false;
    if (g.tipo === "mover" && g.toque && !g.moveu) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return true; g.moveu = true; }
    if (g.tipo === "mover") { const v = vistaAtual.current, m = escala(v.zoom).m; setDesvio({ x: g.cx - (e.clientX - g.x) * m - v.bx, z: g.cz - (e.clientY - g.y) * m - v.bz }); return true; }
    if (!dedos.current.has(e.pointerId)) return true;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a, b] = [...dedos.current.values()]; if (!b) return true;
    ancorar(limitarZoom(g.zoom * Math.hypot(a.x - b.x, a.y - b.y) / g.distancia), g.x, g.z, (a.x + b.x) / 2, (a.y + b.y) / 2);
    return true;
  };
  const fimGesto = (e: React.PointerEvent) => { dedos.current.delete(e.pointerId); const g = gesto.current; if (!g) return false; if (g.tipo === "mover" || dedos.current.size === 0) gesto.current = null; if (g.tipo === "mover" && g.toque && !g.moveu) onSelecionar([]); return true; };
  const ponto = (x: number, y: number) => {
    const elemento = svg.current, matriz = elemento?.getScreenCTM();
    if (!elemento || !matriz) return null;
    const r = elemento.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    const p = elemento.createSVGPoint(); p.x = x; p.y = y;
    const q = p.matrixTransform(matriz.inverse()); return { x: q.x, z: q.y };
  };
  conversor.current = { converter: ponto, centro: { x: Math.round(cx * 4) / 4, z: Math.round(cz * 4) / 4 } };
  const iniciar = (s: ObjetoPlanta) => (e: React.PointerEvent<SVGGElement>) => {
    // While drawing, a press over an object starts a line too: the plan handles it.
    if (desenhando) return;
    e.preventDefault(); e.stopPropagation(); e.currentTarget.focus({ preventScroll: true });
    if (aditivo || e.shiftKey || e.ctrlKey || e.metaKey) { onSelecionar(alternarSelecao(selecionados, s)); return; }
    const grupo = marcado(s) ? selecionados : [s];
    if (!marcado(s)) onSelecionar(grupo);
    const a = ponto(e.clientX, e.clientY); if (!a || grupo.every(bloqueada)) return;
    arraste.current = { grupo, base: config, x: a.x, z: a.z }; e.currentTarget.setPointerCapture(e.pointerId);
  };
  const teclas = (s: ObjetoPlanta) => (e: React.KeyboardEvent) => {
    const d = ({ ArrowLeft: [-.25, 0], ArrowRight: [.25, 0], ArrowUp: [0, -.25], ArrowDown: [0, .25] } as Record<string, number[]>)[e.key];
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelecionar(e.shiftKey || aditivo ? alternarSelecao(selecionados, s) : [s]); }
    if (d) { e.preventDefault(); const grupo = marcado(s) ? selecionados : [s]; if (!marcado(s)) onSelecionar(grupo); onChange(deslocarGrupo(config, grupo, d[0], d[1], ocupados)); }
  };
  const todos = (): ObjetoPlanta[] => [...modulos.map(m => ({ tipo: "modulo" as const, ...m })), ...vagas.map(posicao => ({ tipo: "vaga" as const, posicao })), ...placas.map(p => ({ tipo: "placa" as const, id: p.id })), ...linhas.map(l => ({ tipo: "linha" as const, id: l.id })), ...textos.map(t => ({ tipo: "texto" as const, id: t.id }))];
  const atalhos = (e: React.KeyboardEvent) => {
    const comando = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey ? e.key.toLowerCase() : "";
    if (comando === "a") { e.preventDefault(); onSelecionar(todos()); }
    else if (comando === "c" && selecionados.length) { e.preventDefault(); onCopiar?.(); }
    else if (comando === "v") { e.preventDefault(); onColar?.(); }
    else if (e.key === "Escape") { if (desenhando) { tracado.current = null; setPrevia(null); onSairDesenho?.(); } else onSelecionar([]); }
    else if ((e.key === "Delete" || e.key === "Backspace") && selecionados.length) { e.preventDefault(); onExcluir?.(); }
  };
  return <svg ref={svg} role="img" aria-label="Planta do armazenamento" viewBox={`${cx-tamanho/2} ${cz-tamanho/2} ${tamanho} ${tamanho}`}
    className={`h-full min-h-[320px] w-full touch-none select-none bg-background ${desenhando ? "cursor-crosshair [&_*]:cursor-crosshair" : ""} ${destacarSoltura ? "outline outline-2 -outline-offset-2 outline-primary" : "outline-none"}`}
    tabIndex={-1} onKeyDown={atalhos} onPointerDownCapture={iniciarGesto} onContextMenu={e => e.preventDefault()}
    onPointerDown={e => { if (gesto.current) return;
      if (desenhando) { const p = ponto(e.clientX, e.clientY); if (!p) return; e.preventDefault(); tracado.current = { x: grade(p.x), z: grade(p.z) }; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus({ preventScroll: true }); return; }
      // Com o dedo, arrastar o espaço vazio desloca a planta; a seleção por área fica no modo Selecionar vários.
      if (e.pointerType === "touch" && !aditivo) { gesto.current = { tipo: "mover", toque: true, x: e.clientX, y: e.clientY, cx: vistaAtual.current.cx, cz: vistaAtual.current.cz }; e.currentTarget.setPointerCapture(e.pointerId); return; }
      const p = ponto(e.clientX, e.clientY); if (!p) return; laco.current = { ...p, somar: !!aditivo || e.shiftKey || e.ctrlKey || e.metaKey }; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus({ preventScroll: true }); }}
    onPointerMove={e => {
      if (moverGesto(e)) return;
      const p = ponto(e.clientX, e.clientY); if (!p) return;
      const t = tracado.current;
      if (t) { setPrevia({ a: t, b: { x: grade(p.x), z: grade(p.z) } }); return; }
      const a = arraste.current, l = laco.current;
      if (a) onChange(deslocarGrupo(a.base, a.grupo, grade(p.x - a.x), grade(p.z - a.z), ocupados));
      else if (l) setArea({ x: Math.min(l.x, p.x), z: Math.min(l.z, p.z), w: Math.abs(p.x - l.x), h: Math.abs(p.z - l.z) });
    }}
    onPointerUp={e => {
      if (fimGesto(e)) return;
      if (tracado.current) { const a = tracado.current, p = ponto(e.clientX, e.clientY) ?? previa?.b; tracado.current = null; setPrevia(null); if (p) onDesenhar?.(a, { x: grade(p.x), z: grade(p.z) }); return; }
      const l = laco.current; arraste.current = null; laco.current = null;
      if (!l) return;
      // A plain click on empty space clears; a dragged area selects what is inside it.
      if (!area || (area.w < tamanho * .01 && area.h < tamanho * .01)) { if (!l.somar) onSelecionar([]); }
      else { const dentro = objetosNoRetangulo(config, todos(), { x: area.x, z: area.z }, { x: area.x + area.w, z: area.z + area.h }); onSelecionar(l.somar ? [...selecionados, ...dentro.filter(o => !marcado(o))] : dentro); }
      setArea(null);
    }}
    onPointerCancel={e => { fimGesto(e); arraste.current = null; laco.current = null; tracado.current = null; setPrevia(null); setArea(null); }}>
    <defs>
      <pattern id="grade-planta-fina" width=".25" height=".25" patternUnits="userSpaceOnUse"><path d="M.25 0H0V.25" className="stroke-border" fill="none" strokeWidth=".008"/></pattern>
      <pattern id="grade-planta" width="1" height="1" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="url(#grade-planta-fina)"/><path d="M1 0H0V1" className="stroke-border" fill="none" strokeWidth=".025"/></pattern>
    </defs>
    <rect x={cx-tamanho*4} y={cz-tamanho*4} width={tamanho*8} height={tamanho*8} fill="url(#grade-planta)"/>
    {galpao && <g className="pointer-events-none" aria-label="Limite do galpão">
      <rect x={galpao.x-galpao.largura/2} y={galpao.z-galpao.comprimento/2} width={galpao.largura} height={galpao.comprimento} className="fill-muted/40 stroke-foreground" strokeWidth={tamanho*.003}/>
      <text x={galpao.x} y={galpao.z-galpao.comprimento/2-tamanho*.015} textAnchor="middle" className="fill-foreground font-semibold" fontSize={tamanho*.028}>{galpao.largura.toLocaleString("pt-BR")} m</text>
      <text x={galpao.x-galpao.largura/2-tamanho*.015} y={galpao.z} textAnchor="middle" className="fill-foreground font-semibold" fontSize={tamanho*.028} transform={`rotate(-90 ${galpao.x-galpao.largura/2-tamanho*.015} ${galpao.z})`}>{galpao.comprimento.toLocaleString("pt-BR")} m</text>
    </g>}
    {modulos.map(m => { const p = geometriaModulo(config, m.rua, m.modulo), e = enderecoExibido(config, m.rua, m.modulo); const s = { tipo: "modulo" as const, ...m }; const ativo = marcado(s);
      return <g key={`${m.rua}:${m.modulo}`} role="button" tabIndex={0} aria-pressed={ativo} aria-label={`${chao ? "Área R" : "Porta-paletes L"}${e.linha} M${e.modulo}`} transform={`translate(${p.x} ${p.z}) rotate(${-p.angulo*180/Math.PI})`} className="cursor-grab outline-none active:cursor-grabbing" onPointerDown={iniciar(s)} onKeyDown={teclas(s)}>
        <rect x={-medidas.profundidade/2} y={-medidas.largura/2} width={medidas.profundidade} height={medidas.largura} rx=".06" className={ativo ? "fill-primary/25 stroke-primary" : chao ? "fill-muted stroke-muted-foreground/60" : "fill-primary/10 stroke-primary/50 hover:fill-primary/20"} strokeWidth={ativo ? .1 : .04}/>
        {!chao && [-1, 1].map(lado => <path key={lado} d={`M${lado*medidas.profundidade*.42} ${-medidas.largura*.47}V${medidas.largura*.47}`} className="stroke-warning" strokeWidth=".07"/>)}
        <text textAnchor="middle" dominantBaseline="central" className="pointer-events-none fill-foreground font-semibold" fontSize={Math.min(.3, medidas.profundidade*.28)} transform={`rotate(${p.angulo*180/Math.PI})`}>{chao ? "R" : "L"}{e.linha}·M{e.modulo}</text>
      </g>; })}
    {vagas.map(posicao => { const p = geometriaChaoTemporario(config, { posicao }); const mv = medidasVagaChao(config, posicao); const temp = posicao < POSICAO_CHAO_FIXA_INICIAL; const s = { tipo: "vaga" as const, posicao }; const ativo = marcado(s);
      return <g key={`vaga-${posicao}`} role="button" tabIndex={0} aria-pressed={ativo} aria-label={`Vaga ${temp ? "temporária" : "fixa"} ${nomeVaga(posicao, config)}`} transform={`translate(${p.x} ${p.z}) rotate(${-p.angulo*180/Math.PI})`} className="cursor-grab outline-none active:cursor-grabbing" onPointerDown={iniciar(s)} onKeyDown={teclas(s)}>
        <rect x={-mv.largura/2} y={-mv.profundidade/2} width={mv.largura} height={mv.profundidade} rx=".06" className={ativo ? "fill-primary/25 stroke-primary" : temp ? "fill-warning/15 stroke-warning" : "fill-accent stroke-foreground/60"} strokeWidth={ativo ? .1 : .04} strokeDasharray={temp ? ".18 .1" : undefined}/>
        <text textAnchor="middle" dominantBaseline="central" className="pointer-events-none fill-foreground font-semibold" fontSize=".24" transform={`rotate(${p.angulo*180/Math.PI})`}>{nomeVaga(posicao, config).replace("CHÃO · ", "")}</text>
      </g>; })}
    {placas.map(p => { const s = { tipo: "placa" as const, id: p.id }, ativo = marcado(s), nome = `RUA ${String(p.numero).padStart(2, "0")}`;
      return <g key={`placa-${p.id}`} role="button" tabIndex={0} aria-pressed={ativo} aria-label={`Placa ${nome}`} transform={`translate(${p.x} ${p.z}) rotate(${-p.angulo*180/Math.PI})`} className="cursor-grab outline-none active:cursor-grabbing" onPointerDown={iniciar(s)} onKeyDown={teclas(s)}>
        <rect x={-MEDIDA_PLACA_RUA.largura/2} y={-MEDIDA_PLACA_RUA.profundidade/2} width={MEDIDA_PLACA_RUA.largura} height={MEDIDA_PLACA_RUA.profundidade} rx=".1" className={ativo ? "fill-foreground stroke-primary" : "fill-foreground stroke-warning"} strokeWidth={ativo ? .1 : .05}/>
        <text textAnchor="middle" dominantBaseline="central" className="pointer-events-none fill-background font-bold" fontSize=".3">{nome}</text>
      </g>; })}
    {linhas.map(l => { const s = { tipo: "linha" as const, id: l.id }, ativo = marcado(s), c = l.comprimento_cm / 100, e = Math.max(l.espessura_cm / 100, .04);
      return <g key={`linha-${l.id}`} role="button" tabIndex={0} aria-pressed={ativo} aria-label={`Linha no chão ${l.id}`} transform={`translate(${l.x} ${l.z}) rotate(${-l.angulo*180/Math.PI})`} className="cursor-grab outline-none active:cursor-grabbing" onPointerDown={iniciar(s)} onKeyDown={teclas(s)}>
        {/* Wide transparent band: a thin line stays easy to grab. */}
        <rect x={-c/2} y={-Math.max(e, .3)/2} width={c} height={Math.max(e, .3)} fill="transparent" className={ativo ? "stroke-primary" : "stroke-transparent"} strokeWidth=".04" strokeDasharray=".12 .08"/>
        <path d={`M${-c/2} 0H${c/2}`} fill="none" className={l.cor === "branca" ? "stroke-foreground" : "stroke-warning"} strokeWidth={e} strokeDasharray={l.tracejada ? ".6 .4" : undefined}/>
      </g>; })}
    {textos.map(t => { const s = { tipo: "texto" as const, id: t.id }, ativo = marcado(s), h = t.altura_cm / 100, w = larguraTextoChao(t), vazio = !t.texto.trim();
      return <g key={`texto-${t.id}`} role="button" tabIndex={0} aria-pressed={ativo} aria-label={`Texto no chão ${vazio ? "sem texto" : t.texto}`} transform={`translate(${t.x} ${t.z}) rotate(${-t.angulo*180/Math.PI})`} className="cursor-grab outline-none active:cursor-grabbing" onPointerDown={iniciar(s)} onKeyDown={teclas(s)}>
        <rect x={-w/2 - .08} y={-h/2 - .08} width={w + .16} height={h + .16} rx=".05" fill="transparent" className={ativo ? "stroke-primary" : "stroke-transparent hover:stroke-border"} strokeWidth=".04" strokeDasharray=".12 .08"/>
        <text textAnchor="middle" dominantBaseline="central" textLength={w} lengthAdjust="spacingAndGlyphs" className={`pointer-events-none font-extrabold ${vazio ? "fill-muted-foreground" : t.cor === "branca" ? "fill-foreground" : "fill-warning"}`} fontSize={h}>{vazio ? "TEXTO" : t.texto}</text>
      </g>; })}
    {previa && <path d={`M${previa.a.x} ${previa.a.z}L${previa.b.x} ${previa.b.z}`} fill="none" className="pointer-events-none stroke-primary" strokeWidth={Math.max(.1, tamanho*.004)} strokeLinecap="round"/>}
    {area && <rect x={area.x} y={area.z} width={area.w} height={area.h} className="pointer-events-none fill-primary/10 stroke-primary" strokeWidth={tamanho*.003} strokeDasharray={`${tamanho*.01} ${tamanho*.006}`}/>}
  </svg>;
}
