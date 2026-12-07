import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { alturaMaximaLongarinaCm, alturaPadraoLongarinaCm, normalizarAlturaLongarinaCm, obterAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";
import type { ConfigSetor, LocalizacaoEstoque } from "@/lib/estoque/localizacoes";

interface Props { config: ConfigSetor; locais: LocalizacaoEstoque[]; longarinas: AjusteLongarina[]; salvando: boolean; onPrevia: (a: AjusteLongarina) => void; onSalvar: (a: AjusteLongarina) => Promise<void> | void }

/** Side drawing of one rack module: drag beams vertically, remove or add them back, then save. */
export function ElevacaoPortaPaletes({ config, locais, longarinas, salvando, onPrevia, onSalvar }: Props) {
  const niveis = useMemo(() => [...locais].sort((a, b) => a.nivel - b.nivel).filter((l, i, arr) => arr.findIndex(x => x.nivel === l.nivel) === i), [locais]);
  const chave = niveis.map(l => l.id).join();
  const [rascunho, setRascunho] = useState<AjusteLongarina[]>([]);
  const [ativo, setAtivo] = useState(1);
  useEffect(() => { setRascunho(niveis.map(l => obterAjusteLongarina(longarinas, l))); setAtivo(niveis[1]?.nivel ?? 1); }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const svg = useRef<SVGSVGElement>(null);
  const arrastando = useRef<number | null>(null);
  const maximo = alturaMaximaLongarinaCm(config);
  const largura = Number(config.largura_modulo_cm ?? 250);
  const W = largura + 60, H = maximo + 50, base = H - 20;
  const atual = rascunho.find(a => a.nivel === ativo);
  const salvo = (n: number) => obterAjusteLongarina(longarinas, niveis.find(l => l.nivel === n)!);
  const alterados = rascunho.filter(a => { const s = salvo(a.nivel); return s.altura_cm !== a.altura_cm || s.removida !== a.removida; });
  const mudar = (nivel: number, patch: Partial<AjusteLongarina>) => setRascunho(r => r.map(a => { if (a.nivel !== nivel) return a; const novo = { ...a, ...patch, altura_cm: normalizarAlturaLongarinaCm(patch.altura_cm ?? a.altura_cm, maximo) }; onPrevia(novo); return novo; }));
  const alturaDoPonteiro = (y: number) => { const m = svg.current?.getScreenCTM(); if (!m || !svg.current) return null; const p = svg.current.createSVGPoint(); p.y = y; p.x = 0; return Math.round((base - p.matrixTransform(m.inverse()).y) / 5) * 5; };
  const salvarTudo = async () => { for (const a of alterados) await onSalvar(a); };
  if (!niveis.length) return <p className="text-xs text-muted-foreground">Salve o setor para desenhar as travessas deste módulo.</p>;

  return <div className="space-y-3">
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Desenho lateral do porta-paletes" className="max-h-[340px] w-full touch-none select-none rounded-md border bg-background"
      onPointerMove={e => { const n = arrastando.current, h = alturaDoPonteiro(e.clientY); if (n !== null && h !== null) mudar(n, { altura_cm: h }); }}
      onPointerUp={() => { arrastando.current = null; }} onPointerCancel={() => { arrastando.current = null; }}>
      <line x1="0" x2={W} y1={base} y2={base} className="stroke-muted-foreground" strokeWidth="3"/>
      {[30, 30 + largura].map(x => <rect key={x} x={x - 5} y={base - maximo} width="10" height={maximo} className="fill-primary"/>)}
      {Array.from({ length: Math.floor(maximo / 50) + 1 }, (_, i) => i * 50).map(h => <text key={h} x="2" y={base - h + 4} fontSize="11" className="fill-muted-foreground">{h}</text>)}
      {rascunho.map(a => { const y = base - a.altura_cm, sel = a.nivel === ativo;
        return <g key={a.nivel} role="button" tabIndex={0} aria-label={`Travessa do nível ${a.nivel}${a.removida ? " (removida)" : ""}`} className="cursor-ns-resize outline-none"
          onPointerDown={e => { e.preventDefault(); setAtivo(a.nivel); if (!a.removida && a.nivel > 1) { arrastando.current = a.nivel; (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId); } }}
          onKeyDown={e => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); setAtivo(a.nivel); mudar(a.nivel, { altura_cm: a.altura_cm + (e.key === "ArrowUp" ? 5 : -5) }); } }}>
          <rect x="20" y={y - 12} width={largura + 20} height="24" fill="transparent"/>
          <rect x="30" y={y - 5} width={largura} height="10" rx="2" className={a.removida ? "fill-none stroke-muted-foreground" : sel ? "fill-primary" : "fill-warning"} strokeDasharray={a.removida ? "6 4" : undefined}/>
          <text x={30 + largura / 2} y={y - 9} textAnchor="middle" fontSize="12" className={sel ? "fill-primary font-semibold" : "fill-muted-foreground"}>N{a.nivel} · {a.removida ? "removida" : `${a.altura_cm} cm`}</text>
        </g>; })}
    </svg>
    <p className="text-[11px] text-muted-foreground">Clique numa travessa para selecionar e arraste para cima ou para baixo (passo de 5 cm).</p>
    {atual && <div className="space-y-2 rounded-md border p-2">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 space-y-1"><Label htmlFor="altura-travessa" className="text-xs text-muted-foreground">Altura da travessa N{atual.nivel}</Label><Input id="altura-travessa" type="number" className="h-9" min={0} max={maximo} step={5} disabled={atual.removida || atual.nivel === 1} value={atual.altura_cm} onChange={e => mudar(atual.nivel, { altura_cm: Number(e.target.value) })}/></div>
        {atual.removida ? <Button size="sm" variant="outline" onClick={() => mudar(atual.nivel, { removida: false })}><Plus className="mr-1 h-4 w-4"/>Adicionar</Button>
          : <Button size="sm" variant="outline" className="text-destructive" onClick={() => mudar(atual.nivel, { removida: true })}><Trash2 className="mr-1 h-4 w-4"/>Excluir</Button>}
      </div>
      <Button size="sm" variant="ghost" className="w-full" onClick={() => mudar(atual.nivel, { altura_cm: alturaPadraoLongarinaCm(atual.nivel), removida: false })}><RotateCcw className="mr-1 h-4 w-4"/>Restaurar padrão</Button>
    </div>}
    <Button className="w-full" size="sm" disabled={salvando || !alterados.length} onClick={() => void salvarTudo()}><Save className="mr-1.5 h-4 w-4"/>Salvar travessas{alterados.length ? ` (${alterados.length})` : ""}</Button>
  </div>;
}
