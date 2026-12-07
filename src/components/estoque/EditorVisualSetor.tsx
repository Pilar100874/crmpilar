import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Box, Boxes, Building2, Grid2X2, LayoutGrid, Library, Map as MapIcon, Minus, Plus, RotateCcw, RotateCw, Square, SquareDashed, Trash2, Warehouse, X, type LucideIcon } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { chaveVagaChao, congelarPlanta, crescerDimensao, definirGalpao, ehVagaChao, foraDoGalpao, geometriaChaoTemporario, geometriaModulo, medidasGalpao, removerGalpao, gerarEnderecos, LAYOUTS_ESTOQUE, medidasVagaChao, moverModuloPlanta, moverVagaPlanta, POSICAO_CHAO_FIXA_INICIAL, proximaVagaChao, setorNoChao, vagasChaoPlanta, validarSetor, type ConfigSetor, type DimensaoSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { elementosOcupados, AVISO_ELEMENTO_OCUPADO, alteracaoAtingeOcupados } from "@/lib/estoque/protecaoArmazenamento";
import { limitesGalpao } from "@/lib/estoque/digitalTwin";
import { type AjusteLongarina } from "@/lib/estoque/longarinas";
import { ElevacaoPortaPaletes } from "./ElevacaoPortaPaletes";
import LocalizacoesCanvas3D from "./LocalizacoesCanvas3D";
import { geometriaSelecao, moverSelecao, nomeVaga, PlantaSetorEditor, type ConversorPlanta, type SelecaoPlanta } from "./PlantaSetorEditor";

interface Props { vinculados?: ReadonlySet<string>; form: ConfigSetor; editando: boolean; onChange: (form: ConfigSetor) => void; locaisSalvos?: LocalizacaoEstoque[]; longarinas?: AjusteLongarina[]; longarinasCena?: AjusteLongarina[]; salvando?: boolean; onPreviaLongarina?: (ajuste: AjusteLongarina) => void; onSalvarLongarina?: (ajuste: AjusteLongarina) => Promise<boolean | void> | void }
type ItemBiblioteca = "modulo" | "fixa" | "temporaria";
const vazio = new Set<string>();
const graus = (r: number) => Math.round(((r * 180 / Math.PI) % 360 + 360) % 360);

function Campo({ id, nome, valor, unidade, min = 1, max = 2000, step = 1, disabled, onChange }: { id: string; nome: string; valor: number; unidade: string; min?: number; max?: number; step?: number; disabled?: boolean; onChange: (v: number) => void }) {
  return <div className="space-y-1"><Label htmlFor={id} className="text-xs text-muted-foreground">{nome}</Label><div className="relative"><Input id={id} type="number" className="h-9 px-2 pr-8" min={min} max={max} step={step} disabled={disabled} value={Number.isFinite(valor) ? valor : ""} onChange={e => onChange(Number(e.target.value))}/><span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unidade}</span></div></div>;
}
function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <section className="space-y-3 rounded-lg border border-border bg-muted/60 p-3"><h4 className="flex items-center gap-2 text-sm font-medium"><span className="h-4 w-1 rounded-full bg-primary"/>{titulo}</h4>{children}</section>;
}

const PAINEL = "flex min-w-0 flex-col overflow-hidden rounded-2xl border-2 border-border/60 bg-gradient-to-b from-background to-border shadow-lg xl:max-h-[640px]";
function Grupo({ nome, icone: Icone, total, aberto, onAlternar, children }: { nome: string; icone: LucideIcon; total?: number; aberto: boolean; onAlternar: () => void; children: React.ReactNode }) {
  return <Collapsible open={aberto} onOpenChange={onAlternar}>
    <CollapsibleTrigger className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors ${aberto ? "bg-foreground text-background" : "text-foreground hover:bg-muted/60"}`}>
      <span className="flex min-w-0 items-center gap-3"><Icone className={`h-4 w-4 shrink-0 ${aberto ? "" : "text-muted-foreground"}`}/><span className="truncate text-xs font-medium">{nome}</span></span>
      <span className="flex shrink-0 items-center gap-2">{total !== undefined && <span className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-semibold ${aberto ? "bg-background/20" : "bg-foreground text-background"}`}>{total}</span>}<span className={`text-xs ${aberto ? "opacity-70" : "text-muted-foreground"}`}>{aberto ? "−" : "+"}</span></span>
    </CollapsibleTrigger>
    <CollapsibleContent><div className="relative ml-4 space-y-0.5 py-1 pl-2"><span className="absolute bottom-0 left-0 top-0 w-px bg-foreground/40"/>{children}</div></CollapsibleContent>
  </Collapsible>;
}

export function EditorVisualSetor({ form, editando, onChange, locaisSalvos = [], longarinas = [], longarinasCena, salvando = false, onPreviaLongarina, onSalvarLongarina, vinculados = vazio }: Props) {
  const [vista, setVista] = useState<"planta" | "3d">("planta");
  const [zoom, setZoom] = useState(1);
  const [selecao, setSelecao] = useState<SelecaoPlanta>(null);
  const [nivel, setNivel] = useState(1);
  const [bibliotecaAberta, setBibliotecaAberta] = useState(true);
  const [busca, setBusca] = useState("");
  const [abertos, setAbertos] = useState<string[]>(["Estruturas", "Vagas no chão"]);
  const [arrastandoItem, setArrastandoItem] = useState<ItemBiblioteca | null>(null);
  const [medidasNovas, setMedidasNovas] = useState({ fixa: { largura_cm: 120, profundidade_cm: 240 }, temporaria: { largura_cm: 120, profundidade_cm: 240 } });
  const conversor = useRef<ConversorPlanta | null>(null);
  const chao = setorNoChao(form);
  const config = useMemo(() => ({ ...form, nome: form.nome.trim() || "Prévia" }), [form]);
  const erro = validarSetor(config);
  const locais = useMemo(() => {
    const base: LocalizacaoEstoque[] = editando ? locaisSalvos : erro ? [] : gerarEnderecos(config).map((l, i) => ({ ...l, id: `visual-${i}`, setor_id: "preview" }));
    // Vagas desenhadas e ainda não salvas também aparecem na prévia 3D.
    const existentes = new Set(base.filter(ehVagaChao).map(l => l.posicao));
    const desenhadas = vagasChaoPlanta(config).filter(p => !existentes.has(p)).map(p => ({ id: `vaga-${p}`, setor_id: "preview", rua: 1, modulo: 1, nivel: 1, posicao: p, temporaria: p < POSICAO_CHAO_FIXA_INICIAL }));
    return [...base, ...desenhadas];
  }, [config, editando, locaisSalvos, erro]);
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

  const biblioteca = [
    { item: "modulo" as const, nome: chao ? "Área no chão" : "Porta-paletes", descricao: chao ? "Área demarcada com posições" : "Estrutura com níveis e longarinas", quantidade: form.ruas * form.modulos },
    { item: "fixa" as const, nome: "Vaga fixa", descricao: "Endereço permanente no chão", quantidade: vagas.filter(p => p >= POSICAO_CHAO_FIXA_INICIAL).length },
    { item: "temporaria" as const, nome: "Vaga temporária", descricao: "Espera provisória para realocar", quantidade: vagas.filter(p => p < POSICAO_CHAO_FIXA_INICIAL).length },
  ];
  const termo = busca.trim().toLowerCase();
  const grupos = ([
    { nome: "Estruturas", icone: Warehouse, itens: biblioteca.slice(0, 1), palavras: "" },
    { nome: "Vagas no chão", icone: Square, itens: biblioteca.slice(1), palavras: "" },
    { nome: "Distribuição", icone: LayoutGrid, itens: [] as typeof biblioteca, palavras: "distribuição layout ruas módulos áreas níveis posições quantidade" },
    { nome: "Galpão", icone: Building2, itens: [] as typeof biblioteca, palavras: "galpão medida largura comprimento piso" },
  ]).map(g => ({ ...g, itens: termo && !g.nome.toLowerCase().includes(termo) ? g.itens.filter(i => `${i.nome} ${i.descricao}`.toLowerCase().includes(termo)) : g.itens }))
    .filter(g => !termo || g.itens.length || g.nome.toLowerCase().includes(termo) || g.palavras.includes(termo));
  const galpao = medidasGalpao(form);
  const criarGalpao = () => { const b = limitesGalpao(form, locais); onChange(definirGalpao(form, Math.ceil(b.largura), Math.ceil(b.comprimento), { x: b.centro[0], z: b.centro[2] })); };
  const foraGalpao = useMemo(() => foraDoGalpao(form, [
    ...Array.from({ length: form.ruas * form.modulos }, (_, i) => geometriaModulo(form, Math.floor(i / form.modulos) + 1, i % form.modulos + 1)),
    ...vagas.map(posicao => geometriaChaoTemporario(form, { posicao })),
  ]), [form, vagas]);

  return <div className="min-w-0 space-y-3">
    <div className="grid min-w-0 gap-3 rounded-lg border bg-muted/30 p-3 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-end">
      <div className="min-w-0 space-y-1"><Label htmlFor="nome-setor" className="text-xs text-muted-foreground">Nome do setor</Label><Input id="nome-setor" value={form.nome} maxLength={80} onChange={e => atualizar({ nome: e.target.value })} placeholder="Ex.: Bobinas de papel"/></div>
      <div className="flex gap-1 rounded-md bg-background p-1" role="group" aria-label="Tipo de armazenamento">
        {([["porta_paletes", "Porta-paletes", Warehouse], ["chao", "Chão", Grid2X2]] as const).map(([tipo, nome, Icon]) => <Button key={tipo} size="sm" disabled={editando} variant={(form.tipo_armazenagem ?? "porta_paletes") === tipo ? "secondary" : "ghost"} aria-pressed={(form.tipo_armazenagem ?? "porta_paletes") === tipo} onClick={() => atualizar({ tipo_armazenagem: tipo, niveis: tipo === "chao" ? 1 : Math.max(form.niveis, 1) })}><Icon className="mr-1.5 h-4 w-4"/>{nome}</Button>)}
      </div>
      <div className="flex items-center gap-2 text-sm"><Boxes className="h-4 w-4 text-primary"/><strong>{Number.isFinite(total) ? total.toLocaleString("pt-BR") : "—"}</strong><span className="text-muted-foreground">endereços{vagas.length ? ` · ${vagas.length} vagas no chão` : ""}</span></div>
    </div>
    {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
    {foraGalpao > 0 && <p role="status" className="text-xs text-warning">{foraGalpao} {foraGalpao === 1 ? "item está" : "itens estão"} fora do galpão. Aumente a medida ou mova para dentro do contorno.</p>}

    <div className={`grid min-w-0 gap-3 ${bibliotecaAberta ? (selecao && atual ? "xl:grid-cols-[250px_minmax(0,1fr)_300px]" : "xl:grid-cols-[250px_minmax(0,1fr)]") : selecao && atual ? "xl:grid-cols-[minmax(0,1fr)_300px]" : ""}`}>
      {bibliotecaAberta && <aside className={`${PAINEL} order-2 animate-slide-in xl:order-1`} aria-label="Biblioteca">
        <div className="p-3 pb-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-lg bg-foreground text-background"><Library className="h-3.5 w-3.5"/></span><h3 className="text-base font-bold tracking-tight">Biblioteca</h3></div>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Fechar biblioteca" onClick={() => setBibliotecaAberta(false)}><X className="h-4 w-4"/></Button>
          </div>
          <Input placeholder="Buscar..." aria-label="Buscar na biblioteca" value={busca} onChange={e => setBusca(e.target.value)} className="h-8 border-0 bg-muted/60 text-xs shadow-sm"/>
        </div>
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
          {grupos.map(g => <Grupo key={g.nome} nome={g.nome} icone={g.icone} total={g.itens.length || undefined} aberto={!!termo || abertos.includes(g.nome)} onAlternar={() => setAbertos(a => a.includes(g.nome) ? a.filter(n => n !== g.nome) : [...a, g.nome])}>
            {g.itens.map(({ item, nome, descricao, quantidade }) => <div key={item} className={`rounded-xl transition-colors ${arrastandoItem === item ? "bg-primary/10 ring-1 ring-primary" : "hover:bg-muted/60"}`}>
              <div className="flex items-center gap-1">
                <button type="button" title="Arraste até a planta ou toque para adicionar" aria-label={`Arrastar ${nome} para a planta`} onPointerDown={e => iniciarItem(item, e)} className="flex min-w-0 flex-1 touch-none cursor-grab select-none items-center gap-2 px-2 py-1.5 text-left active:cursor-grabbing">
              <svg viewBox="0 0 40 40" className="h-7 w-7 shrink-0" aria-hidden="true">
                {item === "modulo" ? <><rect x="11" y="3" width="18" height="34" rx="2" className={chao ? "fill-muted stroke-muted-foreground" : "fill-primary/15 stroke-primary"} strokeWidth="1.5"/>{!chao && [14.5, 25.5].map(x => <path key={x} d={`M${x} 6V34`} className="stroke-warning" strokeWidth="2"/>)}</>
                  : <><rect x="7" y="7" width="26" height="26" rx="2" className={item === "fixa" ? "fill-accent stroke-foreground" : "fill-warning/15 stroke-warning"} strokeWidth="2" strokeDasharray={item === "temporaria" ? "5 3" : undefined}/><text x="20" y="21" textAnchor="middle" dominantBaseline="central" className="fill-foreground font-bold" fontSize="13">{item === "fixa" ? "F" : "T"}</text></>}
              </svg>
                  <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{nome}</span><span className="block text-[10px] leading-tight text-muted-foreground">{descricao}</span></span>
                  <span className="shrink-0 rounded-full bg-muted px-1.5 text-[10px] font-semibold tabular-nums" title="Quantidade na planta">{quantidade}</span>
                </button>
                <Button type="button" size="icon" variant="ghost" className="mr-1 h-7 w-7 shrink-0" aria-label={`Adicionar ${nome}`} title={`Adicionar ${nome}`} onClick={() => { if (vista !== "planta") setVista("planta"); soltar(item); }}><Plus className="h-3.5 w-3.5"/></Button>
              </div>
              {item !== "modulo" && <div className="grid grid-cols-2 gap-2 px-2 pb-2">
                <Campo id={`nova-${item}-largura`} nome="Largura" unidade="cm" valor={medidasNovas[item].largura_cm} onChange={v => setMedidasNovas(m => ({ ...m, [item]: { ...m[item], largura_cm: v } }))}/>
                <Campo id={`nova-${item}-profundidade`} nome="Profundidade" unidade="cm" valor={medidasNovas[item].profundidade_cm} onChange={v => setMedidasNovas(m => ({ ...m, [item]: { ...m[item], profundidade_cm: v } }))}/>
              </div>}
            </div>)}
            {g.nome === "Distribuição" && <div className="space-y-2 py-1 pr-1">
          <div className="grid grid-cols-3 gap-1">{LAYOUTS_ESTOQUE.map(l => <Button key={l.id} size="sm" variant={form.layout === l.id ? "secondary" : "outline"} aria-pressed={form.layout === l.id} className="h-auto whitespace-normal px-1 py-1.5 text-[11px] leading-tight" disabled={medidasBloqueadas} onClick={() => atualizar({ layout: l.id })}>{l.nome}</Button>)}</div>
          {([["ruas", "Ruas", 20], ["modulos", chao ? "Áreas por rua" : "Módulos por rua", 30], ["niveis", "Níveis", 10], ["posicoes", "Posições", 10]] as const).filter(([c]) => !(chao && c === "niveis")).map(([campo, nome, max]) => <div key={campo} className="flex items-center justify-between gap-2">
            <Label htmlFor={`visual-${campo}`} className="text-xs">{nome}</Label>
            <div className="flex shrink-0 items-center gap-1"><Button size="icon" variant="outline" className="h-7 w-7" disabled={editando || form[campo] <= 1} aria-label={`Diminuir ${nome.toLowerCase()}`} onClick={() => mudarDimensao(campo, form[campo] - 1)}><Minus className="h-3 w-3"/></Button><Input id={`visual-${campo}`} type="number" className="h-7 w-11 px-1 text-center text-xs" min={1} max={max} value={form[campo]} onChange={e => mudarDimensao(campo, Number(e.target.value))}/><Button size="icon" variant="outline" className="h-7 w-7" disabled={form[campo] >= max} aria-label={`Aumentar ${nome.toLowerCase()}`} onClick={() => mudarDimensao(campo, form[campo] + 1)}><Plus className="h-3 w-3"/></Button></div>
          </div>)}
          {editando && <p className="text-[11px] text-muted-foreground">Em setor salvo as quantidades só aumentam; os novos endereços entram ao salvar.</p>}
          {novos > 0 && <p className="text-[11px] font-medium text-primary">+{novos} endereços ao salvar</p>}
            </div>}
            {g.nome === "Galpão" && <div className="space-y-2 py-1 pr-1">
            {galpao ? <>
              <div className="grid grid-cols-2 gap-2">
                <Campo id="galpao-largura" nome="Largura" unidade="m" min={1} max={500} step={.5} valor={galpao.largura} onChange={v => onChange(definirGalpao(form, v, galpao.comprimento))}/>
                <Campo id="galpao-comprimento" nome="Comprimento" unidade="m" min={1} max={500} step={.5} valor={galpao.comprimento} onChange={v => onChange(definirGalpao(form, galpao.largura, v))}/>
              </div>
              <p className="text-[11px] text-muted-foreground">O contorno aparece na planta e define o piso no 3D.</p>
              <Button size="sm" variant="ghost" className="w-full" onClick={() => onChange(removerGalpao(form))}>Remover medida do galpão</Button>
            </> : <>
              <p className="text-xs text-muted-foreground">Informe o tamanho do galpão para ver o contorno na planta e o piso real no 3D.</p>
              <Button size="sm" variant="outline" className="w-full" onClick={criarGalpao}><Building2 className="mr-2 h-4 w-4"/>Definir medida do galpão</Button>
            </>}
            </div>}
          </Grupo>)}
          {!grupos.length && <p className="py-8 text-center text-xs text-muted-foreground">Nada encontrado na biblioteca.</p>}
        </div>
      </aside>}

      <section className="order-1 flex min-w-0 flex-col overflow-hidden rounded-2xl border xl:order-2" aria-label="Área de desenho">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-2 py-1.5">
          <div className="flex items-center gap-2">{!bibliotecaAberta && <Button type="button" size="icon" className="h-8 w-8 rounded-full shadow-md" aria-label="Abrir biblioteca" title="Abrir biblioteca" onClick={() => setBibliotecaAberta(true)}><Plus className="h-4 w-4"/></Button>}<div className="flex gap-1 rounded-md bg-background p-0.5">
            <Button size="sm" variant={vista === "planta" ? "secondary" : "ghost"} aria-pressed={vista === "planta"} onClick={() => setVista("planta")}><MapIcon className="mr-1.5 h-4 w-4"/>Planta</Button>
            <Button size="sm" variant={vista === "3d" ? "secondary" : "ghost"} aria-pressed={vista === "3d"} onClick={() => setVista("3d")}><Box className="mr-1.5 h-4 w-4"/>3D</Button>
          </div></div>
          {vista === "planta" && <div className="flex items-center gap-1"><Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Diminuir zoom da planta" disabled={zoom <= .5} onClick={() => setZoom(v => Math.max(.5, v / 1.25))}><Minus className="h-4 w-4"/></Button><span className="w-10 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span><Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Aumentar zoom da planta" disabled={zoom >= 4} onClick={() => setZoom(v => Math.min(4, v * 1.25))}><Plus className="h-4 w-4"/></Button></div>}
        </div>
        <div className={vista === "planta" ? "relative h-[400px] min-w-0 sm:h-[560px]" : "relative min-w-0 flex-1"}>
          {vista === "planta" ? <PlantaSetorEditor config={form} vagas={vagas} selecao={selecao} zoom={zoom} destacarSoltura={!!arrastandoItem} ocupados={ocupados} onChange={mudarForm} onSelecionar={selecionar} conversor={conversor}/>
            : locais.length ? <LocalizacoesCanvas3D config={config} locais={locais} vinculados={new Set(vinculados)} longarinas={editando ? longarinasCena ?? longarinas : []} selecionado={selecionado3d} onSelecionar={selecionarPor3d} compacto/>
            : <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">{erro}</div>}
        </div>
      </section>

      {selecao && atual && <aside className={`${PAINEL} order-3 animate-slide-in-right`} aria-label="Propriedades do objeto">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 p-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/15">{selecao.tipo === "vaga" ? (selecao.posicao < POSICAO_CHAO_FIXA_INICIAL ? <SquareDashed className="h-4 w-4 text-warning"/> : <Square className="h-4 w-4"/>) : chao ? <Grid2X2 className="h-4 w-4 text-primary"/> : <Warehouse className="h-4 w-4 text-primary"/>}</span>
            <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Propriedades</p><p className="truncate text-sm font-semibold">{selecao.tipo === "vaga" ? nomeVaga(selecao.posicao) : `Rua ${selecao.rua} · Módulo ${selecao.modulo}`}</p><p className="text-xs text-muted-foreground">{selecao.tipo === "vaga" ? (selecao.posicao < POSICAO_CHAO_FIXA_INICIAL ? "Vaga temporária no chão" : "Vaga fixa no chão") + (salvas.includes(selecao.posicao) ? "" : " · nova") : chao ? "Área no chão" : "Porta-paletes"}</p></div>
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Fechar propriedades" onClick={() => setSelecao(null)}><X className="h-4 w-4"/></Button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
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
        </div>
      </aside>}
    </div>
  </div>;
}
