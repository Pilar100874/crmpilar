import { useMemo, useState } from "react";
import { Trash2, UserX, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dataBr } from "@/lib/estoque/contexto";
import { MOTIVOS_PARADA } from "@/lib/producao/chaoDeFabrica";
import { pessoasDaProducao } from "@/lib/producao/rotinaDoDia";
import type { DadosProducao } from "@/lib/producao/dadosProducao";
import { Chip, mensagemErro, nomesDe, sb, Titulo, Vazio } from "./comum";

/** The supervisor only reports who is absent and which machine stopped; the plan reacts to it. */
export function OcorrenciasProducao({ dados: todos, hoje, recarregar, maquinaId }: { dados: DadosProducao; hoje: string; recarregar: () => void; /** Sector routine: only this machine and the people enabled on it. */ maquinaId?: string }) {
  const dados = useMemo(() => { if (!maquinaId) return { ...todos, operadores: pessoasDaProducao(todos) }; const equipe = todos.habilitados.filter(h => h.maquina_id === maquinaId).map(h => h.usuario_id), doSetor = (id: string) => !equipe.length || equipe.includes(id);
    return { ...todos, operadores: pessoasDaProducao(todos).filter(o => doSetor(o.id)), faltas: todos.faltas.filter(f => doSetor(f.funcionario_id)), paradas: todos.paradas.filter(p => p.maquina_id === maquinaId) }; }, [todos, maquinaId]);
  const nomes = useMemo(() => nomesDe(todos), [todos]);
  const [falta, setFalta] = useState({ funcionario: "", data: hoje, motivo: "" });
  const [parada, setParada] = useState({ maquina: maquinaId ?? "", motivo: "defeito", descricao: "", retorno: "" });
  const [excluir, setExcluir] = useState<{ id: string; nome: string } | null>(null);
  const fim = (erro: any, certo: string) => { if (erro) return toast.error(mensagemErro(erro, "Não foi possível salvar")); toast.success(certo); recarregar(); };

  const registrarFalta = async () => {
    if (!falta.funcionario) return toast.error("Escolha o funcionário que faltou");
    const { error } = await sb.from("producao_faltas").insert({ funcionario_id: falta.funcionario, data: falta.data, motivo: falta.motivo.trim() || null });
    if (error?.code === "23505") return toast.error("Esta falta já foi registrada");
    if (!error) setFalta({ funcionario: "", data: hoje, motivo: "" });
    fim(error, "Falta registrada; o plano foi recalculado");
  };
  const registrarParada = async () => {
    if (!parada.maquina) return toast.error("Escolha a máquina parada");
    const { error } = await sb.from("producao_paradas").insert({ maquina_id: parada.maquina, motivo: parada.motivo, descricao: parada.descricao.trim() || null, previsao_retorno: parada.retorno ? new Date(parada.retorno + "T00:00:00").toISOString() : null });
    if (!error) setParada({ maquina: maquinaId ?? "", motivo: "defeito", descricao: "", retorno: "" });
    fim(error, "Máquina parada registrada; o plano foi recalculado");
  };
  const cobertura = (funcionario: string, data: string) => todos.habilitados.filter(h => h.usuario_id === funcionario).map(h => {
    const outros = todos.habilitados.filter(x => x.maquina_id === h.maquina_id && x.usuario_id !== funcionario && !todos.faltas.some(f => f.funcionario_id === x.usuario_id && f.data === data));
    return { maquina: nomes.maquina(h.maquina_id), outros: outros.map(x => nomes.pessoa(x.usuario_id)) };
  });

  return <div className="grid gap-3 lg:grid-cols-2" data-testid="ocorrencias-producao">
    <Card><CardContent className="space-y-3 p-3">
      <Titulo><UserX className="mr-1 inline h-4 w-4" />Funcionários que faltaram</Titulo>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="min-w-0 space-y-1"><Label htmlFor="falta-func">Funcionário</Label>
          <Select value={falta.funcionario} onValueChange={v => setFalta({ ...falta, funcionario: v })}><SelectTrigger id="falta-func" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger>
            <SelectContent>{dados.operadores.map(o => <SelectItem key={o.id} value={o.id}>{o.nome}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label htmlFor="falta-data">Dia</Label><Input id="falta-data" type="date" className="h-8" min={hoje} value={falta.data} onChange={e => setFalta({ ...falta, data: e.target.value || hoje })} /></div>
      </div>
      <div className="space-y-1"><Label htmlFor="falta-motivo">Motivo (opcional)</Label><Input id="falta-motivo" className="h-8" value={falta.motivo} onChange={e => setFalta({ ...falta, motivo: e.target.value })} /></div>
      {!dados.operadores.length && <p className="text-xs text-muted-foreground">Nenhum usuário está marcado como operador de máquina no cadastro de usuários.</p>}
      <div className="flex justify-end"><Button size="sm" onClick={registrarFalta}>Registrar falta</Button></div>
      {!dados.faltas.length ? <Vazio>Nenhuma falta registrada de hoje em diante.</Vazio> : dados.faltas.map(f => <div key={f.id} className="space-y-1 rounded-md border p-2" data-testid="falta">
        <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1 text-sm font-medium">{nomes.pessoa(f.funcionario_id)} · {dataBr(f.data)}{f.motivo && <span className="font-normal text-muted-foreground"> · {f.motivo}</span>}</p>
          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Excluir falta" onClick={() => setExcluir({ id: f.id, nome: `falta de ${nomes.pessoa(f.funcionario_id)}` })}><Trash2 className="h-4 w-4" /></Button></div>
        <div className="flex flex-wrap gap-1">{cobertura(f.funcionario_id, f.data).map(c => <Chip key={c.maquina} tom={c.outros.length ? "bom" : "ruim"}>{c.maquina}: {c.outros.length ? `pode operar ${c.outros.join(", ")}` : "sem outro operador habilitado"}</Chip>)}</div>
      </div>)}
    </CardContent></Card>

    <Card><CardContent className="space-y-3 p-3">
      <Titulo><Wrench className="mr-1 inline h-4 w-4" />Máquinas paradas</Titulo>
      <div className="grid gap-2 sm:grid-cols-2">
        {!maquinaId && <div className="min-w-0 space-y-1"><Label htmlFor="parada-maq">Máquina</Label>
          <Select value={parada.maquina} onValueChange={v => setParada({ ...parada, maquina: v })}><SelectTrigger id="parada-maq" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger>
            <SelectContent>{dados.maquinas.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>}
        <div className="min-w-0 space-y-1"><Label htmlFor="parada-motivo">Problema</Label>
          <Select value={parada.motivo} onValueChange={v => setParada({ ...parada, motivo: v })}><SelectTrigger id="parada-motivo" className="h-8"><SelectValue /></SelectTrigger>
            <SelectContent>{MOTIVOS_PARADA.map(m => <SelectItem key={m.id} value={m.id}>{m.rotulo}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label htmlFor="parada-desc">O que aconteceu</Label><Input id="parada-desc" className="h-8" value={parada.descricao} onChange={e => setParada({ ...parada, descricao: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="parada-retorno">Previsão de volta (opcional)</Label><Input id="parada-retorno" type="date" className="h-8" min={hoje} value={parada.retorno} onChange={e => setParada({ ...parada, retorno: e.target.value })} /></div>
      </div>
      <p className="text-xs text-muted-foreground">Sem previsão de volta, as ordens dessa máquina passam para as máquinas alternativas da ficha do produto.</p>
      <div className="flex justify-end"><Button size="sm" onClick={registrarParada}>Registrar máquina parada</Button></div>
      {!dados.paradas.length ? <Vazio>Nenhuma máquina parada.</Vazio> : dados.paradas.map(p => <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 p-2" data-testid="parada">
        <p className="min-w-0 flex-1 text-sm"><strong>{nomes.maquina(p.maquina_id)}</strong> · {MOTIVOS_PARADA.find(m => m.id === p.motivo)?.rotulo}{p.descricao && ` · ${p.descricao}`}<span className="block text-xs text-muted-foreground">Parada desde {new Date(p.inicio).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {p.previsao_retorno ? `volta prevista ${new Date(p.previsao_retorno).toLocaleDateString("pt-BR")}` : "sem previsão de volta"}</span></p>
        <Button size="sm" variant="outline" onClick={async () => fim((await sb.from("producao_paradas").update({ fim: new Date().toISOString() }).eq("id", p.id)).error, "Máquina liberada; o plano foi recalculado")}>Voltou a funcionar</Button>
      </div>)}
    </CardContent></Card>

    <DeleteConfirmDialog open={!!excluir} onOpenChange={a => !a && setExcluir(null)} itemName={excluir?.nome}
      onConfirm={async () => { const { error } = await sb.from("producao_faltas").delete().eq("id", excluir!.id); setExcluir(null); fim(error, "Falta excluída"); }} />
  </div>;
}
