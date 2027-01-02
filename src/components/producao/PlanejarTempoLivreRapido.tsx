import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { closestCenter, DndContext, DragEndEvent, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection } from "@dnd-kit/core";
import { Boxes, Check, ClipboardList, Clock, ExternalLink, Eye, Factory, GripVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Chip, duracao, mensagemErro, nomesDe, numero, sb } from "@/components/producao/comum";
import { DefinirTempoLivreDialog } from "@/components/producao/DefinirTempoLivreDialog";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { useIsMobile } from "@/hooks/use-mobile";
import { fichasDe, type AtividadeRotinaProducao, type DadosProducao, type ServicoAvulsoProducao } from "@/lib/producao/dadosProducao";
import { PRAZO_REPOSICAO_DIAS } from "@/lib/producao/geracaoAutomatica";
import { MOTIVO_QUALIDADE_MAQUINA, somarDias } from "@/lib/producao/planejamento";
import { calcularAjusteAtividade, destinoDaCessao, fimAtividadeComIntervalo, horaDeMinutos, horasDoTurno, limitesDoTurno, minutosDeHora, montarLinhaDoTempo, partesAtividade, podeAgendar, posicaoBlocoNoTurno, rotuloPapelNaOp, type BlocoAgendaVisual, type BordaAtividade, type ParteAtividade } from "@/lib/producao/agendaVisualTempoLivre";
import { capacidadeTurnoDia, estoquesMinimosAdiantaveis, pessoasDaRotinaPorSetor, setorDaAtividade, setoresDaPessoaNaRotina, type EstoqueMinimoAdiantavel, type OcupacaoPessoaDia } from "@/lib/producao/tempoLivreRotina";
import { pessoasDaProducao } from "@/lib/producao/rotinaDoDia";
import { cn } from "@/lib/utils";
import { candidatosTrocaAuxiliar, candidatosTrocaOperador, registrosTrocaOperador } from "@/lib/producao/trocaAuxiliar";

interface Props {
  dados: DadosProducao;
  dia: string;
  hoje: string;
  estabelecimentoId: string;
  usuarioId: string | null;
  /** Everyone available in the selected sector (or in the whole production when no sector is selected). */
  pessoas: OcupacaoPessoaDia[];
  setorId?: string | null;
  recarregar: () => void;
}

type Alvo = { funcionarioId: string; inicio: number };
type Edicao = { id: string; funcionarioOrigemId: string; titulo: string; funcionarioId: string; horaInicio: string; minutos: string; observacao: string; setorId: string };
type TipoInteracao = "mover" | "redimensionar";
type InteracaoAtividade = {
  tipo: TipoInteracao;
  atividade: AtividadeRotinaProducao;
  borda?: BordaAtividade;
  pointerId: number;
  xInicial: number;
  yInicial: number;
  larguraTimeline: number;
  inicioOriginal: number;
  minutosOriginal: number;
  inicio: number;
  minutos: number;
  funcionarioId: string;
};
type AoIniciarInteracao = (e: React.PointerEvent, atividade: AtividadeRotinaProducao, tipo: TipoInteracao, borda?: BordaAtividade) => void;
type AoMoverInteracao = (e: React.PointerEvent) => void;

// Only hour cells are drop targets; following the pointer keeps narrow timeline slots easy to hit.
const detectarDestinoAgenda: CollisionDetection = args => {
  const slots = args.droppableContainers.filter(container => container.data.current?.funcionarioId);
  if (!slots.length) return [];
  const filtrados = { ...args, droppableContainers: slots };
  return args.pointerCoordinates ? pointerWithin(filtrados) : closestCenter(filtrados);
};

function ServicoArrastavel({ servico, selecionado, aoSelecionar, ceder = false }: { servico: ServicoAvulsoProducao | null; selecionado: boolean; aoSelecionar: () => void; ceder?: boolean }) {
  const id = ceder ? "ceder" : servico?.id ?? "avulso";
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `servico:${id}`, data: { tipo: "servico", servicoId: id } });
  return <button ref={setNodeRef} type="button" {...attributes} {...listeners} onClick={aoSelecionar} aria-pressed={selecionado} data-testid={`servico-arrastavel-${id}`}
    className={cn("flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors", selecionado ? "border-primary bg-primary/10 text-primary" : "bg-background hover:border-primary/50 hover:bg-primary/5", isDragging && "opacity-40")} style={{ touchAction: "manipulation" }}>
    <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" />
    <span className="min-w-0 flex-1"><span className="block break-words font-medium">{ceder ? "Ceder funcionário" : servico?.nome ?? "Outra atividade"}</span><span className="block text-[11px] text-muted-foreground">{ceder ? "Outro setor · dia todo ou parte do dia" : servico ? duracao(servico.duracao_padrao_minutos) : "Digite o nome e o tempo"}</span></span>
    {selecionado && <Check className="h-3.5 w-3.5 shrink-0" />}
  </button>;
}

function AlvoHorario({ id, alvo, aoClicar, children, className, testId, style }: { id: string; alvo: Alvo; aoClicar: () => void; children?: React.ReactNode; className?: string; testId?: string; style?: React.CSSProperties }) {
  const { setNodeRef, isOver } = useDroppable({ id, data: alvo });
  return <div ref={setNodeRef} onClick={aoClicar} data-testid={testId} style={style} className={cn("min-w-0 rounded-md border border-dashed border-border/70 bg-muted/10 transition-colors", isOver && "border-primary bg-primary/15 ring-1 ring-primary/40", className)}>
    {children}
  </div>;
}

function AlcaTempoAtividade({ atividade, borda, aoIniciar, aoMover, aoTerminar, aoCancelar, emMovimento, sufixo = "" }: { atividade: AtividadeRotinaProducao; borda: BordaAtividade; aoIniciar: AoIniciarInteracao; aoMover: AoMoverInteracao; aoTerminar: AoMoverInteracao; aoCancelar: AoMoverInteracao; emMovimento: boolean; sufixo?: string }) {
  const inicio = borda === "inicio";
  return <button type="button"
    onPointerDown={e => { e.stopPropagation(); aoIniciar(e, atividade, "redimensionar", borda); }}
    onPointerMove={e => { e.stopPropagation(); aoMover(e); }}
    onPointerUp={e => { e.stopPropagation(); aoTerminar(e); }}
    onPointerCancel={e => { e.stopPropagation(); aoCancelar(e); }}
    onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}
    aria-label={inicio ? `Arrastar início de ${atividade.titulo}` : `Arrastar duração de ${atividade.titulo}`}
    title={inicio ? "Arraste para mudar o início" : "Arraste para mudar a duração"}
    data-testid={`redimensionar-${borda}-${atividade.id}${sufixo}`}
    className={cn("absolute inset-y-0 z-20 flex w-2 cursor-col-resize items-center justify-center transition-colors focus-visible:outline-none sm:w-3", destinoDaCessao(atividade.titulo) !== null ? "text-success/70 hover:bg-success/30 focus-visible:bg-success/30" : "text-info/70 hover:bg-info/30 focus-visible:bg-info/30", inicio ? "left-0" : "right-0", emMovimento && (destinoDaCessao(atividade.titulo) !== null ? "bg-success/40" : "bg-info/40"))}
    style={{ touchAction: "none" }}>
    <span className="h-3.5 w-0.5 rounded-full bg-current" />
  </button>;
}

function BlocoAtividade({ atividade, aoEditar, inicio, fim, compacto = false, aoIniciar, aoMover, aoTerminar, aoCancelar, emMovimento, parte = "unica", setorNome, emEdicao = false }: { atividade: AtividadeRotinaProducao; aoEditar: () => void; inicio?: number; fim?: number; compacto?: boolean; aoIniciar: AoIniciarInteracao; aoMover: AoMoverInteracao; aoTerminar: AoMoverInteracao; aoCancelar: AoMoverInteracao; emMovimento: boolean; parte?: ParteAtividade; setorNome: string; emEdicao?: boolean }) {
  const bloqueado = !!atividade.auxilio_id;
  const cedido = destinoDaCessao(atividade.titulo) !== null;
  const horario = inicio !== undefined && fim !== undefined ? `${horaDeMinutos(inicio)}–${horaDeMinutos(fim)} · ` : "";
  const comIntervalo = inicio !== undefined && fim !== undefined && fim - inicio > atividade.minutos;
  const sufixo = parte === "unica" ? "" : `-${parte}`;
  const minutosExibidos = parte === "unica" || inicio === undefined || fim === undefined ? atividade.minutos : Math.max(1, fim - inicio);
  const textoIntervalo = parte === "antes" ? " · continua depois" : parte === "depois" ? " · continuação" : comIntervalo ? " · continua após o intervalo" : "";
  return <div
    onPointerDown={e => aoIniciar(e, atividade, "mover")} onPointerMove={aoMover} onPointerUp={aoTerminar} onPointerCancel={aoCancelar}
    onClick={() => !bloqueado && aoEditar()} onKeyDown={e => { if (!bloqueado && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); aoEditar(); } }}
    role="button" aria-expanded={emEdicao} aria-controls={emEdicao ? "editor-atividade" : undefined} tabIndex={bloqueado ? -1 : 0} aria-label={bloqueado ? `${atividade.titulo}, serviço do auxiliar` : `Editar ${atividade.titulo}`} data-testid={`atividade-visual-${atividade.id}${sufixo}`}
    className={cn("group relative flex h-full min-h-[4.5rem] w-full min-w-0 cursor-grab flex-col justify-center overflow-hidden rounded-lg border border-l-4 text-foreground shadow-sm active:cursor-grabbing", cedido ? "border-success/40 border-l-success bg-success/15" : "border-info/30 border-l-info bg-info/5", compacto ? "px-1.5 py-1.5 text-[10px]" : "px-2.5 py-2 text-[11px]", bloqueado && "cursor-default border-warning/40 border-l-warning bg-warning/5", emMovimento && (cedido ? "z-30 ring-2 ring-success" : "z-30 ring-2 ring-info"), emEdicao && (cedido ? "ring-2 ring-inset ring-success" : "ring-2 ring-inset ring-info"))}
    style={{ touchAction: "none" }} title={`${atividade.titulo} · ${setorNome} · ${horario}${duracao(atividade.minutos)}${textoIntervalo}`}>
    <span className="flex min-w-0 items-center gap-1.5"><GripVertical className={cn("h-3.5 w-3.5 shrink-0", cedido ? "text-success" : "text-info", compacto && "hidden", bloqueado && "text-warning")} /><span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap font-semibold leading-tight text-foreground">{atividade.titulo}</span>{!bloqueado && <Pencil className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground", compacto && "hidden")} />}</span>
    <span className={cn("mt-1 block overflow-hidden text-ellipsis whitespace-nowrap leading-tight text-muted-foreground", compacto ? "text-[10px]" : "text-[11px]")}>{horario}{duracao(minutosExibidos)}{!compacto ? textoIntervalo : ""}{bloqueado ? " · auxiliar depois" : ""}</span>
    <span className="mt-1 block overflow-hidden text-ellipsis whitespace-nowrap text-[10px] leading-tight text-muted-foreground" title={setorNome}>{setorNome}</span>
    {!bloqueado && <><AlcaTempoAtividade atividade={atividade} borda="inicio" aoIniciar={aoIniciar} aoMover={aoMover} aoTerminar={aoTerminar} aoCancelar={aoCancelar} emMovimento={emMovimento} sufixo={sufixo} /><AlcaTempoAtividade atividade={atividade} borda="fim" aoIniciar={aoIniciar} aoMover={aoMover} aoTerminar={aoTerminar} aoCancelar={aoCancelar} emMovimento={emMovimento} sufixo={sufixo} /></>}
  </div>;
}

function BlocoProducao({ bloco, compacto = false, operadorCadastrado, setorNome, aoDetalhar, selecionado }: { bloco: BlocoAgendaVisual; compacto?: boolean; operadorCadastrado: boolean; setorNome: string; aoDetalhar: () => void; selecionado: boolean }) {
  const horario = `${horaDeMinutos(bloco.inicio)}–${horaDeMinutos(bloco.fim)}`;
  const numero = bloco.titulo.replace("OP nº ", "");
  const continuacao = bloco.parte === "antes" ? " · continua após o intervalo" : bloco.parte === "depois" ? " · continuação" : "";
  const papel = rotuloPapelNaOp(bloco.papel ?? "operador", operadorCadastrado);
  return <button type="button" onClick={aoDetalhar} aria-label={`Ver detalhes da OP nº ${numero}`} aria-pressed={selecionado} aria-expanded={selecionado} aria-controls={selecionado ? "detalhes-op-agenda" : undefined} data-testid={`op-visual-${bloco.id}`} className={cn("relative flex h-full min-h-[4.5rem] w-full min-w-0 flex-col justify-center overflow-hidden rounded-lg border border-primary/30 border-l-4 border-l-primary bg-primary/5 text-left text-foreground shadow-sm hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary", compacto ? "px-1 py-1.5" : "px-2.5 py-2", selecionado && "bg-primary/15")} title={`Ver detalhes · ${bloco.titulo} · ${papel} · ${setorNome} · ${bloco.detalhe} · ${horario}${continuacao}`}>
    <span className="flex min-w-0 items-center gap-1.5"><Eye className="h-3 w-3 shrink-0 text-primary" /><span className={cn("min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-bold leading-tight text-foreground", compacto ? "text-[10px]" : "text-[11px]")}>{compacto ? `OP${numero}` : `OP ${numero}`}</span></span>
    <span className={cn("mt-1 block overflow-hidden text-ellipsis whitespace-nowrap font-medium leading-tight text-muted-foreground", compacto ? "text-[9px]" : "text-[10px]")}>{horario}</span>
    <span title={papel} className={cn("mt-1 block max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded px-1 py-0.5 text-[9px] font-semibold leading-tight", bloco.papel === "auxiliar" ? operadorCadastrado ? "bg-warning/15 text-foreground" : "bg-info/10 text-foreground" : "bg-primary/10 text-foreground")}>{papel}</span>
    {!compacto && <span title={setorNome} className="mt-1 block overflow-hidden text-ellipsis whitespace-nowrap text-[10px] leading-tight text-foreground/75">{setorNome} · {bloco.detalhe}</span>}
  </button>;
}

function BlocoIntervalo({ bloco, compacto = false }: { bloco: BlocoAgendaVisual; compacto?: boolean }) {
  const horario = `${horaDeMinutos(bloco.inicio)}–${horaDeMinutos(bloco.fim)}`;
  return <div className={cn("flex h-full min-h-[4.5rem] min-w-0 flex-col justify-center overflow-hidden rounded-lg border border-dashed border-warning/50 bg-warning/10 text-foreground shadow-sm", compacto ? "px-1.5 py-1.5" : "px-2.5 py-2")} title={`Intervalo do turno · ${horario}`}>
    <div className="flex min-w-0 items-center gap-1.5">{!compacto && <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-warning/15 text-warning"><Clock className="h-3.5 w-3.5" /></span>}<span className={cn("min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-semibold leading-tight", compacto ? "text-[10px]" : "text-[11px]")}>Intervalo</span></div>
    <span className={cn("mt-1 block overflow-hidden text-ellipsis whitespace-nowrap font-medium leading-tight text-muted-foreground", compacto ? "text-[9px]" : "text-[10px]")}>{horario}</span>
  </div>;
}

/** Visual, drag-and-drop day planner for every available employee in the selected production sector. */
export function PlanejarTempoLivreRapido({ dados, dia, hoje, estabelecimentoId, usuarioId, pessoas, setorId = null, recarregar }: Props) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const operadoresCadastrados = useMemo(() => new Set([
    ...dados.operadores.map(p => p.id),
    ...(dados.funcionarios ?? []).filter(p => p.operador_maquina).map(p => p.id),
    ...(dados.ajudantes ?? []).filter(p => p.operador_maquina).map(p => p.id),
  ]), [dados]);
  const mobile = useIsMobile();
  const servicosAtivos = useMemo(() => (dados.servicosAvulsos ?? []).filter(s => s.ativo), [dados.servicosAvulsos]);
  const adiantaveis = useMemo(() => estoquesMinimosAdiantaveis(dados), [dados]);
  const fichas = useMemo(() => fichasDe(dados), [dados]);
  const [modo, setModo] = useState<"agenda" | "minimo" | "ordem">("agenda");
  const [servicoEscolhido, setServicoEscolhido] = useState<string | null>(null);
  const [setorVisual, setSetorVisual] = useState(setorId ?? "todos");
  const [setorDestino, setSetorDestino] = useState(setorId ?? "");
  useEffect(() => { setSetorVisual(setorId ?? "todos"); if (setorId) setSetorDestino(setorId); }, [setorId]);
  const [nova, setNova] = useState<{ funcionarioId: string; horaInicio: string; servicoInicial?: string } | null>(null);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [opSelecionada, setOpSelecionada] = useState<(BlocoAgendaVisual & { funcionarioOrigemId: string }) | null>(null);
  const [trocaAuxiliar, setTrocaAuxiliar] = useState<{ anterior: string; novo: string } | null>(null);
  const [trocaOperador, setTrocaOperador] = useState<{ anterior: string; novo: string } | null>(null);
  useEffect(() => { setTrocaAuxiliar(null); setTrocaOperador(null); }, [opSelecionada]);
  const painelOpRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setOpSelecionada(null); }, [dia]);
  useEffect(() => { if (opSelecionada) painelOpRef.current?.scrollIntoView({ block: "nearest" }); }, [opSelecionada]);
  const [excluir, setExcluir] = useState<AtividadeRotinaProducao | null>(null);
  const [quantidades, setQuantidades] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [arrastando, setArrastando] = useState("");
  const [interacao, setInteracao] = useState<InteracaoAtividade | null>(null);
  const interacaoRef = useRef<InteracaoAtividade | null>(null);
  const ignorarCliqueRef = useRef(false);
  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
  );

  const pessoasVisuais = useMemo(() => {
    // In the opening wizard, also show production people who are not linked to a machine yet.
    if (setorId) return pessoas;
    const existentes = new Set(pessoas.map(p => p.id));
    const ausentes = new Set(dados.faltas.filter(f => f.data === dia).map(f => f.funcionario_id));
    const capacidade = pessoas[0]?.capacidade ?? capacidadeTurnoDia(dados.config, dia);
    const extras = pessoasDaProducao(dados).filter(p => !existentes.has(p.id) && !ausentes.has(p.id)).map(p => ({
      id: p.id, itensProducao: [], minutosProducao: 0, atividades: [], minutosAvulsos: 0, capacidade, minutosLivres: capacidade, livreAPartirDe: null,
    }));
    return [...pessoas, ...extras];
  }, [pessoas, dados, dia, setorId]);
  const totalMinutosLivres = pessoasVisuais.reduce((s, p) => s + p.minutosLivres, 0);
  const horas = useMemo(() => horasDoTurno(dados.config), [dados.config]);
  const limites = useMemo(() => limitesDoTurno(dados.config), [dados.config]);
  const linhas = useMemo(() => new Map(pessoasVisuais.map(p => [p.id, montarLinhaDoTempo(p, dados.config, nomes.maquina)])), [pessoasVisuais, dados.config, nomes]);
  const setores = dados.setores ?? [];
  const nomeSetor = (id?: string | null) => setores.find(s => s.id === id)?.nome ?? "Sem setor definido";
  const pessoasExibidas = pessoasDaRotinaPorSetor(pessoasVisuais, dados, setorVisual);
  const servicoAtual = servicosAtivos.find(s => s.id === servicoEscolhido);
  const destinoAtual = setorDaAtividade(setorDestino, servicoAtual?.setor_id, setorVisual, setores);
  const itemOp = opSelecionada?.itemProducao;
  const ordemOp = dados.ordens.find(o => o.id === itemOp?.ordemId);
  const candidatosAuxiliar = itemOp && trocaAuxiliar ? candidatosTrocaAuxiliar(dados, pessoasVisuais, itemOp, dia, trocaAuxiliar.anterior) : [];
  const candidatosOperador = itemOp && trocaOperador ? candidatosTrocaOperador(dados, pessoasVisuais, itemOp, dia, trocaOperador.anterior) : [];
  const salvarOperador = async () => {
    if (!itemOp || !trocaOperador || !itemOp.equipe?.includes(trocaOperador.anterior) || !candidatosOperador.some(p => p.id === trocaOperador.novo)) return toast.error("Escolha um operador habilitado e disponível");
    setSalvando(true);
    try {
      const registros = registrosTrocaOperador(dados, itemOp, dia, estabelecimentoId, trocaOperador.anterior, trocaOperador.novo, () => crypto.randomUUID());
      const { error } = await sb.from("producao_escala_dia").upsert(registros, { onConflict: "id" });
      if (error) throw error;
      toast.success("Operador alterado para as OPs desta máquina no dia");
      setTrocaOperador(null); setOpSelecionada(null); recarregar();
    } catch (error) { toast.error(mensagemErro(error, "Não foi possível trocar o operador")); }
    finally { setSalvando(false); }
  };
  const salvarAuxiliar = async () => {
    if (!itemOp || !trocaAuxiliar || !candidatosAuxiliar.some(p => p.id === trocaAuxiliar.novo)) return toast.error("Escolha um auxiliar disponível do setor produtivo");
    const anterior = (dados.escala ?? []).find(e => e.data === dia && e.maquina_id === itemOp.maquinaId && e.funcionario_id === trocaAuxiliar.anterior && e.papel === "extra");
    const registro = { estabelecimento_id: estabelecimentoId, data: dia, maquina_id: itemOp.maquinaId, funcionario_id: trocaAuxiliar.novo, papel: "extra" };
    setSalvando(true);
    try {
      const consulta = sb.from("producao_escala_dia");
      const { error } = anterior ? await consulta.update(registro).eq("id", anterior.id) : await consulta.upsert(registro, { onConflict: "funcionario_id,data" });
      if (error) throw error;
      toast.success("Auxiliar alterado para as OPs desta máquina no dia");
      setTrocaAuxiliar(null); setOpSelecionada(null); recarregar();
    } catch (error) { toast.error(mensagemErro(error, "Não foi possível trocar o auxiliar")); }
    finally { setSalvando(false); }
  };

  const erroEncaixe = (resultado: ReturnType<typeof podeAgendar>) => {
    if (resultado.ok || !("motivo" in resultado)) return;
    toast.error(`${resultado.motivo}${resultado.sugestao ? ` Próximo horário livre: ${resultado.sugestao}.` : ""}`);
  };
  const abrirNova = (pessoa: OcupacaoPessoaDia, inicio?: number, servicoInicial?: string) => setNova({ funcionarioId: pessoa.id, horaInicio: horaDeMinutos(inicio ?? minutosDeHora(pessoa.livreAPartirDe) ?? limites.inicio), servicoInicial });
  const clicarHorario = (pessoa: OcupacaoPessoaDia, inicio: number) => {
    if (!servicoEscolhido) return;
    if (servicoEscolhido === "avulso" || servicoEscolhido === "ceder") return abrirNova(pessoa, inicio, servicoEscolhido);
    void criarServico(servicoEscolhido, pessoa, inicio);
  };

  const criarServico = async (servicoId: string, pessoa: OcupacaoPessoaDia, inicio: number) => {
    const servico = servicosAtivos.find(s => s.id === servicoId);
    if (!servico || salvando) return;
    const resultado = podeAgendar(pessoa, dados.config, inicio, servico.duracao_padrao_minutos);
    if (!resultado.ok) return erroEncaixe(resultado);
    const destino = setorDaAtividade(setorDestino, servico.setor_id, setorVisual, setores);
    if (setores.length && !destino) return toast.error("Escolha o setor da nova atividade antes de colocá-la na agenda");
    setSalvando(true);
    const { error } = await sb.from("producao_rotina_atividades").insert({
      estabelecimento_id: estabelecimentoId, data: dia, funcionario_id: pessoa.id, servico_id: servico.id, titulo: servico.nome,
      setor_id: destino, minutos: servico.duracao_padrao_minutos, hora_inicio: horaDeMinutos(inicio), observacao: null, criado_por: usuarioId,
    });
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar a atividade na rotina"));
    toast.success(`${servico.nome} definido para ${nomes.pessoa(pessoa.id)} às ${horaDeMinutos(inicio)}`);
    setServicoEscolhido(null);
    recarregar();
  };

  const moverAtividade = async (atividade: AtividadeRotinaProducao, alvo: Alvo) => {
    const pessoa = pessoasVisuais.find(p => p.id === alvo.funcionarioId);
    if (!pessoa || atividade.auxilio_id || salvando) return;
    const resultado = podeAgendar(pessoa, dados.config, alvo.inicio, atividade.minutos, atividade.id);
    if (!resultado.ok) return erroEncaixe(resultado);
    setSalvando(true);
    const { error } = await sb.from("producao_rotina_atividades").update({ funcionario_id: alvo.funcionarioId, hora_inicio: horaDeMinutos(alvo.inicio) }).eq("id", atividade.id);
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível mover a atividade"));
    toast.success(`${atividade.titulo} movido para ${nomes.pessoa(alvo.funcionarioId)} às ${horaDeMinutos(alvo.inicio)}`);
    recarregar();
  };

  const ajustarTempoPorArraste = async (atividade: AtividadeRotinaProducao, borda: BordaAtividade, deslocamentoMinutos: number) => {
    const pessoa = pessoasVisuais.find(p => p.id === atividade.funcionario_id);
    const bloco = pessoa ? linhas.get(pessoa.id)?.blocos.find(b => b.id === `atividade:${atividade.id}`) : null;
    if (!pessoa || !bloco || atividade.auxilio_id || salvando) return;
    const ajuste = calcularAjusteAtividade(bloco.inicio, bloco.inicio + Math.max(1, Math.round(atividade.minutos)), borda, deslocamentoMinutos);
    if (ajuste.inicio === bloco.inicio && ajuste.minutos === Math.max(1, Math.round(atividade.minutos))) return;
    const resultado = podeAgendar(pessoa, dados.config, ajuste.inicio, ajuste.minutos, atividade.id);
    if (!resultado.ok) return erroEncaixe(resultado);
    setSalvando(true);
    const { error } = await sb.from("producao_rotina_atividades").update({ hora_inicio: horaDeMinutos(ajuste.inicio), minutos: ajuste.minutos }).eq("id", atividade.id);
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível ajustar o tempo da atividade"));
    toast.success(`${atividade.titulo}: ${horaDeMinutos(ajuste.inicio)} às ${horaDeMinutos(ajuste.inicio + ajuste.minutos)}`);
    recarregar();
  };

  const atualizarInteracao = (proxima: InteracaoAtividade) => {
    interacaoRef.current = proxima;
    setInteracao(proxima);
  };

  const iniciarInteracao = (e: React.PointerEvent, atividade: AtividadeRotinaProducao, tipo: TipoInteracao, borda?: BordaAtividade) => {
    if (atividade.auxilio_id || salvando) return;
    e.stopPropagation();
    e.preventDefault();
    const elemento = e.currentTarget as HTMLElement;
    const timeline = elemento.closest("[data-agenda-timeline]") as HTMLElement | null;
    const larguraTimeline = timeline?.getBoundingClientRect().width ?? 0;
    const bloco = linhas.get(atividade.funcionario_id)?.blocos.find(b => b.id === `atividade:${atividade.id}`);
    if (!bloco || larguraTimeline <= 0) return;
    elemento.setPointerCapture?.(e.pointerId);
    ignorarCliqueRef.current = false;
    const inicio = bloco.inicio, minutos = Math.max(1, Math.round(atividade.minutos));
    atualizarInteracao({ tipo, atividade, borda, pointerId: e.pointerId, xInicial: e.clientX, yInicial: e.clientY, larguraTimeline, inicioOriginal: inicio, minutosOriginal: minutos, inicio, minutos, funcionarioId: atividade.funcionario_id });
  };

  const moverInteracao = (e: React.PointerEvent) => {
    const atual = interacaoRef.current;
    if (!atual || e.pointerId !== atual.pointerId) return;
    if (Math.abs(e.clientX - atual.xInicial) > 4 || Math.abs(e.clientY - atual.yInicial) > 4) ignorarCliqueRef.current = true;
    const deslocamento = ((e.clientX - atual.xInicial) / atual.larguraTimeline) * (limites.fim - limites.inicio);
    if (atual.tipo === "redimensionar" && atual.borda) {
      const ajuste = calcularAjusteAtividade(atual.inicioOriginal, atual.inicioOriginal + atual.minutosOriginal, atual.borda, deslocamento);
      atualizarInteracao({ ...atual, inicio: ajuste.inicio, minutos: ajuste.minutos });
      return;
    }
    const destino = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-agenda-timeline]") as HTMLElement | null;
    const funcionarioId = destino?.getAttribute("data-agenda-timeline") || atual.funcionarioId;
    const inicioLivre = Math.round((atual.inicioOriginal + deslocamento) / 15) * 15;
    const pausa = limites.intervalo;
    let inicio = pausa && inicioLivre >= pausa.inicio && inicioLivre < pausa.fim ? pausa.fim : inicioLivre;
    let inicioMaximo = Math.max(limites.inicio, limites.fim - atual.minutosOriginal);
    while (inicioMaximo > limites.inicio && fimAtividadeComIntervalo(inicioMaximo, atual.minutosOriginal, limites) > limites.fim) inicioMaximo -= 15;
    inicio = Math.max(limites.inicio, Math.min(inicioMaximo, inicio));
    atualizarInteracao({ ...atual, funcionarioId, inicio });
  };

  const terminarInteracao = (e: React.PointerEvent) => {
    const atual = interacaoRef.current;
    if (!atual || e.pointerId !== atual.pointerId) return;
    interacaoRef.current = null;
    setInteracao(null);
    if (atual.tipo === "mover") {
      void moverAtividade(atual.atividade, { funcionarioId: atual.funcionarioId, inicio: atual.inicio });
    } else if (atual.borda) {
      const deslocamento = atual.borda === "inicio" ? atual.inicio - atual.inicioOriginal : atual.inicio + atual.minutos - atual.inicioOriginal - atual.minutosOriginal;
      void ajustarTempoPorArraste(atual.atividade, atual.borda, deslocamento);
    }
  };

  const cancelarInteracao = (e: React.PointerEvent) => {
    if (interacaoRef.current?.pointerId !== e.pointerId) return;
    interacaoRef.current = null;
    setInteracao(null);
  };

  const aoTerminarArraste = (event: DragEndEvent) => {
    setArrastando("");
    const origem = event.active.data.current as { tipo?: string; servicoId?: string } | undefined;
    const alvo = event.over?.data.current as Alvo | undefined;
    if (!alvo || origem?.tipo !== "servico" || !origem.servicoId) return;
    const pessoa = pessoasVisuais.find(p => p.id === alvo.funcionarioId);
    if (!pessoa) return;
    if (origem.servicoId === "avulso" || origem.servicoId === "ceder") abrirNova(pessoa, alvo.inicio, origem.servicoId);
    else void criarServico(origem.servicoId, pessoa, alvo.inicio);
  };

  const abrirEdicao = (atividade: AtividadeRotinaProducao) => {
    if (ignorarCliqueRef.current) { ignorarCliqueRef.current = false; return; }
    if (atividade.auxilio_id) return;
    const pessoa = pessoasVisuais.find(p => p.id === atividade.funcionario_id);
    const bloco = pessoa ? linhas.get(pessoa.id)?.blocos.find(b => b.id === `atividade:${atividade.id}`) : null;
    setEdicao({ id: atividade.id, funcionarioOrigemId: atividade.funcionario_id, titulo: atividade.titulo, funcionarioId: atividade.funcionario_id, horaInicio: horaDeMinutos(bloco?.inicio ?? minutosDeHora(atividade.hora_inicio) ?? limites.inicio), minutos: String(atividade.minutos), observacao: atividade.observacao ?? "", setorId: atividade.setor_id ?? "" });
  };

  const salvarEdicao = async () => {
    if (!edicao || salvando) return;
    const pessoa = pessoasVisuais.find(p => p.id === edicao.funcionarioId);
    const inicio = minutosDeHora(edicao.horaInicio), minutos = Math.round(Number(edicao.minutos));
    if (!pessoa || !edicao.titulo.trim()) return toast.error("Informe o nome e o funcionário da atividade");
    if (!Number.isFinite(minutos) || minutos <= 0 || minutos > 1440) return toast.error("Informe uma duração entre 1 e 1440 minutos");
    const resultado = podeAgendar(pessoa, dados.config, inicio, minutos, edicao.id);
    if (!resultado.ok) return erroEncaixe(resultado);
    const destino = setorDaAtividade(edicao.setorId, null, null, setores);
    if (destinoDaCessao(edicao.titulo) !== null && !destinoDaCessao(edicao.titulo)?.trim()) return toast.error("Informe o setor não produtivo de destino");
    if (destinoDaCessao(edicao.titulo) === null && setores.length && !destino) return toast.error("Escolha o setor da atividade");
    setSalvando(true);
    const { error } = await sb.from("producao_rotina_atividades").update({ titulo: edicao.titulo.trim(), funcionario_id: edicao.funcionarioId, hora_inicio: horaDeMinutos(inicio!), minutos, setor_id: destinoDaCessao(edicao.titulo) !== null ? null : destino, observacao: edicao.observacao.trim() || null }).eq("id", edicao.id);
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar os ajustes"));
    toast.success("Atividade ajustada na agenda");
    setEdicao(null);
    recarregar();
  };

  const removerAtividade = async () => {
    if (!excluir || salvando) return;
    setSalvando(true);
    const { error } = await sb.from("producao_rotina_atividades").delete().eq("id", excluir.id);
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível remover a atividade"));
    toast.success("Atividade removida da rotina");
    setExcluir(null); setEdicao(null); recarregar();
  };

  const adiantar = async (item: EstoqueMinimoAdiantavel) => {
    const chave = `${item.produtoId}:${item.unidadeId}`;
    const quantidade = numero(quantidades[chave] ?? String(item.sugerido));
    if (!(quantidade > 0)) return toast.error("Informe uma quantidade maior que zero");
    setSalvando(true);
    const prazo = somarDias(hoje, PRAZO_REPOSICAO_DIAS);
    const { error } = await sb.from("producao_ordens").insert({
      estabelecimento_id: estabelecimentoId, produto_id: item.produtoId, quantidade, data_prevista: prazo, data_necessaria: prazo,
      motivo: "reposicao_estoque", motivo_detalhe: `${item.detalhe} · adiantado na rotina do dia`, reposicao_unidade_id: item.unidadeId,
      unidade_id: fichas[item.produtoId]?.unidade_id ?? null, observacoes: "Reposição de estoque mínimo adiantada para ocupar tempo livre na Rotina do Dia", usuario_id: usuarioId,
    });
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível criar a ordem de reposição"));
    toast.success(`Ordem criada para ${nomes.produto(item.produtoId)} — recalculando a rotina`);
    recarregar();
  };

  return <section className="min-w-0 space-y-3 rounded-xl border border-primary/30 bg-card p-3 shadow-sm" data-testid="planejar-tempo-livre-rapido">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><Clock className="h-4 w-4" /></span>
        <div className="min-w-0"><h2 className="text-sm font-semibold text-foreground">Agenda visual do tempo livre</h2><p className="text-xs text-muted-foreground">{pessoasVisuais.length} funcionário(s) · {duracao(totalMinutosLivres)} livre(s) · arraste o cartão para mudar o horário e as bordas para ajustar o tempo</p></div>
      </div>
      <Button size="sm" variant="outline" className="h-8 text-xs" asChild><Link to="/producao/servicos">Cadastrar serviços<ExternalLink className="ml-1 h-3.5 w-3.5" /></Link></Button>
    </div>

    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
      <button type="button" onClick={() => setModo("agenda")} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium", modo === "agenda" ? "border-primary bg-primary/10 text-primary" : "bg-muted/30 hover:bg-muted/60")}><ClipboardList className="h-4 w-4 shrink-0" />1. Serviços e horários</button>
      <button type="button" onClick={() => setModo("minimo")} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium", modo === "minimo" ? "border-primary bg-primary/10 text-primary" : "bg-muted/30 hover:bg-muted/60")}><Boxes className="h-4 w-4 shrink-0" />2. Adiantar estoque mínimo ({adiantaveis.length})</button>
      <button type="button" onClick={() => setModo("ordem")} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium", modo === "ordem" ? "border-primary bg-primary/10 text-primary" : "bg-muted/30 hover:bg-muted/60")}><Factory className="h-4 w-4 shrink-0" />3. Lançar Nova Ordem</button>
    </div>

    {modo === "minimo" && <div className="space-y-2 rounded-lg border bg-muted/20 p-2.5">
      {!adiantaveis.length ? <p className="py-2 text-center text-xs text-muted-foreground">Todos os produtos abaixo do estoque mínimo já possuem ordem ou atingiram o limite automático.</p> : <div className="grid gap-2 sm:grid-cols-2">{adiantaveis.map(item => {
        const chave = `${item.produtoId}:${item.unidadeId}`, un = dados.produzidos.find(p => p.id === item.produtoId)?.unidade ?? "un";
        return <div key={chave} className="space-y-1.5 rounded-lg border bg-background p-2.5"><div className="flex items-start justify-between gap-1.5"><div className="min-w-0 flex-1"><p className="break-words text-xs font-semibold">{nomes.produto(item.produtoId)}</p><p className="text-[11px] text-muted-foreground">{nomes.unidade(item.unidadeId)} · {item.detalhe}</p></div><Chip tom="aviso">{item.percentualAtual}%</Chip></div><div className="flex items-center gap-1.5"><Input className="h-8 w-24 text-xs" inputMode="decimal" aria-label={`Quantidade de ${nomes.produto(item.produtoId)}`} value={quantidades[chave] ?? String(item.sugerido)} onChange={e => setQuantidades(q => ({ ...q, [chave]: e.target.value }))} /><Button size="sm" className="h-8 flex-1 text-xs" disabled={salvando} onClick={() => adiantar(item)}><Plus className="mr-1 h-3.5 w-3.5" />Adiantar ({qtd(numero(quantidades[chave] ?? String(item.sugerido)) || item.sugerido)} {un})</Button></div></div>;
      })}</div>}
    </div>}

    {modo === "ordem" && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3"><p className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">Crie uma <b>Nova Ordem</b> para produzir um item avulso. Assim que salvar, o planejamento encaixa automaticamente no turno livre.</p><Button size="sm" asChild><Link to="/producao/encarregado?aba=producao&novo=1"><Plus className="mr-1 h-4 w-4" />Abrir Nova Ordem</Link></Button></div>}

    {modo === "agenda" && <>
      <DndContext sensors={sensores} collisionDetection={detectarDestinoAgenda} onDragStart={e => { const d = e.active.data.current as any; setArrastando(d?.servicoId === "ceder" ? "Ceder funcionário" : d?.servicoId === "avulso" ? "Outra atividade" : servicosAtivos.find(s => s.id === d?.servicoId)?.nome ?? "Atividade"); }} onDragCancel={() => setArrastando("")} onDragEnd={aoTerminarArraste}>
      <div className="space-y-2 rounded-lg border bg-muted/20 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1"><p className="text-xs font-medium">Arraste um serviço para a agenda <span className="font-normal text-muted-foreground">ou toque nele e depois no horário</span></p>{servicoEscolhido && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setServicoEscolhido(null)}><X className="mr-1 h-3 w-3" />Limpar seleção</Button>}</div>
        {!!setores.length && <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-medium">Setor da nova atividade</span><Select value={destinoAtual ?? "escolher"} onValueChange={v => setSetorDestino(v === "escolher" ? "" : v)}><SelectTrigger aria-label="Setor da nova atividade" className="h-8 w-full bg-background text-xs sm:w-64"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="escolher">Escolha o setor</SelectItem>{setores.map(s => <SelectItem key={s.id} value={s.id}>{s.nome}</SelectItem>)}</SelectContent></Select><p className="text-[11px] text-muted-foreground">O setor vale para este serviço, não limita o funcionário.</p></div>}
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">{servicosAtivos.map(s => <ServicoArrastavel key={s.id} servico={s} selecionado={servicoEscolhido === s.id} aoSelecionar={() => setServicoEscolhido(servicoEscolhido === s.id ? null : s.id)} />)}<ServicoArrastavel servico={null} selecionado={servicoEscolhido === "avulso"} aoSelecionar={() => setServicoEscolhido(servicoEscolhido === "avulso" ? null : "avulso")} /><ServicoArrastavel servico={null} ceder selecionado={servicoEscolhido === "ceder"} aoSelecionar={() => setServicoEscolhido(servicoEscolhido === "ceder" ? null : "ceder")} /></div>
        {!servicosAtivos.length && <p className="text-[11px] text-muted-foreground">Nenhum serviço cadastrado ainda. Use “Outra atividade” para digitar uma agora.</p>}
      </div>



      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground"><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-primary/60" />Produção</span><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-info/60" />Atividade avulsa</span><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-success/60" />Cedido para outro setor</span><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-warning/60" />Intervalo</span><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-border" />Horário livre</span></div>
        {!!setores.length && <div className="space-y-1.5 rounded-lg border bg-muted/20 p-2"><div className="flex flex-wrap gap-1" role="group" aria-label="Setores da agenda">{[{ id: "todos", nome: "Todos os setores" }, ...setores, { id: "sem-setor", nome: "Sem setor definido" }].map(s => <Button key={s.id} size="sm" variant={setorVisual === s.id ? "default" : "outline"} aria-pressed={setorVisual === s.id} className="h-7 max-w-full text-xs" onClick={() => { setSetorVisual(s.id); if (setores.some(setor => setor.id === s.id)) setSetorDestino(s.id); }}><span className="truncate">{s.nome}</span><span className="ml-1">({pessoasDaRotinaPorSetor(pessoasVisuais, dados, s.id).length})</span></Button>)}</div><p className="text-[11px] text-muted-foreground">Uma linha por funcionário. O trabalho nos demais setores continua visível e descontado do tempo livre.</p></div>}
        <div className="space-y-2" data-testid="agenda-visual-pessoas">
          {pessoasExibidas.map(p => {
            const linha = linhas.get(p.id)!;
            const operadorCadastrado = operadoresCadastrados.has(p.id);
            const papeis = [...new Set(linha.blocos.filter(b => b.tipo === "producao").map(b => rotuloPapelNaOp(b.papel ?? "operador", operadorCadastrado)))];
            const totalSlots = Math.max(1, Math.ceil((limites.fim - limites.inicio) / 15));
            let blocos = linha.blocos;
            if (interacao) {
              const id = `atividade:${interacao.atividade.id}`;
              blocos = blocos.filter(b => b.id !== id);
              if (interacao.funcionarioId === p.id) {
                const original = linhas.get(interacao.atividade.funcionario_id)?.blocos.find(b => b.id === id);
                if (original) blocos = [...blocos, { ...original, inicio: interacao.inicio, fim: fimAtividadeComIntervalo(interacao.inicio, interacao.minutos, limites), atividade: { ...interacao.atividade, funcionario_id: interacao.funcionarioId, hora_inicio: horaDeMinutos(interacao.inicio), minutos: interacao.minutos } }];
              }
              blocos = [...blocos].sort((a, b) => a.inicio - b.inicio || a.tipo.localeCompare(b.tipo));
            }
            return <section key={p.id} className="min-w-0 rounded-lg border bg-background p-2" data-testid={`agenda-visual-pessoa-${p.id}`}>
              <div className="grid min-w-0 grid-cols-[7rem_minmax(0,1fr)] items-stretch gap-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
                <div className="flex min-w-0 flex-col justify-center gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><ClipboardList className="h-3.5 w-3.5" /></span><h3 className="min-w-0 break-words text-xs font-semibold leading-tight">{nomes.pessoa(p.id)}</h3></div>
                  {papeis.map(papel => <span key={papel} title={papel} className={cn("block max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-semibold", papel === "Operador como auxiliar" ? "bg-warning/15 text-foreground" : papel === "Auxiliar" ? "bg-info/10 text-foreground" : "bg-primary/10 text-foreground")}>{papel}</span>)}
                  <p className="truncate text-[10px] text-muted-foreground" title={setoresDaPessoaNaRotina(p, dados).map(nomeSetor).join(" · ") || "Sem setor definido"}>{setoresDaPessoaNaRotina(p, dados).map(nomeSetor).join(" · ") || "Sem setor definido"}</p>
                  <p className="text-[10px] leading-tight text-muted-foreground">{p.minutosLivres > 0 ? `${duracao(p.minutosLivres)} livre(s)` : "Turno completo"}{p.minutosProducao ? ` · ${duracao(p.minutosProducao)} de produção` : ""}</p>
                  <div className="flex flex-wrap items-center gap-1"><Chip tom={p.minutosLivres > 0 ? "aviso" : "bom"}>{p.minutosLivres > 0 ? "Tem espaço" : "Ocupado"}</Chip>{p.minutosLivres > 0 && <Button size="sm" variant="outline" className="h-7 px-1.5 text-[10px]" onClick={() => abrirNova(p)}><Plus className="mr-0.5 h-3 w-3" />Adicionar</Button>}</div>
                  {mobile && !!linha.blocos.length && <div className="space-y-0.5 border-t border-border/60 pt-1 text-[9px] leading-tight text-muted-foreground" data-testid={`resumo-mobile-${p.id}`}>{blocos.flatMap(b => {
                    const partes = b.tipo === "atividade" && b.atividade ? partesAtividade(b.inicio, b.atividade.minutos, limites) : [{ inicio: b.inicio, fim: b.fim, parte: b.parte ?? "unica" }];
                    return partes.map(parte => {
                      const texto = `${b.tipo === "atividade" ? `${b.atividade?.titulo} · ${destinoDaCessao(b.atividade?.titulo ?? "") !== null ? "Fora da produção" : nomeSetor(b.atividade?.setor_id)}` : b.tipo === "producao" ? `${b.titulo} · ${rotuloPapelNaOp(b.papel ?? "operador", operadorCadastrado)} · ${b.detalhe} · ${nomes.setor(b.maquinaId)?.nome ?? "Sem setor definido"}` : "Intervalo"} · ${horaDeMinutos(parte.inicio)}–${horaDeMinutos(parte.fim)}${parte.parte === "antes" ? " · continua depois" : parte.parte === "depois" ? " · continuação" : ""}`;
                      return b.tipo === "atividade" && b.atividade && !b.atividade.auxilio_id
                        ? <button key={`resumo-${b.id}-${parte.parte}`} type="button" data-testid={`editar-resumo-${b.atividade.id}-${parte.parte}`} onClick={() => abrirEdicao(b.atividade!)} className="block w-full rounded border border-border/60 px-1 py-1.5 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"><Pencil className="mr-1 inline h-3 w-3" />{texto}</button>
                        : <p key={`resumo-${b.id}-${parte.parte}`} className="break-words">{texto}</p>;
                    });
                  })}</div>}
                </div>
                <div className="grid min-w-0 overflow-hidden rounded-md border border-border/70" style={{ gridTemplateColumns: `repeat(${totalSlots}, minmax(0, 1fr))`, gridTemplateRows: "1.5rem minmax(4.5rem, auto)" }} data-agenda-timeline={p.id} data-testid={`agenda-timeline-${p.id}`}>
                  {horas.map(h => {
                    const inicioGrade = Math.max(0, Math.floor((h - limites.inicio) / 15));
                    const fimGrade = Math.min(totalSlots, Math.ceil((Math.min(h + 60, limites.fim) - limites.inicio) / 15));
                    return <AlvoHorario key={h} id={`d:slot:${p.id}:${h}`} alvo={{ funcionarioId: p.id, inicio: h }} aoClicar={() => clicarHorario(p, h)} testId={`slot-${p.id}-${h}`} style={{ gridColumn: `${inicioGrade + 1} / span ${Math.max(1, fimGrade - inicioGrade)}`, gridRow: "1 / span 2" }} className="h-full min-h-[6rem] rounded-none border-0 border-r border-dashed border-border/70 last:border-r-0"><p className="whitespace-nowrap px-0.5 pt-1 text-[9px] font-medium leading-none text-muted-foreground sm:px-1 sm:text-[10px]" title={horaDeMinutos(h)}>{mobile ? `${horaDeMinutos(h).slice(0, 2)}h` : horaDeMinutos(h)}</p></AlvoHorario>;
                  })}
                  {blocos.map(b => {
                    const posicao = posicaoBlocoNoTurno(b.inicio, b.fim, limites);
                    const style = { gridColumn: "1 / -1", gridRow: 2, marginLeft: `${posicao.esquerda}%`, width: `${posicao.largura}%` };
                    if (b.tipo === "atividade" && b.atividade) return partesAtividade(b.inicio, b.atividade.minutos, limites).map(parte => {
                      const posicaoParte = posicaoBlocoNoTurno(parte.inicio, parte.fim, limites);
                      return <div key={`${b.id}-${parte.parte}`} className="z-10 min-w-0 self-stretch overflow-hidden py-0.5" style={{ gridColumn: "1 / -1", gridRow: 2, marginLeft: `${posicaoParte.esquerda}%`, width: `${posicaoParte.largura}%` }}><BlocoAtividade atividade={b.atividade!} emEdicao={edicao?.id === b.atividade!.id} inicio={parte.inicio} fim={parte.fim} parte={parte.parte} setorNome={destinoDaCessao(b.atividade!.titulo) !== null ? "Fora da produção" : nomeSetor(b.atividade!.setor_id)} aoEditar={() => abrirEdicao(b.atividade!)} compacto={mobile} aoIniciar={iniciarInteracao} aoMover={moverInteracao} aoTerminar={terminarInteracao} aoCancelar={cancelarInteracao} emMovimento={interacao?.atividade.id === b.atividade!.id} /></div>;
                    });
                    return <div key={b.id} data-testid={`posicao-${b.tipo}-${b.id}`} className="z-10 min-w-0 self-stretch overflow-hidden py-0.5" style={style}>{b.tipo === "producao" ? <BlocoProducao bloco={b} compacto={mobile || b.fim - b.inicio < 90} operadorCadastrado={operadorCadastrado} setorNome={nomes.setor(b.maquinaId)?.nome ?? "Sem setor definido"} aoDetalhar={() => setOpSelecionada({ ...b, funcionarioOrigemId: p.id })} selecionado={opSelecionada?.funcionarioOrigemId === p.id && opSelecionada?.itemProducao === b.itemProducao} /> : <BlocoIntervalo bloco={b} compacto={mobile || b.fim - b.inicio < 90} />}</div>;
                  })}
                </div>
      {edicao?.funcionarioOrigemId === p.id && <div className={cn("col-span-2 min-w-0 space-y-2 rounded-lg border p-2.5 sm:col-span-1 sm:col-start-2", destinoDaCessao(edicao.titulo) !== null ? "border-success/40 bg-success/10" : "border-info/40 bg-info/5")} id="editor-atividade" data-testid="editor-atividade">
        <div className="flex items-center gap-2"><Pencil className="h-4 w-4 shrink-0 text-info" /><p className="min-w-0 flex-1 truncate text-xs font-semibold" title={edicao.titulo}>Editar: {edicao.titulo}</p><Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Fechar edição" onClick={() => setEdicao(null)}><X className="h-3.5 w-3.5" /></Button></div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Input aria-label={destinoDaCessao(edicao.titulo) !== null ? "Setor não produtivo de destino" : "Nome da atividade"} className="h-8 bg-background text-xs" value={destinoDaCessao(edicao.titulo) ?? edicao.titulo} onChange={e => setEdicao({ ...edicao, titulo: destinoDaCessao(edicao.titulo) !== null ? `Cedido para: ${e.target.value}` : e.target.value })} />
          <Select value={edicao.funcionarioId} onValueChange={v => setEdicao({ ...edicao, funcionarioId: v })}><SelectTrigger aria-label="Funcionário da atividade" className="h-8 bg-background text-xs"><SelectValue /></SelectTrigger><SelectContent>{pessoasVisuais.map(p => <SelectItem key={p.id} value={p.id}>{nomes.pessoa(p.id)}</SelectItem>)}</SelectContent></Select>
          {destinoDaCessao(edicao.titulo) === null && !!setores.length && <Select value={edicao.setorId || "escolher"} onValueChange={v => setEdicao({ ...edicao, setorId: v === "escolher" ? "" : v })}><SelectTrigger aria-label="Setor da atividade" className="h-8 bg-background text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="escolher">Escolha o setor</SelectItem>{setores.map(s => <SelectItem key={s.id} value={s.id}>{s.nome}</SelectItem>)}</SelectContent></Select>}
          <Input type="time" aria-label="Início da atividade" className="h-8 bg-background text-xs" value={edicao.horaInicio} onChange={e => setEdicao({ ...edicao, horaInicio: e.target.value })} />
          <div className="flex items-center gap-1"><Input type="number" min="1" max="1440" step="15" aria-label="Duração da atividade" className="h-8 bg-background text-xs" value={edicao.minutos} onChange={e => setEdicao({ ...edicao, minutos: e.target.value })} /><span className="text-xs text-muted-foreground">min</span></div>
        </div>
        <div className="flex flex-wrap justify-end gap-2"><Button size="sm" variant="outline" className="h-8 text-xs text-destructive" onClick={() => { const a = pessoasVisuais.flatMap(p => p.atividades).find(x => x.id === edicao.id); if (a) setExcluir(a); }}><Trash2 className="mr-1 h-3.5 w-3.5" />Remover</Button><Button size="sm" className="h-8 text-xs" disabled={salvando} onClick={salvarEdicao}><Check className="mr-1 h-3.5 w-3.5" />Salvar ajustes</Button></div>
      </div>}
              </div>
      {itemOp && opSelecionada?.funcionarioOrigemId === p.id && <div id="detalhes-op-agenda" ref={painelOpRef} className="mt-2 min-w-0 space-y-3 rounded-xl border border-primary/40 bg-background p-3" role="region" aria-label={`Detalhes da OP nº ${itemOp.numero}`} data-testid="detalhes-op-agenda">
        <div className="flex items-start gap-2"><Eye className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">OP nº {itemOp.numero} · {nomes.produto(itemOp.produtoId)}</h3><p className="text-xs text-muted-foreground">Produção planejada para {dataBr(dia)}. As trocas da equipe só são aplicadas ao confirmar.</p></div><Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label="Fechar detalhes da OP" onClick={() => setOpSelecionada(null)}><X className="h-4 w-4" /></Button></div>
        {fichasDe(dados)[itemOp.produtoId]?.nao_dividir_entre_maquinas && <p className="rounded-lg border bg-muted/30 p-2 text-xs text-muted-foreground" data-testid="op-motivo-qualidade">{MOTIVO_QUALIDADE_MAQUINA}</p>}
        <dl className="grid min-w-0 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div className="min-w-0"><dt className="text-muted-foreground">Motivo da produção</dt><dd className="break-words font-medium">{ordemOp ? nomes.motivo(ordemOp) : "Dados da ordem não disponíveis"}{ordemOp?.motivo_detalhe && ` · ${ordemOp.motivo_detalhe}`}</dd></div>
          <div><dt className="text-muted-foreground">Quantidade da ordem / já produzida</dt><dd className="font-medium">{ordemOp ? `${qtd(ordemOp.quantidade)} / ${qtd(ordemOp.quantidade_produzida ?? 0)}` : "Não informada"}</dd></div>
          <div><dt className="text-muted-foreground">Quantidade neste dia e etapa</dt><dd className="font-medium">{itemOp.quantidade != null ? qtd(itemOp.quantidade) : "Não informada"} {dados.produzidos.find(p => p.id === itemOp.produtoId)?.unidade ?? ""}</dd></div>
          <div className="min-w-0"><dt className="text-muted-foreground">Máquina / setor</dt><dd className="break-words font-medium">{nomes.maquina(itemOp.maquinaId)} · {nomes.setor(itemOp.maquinaId)?.nome ?? "Sem setor definido"}</dd></div>
          <div><dt className="text-muted-foreground">Etapa / horário</dt><dd className="font-medium">{itemOp.etapa} · {itemOp.inicio}–{itemOp.fim}</dd></div>
          <div><dt className="text-muted-foreground">Entrega / término provável</dt><dd className="font-medium">{itemOp.dataNecessaria ? dataBr(itemOp.dataNecessaria) : "Não informada"} / {ordemOp?.data_prevista ? dataBr(ordemOp.data_prevista) : "Sem previsão"}</dd></div>
          <div className="min-w-0"><dt className="text-muted-foreground">Operadores</dt><dd className="break-words font-medium">{itemOp.equipe?.length ? itemOp.equipe.map(id => nomes.pessoa(id)).join(", ") : "A definir"}</dd></div>
          <div className="min-w-0"><dt className="text-muted-foreground">Auxiliares</dt><dd className="break-words font-medium">{itemOp.apoios?.length ? itemOp.apoios.map(a => `${nomes.pessoa(a.id)} — ${a.servico}`).join(", ") : "Nenhum escalado"}</dd></div>
        </dl>
        {!!itemOp.equipe?.length && dia >= hoje && <div className="space-y-2 border-t pt-2" data-testid="troca-operador-op">
          <h4 className="text-xs font-semibold">Ajustar operadores</h4>
          {itemOp.equipe.map(id => <div key={id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{nomes.pessoa(id)} · operador</span><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setTrocaAuxiliar(null); setTrocaOperador({ anterior: id, novo: "" }); }}>Trocar operador: {nomes.pessoa(id)}</Button></div>)}
          {trocaOperador && <div className="space-y-2 rounded-lg border bg-muted/30 p-2">
            <p className="text-xs text-muted-foreground">A escolha vale para todas as OPs desta máquina em {dataBr(dia)}. Os demais operadores são mantidos; a rotina e o tempo livre serão recalculados.</p>
            <p className="text-xs text-muted-foreground">Somente operadores habilitados e disponíveis. Maior conhecimento da máquina aparece primeiro.</p>
            {!!candidatosOperador.length && <Select value={trocaOperador.novo} onValueChange={novo => setTrocaOperador({ ...trocaOperador, novo })}><SelectTrigger aria-label="Novo operador" className="h-8 bg-background text-xs"><SelectValue placeholder="Escolha o operador" /></SelectTrigger><SelectContent>{candidatosOperador.map(p => <SelectItem key={p.id} value={p.id}>{p.nome} · habilitado</SelectItem>)}</SelectContent></Select>}
            {!candidatosOperador.length && <p role="status" className="rounded-md border border-warning/40 bg-warning/10 p-2 text-xs text-foreground">{dados.habilitados.some(h => h.maquina_id === itemOp.maquinaId && !itemOp.equipe.includes(h.usuario_id) && dados.operadores.some(o => o.id === h.usuario_id)) ? "Há outros operadores habilitados, mas nenhum está disponível: confira faltas, escala em outras máquinas e atividades reservadas para este dia." : "Não há outro operador habilitado cadastrado para esta máquina. Cadastre a habilitação de outro operador na máquina para poder selecioná-lo."}</p>}
            <div className="flex flex-wrap justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setTrocaOperador(null)}>Cancelar troca de operador</Button><Button size="sm" disabled={!trocaOperador.novo || salvando} onClick={salvarOperador}>{salvando ? "Salvando..." : "Confirmar troca do operador"}</Button></div>
          </div>}
        </div>}
        {!!itemOp.apoios?.length && dia >= hoje && <div className="space-y-2 border-t pt-2" data-testid="troca-auxiliar-op">
          <h4 className="text-xs font-semibold">Ajustar auxiliares</h4>
          {itemOp.apoios.map(a => <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{nomes.pessoa(a.id)} · {a.servico}</span><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setTrocaOperador(null); setTrocaAuxiliar({ anterior: a.id, novo: "" }); }}>Trocar auxiliar: {nomes.pessoa(a.id)}</Button></div>)}
          {trocaAuxiliar && <div className="space-y-2 rounded-lg border bg-muted/30 p-2">
            <p className="text-xs text-muted-foreground">A escolha vale para todas as OPs desta máquina em {dataBr(dia)}. O auxiliar anterior deixa esta vaga; a rotina e o tempo livre serão recalculados.</p>
            {!!candidatosAuxiliar.length && <Select value={trocaAuxiliar.novo} onValueChange={novo => setTrocaAuxiliar({ ...trocaAuxiliar, novo })}><SelectTrigger aria-label="Novo auxiliar" className="h-8 bg-background text-xs"><SelectValue placeholder="Escolha o auxiliar" /></SelectTrigger><SelectContent>{candidatosAuxiliar.map(p => <SelectItem key={p.id} value={p.id}>{p.nome}{p.operador ? " · operador como auxiliar" : " · auxiliar"}</SelectItem>)}</SelectContent></Select>}
            {!candidatosAuxiliar.length && <p role="status" className="rounded-md border border-warning/40 bg-warning/10 p-2 text-xs text-foreground">Não há outro auxiliar disponível da mesma unidade para os horários desta máquina. Confira a opção Pertence ao setor produtivo no cadastro, faltas, escala e serviços ou cessões que já ocupam o período.</p>}
            <div className="flex flex-wrap justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setTrocaAuxiliar(null)}>Cancelar troca</Button><Button size="sm" disabled={!trocaAuxiliar.novo || salvando} onClick={salvarAuxiliar}>{salvando ? "Salvando..." : "Confirmar troca do auxiliar"}</Button></div>
          </div>}
        </div>}
        {!!ordemOp?.observacoes && <p className="break-words text-xs"><b>Observações: </b>{ordemOp.observacoes}</p>}
        <div className="space-y-1.5 border-t pt-2"><h4 className="text-xs font-semibold">Insumos deste dia e etapa</h4>{itemOp.materiais?.length ? itemOp.materiais.map(m => <div key={m.produtoId} className="min-w-0 rounded-lg bg-muted/40 p-2 text-xs"><p className="break-words font-medium">{nomes.produto(m.produtoId)}</p><p className="text-muted-foreground">Necessário: {qtd(m.necessario)} {m.unidade} · disponível na sequência: {qtd(m.disponivel)} {m.unidade} · {m.sobra < 0 ? "falta" : "sobra"}: {qtd(Math.abs(m.sobra))} {m.unidade}</p></div>) : <p className="text-xs text-muted-foreground">Nenhum insumo informado neste item.</p>}</div>
      </div>}
              {!!linha.semHorario.length && <div className="mt-2 rounded-md border border-warning/40 bg-warning/5 p-2 text-[11px]"><p className="font-medium text-warning">Horário a revisar</p>{linha.semHorario.map(a => <button key={a.id} type="button" className="mt-1 flex w-full items-center gap-1 text-left" onClick={() => abrirEdicao(a)}><Pencil className="h-3 w-3 shrink-0" />{a.titulo} · {duracao(a.minutos)}</button>)}</div>}
            </section>;
          })}
          {!pessoasExibidas.length && <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">Nenhum funcionário com rotina neste setor. Selecione Todos os setores para definir uma atividade para outra pessoa.</p>}
        </div>
        <DragOverlay dropAnimation={null} className="pointer-events-none" style={{ touchAction: "none" }}>{arrastando ? <div className="flex items-center gap-2 rounded-lg border border-info/50 bg-info/15 px-3 py-2 text-xs font-medium text-info shadow-lg"><GripVertical className="h-4 w-4" />{arrastando}</div> : null}</DragOverlay>
      </DndContext>
    </>}

    <DefinirTempoLivreDialog aberto={!!nova} aoFechar={() => setNova(null)} dados={dados} dia={dia} hoje={hoje} estabelecimentoId={estabelecimentoId} usuarioId={usuarioId} funcionarioId={nova?.funcionarioId ?? null} minutosLivres={pessoasVisuais.find(p => p.id === nova?.funcionarioId)?.minutosLivres ?? 0} horaInicio={nova?.horaInicio ?? null} servicoInicial={nova?.servicoInicial} setorInicial={destinoAtual} pessoa={pessoasVisuais.find(p => p.id === nova?.funcionarioId)} recarregar={() => { setNova(null); recarregar(); }} />
    <DeleteConfirmDialog open={!!excluir} onOpenChange={open => !open && setExcluir(null)} onConfirm={removerAtividade} title="Remover atividade da rotina?" description={excluir ? `A atividade “${excluir.titulo}” será removida da agenda de ${nomes.pessoa(excluir.funcionario_id)}.` : ""} confirmLabel="Remover" loadingLabel="Removendo..." isLoading={salvando} />
  </section>;
}
