import { useMemo, useRef, useState } from "react";
import { RotateCcw, RotateCw, Minus, Plus, Move, Square, SquareDashed, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { chaveVagaChao, codigoLocalizacao, ehVagaChao, geometriaChaoTemporario, geometriaModulo, medidasModulo, moverModuloPlanta, moverVagaPlanta, POSICAO_CHAO_FIXA_INICIAL, proximaVagaChao, setorNoChao, vagasChaoPlanta, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { toast } from "sonner";

type Selecao = { rua: number; modulo: number; vaga?: number };

export function PlantaSetorEditor({ config, onChange, locaisSalvos = [] }: { config: ConfigSetor; onChange: (c: ConfigSetor) => void; locaisSalvos?: LocalizacaoEstoque[] }) {
  const svg = useRef<SVGSVGElement>(null);
  const arraste = useRef<Selecao & { dx: number; dz: number } | null>(null);
  const [selecao, setSelecao] = useState<Selecao>({ rua: 1, modulo: 1 });
  const salvas = useMemo(() => locaisSalvos.filter(ehVagaChao).map(l => l.posicao), [locaisSalvos]);
  const vagas = useMemo(() => [...new Set([...salvas, ...vagasChaoPlanta(config)])].sort((a, b) => a - b), [salvas, config.planta_modulos]);
  const mover = (s: Selecao, x: number, z: number, angulo?: number) => onChange(s.vaga ? moverVagaPlanta(config, s.vaga, x, z, angulo ?? geometriaChaoTemporario(config, { posicao: s.vaga }).angulo) : moverModuloPlanta(config, s.rua, s.modulo, x, z, angulo));
  const geo = (s: Selecao) => s.vaga ? geometriaChaoTemporario(config, { posicao: s.vaga }) : geometriaModulo(config, s.rua, s.modulo);
  const novaVaga = (temporaria: boolean) => {
    const posicao = proximaVagaChao(config, salvas, temporaria);
    if (!posicao) { toast.error(temporaria ? "Limite de 50 vagas temporárias atingido." : "Limite de 200 vagas fixas atingido."); return; }
    onChange(moverVagaPlanta(config, posicao, bounds.x, bounds.z));
    setSelecao({ rua: 1, modulo: 1, vaga: posicao });
  };
  const removerVaga = (posicao: number) => { const planta = { ...config.planta_modulos }; delete planta[chaveVagaChao(posicao)]; onChange({ ...config, planta_modulos: planta }); setSelecao({ rua: 1, modulo: 1 }); };
  const [zoom, setZoom] = useState(1);
  const medidas = medidasModulo(config);
  const modulos = useMemo(() => Array.from({ length: Math.max(1, Math.min(600, config.ruas * config.modulos)) }, (_, i) => ({ rua: Math.floor(i / config.modulos) + 1, modulo: i % config.modulos + 1 })), [config.ruas, config.modulos]);
  // Fixed bounds during a gesture prevent the drawing from moving under the pointer.
  const bounds = useMemo(() => {
    const pontos = modulos.map(m => geometriaModulo({ ...config, planta_modulos: {} }, m.rua, m.modulo));
    const xs = pontos.map(p => p.x), zs = pontos.map(p => p.z);
    const tamanho = Math.max(12, Math.max(...xs) - Math.min(...xs) + medidas.largura * 4, Math.max(...zs) - Math.min(...zs) + medidas.largura * 4);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, tamanho };
  }, [modulos, config.layout, config.largura_modulo_cm, config.profundidade_modulo_cm]);
  const tamanho = bounds.tamanho / zoom;
  const ponto = (x: number, y: number) => {
    const elemento = svg.current, matriz = elemento?.getScreenCTM();
    if (!elemento || !matriz) return null;
    const p = elemento.createSVGPoint(); p.x = x; p.y = y;
    return p.matrixTransform(matriz.inverse());
  };
  const atual = geo(selecao);
  const nomeSelecao = selecao.vaga ? codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao: selecao.vaga, temporaria: selecao.vaga < POSICAO_CHAO_FIXA_INICIAL }) : `R${selecao.rua} · M${selecao.modulo}`;
  const vagaSalva = selecao.vaga ? salvas.includes(selecao.vaga) : false;
  return <section className="min-w-0 space-y-3" aria-label="Desenhar planta do estoque">
    <div className="flex flex-wrap items-center justify-between gap-2"><span className="flex items-center gap-2 text-sm font-semibold"><Move className="h-4 w-4 text-primary"/>Planta do setor</span><div className="flex gap-1">
      <Button size="icon" variant="outline" title="Diminuir zoom" aria-label="Diminuir zoom da planta" disabled={zoom <= .5} onClick={() => setZoom(v => Math.max(.5, v / 1.25))}><Minus className="h-4 w-4"/></Button>
      <Button size="icon" variant="outline" title="Aumentar zoom" aria-label="Aumentar zoom da planta" disabled={zoom >= 4} onClick={() => setZoom(v => Math.min(4, v * 1.25))}><Plus className="h-4 w-4"/></Button>
      <Button size="icon" variant="outline" title="Girar selecionado 45 graus" aria-label="Girar módulo selecionado" onClick={() => mover(selecao, atual.x, atual.z, atual.angulo + Math.PI / 4)}><RotateCw className="h-4 w-4"/></Button>
      <Button size="icon" variant="outline" title="Restaurar posição selecionada" aria-label="Restaurar posição selecionada" disabled={!!selecao.vaga} onClick={() => { const planta = { ...config.planta_modulos }; delete planta[`${selecao.rua}:${selecao.modulo}`]; onChange({ ...config, planta_modulos: planta }); }}><RotateCcw className="h-4 w-4"/></Button>
      {selecao.vaga && !vagaSalva && <Button size="icon" variant="outline" title="Remover vaga desenhada" aria-label="Remover vaga desenhada" onClick={() => removerVaga(selecao.vaga!)}><Trash2 className="h-4 w-4"/></Button>}
    </div></div>
    <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">Desenhar vaga no chão:</span>
      <Button size="sm" variant="outline" onClick={() => novaVaga(false)}><Square className="mr-1.5 h-4 w-4 text-primary"/>Posição fixa</Button>
      <Button size="sm" variant="outline" onClick={() => novaVaga(true)}><SquareDashed className="mr-1.5 h-4 w-4 text-warning"/>Posição temporária</Button>
    </div>
    <svg ref={svg} role="img" aria-label="Planta arrastável do estoque" viewBox={`${bounds.x-tamanho/2} ${bounds.z-tamanho/2} ${tamanho} ${tamanho}`} className="h-80 w-full touch-none select-none rounded-md border bg-background sm:h-[420px]"
      onPointerMove={e => { const a = arraste.current, p = ponto(e.clientX, e.clientY); if (a && p) mover(a, p.x-a.dx, p.y-a.dz); }}
      onPointerUp={() => { arraste.current = null; }} onPointerCancel={() => { arraste.current = null; }}>
      <defs><pattern id="grade-planta" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" className="stroke-border" fill="none" strokeWidth=".025"/></pattern></defs>
      <rect x={bounds.x-tamanho/2} y={bounds.z-tamanho/2} width={tamanho} height={tamanho} fill="url(#grade-planta)"/>
      {modulos.map(m => { const p = geometriaModulo(config,m.rua,m.modulo); const ativo = m.rua===selecao.rua && m.modulo===selecao.modulo; return <g key={`${m.rua}:${m.modulo}`} role="button" tabIndex={0} aria-label={`${setorNoChao(config)?'Área':'Porta-paletes'} R${m.rua} M${m.modulo}`} transform={`translate(${p.x} ${p.z}) rotate(${-p.angulo*180/Math.PI})`} className="cursor-grab active:cursor-grabbing" onPointerDown={e => { e.preventDefault(); const a = ponto(e.clientX,e.clientY); if(!a)return; setSelecao(m); arraste.current={...m,dx:a.x-p.x,dz:a.y-p.z}; e.currentTarget.setPointerCapture(e.pointerId); }} onKeyDown={e => { const d = { ArrowLeft:[-.25,0], ArrowRight:[.25,0], ArrowUp:[0,-.25], ArrowDown:[0,.25] }[e.key]; if(d){e.preventDefault();setSelecao(m);onChange(moverModuloPlanta(config,m.rua,m.modulo,p.x+d[0],p.z+d[1]));} }}>
        <rect x={-medidas.profundidade/2} y={-medidas.largura/2} width={medidas.profundidade} height={medidas.largura} rx=".05" className={ativo?"fill-primary/30 stroke-primary":"fill-muted stroke-muted-foreground"} strokeWidth={ativo?.12:.06}/>
        {!setorNoChao(config)&&[-1,1].map(lado=><path key={lado} d={`M${lado*medidas.profundidade*.45} ${-medidas.largura*.48}V${medidas.largura*.48}`} className="stroke-primary" strokeWidth=".08"/>)}
        <text textAnchor="middle" dominantBaseline="central" className="fill-foreground" fontSize={Math.min(.35,medidas.profundidade*.32)} transform={`rotate(${p.angulo*180/Math.PI})`}>R{m.rua}·M{m.modulo}</text>
      </g>; })}
      {vagas.map(posicao => { const p = geometriaChaoTemporario(config,{posicao}); const s: Selecao = { rua: 1, modulo: 1, vaga: posicao }; const temp = posicao < POSICAO_CHAO_FIXA_INICIAL; const ativo = selecao.vaga===posicao; const nome = codigoLocalizacao({rua:1,modulo:1,nivel:1,posicao,temporaria:temp}); return <g key={`vaga-${posicao}`} role="button" tabIndex={0} aria-label={`Vaga ${temp?'temporária':'fixa'} ${nome}`} transform={`translate(${p.x} ${p.z}) rotate(${-p.angulo*180/Math.PI})`} className="cursor-grab active:cursor-grabbing" onPointerDown={e => { e.preventDefault(); const a = ponto(e.clientX,e.clientY); if(!a)return; setSelecao(s); arraste.current={...s,dx:a.x-p.x,dz:a.y-p.z}; e.currentTarget.setPointerCapture(e.pointerId); }} onKeyDown={e => { const d = { ArrowLeft:[-.25,0], ArrowRight:[.25,0], ArrowUp:[0,-.25], ArrowDown:[0,.25] }[e.key]; if(d){e.preventDefault();setSelecao(s);mover(s,p.x+d[0],p.z+d[1]);} }}>
        <rect x={-.6} y={-1.2} width={1.2} height={2.4} rx=".05" className={ativo?"fill-primary/30 stroke-primary":temp?"fill-warning/15 stroke-warning":"fill-accent stroke-foreground"} strokeWidth={ativo?.12:.06} strokeDasharray={temp?".2 .12":undefined}/>
        <text textAnchor="middle" dominantBaseline="central" className="fill-foreground" fontSize=".26" transform={`rotate(${p.angulo*180/Math.PI})`}>{nome.replace("CHÃO · ","")}</text>
      </g>; })}
    </svg>
    <div className="grid grid-cols-3 gap-2"><div className="text-xs"><span className="block text-muted-foreground">Selecionado</span><strong>{nomeSelecao}</strong><span className="block text-muted-foreground">Grade: 25 cm</span></div>{([['x','Horizontal'],['z','Vertical']] as const).map(([campo,nome])=><div key={campo} className="space-y-1"><Label htmlFor={`planta-${campo}`} className="text-xs">{nome} (m)</Label><Input id={`planta-${campo}`} type="number" step=".25" value={atual[campo]} onChange={e=>mover(selecao,campo==='x'?Number(e.target.value):atual.x,campo==='z'?Number(e.target.value):atual.z)}/></div>)}</div>
    {vagas.length > 0 && <p className="text-xs text-muted-foreground">Vagas fixas ficam permanentes no setor; temporárias servem para realocar materiais. As vagas são criadas ao salvar.</p>}
  </section>;
}