import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Box, Boxes, Grid2X2, GripVertical, Map as MapIcon, Minus, MousePointerClick, Plus, RotateCcw, RotateCw, Square, SquareDashed, Trash2, Warehouse } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { chaveVagaChao, congelarPlanta, crescerDimensao, ehVagaChao, gerarEnderecos, LAYOUTS_ESTOQUE, medidasVagaChao, moverModuloPlanta, moverVagaPlanta, POSICAO_CHAO_FIXA_INICIAL, proximaVagaChao, setorNoChao, vagasChaoPlanta, validarSetor, type ConfigSetor, type DimensaoSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { elementosOcupados, AVISO_ELEMENTO_OCUPADO, alteracaoAtingeOcupados } from "@/lib/estoque/protecaoArmazenamento";
import { type AjusteLongarina } from "@/lib/estoque/longarinas";
import { ElevacaoPortaPaletes } from "./ElevacaoPortaPaletes";
import LocalizacoesCanvas3D from "./LocalizacoesCanvas3D";
import { geometriaSelecao, moverSelecao, nomeVaga, PlantaSetorEditor, type ConversorPlanta, type SelecaoPlanta } from "./PlantaSetorEditor";

interface Props { vinculados?: ReadonlySet<string>; form: ConfigSetor; editando: boolean; onChange: (form: ConfigSetor) => void; locaisSalvos?: LocalizacaoEstoque[]; longarinas?: AjusteLongarina[]; longarinasCena?: AjusteLongarina[]; salvando?: boolean; onPreviaLongarina?: (ajuste: AjusteLongarina) => void; onSalvarLongarina?: (ajuste: AjusteLongarina) => Promise<boolean | void> | void }
type ItemBiblioteca = "modulo" | "fixa" | "temporaria";
const vazio = new Set<string>();
const graus = (r: number) => Math.round(((r * 180 / Math.PI) % 360 + 360) % 360);

function Campo({ id, nome, valor, unidade, min = 1, max = 2000, step = 1, disabled, onChange }: { id: string; nome: string; valor: number; unidade: string; min?: number; max?: number; step?: number; disabled?: boolean; onChange: (v: number) => void }) {
  return <div className="space-y-1"><Label htmlFor={id} className="text-xs text-muted-foreground">{nome}</Label><div className="relative"><Input id={id} type="number" className="h-9 pr-9" min={min} max={max} step={step} disabled={disabled} value={Number.isFinite(valor) ? valor : ""} onChange={e => onChange(Number(e.target.value))}/><span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unidade}</span></div></div>;
}
function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <section className="space-y-3 rounded-lg border bg-card p-3"><h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h4>{children}</section>;
}

export function EditorVisualSetor({ form, editando, onChange, locaisSalvos = [], longarinas = [], longarinasCena, salvando = false, onPreviaLongarina, onSalvarLongarina, vinculados = vazio }: Props) {
  const [vista, setVista] = useState<"planta" | "3d">("planta");
  const [zoom, setZoom] = useState(1);
  const [selecao, setSelecao] = useState<SelecaoPlanta>(null);
  const [nivel, setNivel] = useState(1);
  const [arrastandoItem, setArrastandoItem] = useState<ItemBiblioteca | null>(null);
  const [medidasNovas, setMedidasNovas] = useState({ fixa: { largura_cm: 120, profundidade_cm: 240 }, temporaria: { largura_cm: 120, profundidade_cm: 240 } });
  const conversor = useRef<ConversorPlanta | null>(null);
  const chao = setorNoChao(form);
  const config = useMemo(() => ({ ...form, nome: form.nome.trim() || "Prévia" }), [form]);
  const erro = validarSetor(config);
  const locais = useMemo(() => editando ? locaisSalvos : erro ? [] : gerarEnderecos(config).map((l, i) => ({ ...l, id: `visual-${i}`, setor_id: "preview" })), [config, editando, locaisSalvos, erro]);
  const salvas = useMemo(() => locaisSalvos.filter(ehVagaChao).map(l => l.posicao), [locaisSalvos]);
  const vagas = useMemo(() => [...new Set([...(editando ? salvas : []), ...vagasChaoPlanta(form)])].sort((a, b) => a - b), [salvas, form.planta_modulos, editando]);
  const ocupados = useMemo(() => elementosOcupados(locaisSalvos, vinculados), [locaisSalvos, vinculados]);
  const medidasBloqueadas = [...ocupados].some(k => !k.startsWith("chao:"));
  const objetoBloqueado = !!selecao && ocupados.has(selecao.tipo === "vaga" ? `chao:${selecao.posicao}` : `${selecao.rua}:${selecao.modulo}`);
  const mudarForm = (novo: ConfigSetor) => { if (alteracaoAtingeOcupados(form, novo, ocupados)) { toast.error(AVISO_ELEMENTO_OCUPADO); return; } onChange(novo); };
  const total = form.ruas * form.modulos * form.niveis * form.posicoes;
  const atualizar = (patch: Partial<ConfigSetor>) => mudarForm({ ...form, ...patch });
  // Em setor salvo as quantidades só crescem, e os módulos existentes ficam exatamente onde estão.
  const mudarDimensao = (campo: DimensaoSetor, valor: number) => {
    if (!editando) { atualizar({ [campo]: valor } as Partial<ConfigSetor>); return; }
    const cresceu = crescerDimensao(form, campo, valor);
    if (cresceu === form) return;
    onChange((campo === "ruas" || campo === "modulos") ? { ...congelarPlanta(form), [campo]: cresceu[campo] } : cresceu);
  };
  const salvoTotais = useMemo(() => {
    const racks = locaisSalvos.filter(l => !ehVagaChao(l));
    if (!racks.length) return null;
    const maior = (pegar: (l: LocalizacaoEstoque) => number) => Math.max(...racks.map(pegar));
    return maior(l => l.rua) * maior(l => l.modulo) * maior(l => l.nivel) * maior(l => l.posicao);
  }, [locaisSalvos]);
  const novos = editando && salvoTotais !== null ? Math.max(0, total - salvoTotais) : 0;
  const atual = selecao ? geometriaSelecao(form, selecao) : null;
  const selecionado3d = selecao?.tipo === "modulo" ? locais.find(l => !ehVagaChao(l) && l.rua === selecao.rua && l.modulo === selecao.modulo && l.nivel === Math.min(nivel, form.niveis))?.id : selecao?.tipo === "vaga" ? locais.find(l => ehVagaChao(l) && l.posicao === selecao.posicao)?.id : undefined;

  const selecionar = (s: SelecaoPlanta) => { setSelecao(s); setNivel(1); };
  const centro = () => conversor.current?.centro ?? { x: 0, z: 0 };
  const novaVaga = (temporaria: boolean, x = centro().x, z = centro().z) => {
    const posicao = proximaVagaChao(form, salvas, temporaria);
    if (!posicao) { toast.error(temporaria ? "Limite de 50 vagas temporárias atingido." : "Limite de 200 vagas fixas atingido."); return; }
    onChange(moverVagaPlanta(form, posicao, x, z, 0, medidasNovas[temporaria ? "temporaria" : "fixa"])); selecionar({ tipo: "vaga", posicao });
  };
  const novoModulo = (x = centro().x, z = centro().z) => {
    if (form.modulos >= 30 || form.ruas * (form.modulos + 1) * form.niveis * form.posicoes > 2000) { toast.error("Limite de módulos do setor atingido."); return; }
    const modulo = form.modulos + 1;
    // Ao crescer um setor salvo, os módulos existentes ficam onde estão.
    const base = { ...(editando ? congelarPlanta(form) : form), modulos: modulo };
    onChange(moverModuloPlanta(base, form.ruas, modulo, x, z, 0)); selecionar({ tipo: "modulo", rua: form.ruas, modulo });
  };
  const soltar = (item: ItemBiblioteca, x?: number, z?: number) => item === "modulo" ? novoModulo(x, z) : novaVaga(item === "temporaria", x, z);
  // Pointer-based library drag works with mouse and touch; a tap adds the item at the centre.
  const iniciarItem = (item: ItemBiblioteca, e: ReactPointerEvent) => {
    e.preventDefault(); const inicio = { x: e.clientX, y: e.clientY }; setArrastandoItem(item); if (vista !== "planta") setVista("planta");
    const limpar = () => { window.removeEventListener("pointerup", fim); window.removeEventListener("pointercancel", limpar); setArrastandoItem(null); };
    const fim = (ev: PointerEvent) => { limpar(); if (Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) <= 6) { soltar(item); return; } const p = conversor.current?.converter(ev.clientX, ev.clientY); if (p) soltar(item, p.x, p.z); };
    window.addEventListener("pointerup", fim); window.addEventListener("pointercancel", limpar);
  };
  const selecionarPor3d = (id: string) => { const l = locais.find(x => x.id === id); if (!l) return; if (ehVagaChao(l)) setSelecao({ tipo: "vaga", posicao: l.posicao }); else { setSelecao({ tipo: "modulo", rua: l.rua, modulo: l.modulo }); setNivel(l.nivel); } };
  const removerVaga = (posicao: number) => { const planta = { ...form.planta_modulos }; delete planta[chaveVagaChao(posicao)]; onChange({ ...form, planta_modulos: planta }); setSelecao(null); };
  const restaurarModulo = (rua: number, modulo: number) => { const planta = { ...form.planta_modulos }; delete planta[`${rua}:${modulo}`]; onChange({ ...form, planta_modulos: planta }); };

  const biblioteca = ([["modulo", chao ? "Área no chão" : "Porta-paletes", chao ? Grid2X2 : Warehouse, "text-primary"], ["fixa", "Vaga fixa", Square, "text-foreground"], ["temporaria", "Vaga temporária", SquareDashed, "text-warning"]] as const);

  return <div className="min-w-0 space-y-3">
    <div className="grid min-w-0 gap-3 rounded-lg border bg-muted/30 p-3 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-end">
      <div className="min-w-0 space-y-1"><Label htmlFor="nome-setor" className="text-xs text-muted-foreground">Nome do setor</Label><Input id="nome-setor" value={form.nome} maxLength={80} onChange={e => atualizar({ nome: e.target.value })} placeholder="Ex.: Bobinas de papel"/></div>
      <div className="flex gap-1 rounded-md bg-background p-1" role="group" aria-label="Tipo de armazenamento">
        {([["porta_paletes", "Porta-paletes", Warehouse], ["chao", "Chão", Grid2X2]] as const).map(([tipo, nome, Icon]) => <Button key={tipo} size="sm" disabled={editando} variant={(form.tipo_armazenagem ?? "porta_paletes") === tipo ? "secondary" : "ghost"} aria-pressed={(form.tipo_armazenagem ?? "porta_paletes") === tipo} onClick={() => atualizar({ tipo_armazenagem: tipo, niveis: tipo === "chao" ? 1 : Math.max(form.niveis, 1) })}><Icon className="mr-1.5 h-4 w-4"/>{nome}</Button>)}
      </div>
      <div className="flex items-center gap-2 text-sm"><Boxes className="h-4 w-4 text-primary"/><strong>{Number.isFinite(total) ? total.toLocaleString("pt-BR") : "—"}</strong><span className="text-muted-foreground">endereços{vagas.length ? ` · ${vagas.length} vagas no chão` : ""}</span></div>
    </div>
    {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}

    <div className="grid min-w-0 gap-3 lg:grid-cols-[210px_minmax(0,1fr)_290px]">
      <aside className="order-2 min-w-0 space-y-3 lg:order-1">
        <Bloco titulo="Biblioteca">
          <p className="text-xs text-muted-foreground">Arraste para a planta ou toque para adicionar.</p>
          {biblioteca.map(([item, nome, Icon, cor]) => <div key={item} className={`space-y-2 rounded-md border bg-background p-2 transition ${arrastandoItem === item ? "ring-2 ring-primary" : "hover:border-primary/60"}`}>
            <button type="button" aria-label={`Adicionar ${nome}`} onPointerDown={e => iniciarItem(item, e)} className="flex w-full touch-none cursor-grab items-center gap-2 text-left text-sm font-medium active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50">
              <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground"/><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted"><Icon className={`h-4 w-4 ${cor}`}/></span><span className="min-w-0 truncate">{nome}</span>
            </button>
            {item === "modulo" ? <p className="text-[11px] text-muted-foreground">{form.largura_modulo_cm ?? 250} × {form.profundidade_modulo_cm ?? 120} cm</p>
              : <div className="grid grid-cols-2 gap-1">{(["largura_cm", "profundidade_cm"] as const).map(campo => <Input key={campo} aria-label={`${campo === "largura_cm" ? "Largura" : "Profundidade"} da ${nome.toLowerCase()} (cm)`} title={campo === "largura_cm" ? "Largura (cm)" : "Profundidade (cm)"} className="h-8 px-2 text-xs" type="number" min={1} max={2000} value={medidasNovas[item][campo]} onChange={e => setMedidasNovas(m => ({ ...m, [item]: { ...m[item], [campo]: Number(e.target.value) } }))}/>)}</div>}
          </div>)}
        </Bloco>
        <Bloco titulo="Distribuição">
          <div className="grid grid-cols-3 gap-1">{LAYOUTS_ESTOQUE.map(l => <Button key={l.id} size="sm" variant={form.layout === l.id ? "secondary" : "outline"} aria-pressed={form.layout === l.id} className="h-auto whitespace-normal px-1 py-1.5 text-[11px] leading-tight" disabled={medidasBloqueadas} onClick={() => atualizar({ layout: l.id })}>{l.nome}</Button>)}</div>
          {([["ruas", "Ruas", 20], ["modulos", chao ? "Áreas por rua" : "Módulos por rua", 30], ["niveis", "Níveis", 10], ["posicoes", "Posições", 10]] as const).filter(([c]) => !(chao && c === "niveis")).map(([campo, nome, max]) => <div key={campo} className="flex items-center justify-between gap-2">
            <Label htmlFor={`visual-${campo}`} className="text-xs">{nome}</Label>
            <div className="flex shrink-0 items-center gap-1"><Button size="icon" variant="outline" className="h-7 w-7" disabled={editando || form[campo] <= 1} aria-label={`Diminuir ${nome.toLowerCase()}`} onClick={() => mudarDimensao(campo, form[campo] - 1)}><Minus className="h-3 w-3"/></Button><Input id={`visual-${campo}`} type="number" className="h-7 w-11 px-1 text-center text-xs" min={1} max={max} value={form[campo]} onChange={e => mudarDimensao(campo, Number(e.target.value))}/><Button size="icon" variant="outline" className="h-7 w-7" disabled={form[campo] >= max} aria-label={`Aumentar ${nome.toLowerCase()}`} onClick={() => mudarDimensao(campo, form[campo] + 1)}><Plus className="h-3 w-3"/></Button></div>
          </div>)}
          {editando && <p className="text-[11px] text-muted-foreground">Em setor salvo as quantidades só aumentam; os novos endereços entram ao salvar.</p>}
          {novos > 0 && <p className="text-[11px] font-medium text-primary">+{novos} endereços ao salvar</p>}
        </Bloco>
      </aside>

      <section className="order-1 flex min-w-0 flex-col overflow-hidden rounded-lg border lg:order-2" aria-label="Área de desenho">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-2 py-1.5">
          <div className="flex gap-1 rounded-md bg-background p-0.5">
            <Button size="sm" variant={vista === "planta" ? "secondary" : "ghost"} aria-pressed={vista === "planta"} onClick={() => setVista("planta")}><MapIcon className="mr-1.5 h-4 w-4"/>Planta</Button>
            <Button size="sm" variant={vista === "3d" ? "secondary" : "ghost"} aria-pressed={vista === "3d"} onClick={() => setVista("3d")}><Box className="mr-1.5 h-4 w-4"/>3D</Button>
          </div>
          {vista === "planta" && <div className="flex items-center gap-1"><Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Diminuir zoom da planta" disabled={zoom <= .5} onClick={() => setZoom(v => Math.max(.5, v / 1.25))}><Minus className="h-4 w-4"/></Button><span className="w-10 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span><Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Aumentar zoom da planta" disabled={zoom >= 4} onClick={() => setZoom(v => Math.min(4, v * 1.25))}><Plus className="h-4 w-4"/></Button></div>}
        </div>
        <div className="relative h-[360px] min-w-0 sm:h-[480px]">
          {vista === "planta" ? <PlantaSetorEditor config={form} vagas={vagas} selecao={selecao} zoom={zoom} destacarSoltura={!!arrastandoItem} ocupados={ocupados} onChange={mudarForm} onSelecionar={selecionar} conversor={conversor}/>
            : locais.length ? <LocalizacoesCanvas3D config={config} locais={locais} vinculados={new Set(vinculados)} longarinas={editando ? longarinasCena ?? longarinas : []} selecionado={selecionado3d} onSelecionar={selecionarPor3d} compacto/>
            : <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">{erro}</div>}
          <p className="pointer-events-none absolute bottom-2 left-2 rounded bg-background/90 px-2 py-1 text-[11px] text-muted-foreground shadow-sm">Clique para selecionar · arraste para mover · grade de 25 cm</p>
        </div>
      </section>

      <aside className="order-3 min-w-0 space-y-3" aria-label="Propriedades do objeto">
        {!selecao || !atual ? <>
          <div className="flex items-start gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground"><MousePointerClick className="mt-0.5 h-4 w-4 shrink-0 text-primary"/>Clique em um porta-paletes, área ou vaga para modificar.</div>
          <fieldset disabled={medidasBloqueadas} className="min-w-0"><Bloco titulo={chao ? "Medidas das áreas" : "Medidas dos porta-paletes"}>
            {([["largura_modulo_cm", "Largura", 250], ["profundidade_modulo_cm", "Profundidade", 120], ...(chao ? [["altura_util_cm", "Altura máx. da pilha", 300] as const] : [])] as const).map(([campo, nome, padrao]) => <div key={campo} className="space-y-2">
              <Campo id={`visual-${campo}`} nome={nome} unidade="cm" valor={form[campo] ?? padrao} onChange={v => atualizar({ [campo]: v })}/>
              <Slider aria-label={`Ajustar ${nome.toLowerCase()}`} min={1} max={2000} step={1} value={[form[campo] ?? padrao]} onValueChange={([v]) => { if (v !== undefined) atualizar({ [campo]: v }); }}/>
            </div>)}
          </Bloco></fieldset>
          {medidasBloqueadas && <p className="text-xs text-warning">Medidas gerais bloqueadas enquanto houver produtos nos módulos.</p>}
        </> : <>
          <div className="flex items-center justify-between gap-2 rounded-lg border bg-primary/5 p-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/15">{selecao.tipo === "vaga" ? (selecao.posicao < POSICAO_CHAO_FIXA_INICIAL ? <SquareDashed className="h-4 w-4 text-warning"/> : <Square className="h-4 w-4"/>) : chao ? <Grid2X2 className="h-4 w-4 text-primary"/> : <Warehouse className="h-4 w-4 text-primary"/>}</span>
              <div className="min-w-0"><p className="truncate text-sm font-semibold">{selecao.tipo === "vaga" ? nomeVaga(selecao.posicao) : `Rua ${selecao.rua} · Módulo ${selecao.modulo}`}</p><p className="text-xs text-muted-foreground">{selecao.tipo === "vaga" ? (selecao.posicao < POSICAO_CHAO_FIXA_INICIAL ? "Vaga temporária no chão" : "Vaga fixa no chão") + (salvas.includes(selecao.posicao) ? "" : " · nova") : chao ? "Área no chão" : "Porta-paletes"}</p></div>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setSelecao(null)}>Fechar</Button>
          </div>
          {objetoBloqueado && <p role="status" className="text-xs text-warning">{AVISO_ELEMENTO_OCUPADO}</p>}
          <fieldset disabled={objetoBloqueado} className="min-w-0 space-y-3">
          <Bloco titulo="Posição">
            <div className="grid grid-cols-2 gap-2">
              <Campo id="planta-x" nome="Horizontal" unidade="m" step={.25} min={-999} max={999} valor={atual.x} onChange={v => onChange(moverSelecao(form, selecao, v, atual.z))}/>
              <Campo id="planta-z" nome="Vertical" unidade="m" step={.25} min={-999} max={999} valor={atual.z} onChange={v => onChange(moverSelecao(form, selecao, atual.x, v))}/>
            </div>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="outline" aria-label="Girar 45 graus à esquerda" onClick={() => onChange(moverSelecao(form, selecao, atual.x, atual.z, atual.angulo + Math.PI / 4))}><RotateCcw className="h-4 w-4"/></Button>
              <span className="flex-1 text-center text-sm tabular-nums">{graus(atual.angulo)}°</span>
              <Button size="sm" variant="outline" aria-label="Girar 45 graus à direita" onClick={() => onChange(moverSelecao(form, selecao, atual.x, atual.z, atual.angulo - Math.PI / 4))}><RotateCw className="h-4 w-4"/></Button>
            </div>
            {selecao.tipo === "modulo" && <Button size="sm" variant="ghost" className="w-full" onClick={() => restaurarModulo(selecao.rua, selecao.modulo)}>Voltar à posição do layout</Button>}
          </Bloco>
          {selecao.tipo === "vaga" ? (() => { const mv = medidasVagaChao(form, selecao.posicao); const salvar = (largura_cm: number, profundidade_cm: number) => onChange(moverVagaPlanta(form, selecao.posicao, atual.x, atual.z, atual.angulo, { largura_cm, profundidade_cm })); return <>
            <Bloco titulo="Medidas da vaga"><div className="grid grid-cols-2 gap-2">
              <Campo id="vaga-largura" nome="Largura" unidade="cm" valor={Math.round(mv.largura * 100)} onChange={v => salvar(v, mv.profundidade * 100)}/>
              <Campo id="vaga-profundidade" nome="Profundidade" unidade="cm" valor={Math.round(mv.profundidade * 100)} onChange={v => salvar(mv.largura * 100, v)}/>
            </div></Bloco>
            {salvas.includes(selecao.posicao) ? <p className="text-xs text-muted-foreground">Vaga salva: pode ser movida e redimensionada; alterações disponíveis somente quando estiver vazia.</p>
              : <Button variant="outline" className="w-full text-destructive" onClick={() => removerVaga(selecao.posicao)}><Trash2 className="mr-2 h-4 w-4"/>Remover vaga</Button>}
          </>; })() : <>
            <Bloco titulo={chao ? "Medidas (todas as áreas)" : "Medidas (todos os porta-paletes)"}><div className="grid grid-cols-2 gap-2">
              <Campo id="modulo-largura" disabled={medidasBloqueadas} nome="Largura" unidade="cm" valor={form.largura_modulo_cm ?? 250} onChange={v => atualizar({ largura_modulo_cm: v })}/>
              <Campo id="modulo-profundidade" disabled={medidasBloqueadas} nome="Profundidade" unidade="cm" valor={form.profundidade_modulo_cm ?? 120} onChange={v => atualizar({ profundidade_modulo_cm: v })}/>
              {chao && <Campo id="modulo-altura" disabled={medidasBloqueadas} nome="Altura pilha" unidade="cm" valor={form.altura_util_cm ?? 300} onChange={v => atualizar({ altura_util_cm: v })}/>}
            </div></Bloco>
            {!chao && <Bloco titulo="Desenho do porta-paletes">
              {!editando ? <p className="text-xs text-muted-foreground">Salve o setor para mover, excluir ou adicionar travessas deste módulo.</p>
                : onPreviaLongarina && onSalvarLongarina && <ElevacaoPortaPaletes ocupado={objetoBloqueado} config={form} locais={locaisSalvos.filter(l => !ehVagaChao(l) && l.rua === selecao.rua && l.modulo === selecao.modulo)} longarinas={longarinas} salvando={salvando} onPrevia={onPreviaLongarina} onSalvar={onSalvarLongarina}/>}
            </Bloco>}
          </>}
          </fieldset>
        </>}
      </aside>
    </div>
  </div>;
}
