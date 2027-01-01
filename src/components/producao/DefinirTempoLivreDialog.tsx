import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Boxes, ClipboardList, Clock, ExternalLink, Factory, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Chip, duracao, mensagemErro, nomesDe, numero, sb } from "@/components/producao/comum";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { fichasDe, type DadosProducao } from "@/lib/producao/dadosProducao";
import { PRAZO_REPOSICAO_DIAS } from "@/lib/producao/geracaoAutomatica";
import { somarDias } from "@/lib/producao/planejamento";
import { estoquesMinimosAdiantaveis, setorDaAtividade, type EstoqueMinimoAdiantavel } from "@/lib/producao/tempoLivreRotina";
import type { OcupacaoPessoaDia } from "@/lib/producao/tempoLivreRotina";
import { cessaoDiaTodo, minutosDeHora, podeAgendar } from "@/lib/producao/agendaVisualTempoLivre";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  dados: DadosProducao;
  dia: string;
  hoje: string;
  estabelecimentoId: string;
  usuarioId: string | null;
  funcionarioId: string | null;
  minutosLivres: number;
  /** Optional position chosen on the visual agenda. */
  horaInicio?: string | null;
  /** Opens the custom-activity form when the dropped card is “Outra atividade”. */
  servicoInicial?: string;
  setorInicial?: string | null;
  pessoa: OcupacaoPessoaDia | undefined;
  recarregar: () => void;
}

/** Lets the supervisor define what an employee with free shift time will do on a given day. */
export function DefinirTempoLivreDialog({ aberto, aoFechar, dados, dia, hoje, estabelecimentoId, usuarioId, funcionarioId, minutosLivres, horaInicio = null, servicoInicial, setorInicial, pessoa, recarregar }: Props) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const servicosAtivos = useMemo(() => (dados.servicosAvulsos ?? []).filter(s => s.ativo), [dados.servicosAvulsos]);
  const adiantaveis = useMemo(() => estoquesMinimosAdiantaveis(dados), [dados]);
  const fichas = useMemo(() => fichasDe(dados), [dados]);

  const [aba, setAba] = useState("servico");
  const [servicoId, setServicoId] = useState("");
  const [tituloLivre, setTituloLivre] = useState("");
  const [setorId, setSetorId] = useState("");
  const [minutos, setMinutos] = useState("60");
  const [inicio, setInicio] = useState("");
  const [observacao, setObservacao] = useState("");
  const [quantidades, setQuantidades] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [destinoCessao, setDestinoCessao] = useState("");
  const [periodoCessao, setPeriodoCessao] = useState("parte");
  const cedendo = servicoId === "ceder";

  useEffect(() => {
    if (!aberto) return;
    const primeiro = servicosAtivos[0];
    const inicial = servicoInicial === "avulso" ? null : servicosAtivos.find(s => s.id === servicoInicial) ?? primeiro;
    setAba("servico");
    setServicoId(servicoInicial === "ceder" ? "ceder" : servicoInicial === "avulso" ? "avulso" : inicial?.id ?? "avulso");
    setDestinoCessao("");
    setPeriodoCessao("parte");
    setTituloLivre("");
    setSetorId(setorDaAtividade(setorInicial, inicial?.setor_id, null, dados.setores ?? []) ?? "");
    setInicio(horaInicio ?? dados.config.hora_inicio);
    const sugerido = inicial ? Math.min(inicial.duracao_padrao_minutos, Math.max(15, minutosLivres)) : Math.max(15, Math.min(60, minutosLivres || 60));
    setMinutos(String(sugerido));
    setObservacao("");
    setQuantidades(Object.fromEntries(adiantaveis.map(a => [`${a.produtoId}:${a.unidadeId}`, String(a.sugerido)])));
  }, [aberto, funcionarioId, dia]); // eslint-disable-line react-hooks/exhaustive-deps

  const escolherServico = (id: string) => {
    setServicoId(id);
    const s = servicosAtivos.find(x => x.id === id);
    if (s) {
      setSetorId(s.setor_id ?? "");
      setMinutos(String(Math.min(s.duracao_padrao_minutos, Math.max(15, minutosLivres || s.duracao_padrao_minutos))));
    }
  };

  const salvarServico = async () => {
    if (!funcionarioId) return;
    const selecionado = servicosAtivos.find(s => s.id === servicoId);
    const titulo = cedendo ? `Cedido para: ${destinoCessao.trim()}` : selecionado ? selecionado.nome : tituloLivre.trim();
    const min = Math.round(Number(minutos));
    if (cedendo && !destinoCessao.trim()) return toast.error("Informe o setor não produtivo de destino");
    if (!titulo) return toast.error("Escolha um serviço cadastrado ou informe o nome da atividade");
    if (!Number.isFinite(min) || min <= 0 || min > 1440) return toast.error("Informe uma duração entre 1 e 1440 minutos");
    if (!pessoa) return toast.error("Não foi possível verificar a disponibilidade do funcionário");
    const encaixe = podeAgendar(pessoa, dados.config, minutosDeHora(inicio), min);
    if (!encaixe.ok && "motivo" in encaixe) return toast.error(`${encaixe.motivo}${cedendo && periodoCessao === "dia" ? " Ajuste as OPs e atividades antes de ceder o dia todo." : ""}${encaixe.sugestao ? ` Próximo horário livre: ${encaixe.sugestao}.` : ""}`);
    const destino = cedendo ? null : setorDaAtividade(setorId, selecionado?.setor_id, setorInicial, dados.setores ?? []);
    if (!cedendo && dados.setores?.length && !destino) return toast.error("Escolha o setor da atividade");
    setSalvando(true);
    const { error } = await sb.from("producao_rotina_atividades").insert({
      estabelecimento_id: estabelecimentoId,
      data: dia,
      funcionario_id: funcionarioId,
      servico_id: selecionado?.id ?? null,
      titulo,
      setor_id: destino,
      minutos: min,
      hora_inicio: inicio || null,
      observacao: observacao.trim() || null,
      criado_por: usuarioId,
    });
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar a atividade na rotina"));
    toast.success(`Atividade "${titulo}" definida para ${nomes.pessoa(funcionarioId)}`);
    recarregar();
    aoFechar();
  };

  const adiantarEstoque = async (item: EstoqueMinimoAdiantavel) => {
    const chave = `${item.produtoId}:${item.unidadeId}`;
    const quantidade = numero(quantidades[chave] ?? String(item.sugerido));
    if (!(quantidade > 0)) return toast.error("Informe uma quantidade maior que zero");
    setSalvando(true);
    const prazo = somarDias(hoje, PRAZO_REPOSICAO_DIAS);
    const { error } = await sb.from("producao_ordens").insert({
      estabelecimento_id: estabelecimentoId,
      produto_id: item.produtoId,
      quantidade,
      data_prevista: prazo,
      data_necessaria: prazo,
      motivo: "reposicao_estoque",
      motivo_detalhe: `${item.detalhe} · adiantado na rotina do dia`,
      reposicao_unidade_id: item.unidadeId,
      unidade_id: fichas[item.produtoId]?.unidade_id ?? null,
      observacoes: "Reposição de estoque mínimo adiantada para ocupar tempo livre na Rotina do Dia",
      usuario_id: usuarioId,
    });
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível criar a ordem de reposição"));
    toast.success(`Ordem de reposição criada para ${nomes.produto(item.produtoId)} — o planejamento está sendo recalculado`);
    recarregar();
    aoFechar();
  };

  return (
    <Dialog open={aberto} onOpenChange={open => !open && aoFechar()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto" data-testid="dialog-tempo-livre">
        <DialogHeader>
          <DialogTitle>Definir atividade no tempo livre</DialogTitle>
          {funcionarioId && (
            <p className="text-xs text-muted-foreground">
              <b className="font-medium text-foreground">{nomes.pessoa(funcionarioId)}</b> · {dataBr(dia)} ·{" "}
              <span className="font-medium text-primary">{duracao(minutosLivres)} livre(s) no turno</span>
            </p>
          )}
        </DialogHeader>

        <Tabs value={aba} onValueChange={setAba} className="space-y-3">
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1 p-1">
            <TabsTrigger value="servico" className="gap-1 whitespace-normal text-xs"><ClipboardList className="h-3.5 w-3.5 shrink-0" />Serviço avulso</TabsTrigger>
            <TabsTrigger value="minimo" className="gap-1 whitespace-normal text-xs"><Boxes className="h-3.5 w-3.5 shrink-0" />Adiantar mínimo{!!adiantaveis.length && ` (${adiantaveis.length})`}</TabsTrigger>
            <TabsTrigger value="ordem" className="gap-1 whitespace-normal text-xs"><Factory className="h-3.5 w-3.5 shrink-0" />Nova ordem</TabsTrigger>
          </TabsList>

          <TabsContent value="servico" className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="tl-servico">Serviço cadastrado</Label>
                <Link to="/producao/servicos" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                  Cadastrar serviços<ExternalLink className="h-3 w-3" />
                </Link>
              </div>
              <Select value={servicoId} onValueChange={escolherServico}>
                <SelectTrigger id="tl-servico" className="h-9"><SelectValue placeholder="Escolha um serviço..." /></SelectTrigger>
                <SelectContent>
                  {servicosAtivos.map(s => <SelectItem key={s.id} value={s.id}>{s.nome} ({duracao(s.duracao_padrao_minutos)})</SelectItem>)}
                  <SelectItem value="avulso">Digitar serviço avulso agora...</SelectItem>
                  <SelectItem value="ceder">Ceder funcionário para outro setor</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {servicoId === "avulso" && (
              <div className="space-y-1">
                <Label htmlFor="tl-titulo">Nome da atividade</Label>
                <Input id="tl-titulo" placeholder="Ex.: Limpeza do setor de rebobinagem" value={tituloLivre} onChange={e => setTituloLivre(e.target.value)} />
              </div>
            )}

            {cedendo && <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
              <div className="space-y-1"><Label htmlFor="tl-destino-cessao">Setor não produtivo de destino</Label><Input id="tl-destino-cessao" placeholder="Informe o nome do setor" maxLength={120} value={destinoCessao} onChange={e => setDestinoCessao(e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor="tl-periodo-cessao">Período da cessão</Label><Select value={periodoCessao} onValueChange={v => { setPeriodoCessao(v); if (v === "dia") { const turno = cessaoDiaTodo(dados.config); setInicio(turno.inicio); setMinutos(String(turno.minutos)); } }}><SelectTrigger id="tl-periodo-cessao"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="parte">Parte do dia</SelectItem><SelectItem value="dia">Dia todo</SelectItem></SelectContent></Select></div>
              <p className="text-xs text-muted-foreground">O período fica reservado na agenda e descontado do tempo livre. O intervalo permanece livre. Para ceder o dia todo, ajuste primeiro as OPs e atividades que ocupam o funcionário.</p>
            </div>}

            <div className="grid gap-2 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="tl-inicio">Início</Label>
                <Input id="tl-inicio" type="time" disabled={cedendo && periodoCessao === "dia"} value={inicio} onChange={e => setInicio(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tl-minutos">Duração (minutos)</Label>
                <Input id="tl-minutos" type="number" disabled={cedendo && periodoCessao === "dia"} min="1" max="1440" step="5" value={minutos} onChange={e => setMinutos(e.target.value)} />
              </div>
              {!cedendo && <div className="space-y-1">
                <Label htmlFor="tl-setor">Setor da atividade</Label>
                <Select value={setorId || "nenhum"} onValueChange={v => setSetorId(v === "nenhum" ? "" : v)}>
                  <SelectTrigger id="tl-setor" className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nenhum">Escolha o setor</SelectItem>
                    {(dados.setores ?? []).map(s => <SelectItem key={s.id} value={s.id}>{s.nome}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>}
            </div>

            {!cedendo && <p className="text-xs text-muted-foreground">Este setor vale apenas para a atividade. O funcionário pode trabalhar em outros setores no mesmo dia.</p>}

            <div className="space-y-1">
              <Label htmlFor="tl-obs">Observação (opcional)</Label>
              <Textarea id="tl-obs" rows={2} placeholder="Orientações para o funcionário..." value={observacao} onChange={e => setObservacao(e.target.value)} />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={aoFechar}>Cancelar</Button>
              <Button onClick={salvarServico} disabled={salvando}><Clock className="mr-1 h-4 w-4" />{salvando ? "Salvando..." : "Salvar na rotina"}</Button>
            </div>
          </TabsContent>

          <TabsContent value="minimo" className="space-y-2.5">
            <p className="text-xs text-muted-foreground">Itens abaixo do estoque mínimo que ainda não viraram ordem pela regra automática do sistema. Ao adiantar, uma ordem de reposição é criada e o planejamento recalcula a rotina.</p>
            {!adiantaveis.length ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">Nenhum item de estoque mínimo aguardando adiantamento no momento.</p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {adiantaveis.map(item => {
                  const chave = `${item.produtoId}:${item.unidadeId}`;
                  const un = dados.produzidos.find(p => p.id === item.produtoId)?.unidade ?? "un";
                  return (
                    <div key={chave} className="space-y-2 rounded-lg border bg-muted/20 p-2.5" data-testid="adiantar-minimo-item">
                      <div className="flex flex-wrap items-start justify-between gap-1.5">
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-semibold">{nomes.produto(item.produtoId)}</p>
                          <p className="text-xs text-muted-foreground">{nomes.unidade(item.unidadeId)} · {item.detalhe}</p>
                        </div>
                        <Chip tom="aviso">{item.percentualAtual}% do mínimo</Chip>
                      </div>
                      <p className="text-[11px] text-muted-foreground">{item.motivoNaoLancado}</p>
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="w-28 space-y-0.5">
                          <Label htmlFor={`qtd-${chave}`} className="text-[11px]">Quantidade ({un})</Label>
                          <Input id={`qtd-${chave}`} className="h-8 text-xs" inputMode="decimal" value={quantidades[chave] ?? String(item.sugerido)} onChange={e => setQuantidades(q => ({ ...q, [chave]: e.target.value }))} />
                        </div>
                        <Button size="sm" className="h-8 flex-1" disabled={salvando} onClick={() => adiantarEstoque(item)}>
                          <Plus className="mr-1 h-3.5 w-3.5" />Adiantar ({qtd(numero(quantidades[chave] ?? String(item.sugerido)) || item.sugerido)} {un})
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="ordem" className="space-y-3">
            <p className="text-sm text-muted-foreground">Quer produzir um item avulso (amostra, uso interno, estoque extra ou pedido)? Crie uma <b>Nova Ordem</b> para que ela entre automaticamente no planejamento do dia.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={aoFechar}>Fechar</Button>
              <Button asChild><Link to="/producao/encarregado?aba=producao&novo=1"><Plus className="mr-1 h-4 w-4" />Abrir Nova Ordem</Link></Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}