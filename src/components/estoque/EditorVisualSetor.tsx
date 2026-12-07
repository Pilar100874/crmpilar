import { useMemo, useState } from "react";
import { Boxes, Grid2X2, Layers, Minus, Plus, Ruler, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { gerarEnderecos, LAYOUTS_ESTOQUE, setorNoChao, validarSetor, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { obterAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";
import { LongarinasModuloPanel } from "./LongarinasModuloPanel";
import LocalizacoesCanvas3D from "./LocalizacoesCanvas3D";
import { PlantaSetorEditor } from "./PlantaSetorEditor";

interface Props { form: ConfigSetor; editando: boolean; onChange: (form: ConfigSetor) => void; locaisSalvos?: LocalizacaoEstoque[]; longarinas?: AjusteLongarina[]; salvando?: boolean; onPreviaLongarina?: (ajuste: AjusteLongarina) => void; onSalvarLongarina?: (ajuste: AjusteLongarina) => void }
const vazio = new Set<string>();

export function EditorVisualSetor({ form, editando, onChange, locaisSalvos = [], longarinas = [], salvando = false, onPreviaLongarina, onSalvarLongarina }: Props) {
  const [vista, setVista] = useState<"modulo" | "setor" | "planta">("planta");
  const [aba, setAba] = useState<"medidas" | "distribuicao" | "longarinas">("medidas");
  const [selecionado, setSelecionado] = useState("");
  const chao = setorNoChao(form);
  const config = useMemo(() => ({ ...form, nome: form.nome.trim() || "Prévia", ...(vista === "modulo" ? { ruas: 1, modulos: 1, layout: "tradicional" as const, planta_modulos: {} } : {}) }), [form, vista]);
  const locais = useMemo(() => editando && vista === "setor" ? locaisSalvos : validarSetor(config) ? [] : gerarEnderecos(config).map((l, i) => ({ ...l, id: `visual-${i}`, setor_id: "preview" })), [config, editando, vista, locaisSalvos]);
  const local = locaisSalvos.find(l => l.id === selecionado && !l.temporaria) ?? locaisSalvos.find(l => !l.temporaria);
  const erro = validarSetor({ ...form, nome: form.nome.trim() || "Prévia" });
  const total = form.ruas * form.modulos * form.niveis * form.posicoes;
  const atualizar = (patch: Partial<ConfigSetor>) => onChange({ ...form, ...patch });

  return <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
    <section className="min-w-0 space-y-3 lg:sticky lg:top-0 lg:self-start" aria-label="Prévia visual do armazenamento">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold"><Warehouse className="h-4 w-4 text-primary"/>{chao ? "Área no chão" : "Porta-paletes"}</span>
        <div className="flex gap-1 rounded-md bg-muted p-1">
          <Button size="sm" variant={vista === "planta" ? "secondary" : "ghost"} aria-pressed={vista === "planta"} onClick={() => setVista("planta")}>Desenhar</Button>
          <Button size="sm" variant={vista === "modulo" ? "secondary" : "ghost"} aria-pressed={vista === "modulo"} onClick={() => setVista("modulo")}>{chao ? "Uma área" : "Um módulo"}</Button>
          <Button size="sm" variant={vista === "setor" ? "secondary" : "ghost"} aria-pressed={vista === "setor"} onClick={() => setVista("setor")}>Setor</Button>
        </div>
      </div>
      {vista === "planta" ? <PlantaSetorEditor config={form} onChange={onChange} locaisSalvos={editando ? locaisSalvos : []} editando={editando}/> : locais.length > 0 ? <LocalizacoesCanvas3D config={config} locais={locais} vinculados={vazio} longarinas={editando && vista === "setor" ? longarinas : []} selecionado={aba === "longarinas" ? local?.id : undefined} onSelecionar={setSelecionado} compacto/> : <div role="alert" className="flex h-64 items-center justify-center border bg-muted p-6 text-center text-sm text-destructive">{validarSetor(config)}</div>}
      <div className="grid grid-cols-2 gap-3 border-b pb-3 text-sm">
        <div><span className="block text-xs text-muted-foreground">{chao ? "Medida de cada área" : "Medida de cada módulo"}</span><strong>{form.largura_modulo_cm ?? 250} × {form.profundidade_modulo_cm ?? 120} cm</strong></div>
        <div><span className="block text-xs text-muted-foreground">Cada posição</span><strong>{Number(((form.largura_modulo_cm ?? 250) / form.posicoes).toFixed(1))} × {form.profundidade_modulo_cm ?? 120} cm</strong></div>
      </div>
      <p className="flex items-center gap-2 text-sm font-medium"><Boxes className="h-4 w-4 text-primary"/>{Number.isFinite(total) ? total.toLocaleString("pt-BR") : "—"} endereços no setor</p>
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
    </section>
    <section className="min-w-0 space-y-4" aria-label="Configuração visual do setor">
      <div className="space-y-1"><Label htmlFor="nome-setor">Setor</Label><Input id="nome-setor" value={form.nome} maxLength={80} onChange={e => atualizar({ nome: e.target.value })} placeholder="Ex.: Bobinas de papel"/></div>
      <div className="grid grid-cols-2 gap-2">
        {([['porta_paletes', 'Porta-paletes', Warehouse], ['chao', 'Chão', Grid2X2]] as const).map(([tipo, nome, Icon]) => <Button key={tipo} disabled={editando} variant={(form.tipo_armazenagem ?? "porta_paletes") === tipo ? "secondary" : "outline"} aria-pressed={(form.tipo_armazenagem ?? "porta_paletes") === tipo} className="h-auto flex-col gap-2 py-3" onClick={() => atualizar({ tipo_armazenagem: tipo, niveis: tipo === "chao" ? 1 : Math.max(form.niveis, 1) })}><Icon className="h-6 w-6"/>{nome}</Button>)}
      </div>
      <div className="flex border-b" role="tablist" aria-label="Ajustes do armazenamento">
        <Button role="tab" aria-selected={aba === "medidas"} variant={aba === "medidas" ? "secondary" : "ghost"} className="flex-1 rounded-b-none" onClick={() => setAba("medidas")}><Ruler className="mr-2 h-4 w-4"/>Medidas</Button>
        <Button role="tab" aria-selected={aba === "distribuicao"} variant={aba === "distribuicao" ? "secondary" : "ghost"} className="flex-1 rounded-b-none" onClick={() => setAba("distribuicao")}><Layers className="mr-2 h-4 w-4"/>Distribuição</Button>
        {editando && !chao && <Button role="tab" aria-selected={aba === "longarinas"} variant={aba === "longarinas" ? "secondary" : "ghost"} className="flex-1 rounded-b-none px-2 text-xs" onClick={() => { setAba("longarinas"); setVista("setor"); }}>Longarinas</Button>}
      </div>
      {aba === "medidas" ? <div role="tabpanel" className="space-y-5">
        {([['largura_modulo_cm', 'Largura', 250], ['profundidade_modulo_cm', 'Profundidade', 120], ...(chao ? [['altura_util_cm', 'Altura máxima da pilha', 300] as const] : [])] as const).map(([campo, nome, padrao]) => <div key={campo} className="space-y-3">
          <div className="flex items-center justify-between gap-3"><Label htmlFor={`visual-${campo}`} className="text-sm">{nome}</Label><div className="flex shrink-0 items-center gap-1.5"><Input id={`visual-${campo}`} aria-label={`${nome} (cm)`} className="h-9 w-24 text-right" type="number" min={1} max={2000} step="any" value={form[campo] ?? padrao} onChange={e => atualizar({ [campo]: Number(e.target.value) })}/><span className="text-xs text-muted-foreground">cm</span></div></div>
          <Slider aria-label={`Ajustar ${nome.toLowerCase()}`} min={1} max={2000} step={1} value={[form[campo] ?? padrao]} onValueChange={([valor]) => { if (valor !== undefined) atualizar({ [campo]: valor }); }}/>
        </div>)}
      </div> : aba === "longarinas" ? <div role="tabpanel" className="space-y-3">
        {local && <div className="grid grid-cols-3 gap-2">{([['rua', 'Rua', form.ruas], ['modulo', 'Módulo', form.modulos], ['nivel', 'Nível', form.niveis]] as const).map(([campo, nome, max]) => <div key={campo} className="space-y-1"><Label htmlFor={`longarina-${campo}`} className="text-xs">{nome}</Label><Input id={`longarina-${campo}`} type="number" min={1} max={max} value={local[campo]} onChange={e => { const alvo = locaisSalvos.find(l => !l.temporaria && l.rua === (campo === 'rua' ? Number(e.target.value) : local.rua) && l.modulo === (campo === 'modulo' ? Number(e.target.value) : local.modulo) && l.nivel === (campo === 'nivel' ? Number(e.target.value) : local.nivel)); if (alvo) setSelecionado(alvo.id); }}/></div>)}</div>}
        {local && onPreviaLongarina && onSalvarLongarina && <LongarinasModuloPanel local={local} config={form} ajuste={obterAjusteLongarina(longarinas, local)} salvando={salvando} onPrevia={onPreviaLongarina} onSalvar={onSalvarLongarina}/>}
      </div> : <div role="tabpanel" className="space-y-4">
        <div className="grid grid-cols-3 gap-1.5">{LAYOUTS_ESTOQUE.map(l => <Button key={l.id} variant={form.layout === l.id ? "secondary" : "outline"} aria-pressed={form.layout === l.id} className="h-auto min-w-0 flex-col gap-2 px-1 py-3 text-[11px]" onClick={() => { atualizar({ layout: l.id }); setVista("setor"); }}><svg viewBox="0 0 100 44" className="!h-8 !w-16" aria-hidden="true"><path d="M50 2V42" className="stroke-muted-foreground" strokeDasharray="2 3"/>{[0,1,2].flatMap(i => [-1,1].map(lado => <rect key={`${i}-${lado}`} x={lado === -1 ? 15 : 62} y={5+i*12} width="24" height="6" rx="1" className="fill-primary" transform={l.id === "escama" || l.id === "hibrido" && i > 0 ? `rotate(${lado*30} ${lado === -1 ? 27 : 74} ${8+i*12})` : undefined}/>))}</svg><span className="whitespace-normal text-center">{l.nome}</span></Button>)}</div>
        {([['ruas', 'Ruas', 20], ['modulos', chao ? 'Áreas por rua' : 'Módulos por rua', 30], ['niveis', 'Níveis por módulo', 10], ['posicoes', chao ? 'Posições por área' : 'Posições por nível', 10]] as const).filter(([campo]) => !(chao && campo === "niveis")).map(([campo, nome, max]) => <div key={campo} className="flex items-center justify-between gap-2"><Label htmlFor={`visual-${campo}`} className="text-xs">{nome}</Label><div className="flex shrink-0 items-center gap-1"><Button size="icon" variant="outline" className="h-9 w-9" disabled={editando || form[campo] <= 1} aria-label={`Diminuir ${nome.toLowerCase()}`} title={`Diminuir ${nome.toLowerCase()}`} onClick={() => atualizar({ [campo]: form[campo] - 1 })}><Minus className="h-3 w-3"/></Button><Input id={`visual-${campo}`} type="number" className="h-9 w-14 px-1 text-center" min={1} max={max} disabled={editando} value={form[campo]} onChange={e => atualizar({ [campo]: Number(e.target.value) })}/><Button size="icon" variant="outline" className="h-9 w-9" disabled={editando || form[campo] >= max} aria-label={`Aumentar ${nome.toLowerCase()}`} title={`Aumentar ${nome.toLowerCase()}`} onClick={() => atualizar({ [campo]: form[campo] + 1 })}><Plus className="h-3 w-3"/></Button></div></div>)}
        {editando && <p className="text-xs text-muted-foreground">Quantidade de endereços e tipo preservados neste setor.</p>}
      </div>}
    </section>
  </div>;
}