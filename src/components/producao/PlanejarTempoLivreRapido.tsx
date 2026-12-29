import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Boxes, Check, ClipboardList, Clock, ExternalLink, Factory, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Chip, duracao, mensagemErro, nomesDe, numero, sb } from "@/components/producao/comum";
import { qtd } from "@/lib/estoque/contexto";
import { fichasDe, type DadosProducao } from "@/lib/producao/dadosProducao";
import { PRAZO_REPOSICAO_DIAS } from "@/lib/producao/geracaoAutomatica";
import { somarDias } from "@/lib/producao/planejamento";
import { estoquesMinimosAdiantaveis, type EstoqueMinimoAdiantavel, type OcupacaoPessoaDia } from "@/lib/producao/tempoLivreRotina";
import { cn } from "@/lib/utils";

interface Props {
  dados: DadosProducao;
  dia: string;
  hoje: string;
  estabelecimentoId: string;
  usuarioId: string | null;
  pessoasComTempoLivre: OcupacaoPessoaDia[];
  totalMinutosLivres: number;
  recarregar: () => void;
}

/** One-click fast planner for assigning free shift time to one or several employees at once. */
export function PlanejarTempoLivreRapido({ dados, dia, hoje, estabelecimentoId, usuarioId, pessoasComTempoLivre, totalMinutosLivres, recarregar }: Props) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const servicosAtivos = useMemo(() => (dados.servicosAvulsos ?? []).filter(s => s.ativo), [dados.servicosAvulsos]);
  const adiantaveis = useMemo(() => estoquesMinimosAdiantaveis(dados), [dados]);
  const fichas = useMemo(() => fichasDe(dados), [dados]);

  const [modo, setModo] = useState<"servico" | "minimo" | "ordem">("servico");
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [servicoId, setServicoId] = useState<string>(() => servicosAtivos[0]?.id ?? "avulso");
  const [tituloLivre, setTituloLivre] = useState("");
  const [usarTempoTodo, setUsarTempoTodo] = useState(true);
  const [minutos, setMinutos] = useState("60");
  const [quantidades, setQuantidades] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const validos = selecionados.filter(id => pessoasComTempoLivre.some(p => p.id === id));
  const alternarPessoa = (id: string) => setSelecionados(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  const selecionarTodos = () => setSelecionados(validos.length === pessoasComTempoLivre.length ? [] : pessoasComTempoLivre.map(p => p.id));

  const escolherServico = (id: string) => {
    setServicoId(id);
    const s = servicosAtivos.find(x => x.id === id);
    if (s) { setMinutos(String(s.duracao_padrao_minutos)); setUsarTempoTodo(false); }
  };

  const aplicarServico = async () => {
    if (!validos.length) return toast.error("Selecione ao menos um funcionário com tempo livre");
    const s = servicosAtivos.find(x => x.id === servicoId);
    const titulo = s ? s.nome : tituloLivre.trim();
    if (!titulo) return toast.error("Escolha um serviço cadastrado ou digite o nome da atividade");
    const fixo = Math.round(Number(minutos));
    if (!usarTempoTodo && (!Number.isFinite(fixo) || fixo <= 0 || fixo > 1440)) {
      return toast.error("Informe uma duração entre 1 e 1440 minutos");
    }
    setSalvando(true);
    const linhas = validos.map(fid => {
      const pessoa = pessoasComTempoLivre.find(p => p.id === fid)!;
      return {
        estabelecimento_id: estabelecimentoId,
        data: dia,
        funcionario_id: fid,
        servico_id: s?.id ?? null,
        titulo,
        setor_id: s?.setor_id ?? null,
        minutos: usarTempoTodo ? Math.max(1, pessoa.minutosLivres) : fixo,
        observacao: null,
        criado_por: usuarioId,
      };
    });
    const { error } = await sb.from("producao_rotina_atividades").insert(linhas);
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar na rotina"));
    toast.success(`"${titulo}" definido para ${linhas.length} funcionário(s)`);
    setSelecionados([]);
    setTituloLivre("");
    recarregar();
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

  return (
    <section className="space-y-3 rounded-xl border border-primary/30 bg-card p-3 shadow-sm" data-testid="planejar-tempo-livre-rapido">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><Sparkles className="h-4 w-4" /></span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">Planejamento rápido do tempo livre ({duracao(totalMinutosLivres)})</h2>
            <p className="text-xs text-muted-foreground">{pessoasComTempoLivre.length} funcionário(s) com folga no turno — escolha abaixo o que eles vão fazer.</p>
          </div>
        </div>
        <Button size="sm" variant="outline" className="h-8 text-xs" asChild><Link to="/producao/servicos">Cadastrar serviços<ExternalLink className="ml-1 h-3.5 w-3.5" /></Link></Button>
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
        <button type="button" onClick={() => setModo("servico")} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors", modo === "servico" ? "border-primary bg-primary/10 text-primary" : "bg-muted/30 text-foreground hover:bg-muted/60")}>
          <ClipboardList className="h-4 w-4 shrink-0" /><span>1. Serviço avulso (limpeza, organização...)</span>
        </button>
        <button type="button" onClick={() => setModo("minimo")} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors", modo === "minimo" ? "border-primary bg-primary/10 text-primary" : "bg-muted/30 text-foreground hover:bg-muted/60")}>
          <Boxes className="h-4 w-4 shrink-0" /><span>2. Adiantar estoque mínimo ({adiantaveis.length})</span>
        </button>
        <button type="button" onClick={() => setModo("ordem")} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors", modo === "ordem" ? "border-primary bg-primary/10 text-primary" : "bg-muted/30 text-foreground hover:bg-muted/60")}>
          <Factory className="h-4 w-4 shrink-0" /><span>3. Lançar Nova Ordem (item avulso)</span>
        </button>
      </div>

      {modo === "servico" && (
        <div className="space-y-2.5 rounded-lg border bg-muted/20 p-2.5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-xs font-medium text-foreground">Quem vai fazer?</span>
              <button type="button" onClick={selecionarTodos} className="text-xs font-medium text-primary hover:underline">
                {validos.length === pessoasComTempoLivre.length ? "Desmarcar todos" : "Selecionar todos"}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {pessoasComTempoLivre.map(p => {
                const ativo = validos.includes(p.id);
                return (
                  <button key={p.id} type="button" aria-pressed={ativo} onClick={() => alternarPessoa(p.id)} data-testid="chip-pessoa-livre"
                    className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors", ativo ? "border-primary bg-primary text-primary-foreground" : "bg-background text-foreground hover:border-primary/50")}>
                    {ativo && <Check className="h-3 w-3 shrink-0" />}
                    <span className="font-medium">{nomes.pessoa(p.id)}</span>
                    <span className={cn("text-[11px]", ativo ? "opacity-90" : "text-muted-foreground")}>{duracao(p.minutosLivres)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <div className="min-w-0 space-y-1.5">
              <Select value={servicoId} onValueChange={escolherServico}>
                <SelectTrigger className="h-9 bg-background text-xs" aria-label="Serviço avulso"><SelectValue placeholder="Escolha o serviço..." /></SelectTrigger>
                <SelectContent>
                  {servicosAtivos.map(s => <SelectItem key={s.id} value={s.id}>{s.nome} ({duracao(s.duracao_padrao_minutos)})</SelectItem>)}
                  <SelectItem value="avulso">Digitar serviço agora...</SelectItem>
                </SelectContent>
              </Select>
              {servicoId === "avulso" && (
                <Input className="h-8 bg-background text-xs" placeholder="Ex.: Limpeza do setor de rebobinagem" value={tituloLivre} onChange={e => setTituloLivre(e.target.value)} />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => setUsarTempoTodo(true)} className={cn("h-9 rounded-md border px-2.5 text-xs font-medium", usarTempoTodo ? "border-primary bg-primary/10 text-primary" : "bg-background text-muted-foreground")}>Todo o tempo livre</button>
              <div className="flex items-center gap-1">
                <Input type="number" min="1" max="1440" step="15" aria-label="Duração em minutos" className={cn("h-9 w-20 bg-background text-xs", !usarTempoTodo && "border-primary")} value={minutos} onFocus={() => setUsarTempoTodo(false)} onChange={e => { setUsarTempoTodo(false); setMinutos(e.target.value); }} />
                <span className="text-xs text-muted-foreground">min</span>
              </div>
            </div>

            <Button size="sm" className="h-9" disabled={salvando || !validos.length} onClick={aplicarServico} data-testid="aplicar-tempo-livre">
              <Clock className="mr-1 h-4 w-4" />{salvando ? "Salvando..." : validos.length > 1 ? `Aplicar para ${validos.length}` : "Aplicar na rotina"}
            </Button>
          </div>
        </div>
      )}

      {modo === "minimo" && (
        <div className="space-y-2 rounded-lg border bg-muted/20 p-2.5">
          {!adiantaveis.length ? (
            <p className="py-2 text-center text-xs text-muted-foreground">Todos os produtos abaixo do estoque mínimo já possuem ordem ou atingiram o limite automático.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {adiantaveis.map(item => {
                const chave = `${item.produtoId}:${item.unidadeId}`;
                const un = dados.produzidos.find(p => p.id === item.produtoId)?.unidade ?? "un";
                return (
                  <div key={chave} className="space-y-1.5 rounded-lg border bg-background p-2.5">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-xs font-semibold">{nomes.produto(item.produtoId)}</p>
                        <p className="text-[11px] text-muted-foreground">{nomes.unidade(item.unidadeId)} · {item.detalhe}</p>
                      </div>
                      <Chip tom="aviso">{item.percentualAtual}%</Chip>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input className="h-8 w-24 text-xs" inputMode="decimal" aria-label={`Quantidade de ${nomes.produto(item.produtoId)}`} value={quantidades[chave] ?? String(item.sugerido)} onChange={e => setQuantidades(q => ({ ...q, [chave]: e.target.value }))} />
                      <Button size="sm" className="h-8 flex-1 text-xs" disabled={salvando} onClick={() => adiantar(item)}>
                        <Plus className="mr-1 h-3.5 w-3.5" />Adiantar ({qtd(numero(quantidades[chave] ?? String(item.sugerido)) || item.sugerido)} {un})
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {modo === "ordem" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3">
          <p className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">Crie uma <b>Nova Ordem</b> para produzir um item avulso (amostra, uso interno ou estoque extra). Assim que salvar, o planejamento encaixa automaticamente no turno livre.</p>
          <Button size="sm" asChild><Link to="/producao/encarregado?aba=producao&novo=1"><Plus className="mr-1 h-4 w-4" />Abrir Nova Ordem</Link></Button>
        </div>
      )}
    </section>
  );
}