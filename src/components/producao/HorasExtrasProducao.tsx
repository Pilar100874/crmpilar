import { useMemo, useState } from "react";
import { Clock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dataBr } from "@/lib/estoque/contexto";
import { custoHoraConfigurado, custoHoraExtra, pessoasDaHoraExtra, reais } from "@/lib/producao/custoHorasExtras";
import { fichasDe, montarEntrada, type DadosProducao } from "@/lib/producao/dadosProducao";
import { compararPlanos, planejar, sugerirHorasExtras } from "@/lib/producao/planejamento";
import { duracao, mensagemErro, nomesDe, sb, Titulo, Vazio } from "./comum";

/** Overtime is planned as a simulation: what it recovers is shown before anything is approved. */
export function HorasExtrasProducao({ dados, hoje, recarregar }: { dados: DadosProducao; hoje: string; recarregar: () => void }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const [sabado, setSabado] = useState(false), [gravando, setGravando] = useState(false);
  const fichas = useMemo(() => fichasDe(dados), [dados]), comCusto = custoHoraConfigurado(dados.config);
  const pessoasDe = (maquinaId: string | null) => pessoasDaHoraExtra(fichas, maquinaId, dados.maquinas.map(m => m.id));
  const custoDe = (h: { maquinaId: string | null; data: string; minutos: number }, pessoas = pessoasDe(h.maquinaId)) => custoHoraExtra({ minutos: h.minutos, data: h.data, pessoas }, dados.config);
  const [nova, setNova] = useState({ maquina: "todas", data: hoje, minutos: "", pessoas: "" }), [excluir, setExcluir] = useState<string | null>(null);
  const entrada = useMemo(() => montarEntrada(dados, hoje), [dados, hoje]), atual = useMemo(() => planejar(entrada), [entrada]);
  const sugestao = useMemo(() => sugerirHorasExtras(entrada, { maxPorDiaMinutos: dados.config.max_hora_extra_dia_minutos, incluirSabado: sabado }), [entrada, dados.config.max_hora_extra_dia_minutos, sabado]);
  const impacto = useMemo(() => compararPlanos(atual, sugestao.plano), [atual, sugestao]);
  const atrasadas = atual.ordens.filter(o => o.atrasoDias > 0 && !o.bloqueio), op = (id: string) => `OP nº ${atual.ordens.find(o => o.id === id)?.numero}`;

  const custoSugerido = sugestao.extras.reduce((t, h) => t + custoDe(h), 0);
  const custoProgramado = dados.horasExtras.reduce((t, h) => t + (Number(h.custo_estimado) || 0), 0);

  const aprovar = async () => {
    setGravando(true);
    const { error } = await sb.from("producao_horas_extras").insert(sugestao.extras.map(h => ({ maquina_id: h.maquinaId, data: h.data, minutos: Math.round(h.minutos), observacao: "Planejada para recuperar prazos", pessoas: pessoasDe(h.maquinaId), custo_estimado: comCusto ? custoDe(h) : null })));
    if (!error) await sb.from("producao_decisoes").insert({ tipo: "hora_extra", resumo: `${duracao(sugestao.minutos)} de hora extra aprovadas${comCusto ? ` (custo estimado ${reais(custoSugerido)})` : ""}; ${impacto.recuperadas.length} ordem(ns) voltam ao prazo`, detalhes: sugestao.extras });
    setGravando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar as horas extras"));
    toast.success("Horas extras aprovadas"); recarregar();
  };
  const adicionar = async () => {
    const minutos = Math.round(Number(nova.minutos.replace(",", ".")) * 60);
    if (!(minutos > 0)) return toast.error("Informe quantas horas extras");
    const maquinaId = nova.maquina === "todas" ? null : nova.maquina, pessoas = nova.pessoas.trim() ? Math.round(Number(nova.pessoas)) : pessoasDe(maquinaId);
    if (!(pessoas >= 0)) return toast.error("Informe quantas pessoas farão a hora extra");
    const { error } = await sb.from("producao_horas_extras").insert({ maquina_id: maquinaId, data: nova.data, minutos, pessoas, custo_estimado: comCusto ? custoDe({ maquinaId, data: nova.data, minutos }, pessoas) : null });
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar a hora extra"));
    setNova({ ...nova, minutos: "", pessoas: "" }); toast.success("Hora extra registrada"); recarregar();
  };

  return <div className="grid gap-3 lg:grid-cols-2" data-testid="horas-extras-producao">
    <Card><CardContent className="space-y-2 p-3">
      <Titulo><Clock className="mr-1 inline h-4 w-4" />Hora extra necessária para cumprir os prazos</Titulo>
      {!atrasadas.length ? <Vazio>Nenhuma ordem está prevista para depois do prazo.</Vazio> : <>
        <p className="text-sm">{atrasadas.length} ordem(ns) terminam depois do prazo: {atrasadas.map(o => `OP nº ${o.numero} (${o.atrasoDias} dia(s))`).join(", ")}.</p>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={sabado} onCheckedChange={v => setSabado(v === true)} />Considerar sábado como turno extra</label>
        {!sugestao.extras.length ? <p className="text-sm text-destructive">Não há hora extra possível antes do término dessas ordens (limite de {duracao(dados.config.max_hora_extra_dia_minutos)} por dia).</p> : <>
          <div className="space-y-1">{sugestao.extras.map((h, i) => <p key={i} className="text-sm" data-testid="hora-extra-sugerida">{dataBr(h.data)} · {nomes.maquina(h.maquinaId)} · <strong>{duracao(h.minutos)}</strong>{comCusto && <span className="text-muted-foreground"> · {pessoasDe(h.maquinaId)} pessoa(s) · {reais(custoDe(h))}</span>}</p>)}</div>
          <p className="text-sm" data-testid="hora-extra-total">Total de {duracao(sugestao.minutos)}{comCusto && <> · custo estimado <strong>{reais(custoSugerido)}</strong></>}. {impacto.recuperadas.length ? <span className="text-success">Voltam ao prazo: {impacto.recuperadas.map(i => `OP nº ${i.numero}`).join(", ")}.</span> : "Nenhuma ordem volta totalmente ao prazo."}</p>
          {!!sugestao.semSolucao.length && <p className="text-sm text-destructive">Continuam atrasadas mesmo com hora extra: {sugestao.semSolucao.map(op).join(", ")}.</p>}
          <div className="flex justify-end"><Button size="sm" disabled={gravando} onClick={aprovar}>{gravando ? "Salvando..." : "Aprovar horas extras"}</Button></div>
        </>}
      </>}
    </CardContent></Card>

    <Card><CardContent className="space-y-3 p-3">
      <Titulo lado={custoProgramado > 0 && <span className="text-xs font-medium" data-testid="hora-extra-custo-total">Custo estimado: {reais(custoProgramado)}</span>}>Horas extras programadas</Titulo>
      {!comCusto && <p className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground" data-testid="hora-extra-sem-custo">Para ver quanto cada hora extra custa antes de aprovar, informe o valor da hora por pessoa na aba Configuração.</p>}
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_5rem_5rem]">
        <div className="min-w-0 space-y-1"><Label htmlFor="he-maq">Máquina</Label>
          <Select value={nova.maquina} onValueChange={v => setNova({ ...nova, maquina: v })}><SelectTrigger id="he-maq" className="h-8"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="todas">Todas as máquinas</SelectItem>{dados.maquinas.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label htmlFor="he-data">Dia</Label><Input id="he-data" type="date" className="h-8" min={hoje} value={nova.data} onChange={e => setNova({ ...nova, data: e.target.value || hoje })} /></div>
        <div className="space-y-1"><Label htmlFor="he-horas">Horas</Label><Input id="he-horas" inputMode="decimal" className="h-8" value={nova.minutos} onChange={e => setNova({ ...nova, minutos: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="he-pessoas">Pessoas</Label><Input id="he-pessoas" inputMode="numeric" className="h-8" placeholder={String(pessoasDe(nova.maquina === "todas" ? null : nova.maquina))} value={nova.pessoas} onChange={e => setNova({ ...nova, pessoas: e.target.value.replace(/\D/g, "") })} /></div>
      </div>
      <div className="flex justify-end"><Button size="sm" variant="outline" onClick={adicionar}>Adicionar hora extra</Button></div>
      {!dados.horasExtras.length ? <Vazio>Nenhuma hora extra programada.</Vazio> : dados.horasExtras.map(h => <div key={h.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
        <p className="min-w-0 flex-1 text-sm">{dataBr(h.data)} · {h.maquina_id ? nomes.maquina(h.maquina_id) : "Todas as máquinas"} · <strong>{duracao(h.minutos)}</strong>{h.pessoas != null && <span className="text-muted-foreground"> · {h.pessoas} pessoa(s)</span>}{h.custo_estimado != null && <span data-testid="hora-extra-custo"> · {reais(Number(h.custo_estimado))}</span>}{h.observacao && <span className="text-muted-foreground"> · {h.observacao}</span>}</p>
        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Excluir hora extra" onClick={() => setExcluir(h.id)}><Trash2 className="h-4 w-4" /></Button>
      </div>)}
    </CardContent></Card>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={a => !a && setExcluir(null)} itemName="hora extra programada"
      onConfirm={async () => { const { error } = await sb.from("producao_horas_extras").delete().eq("id", excluir); setExcluir(null); if (error) return toast.error("Não foi possível excluir"); recarregar(); }} />
  </div>;
}
