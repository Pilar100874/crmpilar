import { useMemo, useState } from "react";
import { CalendarCheck, Clock, FlaskConical, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dataBr } from "@/lib/estoque/contexto";
import { simularHorasExtras } from "@/lib/producao/acompanhamento";
import { custoHoraConfigurado, custoHoraExtra, pessoasDaHoraExtra, reais } from "@/lib/producao/custoHorasExtras";
import { fichasDe, montarEntrada, type DadosProducao } from "@/lib/producao/dadosProducao";
import { sugerirHorasExtras } from "@/lib/producao/planejamento";
import { Chip, duracao, mensagemErro, nomesDe, sb, Titulo, Vazio } from "./comum";

interface HoraSimulada { maquinaId: string | null; data: string; minutos: number; pessoas: number }

/** Overtime is always a what-if first: any day, today or ahead, shows what it recovers and costs before it is approved. */
export function HorasExtrasProducao({ dados, hoje, recarregar }: { dados: DadosProducao; hoje: string; recarregar: () => void }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const [sabado, setSabado] = useState(false), [gravando, setGravando] = useState(false), [cenario, setCenario] = useState<HoraSimulada[]>([]);
  const fichas = useMemo(() => fichasDe(dados), [dados]), comCusto = custoHoraConfigurado(dados.config);
  const pessoasDe = (maquinaId: string | null) => pessoasDaHoraExtra(fichas, maquinaId, dados.maquinas.map(m => m.id));
  const custoDe = (h: HoraSimulada) => custoHoraExtra(h, dados.config);
  const [nova, setNova] = useState({ maquina: "todas", data: hoje, minutos: "", pessoas: "" }), [excluir, setExcluir] = useState<string | null>(null);
  const entrada = useMemo(() => montarEntrada(dados, hoje), [dados, hoje]);
  const sugestao = useMemo(() => sugerirHorasExtras(entrada, { maxPorDiaMinutos: dados.config.max_hora_extra_dia_minutos, incluirSabado: sabado }), [entrada, dados.config.max_hora_extra_dia_minutos, sabado]);
  const sim = useMemo(() => simularHorasExtras(entrada, cenario), [entrada, cenario]);
  const atrasadas = sim.antes.ordens.filter(o => o.atrasoDias > 0 && !o.bloqueio), semPrevisao = sim.antes.ordens.filter(o => o.bloqueio).length;
  const nomeMaquina = (id: string | null) => (id ? nomes.maquina(id) : "Todas as máquinas");

  const custoCenario = cenario.reduce((t, h) => t + custoDe(h), 0);
  const custoProgramado = dados.horasExtras.reduce((t, h) => t + (Number(h.custo_estimado) || 0), 0);
  const acimaDoLimite = (h: HoraSimulada) => dados.config.dias_semana.includes(new Date(h.data + "T00:00:00Z").getUTCDay()) && h.minutos > dados.config.max_hora_extra_dia_minutos;

  const usarSugestao = () => setCenario(sugestao.extras.map(h => ({ ...h, minutos: Math.round(h.minutos), pessoas: pessoasDe(h.maquinaId) })));
  const adicionar = () => {
    const minutos = Math.round(Number(nova.minutos.replace(",", ".")) * 60);
    if (!(minutos > 0)) return toast.error("Informe quantas horas extras");
    const maquinaId = nova.maquina === "todas" ? null : nova.maquina, pessoas = nova.pessoas.trim() ? Math.round(Number(nova.pessoas)) : pessoasDe(maquinaId);
    if (!(pessoas >= 0)) return toast.error("Informe quantas pessoas farão a hora extra");
    setCenario(c => [...c, { maquinaId, data: nova.data, minutos, pessoas }]); setNova({ ...nova, minutos: "", pessoas: "" });
  };
  const aprovar = async () => {
    setGravando(true);
    const { error } = await sb.from("producao_horas_extras").insert(cenario.map(h => ({ maquina_id: h.maquinaId, data: h.data, minutos: h.minutos, observacao: sim.recuperadas.length ? "Planejada para recuperar prazos" : "Aprovada após simulação", pessoas: h.pessoas, custo_estimado: comCusto ? custoDe(h) : null })));
    if (!error) await sb.from("producao_decisoes").insert({ tipo: "hora_extra", resumo: `${duracao(sim.minutos)} de hora extra aprovadas${comCusto ? ` (custo estimado ${reais(custoCenario)})` : ""}; ${sim.recuperadas.length} ordem(ns) voltam ao prazo`, detalhes: cenario });
    setGravando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar as horas extras"));
    setCenario([]); toast.success("Horas extras aprovadas"); recarregar();
  };

  return <div className="grid gap-3 lg:grid-cols-2" data-testid="horas-extras-producao">
    <Card><CardContent className="space-y-3 p-3">
      <Titulo><FlaskConical className="mr-1 inline h-4 w-4" />Simular horas extras</Titulo>
      <p className="text-xs text-muted-foreground">Monte um cenário com horas extras de hoje ou de qualquer dia à frente e veja quais ordens voltam ao prazo e quanto custa. Nada é gravado até você aprovar.</p>
      <div className="space-y-1.5 rounded-lg border bg-muted/30 p-2.5 text-sm" data-testid="hora-extra-situacao">
        {!atrasadas.length ? <p className="flex items-center gap-1.5 text-success"><CalendarCheck className="h-4 w-4 shrink-0" />Com as horas já programadas, nenhuma ordem termina depois do prazo.</p>
          : <p><strong>{atrasadas.length} ordem(ns)</strong> terminam depois do prazo: {atrasadas.map(o => `OP nº ${o.numero} (${o.atrasoDias} dia(s))`).join(", ")}.</p>}
        {!!semPrevisao && <p className="text-xs text-muted-foreground">{semPrevisao} ordem(ns) estão paradas por falta de material, máquina ou ficha: hora extra não resolve essas.</p>}
        {!!atrasadas.length && <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <label className="flex items-center gap-2 text-xs"><Checkbox checked={sabado} onCheckedChange={v => setSabado(v === true)} />Considerar sábado como turno extra</label>
          {sugestao.extras.length ? <Button size="sm" variant="outline" className="h-7" onClick={usarSugestao} data-testid="usar-sugestao-hora-extra">Usar a sugestão do sistema ({duracao(sugestao.minutos)})</Button>
            : <span className="text-xs text-destructive">Não há hora extra possível antes do término dessas ordens (limite de {duracao(dados.config.max_hora_extra_dia_minutos)} por dia).</span>}
        </div>}
      </div>

      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_5rem_5rem]">
        <div className="min-w-0 space-y-1"><Label htmlFor="he-maq">Máquina</Label>
          <Select value={nova.maquina} onValueChange={v => setNova({ ...nova, maquina: v })}><SelectTrigger id="he-maq" className="h-8"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="todas">Todas as máquinas</SelectItem>{dados.maquinas.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label htmlFor="he-data">Dia</Label><Input id="he-data" type="date" className="h-8" min={hoje} value={nova.data} onChange={e => setNova({ ...nova, data: e.target.value || hoje })} /></div>
        <div className="space-y-1"><Label htmlFor="he-horas">Horas</Label><Input id="he-horas" inputMode="decimal" className="h-8" value={nova.minutos} onChange={e => setNova({ ...nova, minutos: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="he-pessoas">Pessoas</Label><Input id="he-pessoas" inputMode="numeric" className="h-8" placeholder={String(pessoasDe(nova.maquina === "todas" ? null : nova.maquina))} value={nova.pessoas} onChange={e => setNova({ ...nova, pessoas: e.target.value.replace(/\D/g, "") })} /></div>
      </div>
      <div className="flex justify-end"><Button size="sm" variant="outline" onClick={adicionar}>Incluir na simulação</Button></div>

      {!cenario.length ? <Vazio>Inclua uma hora extra acima, ou use a sugestão do sistema, para ver o efeito nos prazos.</Vazio> : <div className="space-y-2" data-testid="simulacao-hora-extra">
        <div className="space-y-1">{cenario.map((h, i) => <div key={i} className="flex flex-wrap items-center gap-2 rounded-md border border-dashed p-2" data-testid="hora-extra-simulada">
          <p className="min-w-0 flex-1 basis-40 text-sm">{dataBr(h.data)} · {nomeMaquina(h.maquinaId)} · <strong>{duracao(h.minutos)}</strong><span className="text-muted-foreground"> · {h.pessoas} pessoa(s){comCusto && ` · ${reais(custoDe(h))}`}</span>{acimaDoLimite(h) && <span className="block text-xs text-warning">Acima do limite de {duracao(dados.config.max_hora_extra_dia_minutos)} por dia definido na Configuração.</span>}</p>
          <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Tirar da simulação" onClick={() => setCenario(c => c.filter((_, n) => n !== i))}><X className="h-4 w-4" /></Button>
        </div>)}</div>
        <div className="space-y-1.5 rounded-lg border border-primary/40 bg-primary/5 p-2.5 text-sm" data-testid="resultado-hora-extra">
          <p className="font-semibold" data-testid="hora-extra-total">Resultado: {duracao(sim.minutos)} de hora extra{comCusto && <> · custo estimado {reais(custoCenario)}</>}</p>
          {sim.semEfeito ? <p className="text-warning">Essas horas não mudam a data de nenhuma ordem. Tente outro dia ou outra máquina.</p> : <>
            {!!sim.recuperadas.length && <p className="text-success">Voltam ao prazo: {sim.recuperadas.map(i => `OP nº ${i.numero} (termina em ${dataBr(i.depois)})`).join(", ")}.</p>}
            {!!sim.adiantadas.length && <p>Terminam antes: {sim.adiantadas.map(i => `OP nº ${i.numero} (${-i.dias} dia(s) antes)`).join(", ")}.</p>}
          </>}
          {sim.continuamAtrasadas.length ? <p className="text-destructive">Continuam fora do prazo: {sim.continuamAtrasadas.map(o => `OP nº ${o.numero} (${o.atrasoDias} dia(s))`).join(", ")}.</p> : !!atrasadas.length && <div><Chip tom="bom">Todas as ordens ficam dentro do prazo</Chip></div>}
        </div>
        <div className="flex flex-wrap justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setCenario([])}>Limpar simulação</Button><Button size="sm" disabled={gravando} onClick={aprovar}>{gravando ? "Salvando..." : "Aprovar estas horas extras"}</Button></div>
      </div>}
    </CardContent></Card>

    <Card><CardContent className="space-y-3 p-3">
      <Titulo lado={custoProgramado > 0 && <span className="text-xs font-medium" data-testid="hora-extra-custo-total">Custo estimado: {reais(custoProgramado)}</span>}><Clock className="mr-1 inline h-4 w-4" />Horas extras já aprovadas</Titulo>
      <p className="text-xs text-muted-foreground">Estas horas já contam no plano e nas datas previstas.</p>
      {!comCusto && <p className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground" data-testid="hora-extra-sem-custo">Para ver quanto cada hora extra custa antes de aprovar, informe o valor da hora por pessoa na aba Configuração.</p>}
      {!dados.horasExtras.length ? <Vazio>Nenhuma hora extra aprovada daqui para a frente.</Vazio> : dados.horasExtras.map(h => <div key={h.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
        <p className="min-w-0 flex-1 text-sm">{dataBr(h.data)} · {nomeMaquina(h.maquina_id)} · <strong>{duracao(h.minutos)}</strong>{h.pessoas != null && <span className="text-muted-foreground"> · {h.pessoas} pessoa(s)</span>}{h.custo_estimado != null && <span data-testid="hora-extra-custo"> · {reais(Number(h.custo_estimado))}</span>}{h.observacao && <span className="text-muted-foreground"> · {h.observacao}</span>}</p>
        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Excluir hora extra" onClick={() => setExcluir(h.id)}><Trash2 className="h-4 w-4" /></Button>
      </div>)}
    </CardContent></Card>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={a => !a && setExcluir(null)} itemName="hora extra programada"
      onConfirm={async () => { const { error } = await sb.from("producao_horas_extras").delete().eq("id", excluir); setExcluir(null); if (error) return toast.error("Não foi possível excluir"); recarregar(); }} />
  </div>;
}
