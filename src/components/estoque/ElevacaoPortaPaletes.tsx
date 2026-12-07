import { useEffect, useRef, useState } from "react";
import { Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adicionarLongarina, alturaMaximaLongarinaCm, alturaPadraoLongarinaCm, longarinasDoModulo, normalizarAlturaLongarinaCm, numeroLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";
import type { ConfigSetor, LocalizacaoEstoque } from "@/lib/estoque/localizacoes";

interface Props { ocupado?: boolean; config: ConfigSetor; locais: LocalizacaoEstoque[]; longarinas: AjusteLongarina[]; salvando: boolean; onPrevia: (a: AjusteLongarina) => void; onSalvar: (a: AjusteLongarina) => Promise<boolean | void> | void }

export function ElevacaoPortaPaletes({ config, locais, longarinas, salvando, onPrevia, onSalvar, ocupado = false }: Props) {
  const local = locais[0];
  const chave = local ? `${local.setor_id}:${local.rua}:${local.modulo}` : "";
  const [rascunho, setRascunho] = useState<AjusteLongarina[]>([]);
  const [ativo, setAtivo] = useState<number | null>(null);
  const [excluir, setExcluir] = useState<number | null>(null);
  const [alturaNova, setAlturaNova] = useState(60);
  const [gravando, setGravando] = useState(false);
  useEffect(() => {
    setRascunho(local ? longarinasDoModulo(config, local, longarinas) : []);
    setAtivo(null); setExcluir(null);
  }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const svg = useRef<SVGSVGElement>(null);
  const arrastando = useRef<{ nivel: number; deslocamento: number } | null>(null);
  const maximo = alturaMaximaLongarinaCm(config);
  const largura = Number(config.largura_modulo_cm ?? 250);
  const W = largura + 80, H = maximo + 50, base = H - 20;
  const atual = rascunho.find(a => a.nivel === ativo);
  const bloqueado = salvando || gravando || ocupado;
  const salvas = local ? longarinasDoModulo(config, local, longarinas) : [];
  const alterados = rascunho.filter(a => {
    const s = salvas.find(b => b.nivel === a.nivel);
    return s ? s.altura_cm !== a.altura_cm || s.removida !== a.removida : !a.removida;
  });
  const mudar = (nivel: number, patch: Partial<AjusteLongarina>) => {
    const original = rascunho.find(a => a.nivel === nivel);
    if (!original || bloqueado) return;
    const novo = { ...original, ...patch, altura_cm: normalizarAlturaLongarinaCm(patch.altura_cm ?? original.altura_cm, maximo) };
    setRascunho(r => r.map(a => a.nivel === nivel ? novo : a));
    onPrevia(novo);
  };
  const adicionar = (altura = alturaNova) => {
    if (!local || bloqueado) return;
    const novo = adicionarLongarina(config, local, rascunho, altura);
    if (!novo) { toast.error("Já existe uma longarina nessa altura. Escolha outra medida."); return; }
    setRascunho(r => [...r.filter(a => a.nivel !== novo.nivel), novo]);
    setAtivo(novo.nivel); onPrevia(novo);
  };
  const alturaDoPonteiro = (x: number, y: number) => {
    const desenho = svg.current, m = desenho?.getScreenCTM();
    if (!m || !desenho) return null;
    const p = desenho.createSVGPoint(); p.x = x; p.y = y;
    return Math.round((base - p.matrixTransform(m.inverse()).y) / 5) * 5;
  };
  const salvarTudo = async () => {
    setGravando(true);
    try { for (const a of alterados) { if (await onSalvar(a) === false) return; } }
    catch { toast.error("Não foi possível salvar todas as longarinas. As alterações foram mantidas."); }
    finally { setGravando(false); }
  };
  if (!local) return <p className="text-xs text-muted-foreground">Salve o setor para editar as longarinas deste módulo.</p>;

  return <div className="space-y-3">
    {ocupado && <p role="status" className="text-xs text-warning">Porta-paletes ocupado: mova ou retire os produtos antes de alterar as longarinas.</p>}
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1 space-y-1"><Label htmlFor="altura-nova-longarina" className="text-xs">Nova longarina · altura (cm)</Label><Input id="altura-nova-longarina" type="number" min={0} max={maximo} step={5} className="h-9" value={alturaNova} disabled={bloqueado} onChange={e => setAlturaNova(Number(e.target.value))}/></div>
      <Button type="button" size="sm" className="h-9" disabled={bloqueado} onClick={() => adicionar()} aria-label="Adicionar longarina"><Plus className="mr-1 h-4 w-4"/>Adicionar</Button>
    </div>
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Desenho lateral do porta-paletes" className="max-h-[340px] w-full touch-none select-none rounded-md border bg-background"
      onDoubleClick={e => { if ((e.target as Element).closest('[data-longarina]')) return; const h = alturaDoPonteiro(e.clientX, e.clientY); if (h !== null && h >= 0 && h <= maximo) adicionar(h); }}
      onPointerMove={e => { const gesto = arrastando.current, h = alturaDoPonteiro(e.clientX, e.clientY); if (gesto && h !== null) mudar(gesto.nivel, { altura_cm: h + gesto.deslocamento }); }}
      onPointerUp={e => { arrastando.current = null; if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }} onPointerCancel={() => { arrastando.current = null; }}>
      <line x1="0" x2={W} y1={base} y2={base} className="stroke-muted-foreground" strokeWidth="3"/>
      {[40, 40 + largura].map(x => <rect key={x} x={x - 5} y={base - maximo} width="10" height={maximo} className="fill-primary"/>)}
      {Array.from({ length: Math.floor(maximo / 50) + 1 }, (_, i) => i * 50).map(h => <g key={h}><line x1={40} x2={40 + largura} y1={base - h} y2={base - h} className="stroke-border" strokeDasharray="2 6"/><text x="2" y={base - h + 4} fontSize="11" className="fill-muted-foreground">{h}</text></g>)}
      {rascunho.filter(a => !a.removida).map(a => { const y = base - a.altura_cm, sel = a.nivel === ativo;
        return <g key={a.nivel} data-longarina={a.nivel} role="button" tabIndex={bloqueado ? -1 : 0} aria-label={`Longarina ${numeroLongarina(rascunho, a.nivel)} · ${a.altura_cm} cm`} aria-pressed={sel} className="cursor-ns-resize outline-none"
          onPointerDown={e => { e.preventDefault(); if (bloqueado) return; setAtivo(a.nivel); const h = alturaDoPonteiro(e.clientX, e.clientY); if (h === null) return; arrastando.current = { nivel: a.nivel, deslocamento: a.altura_cm - h }; svg.current?.setPointerCapture(e.pointerId); }}
          onKeyDown={e => { if (bloqueado) return; if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAtivo(a.nivel); } if (e.key === "Delete") { e.preventDefault(); setExcluir(a.nivel); } if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); setAtivo(a.nivel); mudar(a.nivel, { altura_cm: a.altura_cm + (e.key === "ArrowUp" ? 5 : -5) }); } }}>
          <rect x="30" y={y - 14} width={largura + 20} height="28" className="fill-transparent"/>
          <rect x="40" y={y - 5} width={largura} height="10" rx="2" className={sel ? "fill-primary" : "fill-warning"}/>
          <text x={40 + largura / 2} y={y - 10} textAnchor="middle" fontSize="12" className={sel ? "fill-primary font-semibold" : "fill-muted-foreground"}>{`L${numeroLongarina(rascunho, a.nivel)}`} · {a.altura_cm} cm</text>
        </g>; })}
    </svg>
    {atual && !atual.removida && <div className="space-y-2 border-t pt-3">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 space-y-1"><Label htmlFor="altura-travessa" className="text-xs">Altura da longarina {numeroLongarina(rascunho, atual.nivel)} (cm)</Label><Input id="altura-travessa" type="number" className="h-9" min={0} max={maximo} step={5} disabled={bloqueado} value={atual.altura_cm} onChange={e => mudar(atual.nivel, { altura_cm: Number(e.target.value) })}/></div>
        <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0 text-destructive" title="Excluir longarina" aria-label="Excluir longarina" disabled={bloqueado} onClick={() => setExcluir(atual.nivel)}><Trash2 className="h-4 w-4"/></Button>
      </div>
      {atual.nivel <= config.niveis && <Button type="button" size="sm" variant="ghost" className="w-full" disabled={bloqueado} onClick={() => mudar(atual.nivel, { altura_cm: alturaPadraoLongarinaCm(atual.nivel) })}><RotateCcw className="mr-1 h-4 w-4"/>Restaurar altura padrão</Button>}
    </div>}
    <Button type="button" className="w-full" size="sm" disabled={bloqueado || !alterados.length} onClick={() => void salvarTudo()}><Save className="mr-1.5 h-4 w-4"/>Salvar longarinas{alterados.length ? ` (${alterados.length})` : ""}</Button>
    <DeleteConfirmDialog open={excluir !== null} onOpenChange={aberto => { if (!aberto) setExcluir(null); }} title="Excluir longarina?" description="A longarina e o piso deste nível serão removidos do desenho ao salvar. Os endereços, produtos e quantidades serão preservados." isLoading={bloqueado} onConfirm={() => { if (excluir !== null) mudar(excluir, { removida: true }); setExcluir(null); }}/>
  </div>;
}
