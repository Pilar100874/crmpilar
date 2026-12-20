import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Box, Boxes, Building2, Grid2X2, LayoutGrid, Library, Map as MapIcon, Minus, Plus, RotateCcw, RotateCw, AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, AlignHorizontalSpaceAround, AlignVerticalSpaceAround, MousePointerClick, Copy, ClipboardPaste, Wand2, Square, SquareDashed, Loader2, Trash2, Warehouse, X, QrCode, Undo2, ListOrdered, SignpostBig, PenLine, Type } from "lucide-react";
import { BARRA, BARRA_TOQUE, CAMADA, Grupo, laterais, painel } from "./PainelFlutuante";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { definirVagaSeparacao, vagaDeSeparacao } from "@/lib/estoque/localizacoes";
import { adicionarPlacaRua, definirNumeroPlacaRua, placasRua, LIMITE_PLACAS_RUA, enderecoExibido, chaveVagaChao, moduloRemovido, modulosAtivos, vagaRemovida, congelarPlanta, crescerDimensao, definirGalpao, ehVagaChao, foraDoGalpao, geometriaChaoTemporario, geometriaModulo, medidasGalpao, removerGalpao, gerarEnderecos, LAYOUTS_ESTOQUE, medidasVagaChao, moverModuloPlanta, moverVagaPlanta, POSICAO_CHAO_FIXA_INICIAL, proximaVagaChao, setorNoChao, vagasChaoPlanta, validarSetor, type ConfigSetor, type DimensaoSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { elementosOcupados, AVISO_ELEMENTO_OCUPADO, alteracaoAtingeOcupados, elementosImoveis } from "@/lib/estoque/protecaoArmazenamento";
import { limitesGalpao } from "@/lib/estoque/digitalTwin";
import { DefinirLinha, NumeroVaga, SequenciaPainel } from "./SequenciaArmazenamento";
import { semCodigosRepetidos } from "@/lib/estoque/sequencia";
import { comAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";
import { ElevacaoPortaPaletes } from "./ElevacaoPortaPaletes";
import LocalizacoesCanvas3D from "./LocalizacoesCanvas3D";
import { alinharGrupo, chaveObjeto, deslocarGrupo, colarGrupo, copiarGrupo, type ObjetoCopiado, distribuirGrupo, excluirGrupo, girarGrupo, objetoLivre, type Alinhamento, type ObjetoPlanta } from "@/lib/estoque/selecaoMultipla";
import { adicionarLinhaChao, adicionarTextoChao, alterarLinhaChao, alterarTextoChao, linhaEntrePontos, linhasChao, textosChao, CORES_MARCACAO, LIMITE_LINHAS_CHAO, LIMITE_TEXTOS_CHAO, LIMITES_ESPESSURA_LINHA, LIMITES_TEXTO_CHAO, MAX_LETRAS_TEXTO_CHAO, type CorMarcacao } from "@/lib/estoque/marcacoesChao";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { geometriaSelecao, moverSelecao, nomeVaga, PlantaSetorEditor, ZOOM_PLANTA, type ConversorPlanta, type SelecaoPlanta } from "./PlantaSetorEditor";

import { criarHistoricoArmazenamento, registrarArmazenamento, desfazerArmazenamento, restauracaoAtingeOcupados, type EstadoArmazenamento } from "@/lib/estoque/historicoArmazenamento";

interface Props { vinculados?: ReadonlySet<string>; form: ConfigSetor; editando: boolean; onChange: (form: ConfigSetor) => void; locaisSalvos?: LocalizacaoEstoque[]; longarinas?: AjusteLongarina[]; longarinasCena?: AjusteLongarina[]; salvando?: boolean; onPreviaLongarina?: (ajuste: AjusteLongarina) => void; onRestaurarLongarinas?: (ajustes: AjusteLongarina[]) => void; onCancelar: () => void; onSalvar: () => void; /** Starts a brand-new sector from inside the editor. */ onCriarRapidamente?: () => void; extras?: React.ReactNode; etiquetas?: React.ReactNode; /** Unit the sector belongs to, shown beside its name. */ unidade?: React.ReactNode; largo: boolean }
type ItemBiblioteca = "modulo" | "fixa" | "temporaria" | "rua" | "texto" | "linha";
const vazio = new Set<string>();
const graus = (r: number) => Math.round(((r * 180 / Math.PI) % 360 + 360) % 360);

function Campo({ id, nome, valor, unidade, min = 1, max = 2000, step = 1, disabled, onChange }: { id: string; nome: string; valor: number; unidade: string; min?: number; max?: number; step?: number; disabled?: boolean; onChange: (v: number) => void }) {
  return <div className="space-y-1"><Label htmlFor={id} className="text-xs text-muted-foreground">{nome}</Label><div className="relative"><Input id={id} type="number" className="h-9 px-2 pr-8" min={min} max={max} step={step} disabled={disabled} value={Number.isFinite(valor) ? valor : ""} onChange={e => onChange(Number(e.target.value))}/><span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unidade}</span></div></div>;
}
function CorPintura({ valor, onChange }: { valor: CorMarcacao; onChange: (c: CorMarcacao) => void }) {
  return <div className="flex gap-1.5" role="radiogroup" aria-label="Cor da pintura">
    {CORES_MARCACAO.map(c => <Button key={c.id} type="button" size="sm" role="radio" aria-checked={valor === c.id} variant={valor === c.id ? "secondary" : "outline"} className="flex-1" onClick={() => onChange(c.id)}>
      <span aria-hidden className={`mr-1.5 h-3 w-3 rounded-full border border-border ${c.id === "amarela" ? "bg-warning" : "bg-background"}`}/>{c.nome}</Button>)}
  </div>;
}
function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <section className="space-y-3 rounded-lg border border-border bg-muted/60 p-3"><h4 className="flex items-center gap-2 text-sm font-medium"><span className="h-4 w-1 rounded-full bg-primary"/>{titulo}</h4>{children}</section>;
}

export function EditorVisualSetor({ form, editando, onChange: aplicarForm, locaisSalvos = [], longarinas = [], longarinasCena, salvando = false, onPreviaLongarina, onRestaurarLongarinas, vinculados = vazio, onCancelar, onSalvar, onCriarRapidamente, extras, etiquetas, unidade, largo }: Props) {
  const [vista, setVista] = useState<"planta" | "3d">("planta");
  const [zoom, setZoom] = useState(1);
  const [enquadrar, setEnquadrar] = useState(0);
  const [marcados, setSelecionados] = useState<ObjetoPlanta[]>([]);
  const [variosAtivo, setVariosAtivo] = useState(false);
  const [desenhando, setDesenhando] = useState(false);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [copiados, setCopiados] = useState<ObjetoCopiado[]>([]);
  const colagens = useRef(0);
  // Em telas estreitas a planta começa abaixo da barra, que ali ocupa várias linhas.
  const barra = useRef<HTMLDivElement>(null);
  const [alturaBarra, setAlturaBarra] = useState(0);
  useEffect(() => {
    const el = barra.current; if (!el || typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(() => setAlturaBarra(Math.round(el.getBoundingClientRect().height)));
    o.observe(el); return () => o.disconnect();
  }, []);
  const setSelecao = (s: SelecaoPlanta) => setSelecionados(s ? [s] : []);
  const [nivel, setNivel] = useState(1);
  const [bibliotecaAberta, setBibliotecaAberta] = useState(largo);
  const [busca, setBusca] = useState("");
  const [abertos, setAbertos] = useState<string[]>(["Estruturas", "Vagas no chão"]);
  const [arrastandoItem, setArrastandoItem] = useState<ItemBiblioteca | null>(null);
  const [historico, setHistorico] = useState(() => criarHistoricoArmazenamento({ form, longarinas: [], medidasNovas: { fixa: { largura_cm: 120, profundidade_cm: 240 }, temporaria: { largura_cm: 120, profundidade_cm: 240 } } }));
  const historicoRef = useRef(historico);
  const gesto = useRef({ ativo: false, registrado: false });
  useEffect(() => {
    const fim = () => { gesto.current.ativo = false; };
    window.addEventListener("pointerup", fim); window.addEventListener("pointercancel", fim);
    return () => { window.removeEventListener("pointerup", fim); window.removeEventListener("pointercancel", fim); };
  }, []);
  const medidasNovas = historico.atual.medidasNovas;
  const registrar = (patch: Partial<EstadoArmazenamento>) => {
    const anterior = historicoRef.current;
    const novo = registrarArmazenamento(anterior, { ...anterior.atual, ...patch }, gesto.current.ativo && gesto.current.registrado);
    if (novo === anterior) return;
    gesto.current.registrado = gesto.current.ativo;
    historicoRef.current = novo; setHistorico(novo);
  };
  const onChange = (proposta: ConfigSetor) => {
    // Freeze saved floor bays before moving racks: their default position depends on rack extents.
    const anterior = historicoRef.current.atual.form;
    const congelada = congelarPlanta(anterior, salvas).planta_modulos;
    const fixadas = Object.fromEntries(salvas.filter(p => !proposta.planta_modulos?.[`chao:${p}`]).map(p => [`chao:${p}`, congelada?.[`chao:${p}`]]));
    // Racks added after a line was formed must not show a code that line already uses.
    const novo = semCodigosRepetidos(editando ? { ...proposta, planta_modulos: { ...fixadas, ...proposta.planta_modulos } } : proposta);
    if (salvando || alteracaoAtingeOcupados(historicoRef.current.atual.form, novo, ocupados)) { if (!salvando) toast.error(AVISO_ELEMENTO_OCUPADO); return; }
    registrar({ form: novo }); aplicarForm(novo);
  };
  const setMedidasNovas = (mudar: (m: EstadoArmazenamento["medidasNovas"]) => EstadoArmazenamento["medidasNovas"]) => registrar({ medidasNovas: mudar(historicoRef.current.atual.medidasNovas) });
  const previaLongarina = (ajuste: AjusteLongarina) => {
    if (salvando || ocupados.has(`${ajuste.rua}:${ajuste.modulo}`)) return;
    registrar({ longarinas: comAjusteLongarina(historicoRef.current.atual.longarinas, ajuste) });
    onPreviaLongarina?.(ajuste);
  };
  const desfazer = () => {
    if (salvando || gesto.current.ativo) return;
    const anterior = historicoRef.current, novo = desfazerArmazenamento(anterior);
    if (novo === anterior) return;
    if (restauracaoAtingeOcupados(anterior.atual, novo.atual, ocupados)) { toast.error(AVISO_ELEMENTO_OCUPADO); return; }
    historicoRef.current = novo; setHistorico(novo);
    aplicarForm(novo.atual.form); onRestaurarLongarinas?.(novo.atual.longarinas);
  };
  const conversor = useRef<ConversorPlanta | null>(null);
  const chao = setorNoChao(form);
  const config = useMemo(() => ({ ...form, nome: form.nome.trim() || "Prévia" }), [form]);
  const erro = validarSetor(config);
  const locais = useMemo(() => {
    // Positions marked for deletion leave the preview right away.
    const base: LocalizacaoEstoque[] = editando ? locaisSalvos.filter(l => ehVagaChao(l) ? !vagaRemovida(config, l.posicao) : !moduloRemovido(config, l.rua, l.modulo)) : erro ? [] : gerarEnderecos(config).map((l, i) => ({ ...l, id: `visual-${i}`, setor_id: "preview" }));
    // Vagas desenhadas e ainda não salvas também aparecem na prévia 3D.
    const existentes = new Set(base.filter(ehVagaChao).map(l => l.posicao));
    const desenhadas = vagasChaoPlanta(config).filter(p => !existentes.has(p)).map(p => ({ id: `vaga-${p}`, setor_id: "preview", rua: 1, modulo: 1, nivel: 1, posicao: p, temporaria: p < POSICAO_CHAO_FIXA_INICIAL }));
    return [...base, ...desenhadas];
  }, [config, editando, locaisSalvos, erro]);
  const salvas = useMemo(() => locaisSalvos.filter(ehVagaChao).map(l => l.posicao), [locaisSalvos]);
  const vagas = useMemo(() => [...new Set([...(editando ? salvas : []), ...vagasChaoPlanta(form)])].filter(p => !vagaRemovida(form, p)).sort((a, b) => a - b), [salvas, form.planta_modulos, editando]);
  // Objects that left the drawing (removed slot, smaller grid) drop out of the selection.
  const selecionados = useMemo(() => marcados.filter(o => objetoLivre(o) ? !!form.planta_modulos?.[chaveObjeto(o)] : o.tipo === "vaga" ? vagas.includes(o.posicao) : o.rua <= form.ruas && o.modulo <= form.modulos && !moduloRemovido(form, o.rua, o.modulo)), [marcados, vagas, form.ruas, form.modulos, form.planta_modulos]);
  const unico = selecionados.length === 1 ? selecionados[0] : null;
  // A street sign has its own small panel; racks and floor slots keep the object panel.
  const selecao: SelecaoPlanta = unico && !objetoLivre(unico) ? unico : null;
  const textoSelecionado = unico?.tipo === "texto" ? textosChao(form).find(t => t.id === unico.id) : undefined;
  const linhaSelecionada = unico?.tipo === "linha" ? linhasChao(form).find(l => l.id === unico.id) : undefined;
  const placaSelecionada = unico?.tipo === "placa" ? placasRua(form).find(p => p.id === unico.id) : undefined;
  const varios = selecionados.length > 1;
  const ocupados = useMemo(() => elementosOcupados(locaisSalvos, vinculados), [locaisSalvos, vinculados]);
  const imoveis = useMemo(() => elementosImoveis(form, ocupados), [form.tipo_armazenagem, ocupados]);
  const medidasBloqueadas = [...ocupados].some(k => !k.startsWith("chao:"));
  const objetoBloqueado = !!selecao && ocupados.has(selecao.tipo === "vaga" ? `chao:${selecao.posicao}` : `${selecao.rua}:${selecao.modulo}`);
  const mudarForm = (novo: ConfigSetor) => onChange(novo);
  const total = modulosAtivos(form).length * form.niveis * form.posicoes;
  const atualizar = (patch: Partial<ConfigSetor>) => mudarForm({ ...form, ...patch });
  // Em setor salvo as quantidades só crescem, e os módulos existentes ficam exatamente onde estão.
  const mudarDimensao = (campo: DimensaoSetor, valor: number) => {
    if (!editando) { atualizar({ [campo]: valor } as Partial<ConfigSetor>); return; }
    const cresceu = crescerDimensao(form, campo, valor);
    if (cresceu === form) return;
    onChange((campo === "ruas" || campo === "modulos") ? { ...congelarPlanta(form, salvas), [campo]: cresceu[campo] } : cresceu);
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
    // A rack removed earlier left a hole in the grid: the new one takes that place before the sector grows.
    const livre = Object.keys(form.planta_modulos ?? {}).map(k => /^(\d+):(\d+)$/.exec(k)).find(r => r && moduloRemovido(form, +r[1], +r[2]) && +r[1] <= form.ruas && +r[2] <= form.modulos);
    if (livre) { onChange(moverModuloPlanta(form, +livre[1], +livre[2], x, z, 0)); selecionar({ tipo: "modulo", rua: +livre[1], modulo: +livre[2] }); return; }
    if (form.modulos >= 30 || form.ruas * (form.modulos + 1) * form.niveis * form.posicoes > 2000) { toast.error("Limite de módulos do depósito atingido."); return; }
    const modulo = form.modulos + 1;
    // Ao crescer um setor salvo, os módulos existentes ficam onde estão.
    const base = { ...(editando ? congelarPlanta(form, salvas) : form), modulos: modulo };
    onChange(moverModuloPlanta(base, form.ruas, modulo, x, z, 0)); selecionar({ tipo: "modulo", rua: form.ruas, modulo });
  };
  const novaRua = (x = centro().x, z = centro().z) => {
    const r = adicionarPlacaRua(form, x, z);
    if (!r) { toast.error(`Limite de ${LIMITE_PLACAS_RUA} placas de rua atingido.`); return; }
    onChange(r.config); setSelecionados([{ tipo: "placa", id: r.id }]);
  };
  const novoTexto = (x = centro().x, z = centro().z) => {
    const ultimo = textosChao(form).slice(-1)[0];
    const r = adicionarTextoChao(form, x, z, ultimo ? { altura_cm: ultimo.altura_cm, cor: ultimo.cor } : {});
    if (!r) { toast.error(`Limite de ${LIMITE_TEXTOS_CHAO} textos no chão atingido.`); return; }
    onChange(r.config); setSelecionados([{ tipo: "texto", id: r.id }]);
  };
  // A new line repeats the paint of the last one, so a set of lines is drawn without restyling each.
  const novaLinha = (x = centro().x, z = centro().z, tracada?: { angulo: number; comprimento_cm: number }) => {
    const ultima = linhasChao(form).slice(-1)[0];
    const r = adicionarLinhaChao(form, x, z, { ...(ultima ? { espessura_cm: ultima.espessura_cm, cor: ultima.cor, tracejada: ultima.tracejada } : {}), ...tracada });
    if (!r) { toast.error(`Limite de ${LIMITE_LINHAS_CHAO} linhas no chão atingido.`); return; }
    onChange(r.config); setSelecionados([{ tipo: "linha", id: r.id }]);
  };
  const desenharLinha = (a: { x: number; z: number }, b: { x: number; z: number }) => { const l = linhaEntrePontos(a, b); if (l) novaLinha(l.x, l.z, { angulo: l.angulo, comprimento_cm: l.comprimento_cm }); };
  const soltar = (item: ItemBiblioteca, x?: number, z?: number) => item === "texto" ? novoTexto(x, z) : item === "linha" ? novaLinha(x, z) : item === "rua" ? novaRua(x, z) : item === "modulo" ? novoModulo(x, z) : novaVaga(item === "temporaria", x, z);
  // Pointer-based library drag works with mouse and touch; a tap adds the item at the centre.
  const iniciarItem = (item: ItemBiblioteca, e: ReactPointerEvent) => {
    e.preventDefault(); const inicio = { x: e.clientX, y: e.clientY }; setArrastandoItem(item); if (vista !== "planta") setVista("planta");
    const limpar = () => { window.removeEventListener("pointerup", fim); window.removeEventListener("pointercancel", limpar); setArrastandoItem(null); };
    const fim = (ev: PointerEvent) => { limpar(); if (Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) <= 6) { soltar(item); return; } const p = conversor.current?.converter(ev.clientX, ev.clientY); if (p) soltar(item, p.x, p.z); };
    window.addEventListener("pointerup", fim); window.addEventListener("pointercancel", limpar);
  };
  const copiar = () => { if (!selecionados.length) return; setCopiados(copiarGrupo(form, selecionados)); colagens.current = 0; toast.success(selecionados.length === 1 ? "Objeto copiado." : `${selecionados.length} objetos copiados.`); };
  // Each paste lands half a metre further, so repeated copies never hide one another.
  const colar = () => {
    if (!copiados.length) return;
    const passo = 0.5 * (colagens.current + 1);
    const r = colarGrupo(form, copiados, { vagasSalvas: salvas, congelar: editando, dx: passo, dz: passo });
    if (!r.novos.length) { toast.error("Limite do depósito atingido: não há espaço para colar."); return; }
    colagens.current++; onChange(r.config); setSelecionados(r.novos); setNivel(1);
    const avisos = [r.semEspaco ? `${r.semEspaco} não ${r.semEspaco === 1 ? "coube" : "couberam"} no limite do depósito` : "", r.modulosExtras ? `${r.modulosExtras} ${r.modulosExtras === 1 ? "módulo a mais foi criado" : "módulos a mais foram criados"} para completar as ruas` : ""].filter(Boolean);
    toast[avisos.length ? "info" : "success"](`${r.novos.length} ${r.novos.length === 1 ? "objeto colado" : "objetos colados"}${avisos.length ? ` · ${avisos.join(" · ")}` : ""}.`);
  };
  const bloqueadosGrupo = selecionados.filter(o => imoveis.has(chaveObjeto(o))).length;
  const livresGrupo = selecionados.filter(o => !ocupados.has(chaveObjeto(o)));
  const removiveisGrupo = excluirGrupo(form, livresGrupo, salvas).removidos;
  // Signs, texts and lines hold no address: deleting them is described as such.
  const soSinalizacao = selecionados.length > 0 && selecionados.every(objetoLivre);
  const pedirExclusao = () => { if (!removiveisGrupo) { toast.info(livresGrupo.length ? "O depósito precisa manter ao menos um porta-paletes ou área." : "Posições com material não podem ser excluídas: mova ou retire os produtos antes."); return; } setConfirmarExclusao(true); };
  const excluirSelecionados = () => { const r = excluirGrupo(form, livresGrupo, salvas); onChange(r.config); setSelecionados([]); setConfirmarExclusao(false); toast.success(`${r.removidos} ${soSinalizacao ? (r.removidos === 1 ? "item excluído" : "itens excluídos") : r.removidos === 1 ? "posição excluída" : "posições excluídas"} do desenho. Salve para confirmar.`); };
  const selecionarPor3d = (id: string) => { const l = locais.find(x => x.id === id); if (!l) return; if (ehVagaChao(l)) setSelecao({ tipo: "vaga", posicao: l.posicao }); else { setSelecao({ tipo: "modulo", rua: l.rua, modulo: l.modulo }); setNivel(l.nivel); } };
  const restaurarModulo = (rua: number, modulo: number) => { const planta = { ...form.planta_modulos }; delete planta[`${rua}:${modulo}`]; onChange({ ...form, planta_modulos: planta }); };

  const biblioteca = [
    { item: "modulo" as const, nome: chao ? "Área no chão" : "Porta-paletes", descricao: chao ? "Área demarcada com posições" : "Estrutura com níveis e longarinas", quantidade: form.ruas * form.modulos },
    { item: "fixa" as const, nome: "Vaga fixa", descricao: "Endereço permanente no chão", quantidade: vagas.filter(p => p >= POSICAO_CHAO_FIXA_INICIAL).length },
    { item: "temporaria" as const, nome: "Vaga temporária", descricao: "Espera provisória para realocar", quantidade: vagas.filter(p => p < POSICAO_CHAO_FIXA_INICIAL).length },
    { item: "rua" as const, nome: "Rua", descricao: "Placa da rua: coloque onde quiser e defina o número", quantidade: placasRua(form).length },
    { item: "texto" as const, nome: "Texto no chão", descricao: "Escreva o que quiser pintado no piso", quantidade: textosChao(form).length },
    { item: "linha" as const, nome: "Linha no chão", descricao: "Faixa pintada: arraste aqui ou use Desenhar linha", quantidade: linhasChao(form).length },
  ];
  const termo = busca.trim().toLowerCase();
  const grupos = ([
    { nome: "Estruturas", icone: Warehouse, itens: biblioteca.slice(0, 1), palavras: "" },
    { nome: "Vagas no chão", icone: Square, itens: biblioteca.slice(1, 3), palavras: "" },
    { nome: "Sinalização", icone: SignpostBig, itens: biblioteca.slice(3), palavras: "rua placa sinalização texto escrever linha faixa desenhar chão pintura" },
    { nome: "Distribuição", icone: LayoutGrid, itens: [] as typeof biblioteca, palavras: "distribuição layout ruas módulos áreas níveis posições quantidade" },
    { nome: "Sequência", icone: ListOrdered, itens: [] as typeof biblioteca, palavras: "sequência numeração ordem número linhas ruas vagas posições" },
    { nome: "Galpão", icone: Building2, itens: [] as typeof biblioteca, palavras: "galpão medida largura comprimento piso" },
  ]).map(g => ({ ...g, itens: termo && !g.nome.toLowerCase().includes(termo) ? g.itens.filter(i => `${i.nome} ${i.descricao}`.toLowerCase().includes(termo)) : g.itens }))
    .filter(g => !termo || g.itens.length || g.nome.toLowerCase().includes(termo) || g.palavras.includes(termo));
  const galpao = medidasGalpao(form);
  const criarGalpao = () => { const b = limitesGalpao(form, locais); onChange(definirGalpao(form, Math.ceil(b.largura), Math.ceil(b.comprimento), { x: b.centro[0], z: b.centro[2] })); };
  const foraGalpao = useMemo(() => foraDoGalpao(form, [
    ...modulosAtivos(form).map(m => geometriaModulo(form, m.rua, m.modulo)),
    ...vagas.map(posicao => geometriaChaoTemporario(form, { posicao })),
  ]), [form, vagas]);

  return <div className="absolute inset-0 isolate bg-background"
    onPointerDownCapture={() => { gesto.current = { ativo: true, registrado: false }; }}
    onPointerUp={() => { gesto.current.ativo = false; }} onPointerCancel={() => { gesto.current.ativo = false; }}
    onKeyDown={e => {
      const alvo = e.target as HTMLElement;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z" && !alvo.closest('input,textarea,[contenteditable="true"],[role="dialog"],[role="alertdialog"]')) { e.preventDefault(); e.stopPropagation(); desfazer(); }
    }}>
    <div style={vista === "planta" && !largo && alturaBarra ? { top: alturaBarra + 12 } : undefined} className={vista === "planta" ? `absolute inset-x-0 bottom-0 top-14 ${largo && bibliotecaAberta ? "left-[17rem]" : ""} ${largo && ((selecao && atual) || varios) ? "right-[21rem]" : ""}` : "absolute inset-0"} aria-label="Área de desenho">
          {vista === "planta" ? <PlantaSetorEditor config={form} vagas={vagas} selecionados={selecionados} aditivo={variosAtivo} zoom={zoom} onZoom={setZoom} enquadrar={enquadrar} enquadrarObjetos={!largo} destacarSoltura={!!arrastandoItem} ocupados={imoveis} onChange={mudarForm} onSelecionar={l => { setSelecionados(l); setNivel(1); }} onExcluir={pedirExclusao} onCopiar={copiar} onColar={colar} desenhando={desenhando} onDesenhar={desenharLinha} onSairDesenho={() => setDesenhando(false)} conversor={conversor}/>
            : locais.length ? <LocalizacoesCanvas3D config={config} locais={locais} vinculados={new Set(vinculados)} longarinas={editando ? longarinasCena ?? longarinas : []} selecionado={selecionado3d} onSelecionar={selecionarPor3d} compacto sobreposto recuo={!largo ? undefined : { esquerda: bibliotecaAberta ? 264 : 0, direita: (selecao && atual) || varios ? 328 : 0 }}/>
            : <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">{erro}</div>}
    </div>
    <div className={CAMADA}>
      <div ref={barra} className={largo ? BARRA : `${BARRA} ${BARRA_TOQUE}`}>
        <span className="flex items-center gap-2 text-sm font-bold"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-foreground text-background"><Warehouse className="h-4 w-4"/></span><span className="hidden lg:inline">{editando ? "Editar armazenamento" : "Criar armazenamento"}</span></span>
      <div className="min-w-0 max-sm:min-w-[9rem] max-sm:flex-1 sm:w-52"><Label htmlFor="nome-setor" className="sr-only">Nome do depósito</Label><Input id="nome-setor" className="h-9" value={form.nome} maxLength={80} onChange={e => atualizar({ nome: e.target.value })} placeholder="Ex.: Bobinas de papel"/></div>
      {unidade}
      {!editando && <div className="flex gap-1 rounded-md bg-muted/60 p-0.5" role="group" aria-label="Tipo de armazenamento">
        {([["porta_paletes", "Porta-paletes", Warehouse], ["chao", "Chão", Grid2X2]] as const).map(([tipo, nome, Icon]) => <Button key={tipo} size="sm" disabled={editando} variant={(form.tipo_armazenagem ?? "porta_paletes") === tipo ? "secondary" : "ghost"} aria-pressed={(form.tipo_armazenagem ?? "porta_paletes") === tipo} onClick={() => atualizar({ tipo_armazenagem: tipo, niveis: tipo === "chao" ? 1 : Math.max(form.niveis, 1) })}><Icon className="mr-1.5 h-4 w-4"/>{nome}</Button>)}
      </div>}
      <div className="flex items-center gap-1.5 text-xs"><Boxes className="h-4 w-4 text-primary"/><strong>{Number.isFinite(total) ? total.toLocaleString("pt-BR") : "—"}</strong><span className="text-muted-foreground max-sm:hidden">endereços{vagas.length ? ` · ${vagas.length} vagas no chão` : ""}</span></div>
          <div className="flex items-center gap-2">{!bibliotecaAberta && <Button type="button" size="icon" className="h-8 w-8 rounded-full shadow-md" aria-label="Abrir biblioteca" title="Abrir biblioteca" onClick={() => setBibliotecaAberta(true)}><Plus className="h-4 w-4"/></Button>}<div className="flex gap-1 rounded-md bg-background p-0.5">
            <Button size="sm" variant={vista === "planta" ? "secondary" : "ghost"} aria-pressed={vista === "planta"} onClick={() => setVista("planta")}><MapIcon className="h-4 w-4 sm:mr-1.5"/><span className="max-sm:sr-only">Planta</span></Button>
            <Button size="sm" variant={vista === "3d" ? "secondary" : "ghost"} aria-pressed={vista === "3d"} onClick={() => setVista("3d")}><Box className="h-4 w-4 sm:mr-1.5"/><span className="max-sm:sr-only">3D</span></Button>
          </div></div>
          {vista === "planta" && <Button type="button" size="sm" variant={variosAtivo ? "secondary" : "ghost"} aria-pressed={variosAtivo} title="Tocar nos objetos soma à seleção" onClick={() => setVariosAtivo(v => !v)}><MousePointerClick className="h-4 w-4 sm:mr-1.5"/><span className="max-sm:sr-only">Selecionar vários</span></Button>}
          {vista === "planta" && <Button type="button" size="sm" variant={desenhando ? "secondary" : "ghost"} aria-pressed={desenhando} title="Pressione na planta e arraste para traçar uma linha no chão (Esc para sair)" onClick={() => setDesenhando(v => !v)}><PenLine className="h-4 w-4 sm:mr-1.5"/><span className="max-sm:sr-only">Desenhar linha</span></Button>}
          {vista === "planta" && <div className="flex items-center gap-1"><Button type="button" size="sm" variant="ghost" disabled={!selecionados.length} title="Copiar o que está selecionado (Ctrl+C)" onClick={copiar}><Copy className="h-4 w-4 sm:mr-1.5"/><span className="max-sm:sr-only">Copiar</span></Button><Button type="button" size="sm" variant="ghost" disabled={!copiados.length} title="Colar o que foi copiado (Ctrl+V)" onClick={colar}><ClipboardPaste className="h-4 w-4 sm:mr-1.5"/><span className="max-sm:sr-only">Colar{copiados.length > 1 ? ` (${copiados.length})` : ""}</span></Button></div>}
          {vista === "planta" && <div className="flex items-center gap-1"><Button size="icon" variant="ghost" className="h-8 w-8 max-sm:hidden" aria-label="Diminuir zoom da planta" disabled={zoom <= ZOOM_PLANTA.min} onClick={() => setZoom(v => Math.max(ZOOM_PLANTA.min, v / 1.25))}><Minus className="h-4 w-4"/></Button><Button type="button" size="sm" variant="ghost" className="h-8 w-12 px-0 text-xs tabular-nums" title="Enquadrar a planta inteira" aria-label="Enquadrar a planta inteira" onClick={() => { setZoom(1); setEnquadrar(n => n + 1); }}>{Math.round(zoom * 100)}%</Button><Button size="icon" variant="ghost" className="h-8 w-8 max-sm:hidden" aria-label="Aumentar zoom da planta" disabled={zoom >= ZOOM_PLANTA.max} onClick={() => setZoom(v => Math.min(ZOOM_PLANTA.max, v * 1.25))}><Plus className="h-4 w-4"/></Button></div>}
        <div className="ml-auto flex items-center gap-1.5"><Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" aria-label="Desfazer alteração" title="Desfazer alteração (Ctrl+Z / ⌘Z)" disabled={salvando || !historico.anteriores.length} onClick={desfazer}><Undo2 className="h-4 w-4"/></Button>{onCriarRapidamente && <Button type="button" size="sm" variant="outline" disabled={salvando} title="Criar um novo depósito" onClick={onCriarRapidamente}><Wand2 className="h-4 w-4 sm:mr-1.5"/><span className="max-sm:sr-only">Criar rapidamente</span></Button>}{extras}<Button type="button" size="sm" variant="outline" disabled={salvando} onClick={onCancelar}>Cancelar</Button><Button type="button" size="sm" disabled={salvando || !!erro} onClick={onSalvar}>{salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}<span aria-hidden className="sm:hidden">{editando ? "Salvar" : "Criar"}</span><span className="max-sm:sr-only">{editando ? "Salvar alterações" : "Criar endereços"}</span></Button></div>
      </div>
      {(erro || foraGalpao > 0) && <div className="pointer-events-auto max-w-full self-center rounded-xl border bg-card/95 px-3 py-1.5 shadow">
        {erro && <p role="alert" className="text-xs text-destructive">{erro}</p>}
        {foraGalpao > 0 && <p role="status" className="text-xs text-warning">{foraGalpao} {foraGalpao === 1 ? "item está" : "itens estão"} fora do galpão. Aumente a medida ou mova para dentro do contorno.</p>}
      </div>}
      <div className={laterais(largo)}>
      {bibliotecaAberta && <aside className={`${painel(largo, "w-64")} animate-slide-in`} aria-label="Biblioteca">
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
                {item === "texto" ? <text x="20" y="21" textAnchor="middle" dominantBaseline="central" className="fill-warning font-extrabold" fontSize="15">Abc</text> : item === "linha" ? <path d="M5 31L35 9" className="stroke-warning" strokeWidth="4" strokeLinecap="round" fill="none"/> : item === "rua" ? <><rect x="3" y="13" width="34" height="14" rx="3" className="fill-foreground stroke-warning" strokeWidth="1.5"/><text x="20" y="20.5" textAnchor="middle" dominantBaseline="central" className="fill-background font-bold" fontSize="8">RUA</text></> : item === "modulo" ? <><rect x="11" y="3" width="18" height="34" rx="2" className={chao ? "fill-muted stroke-muted-foreground" : "fill-primary/15 stroke-primary"} strokeWidth="1.5"/>{!chao && [14.5, 25.5].map(x => <path key={x} d={`M${x} 6V34`} className="stroke-warning" strokeWidth="2"/>)}</>
                  : <><rect x="7" y="7" width="26" height="26" rx="2" className={item === "fixa" ? "fill-accent stroke-foreground" : "fill-warning/15 stroke-warning"} strokeWidth="2" strokeDasharray={item === "temporaria" ? "5 3" : undefined}/><text x="20" y="21" textAnchor="middle" dominantBaseline="central" className="fill-foreground font-bold" fontSize="13">{item === "fixa" ? "F" : "T"}</text></>}
              </svg>
                  <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{nome}</span><span className="block text-[10px] leading-tight text-muted-foreground">{descricao}</span></span>
                  <span className="shrink-0 rounded-full bg-muted px-1.5 text-[10px] font-semibold tabular-nums" title="Quantidade na planta">{quantidade}</span>
                </button>
                <Button type="button" size="icon" variant="ghost" className="mr-1 h-7 w-7 shrink-0" aria-label={`Adicionar ${nome}`} title={`Adicionar ${nome}`} onClick={() => { if (vista !== "planta") setVista("planta"); soltar(item); }}><Plus className="h-3.5 w-3.5"/></Button>
              </div>
              {(item === "fixa" || item === "temporaria") && <div className="grid grid-cols-2 gap-2 px-2 pb-2">
                <Campo id={`nova-${item}-largura`} nome="Largura" unidade="cm" valor={medidasNovas[item].largura_cm} onChange={v => setMedidasNovas(m => ({ ...m, [item]: { ...m[item], largura_cm: v } }))}/>
                <Campo id={`nova-${item}-profundidade`} nome="Profundidade" unidade="cm" valor={medidasNovas[item].profundidade_cm} onChange={v => setMedidasNovas(m => ({ ...m, [item]: { ...m[item], profundidade_cm: v } }))}/>
              </div>}
            </div>)}
            {g.nome === "Distribuição" && <div className="space-y-2 py-1 pr-1">
          <div className="grid grid-cols-3 gap-1">{LAYOUTS_ESTOQUE.map(l => <Button key={l.id} size="sm" variant={form.layout === l.id ? "secondary" : "outline"} aria-pressed={form.layout === l.id} className="h-auto whitespace-normal px-1 py-1.5 text-[11px] leading-tight" disabled={medidasBloqueadas} onClick={() => atualizar({ layout: l.id })}>{l.nome}</Button>)}</div>
          {([["ruas", "Ruas", 20], ["modulos", chao ? "Áreas por rua" : "Módulos por rua", 30], ["niveis", "Níveis", 10], ["posicoes", "Posições", 10]] as const).filter(([c]) => !(chao && c === "niveis")).map(([campo, nome, max]) => <div key={campo} className="flex items-center justify-between gap-2">
            <Label htmlFor={`visual-${campo}`} className="text-xs">{nome}</Label>
            <div className="flex shrink-0 items-center gap-1"><Button size="icon" variant="outline" className="h-7 w-7" disabled={editando || form[campo] <= 1} aria-label={`Diminuir ${nome.toLowerCase()}`} onClick={() => mudarDimensao(campo, form[campo] - 1)}><Minus className="h-3 w-3"/></Button><Input id={`visual-${campo}`} type="number" className="h-7 w-11 px-1 text-center text-xs" min={1} max={max} disabled={medidasBloqueadas && (campo === "niveis" || campo === "posicoes")} value={form[campo]} onChange={e => mudarDimensao(campo, Number(e.target.value))}/><Button size="icon" variant="outline" className="h-7 w-7" disabled={form[campo] >= max || (medidasBloqueadas && (campo === "niveis" || campo === "posicoes"))} aria-label={`Aumentar ${nome.toLowerCase()}`} onClick={() => mudarDimensao(campo, form[campo] + 1)}><Plus className="h-3 w-3"/></Button></div>
          </div>)}
          {editando && <p className="text-[11px] text-muted-foreground">Em depósito salvo as quantidades só aumentam; os novos endereços entram ao salvar.</p>}
          {novos > 0 && <p className="text-[11px] font-medium text-primary">+{novos} endereços ao salvar</p>}
            </div>}
            {g.nome === "Sequência" && <SequenciaPainel config={form} vagas={vagas} onChange={onChange} onSelecionar={setSelecionados}/>}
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
          {etiquetas && !termo && <Grupo nome="Etiquetas com QR code" icone={QrCode} aberto={abertos.includes("Etiquetas com QR code")} onAlternar={() => setAbertos(a => a.includes("Etiquetas com QR code") ? a.filter(n => n !== "Etiquetas com QR code") : [...a, "Etiquetas com QR code"])}>{etiquetas}</Grupo>}
          {!grupos.length && <p className="py-8 text-center text-xs text-muted-foreground">Nada encontrado na biblioteca.</p>}
        </div>
      </aside>}
      {varios && <aside className={`${painel(largo, "ml-auto w-80")} animate-slide-in-right`} aria-label="Propriedades da seleção">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 p-3">
          <div className="flex min-w-0 items-center gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/15"><MousePointerClick className="h-4 w-4 text-primary"/></span>
            <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Seleção</p><p className="truncate text-sm font-semibold">{selecionados.length} objetos selecionados</p><p className="text-xs text-muted-foreground">Arraste qualquer um para mover todos</p></div></div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Limpar seleção" onClick={() => setSelecionados([])}><X className="h-4 w-4"/></Button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {bloqueadosGrupo > 0 && <p role="status" className="text-xs text-warning">{bloqueadosGrupo} {bloqueadosGrupo === 1 ? "objeto tem" : "objetos têm"} produto alocado e não {bloqueadosGrupo === 1 ? "será alterado" : "serão alterados"}.</p>}
          {selecionados.some(o => o.tipo === "modulo") && <Bloco titulo={chao ? "Rua e posições" : "Linha e posições"}><DefinirLinha config={form} racks={selecionados.flatMap(o => o.tipo === "modulo" ? [{ rua: o.rua, modulo: o.modulo }] : [])} onChange={onChange}/></Bloco>}
          <Bloco titulo="Alinhar">
            <div className="grid grid-cols-6 gap-1">{([["esquerda", "Alinhar à esquerda", AlignStartVertical], ["centro-h", "Centralizar na horizontal", AlignCenterVertical], ["direita", "Alinhar à direita", AlignEndVertical], ["topo", "Alinhar em cima", AlignStartHorizontal], ["centro-v", "Centralizar na vertical", AlignCenterHorizontal], ["base", "Alinhar embaixo", AlignEndHorizontal]] as [Alinhamento, string, typeof Square][]).map(([modo, nome, Icon]) =>
              <Button key={modo} type="button" size="icon" variant="outline" className="h-9 w-full" aria-label={nome} title={nome} onClick={() => mudarForm(alinharGrupo(form, selecionados, modo, imoveis))}><Icon className="h-4 w-4"/></Button>)}</div>
          </Bloco>
          <Bloco titulo="Distribuir com espaços iguais">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" size="sm" variant="outline" disabled={selecionados.length < 3} onClick={() => mudarForm(distribuirGrupo(form, selecionados, "horizontal", imoveis))}><AlignHorizontalSpaceAround className="mr-1.5 h-4 w-4"/>Horizontal</Button>
              <Button type="button" size="sm" variant="outline" disabled={selecionados.length < 3} onClick={() => mudarForm(distribuirGrupo(form, selecionados, "vertical", imoveis))}><AlignVerticalSpaceAround className="mr-1.5 h-4 w-4"/>Vertical</Button>
            </div>
            {selecionados.length < 3 && <p className="text-xs text-muted-foreground">Selecione três ou mais objetos para distribuir.</p>}
          </Bloco>
          <Bloco titulo="Girar">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" size="sm" variant="outline" aria-label="Girar seleção 45 graus à esquerda" onClick={() => mudarForm(girarGrupo(form, selecionados, Math.PI / 4, imoveis))}><RotateCcw className="mr-1.5 h-4 w-4"/>45°</Button>
              <Button type="button" size="sm" variant="outline" aria-label="Girar seleção 45 graus à direita" onClick={() => mudarForm(girarGrupo(form, selecionados, -Math.PI / 4, imoveis))}><RotateCw className="mr-1.5 h-4 w-4"/>45°</Button>
            </div>
          </Bloco>
          <Button type="button" variant="outline" className="w-full text-destructive" onClick={pedirExclusao}><Trash2 className="mr-2 h-4 w-4"/>Excluir selecionados</Button>
          <p className="text-xs text-muted-foreground">Posições sem material podem ser excluídas, mesmo já salvas. As que têm material permanecem.</p>
        </div>
      </aside>}
      {placaSelecionada && unico && <aside className={`${painel(largo, "ml-auto w-80")} animate-slide-in-right`} aria-label="Propriedades da rua">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 p-3">
          <div className="flex min-w-0 items-center gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/15"><SignpostBig className="h-4 w-4 text-primary"/></span>
            <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Propriedades</p><p className="truncate text-sm font-semibold">Rua {String(placaSelecionada.numero).padStart(2, "0")}</p><p className="text-xs text-muted-foreground">Placa suspensa da rua</p></div></div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Fechar propriedades" onClick={() => setSelecionados([])}><X className="h-4 w-4"/></Button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          <Bloco titulo="Número da rua">
            <Campo id="placa-numero" nome="Número mostrado na placa" unidade="" min={1} max={999} valor={placaSelecionada.numero} onChange={v => onChange(definirNumeroPlacaRua(form, placaSelecionada.id, Math.trunc(v)))}/>
            <p className="text-[11px] text-muted-foreground">Duas placas podem ter o mesmo número, por exemplo uma em cada ponta da rua.</p>
          </Bloco>
          <Bloco titulo="Posição">
            <div className="grid grid-cols-2 gap-2">
              <Campo id="placa-x" nome="Horizontal" unidade="m" step={.25} min={-999} max={999} valor={placaSelecionada.x} onChange={v => onChange(deslocarGrupo(form, [unico], v - placaSelecionada.x, 0))}/>
              <Campo id="placa-z" nome="Vertical" unidade="m" step={.25} min={-999} max={999} valor={placaSelecionada.z} onChange={v => onChange(deslocarGrupo(form, [unico], 0, v - placaSelecionada.z))}/>
            </div>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="outline" aria-label="Girar 45 graus à esquerda" onClick={() => onChange(girarGrupo(form, [unico], Math.PI / 4))}><RotateCcw className="h-4 w-4"/></Button>
              <span className="flex-1 text-center text-sm tabular-nums">{graus(placaSelecionada.angulo)}°</span>
              <Button size="sm" variant="outline" aria-label="Girar 45 graus à direita" onClick={() => onChange(girarGrupo(form, [unico], -Math.PI / 4))}><RotateCw className="h-4 w-4"/></Button>
            </div>
          </Bloco>
          <Button variant="outline" className="w-full text-destructive" onClick={pedirExclusao}><Trash2 className="mr-2 h-4 w-4"/>Excluir placa da rua</Button>
          <p className="text-[11px] text-muted-foreground">Com placas colocadas por você, o mapa 3D mostra só elas como ruas, no lugar das automáticas.</p>
        </div>
      </aside>}
      {textoSelecionado && unico && <aside className={`${painel(largo, "ml-auto w-80")} animate-slide-in-right`} aria-label="Propriedades do texto">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 p-3">
          <div className="flex min-w-0 items-center gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/15"><Type className="h-4 w-4 text-primary"/></span>
            <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Propriedades</p><p className="truncate text-sm font-semibold">{textoSelecionado.texto.trim() || "Texto no chão"}</p><p className="text-xs text-muted-foreground">Texto pintado no chão</p></div></div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Fechar propriedades" onClick={() => setSelecionados([])}><X className="h-4 w-4"/></Button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          <Bloco titulo="Texto">
            <div className="space-y-1"><Label htmlFor="texto-chao" className="text-xs text-muted-foreground">Texto escrito no chão</Label><Input id="texto-chao" className="h-9" autoFocus maxLength={MAX_LETRAS_TEXTO_CHAO} value={textoSelecionado.texto} placeholder="Ex.: EXPEDIÇÃO" onFocus={e => e.currentTarget.select()} onChange={e => onChange(alterarTextoChao(form, textoSelecionado.id, { texto: e.target.value }))}/></div>
            <Campo id="texto-altura" nome="Altura das letras" unidade="cm" min={LIMITES_TEXTO_CHAO.min} max={LIMITES_TEXTO_CHAO.max} step={5} valor={textoSelecionado.altura_cm} onChange={v => { if (v >= LIMITES_TEXTO_CHAO.min) onChange(alterarTextoChao(form, textoSelecionado.id, { altura_cm: v })); }}/>
            <CorPintura valor={textoSelecionado.cor} onChange={cor => onChange(alterarTextoChao(form, textoSelecionado.id, { cor }))}/>
          </Bloco>
          <Bloco titulo="Posição">
            <div className="grid grid-cols-2 gap-2">
              <Campo id="texto-x" nome="Horizontal" unidade="m" step={.25} min={-999} max={999} valor={textoSelecionado.x} onChange={v => onChange(deslocarGrupo(form, [unico], v - textoSelecionado.x, 0))}/>
              <Campo id="texto-z" nome="Vertical" unidade="m" step={.25} min={-999} max={999} valor={textoSelecionado.z} onChange={v => onChange(deslocarGrupo(form, [unico], 0, v - textoSelecionado.z))}/>
            </div>
            <div className="flex items-end gap-1">
              <Button size="sm" variant="outline" className="h-9" aria-label="Girar 45 graus à esquerda" onClick={() => onChange(girarGrupo(form, [unico], Math.PI / 4))}><RotateCcw className="h-4 w-4"/></Button>
              <div className="flex-1"><Campo id="texto-angulo" nome="Giro" unidade="°" min={0} max={359} valor={graus(textoSelecionado.angulo)} onChange={v => onChange(alterarTextoChao(form, textoSelecionado.id, { angulo: v * Math.PI / 180 }))}/></div>
              <Button size="sm" variant="outline" className="h-9" aria-label="Girar 45 graus à direita" onClick={() => onChange(girarGrupo(form, [unico], -Math.PI / 4))}><RotateCw className="h-4 w-4"/></Button>
            </div>
          </Bloco>
          <Button variant="outline" className="w-full text-destructive" onClick={pedirExclusao}><Trash2 className="mr-2 h-4 w-4"/>Excluir texto</Button>
          <p className="text-[11px] text-muted-foreground">O texto aparece pintado no chão do mapa 3D e não muda nenhum endereço.</p>
        </div>
      </aside>}
      {linhaSelecionada && unico && <aside className={`${painel(largo, "ml-auto w-80")} animate-slide-in-right`} aria-label="Propriedades da linha">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 p-3">
          <div className="flex min-w-0 items-center gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/15"><PenLine className="h-4 w-4 text-primary"/></span>
            <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Propriedades</p><p className="truncate text-sm font-semibold">Linha de {(linhaSelecionada.comprimento_cm / 100).toLocaleString("pt-BR")} m</p><p className="text-xs text-muted-foreground">Linha pintada no chão</p></div></div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Fechar propriedades" onClick={() => setSelecionados([])}><X className="h-4 w-4"/></Button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          <Bloco titulo="Linha">
            <div className="grid grid-cols-2 gap-2">
              <Campo id="linha-comprimento" nome="Comprimento" unidade="m" step={.25} min={.25} max={200} valor={linhaSelecionada.comprimento_cm / 100} onChange={v => { if (v >= .25) onChange(alterarLinhaChao(form, linhaSelecionada.id, { comprimento_cm: v * 100 })); }}/>
              <Campo id="linha-espessura" nome="Espessura" unidade="cm" min={LIMITES_ESPESSURA_LINHA.min} max={LIMITES_ESPESSURA_LINHA.max} valor={linhaSelecionada.espessura_cm} onChange={v => { if (v >= LIMITES_ESPESSURA_LINHA.min) onChange(alterarLinhaChao(form, linhaSelecionada.id, { espessura_cm: v })); }}/>
            </div>
            <CorPintura valor={linhaSelecionada.cor} onChange={cor => onChange(alterarLinhaChao(form, linhaSelecionada.id, { cor }))}/>
            <div className="flex items-center justify-between gap-2"><Label htmlFor="linha-tracejada" className="text-xs">Linha tracejada</Label><Switch id="linha-tracejada" checked={linhaSelecionada.tracejada} onCheckedChange={tracejada => onChange(alterarLinhaChao(form, linhaSelecionada.id, { tracejada }))}/></div>
          </Bloco>
          <Bloco titulo="Posição">
            <div className="grid grid-cols-2 gap-2">
              <Campo id="linha-x" nome="Horizontal" unidade="m" step={.25} min={-999} max={999} valor={linhaSelecionada.x} onChange={v => onChange(deslocarGrupo(form, [unico], v - linhaSelecionada.x, 0))}/>
              <Campo id="linha-z" nome="Vertical" unidade="m" step={.25} min={-999} max={999} valor={linhaSelecionada.z} onChange={v => onChange(deslocarGrupo(form, [unico], 0, v - linhaSelecionada.z))}/>
            </div>
            <div className="flex items-end gap-1">
              <Button size="sm" variant="outline" className="h-9" aria-label="Girar 45 graus à esquerda" onClick={() => onChange(girarGrupo(form, [unico], Math.PI / 4))}><RotateCcw className="h-4 w-4"/></Button>
              <div className="flex-1"><Campo id="linha-angulo" nome="Giro" unidade="°" min={0} max={359} valor={graus(linhaSelecionada.angulo)} onChange={v => onChange(alterarLinhaChao(form, linhaSelecionada.id, { angulo: v * Math.PI / 180 }))}/></div>
              <Button size="sm" variant="outline" className="h-9" aria-label="Girar 45 graus à direita" onClick={() => onChange(girarGrupo(form, [unico], -Math.PI / 4))}><RotateCw className="h-4 w-4"/></Button>
            </div>
          </Bloco>
          <Button variant="outline" className="w-full text-destructive" onClick={pedirExclusao}><Trash2 className="mr-2 h-4 w-4"/>Excluir linha</Button>
          <p className="text-[11px] text-muted-foreground">Para traçar outras, use Desenhar linha na barra de cima: pressione na planta e arraste até onde a linha termina.</p>
        </div>
      </aside>}
      {selecao && atual && <aside className={`${painel(largo, "ml-auto w-80")} animate-slide-in-right`} aria-label="Propriedades do objeto">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 p-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/15">{selecao.tipo === "vaga" ? (selecao.posicao < POSICAO_CHAO_FIXA_INICIAL ? <SquareDashed className="h-4 w-4 text-warning"/> : <Square className="h-4 w-4"/>) : chao ? <Grid2X2 className="h-4 w-4 text-primary"/> : <Warehouse className="h-4 w-4 text-primary"/>}</span>
            <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Propriedades</p><p className="truncate text-sm font-semibold">{selecao.tipo === "vaga" ? nomeVaga(selecao.posicao, form) : (e => `${chao ? "Rua" : "Linha"} ${e.linha} · Módulo ${e.modulo}`)(enderecoExibido(form, selecao.rua, selecao.modulo))}</p><p className="text-xs text-muted-foreground">{selecao.tipo === "vaga" ? (selecao.posicao < POSICAO_CHAO_FIXA_INICIAL ? "Vaga temporária no chão" : "Vaga fixa no chão") + (salvas.includes(selecao.posicao) ? "" : " · nova") : chao ? "Área no chão" : "Porta-paletes"}</p></div>
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Fechar propriedades" onClick={() => setSelecao(null)}><X className="h-4 w-4"/></Button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {objetoBloqueado && <p role="status" className="text-xs text-warning">{selecao.tipo === "modulo" && !chao ? "Com material: pode mover; medidas, divisórias e exclusões estão bloqueadas." : AVISO_ELEMENTO_OCUPADO}</p>}
          <Bloco titulo={selecao.tipo === "vaga" ? "Sequência" : chao ? "Rua e posições" : "Linha e posições"}>
            {selecao.tipo === "vaga" ? <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">Número da vaga</span><NumeroVaga config={form} posicao={selecao.posicao} vagas={vagas} rotulo="Número da vaga" onChange={onChange}/></div>
              : <DefinirLinha config={form} racks={[selecao]} onChange={onChange}/>}
          </Bloco>
          {selecao.tipo === "vaga" && selecao.posicao >= POSICAO_CHAO_FIXA_INICIAL && <Bloco titulo="Separação de pedidos">
            <div className="flex items-center justify-between gap-2"><Label htmlFor="vaga-separacao" className="text-xs font-normal text-muted-foreground">Vaga de separação</Label><Switch id="vaga-separacao" checked={vagaDeSeparacao(form, selecao.posicao)} onCheckedChange={v => onChange(definirVagaSeparacao(form, selecao.posicao, v))}/></div>
            <p className="text-[11px] text-muted-foreground">No picking, cada pedido recebe uma vaga de separação vazia para o material coletado.</p>
          </Bloco>}
          <fieldset disabled={!!selecao && imoveis.has(chaveObjeto(selecao))} className="min-w-0 space-y-3">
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
          {selecao.tipo === "modulo" && !objetoBloqueado && <Button variant="outline" className="w-full text-destructive" onClick={pedirExclusao}><Trash2 className="mr-2 h-4 w-4"/>{chao ? "Excluir área" : "Excluir porta-paletes"}</Button>}
          {selecao.tipo === "vaga" ? (() => { const mv = medidasVagaChao(form, selecao.posicao); const salvar = (largura_cm: number, profundidade_cm: number) => onChange(moverVagaPlanta(form, selecao.posicao, atual.x, atual.z, atual.angulo, { largura_cm, profundidade_cm })); return <>
            <Bloco titulo="Medidas da vaga"><div className="grid grid-cols-2 gap-2">
              <Campo id="vaga-largura" nome="Largura" unidade="cm" valor={Math.round(mv.largura * 100)} onChange={v => salvar(v, mv.profundidade * 100)}/>
              <Campo id="vaga-profundidade" nome="Profundidade" unidade="cm" valor={Math.round(mv.profundidade * 100)} onChange={v => salvar(mv.largura * 100, v)}/>
            </div></Bloco>
            {!objetoBloqueado && <Button variant="outline" className="w-full text-destructive" onClick={pedirExclusao}><Trash2 className="mr-2 h-4 w-4"/>Excluir vaga</Button>}
          </>; })() : <>
            <Bloco titulo={chao ? "Medidas (todas as áreas)" : "Medidas (todos os porta-paletes)"}><div className="grid grid-cols-2 gap-2">
              <Campo id="modulo-largura" disabled={medidasBloqueadas} nome="Largura" unidade="cm" valor={form.largura_modulo_cm ?? 250} onChange={v => atualizar({ largura_modulo_cm: v })}/>
              <Campo id="modulo-profundidade" disabled={medidasBloqueadas} nome="Profundidade" unidade="cm" valor={form.profundidade_modulo_cm ?? 120} onChange={v => atualizar({ profundidade_modulo_cm: v })}/>
              {chao && <Campo id="modulo-altura" disabled={medidasBloqueadas} nome="Altura pilha" unidade="cm" valor={form.altura_util_cm ?? 300} onChange={v => atualizar({ altura_util_cm: v })}/>}
            </div></Bloco>
            {!chao && <Bloco titulo="Desenho do porta-paletes">
              {!editando ? <p className="text-xs text-muted-foreground">Salve o depósito para mover, excluir ou adicionar travessas deste módulo.</p>
                : onPreviaLongarina && onRestaurarLongarinas && <ElevacaoPortaPaletes ocupado={objetoBloqueado} config={form} locais={locaisSalvos.filter(l => !ehVagaChao(l) && l.rua === selecao.rua && l.modulo === selecao.modulo)} longarinas={longarinasCena ?? longarinas} salvando={salvando} onPrevia={previaLongarina}/>}
            </Bloco>}
          </>}
          </fieldset>
        </div>
      </aside>}
      </div>
    </div>
    <DeleteConfirmDialog open={confirmarExclusao} onOpenChange={setConfirmarExclusao} title="Excluir selecionados?" description={soSinalizacao ? `${removiveisGrupo} ${removiveisGrupo === 1 ? "item de sinalização será excluído" : "itens de sinalização serão excluídos"} do desenho. Nenhum endereço muda. A exclusão vale ao salvar o depósito.` : `${removiveisGrupo} ${removiveisGrupo === 1 ? "posição sem material será excluída" : "posições sem material serão excluídas"} com seus endereços. A exclusão vale ao salvar o depósito.${selecionados.length - removiveisGrupo > 0 ? ` As outras ${selecionados.length - removiveisGrupo} selecionadas (com material, ou a última do setor) permanecem.` : ""}`} onConfirm={excluirSelecionados}/>
  </div>;
}
