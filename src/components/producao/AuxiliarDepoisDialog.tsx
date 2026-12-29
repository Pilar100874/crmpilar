import { useEffect, useMemo, useState } from "react";
import { CalendarClock, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { mensagemErro, nomesDe, sb } from "@/components/producao/comum";
import { dataBr } from "@/lib/estoque/contexto";
import type { DadosProducao } from "@/lib/producao/dadosProducao";
import type { EquipeIncompleta } from "@/lib/producao/liberacaoRotina";
import { pessoasDaProducao } from "@/lib/producao/rotinaDoDia";

interface Props {
  item: EquipeIncompleta | null;
  aoFechar: () => void;
  dados: DadosProducao;
  dia: string;
  hoje: string;
  estabelecimentoId: string;
  usuarioId: string | null;
  recarregar: () => void;
}

/** Leaves the helper work of a service for later: the service runs without the helper now and the work stays as a pending task. */
export function AuxiliarDepoisDialog({ item, aoFechar, dados, dia, hoje, estabelecimentoId, usuarioId, recarregar }: Props) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const pessoas = useMemo(() => pessoasDaProducao(dados), [dados]);
  const [titulo, setTitulo] = useState(""), [pessoa, setPessoa] = useState(""), [quando, setQuando] = useState(dia), [minutos, setMinutos] = useState("60"), [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!item) return;
    setTitulo(`Auxílio da OP nº ${item.numero} — ${item.etapa}`); setPessoa(""); setQuando(dia); setMinutos("60");
  }, [item?.ordemId, item?.maquinaId, item?.etapa, dia]); // eslint-disable-line react-hooks/exhaustive-deps
  const operadores = item ? item.faltam - item.faltamAjudantes : 0;
  const min = Math.round(Number(minutos));
  const valido = !!titulo.trim() && !!pessoa && !!quando && quando >= dia && min > 0 && min <= 1440;

  const salvar = async () => {
    if (!item || !valido) return toast.error("Informe o que será feito, quem vai fazer, o dia e o tempo previsto");
    setSalvando(true);
    const { error } = await sb.from("producao_auxilios_adiados").upsert({
      estabelecimento_id: estabelecimentoId, data: dia, ordem_id: item.ordemId, maquina_id: item.maquinaId, etapa: item.etapa,
      titulo: titulo.trim(), funcionario_id: pessoa, data_prevista: quando, minutos: min, criado_por: usuarioId, concluido_em: null, concluido_por: null,
    }, { onConflict: "ordem_id,maquina_id,etapa,data" });
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível deixar o serviço do auxiliar para depois"));
    toast.success(`Serviço do auxiliar agendado para ${nomes.pessoa(pessoa)} em ${dataBr(quando)}`);
    recarregar(); aoFechar();
  };

  return <Dialog open={!!item} onOpenChange={o => !o && aoFechar()}>
    <DialogContent className="max-w-md" data-testid="auxiliar-depois">
      <DialogHeader>
        <DialogTitle>Auxiliar faz depois</DialogTitle>
        {item && <DialogDescription>OP nº {item.numero} · {nomes.produto(item.produtoId)} na {nomes.maquina(item.maquinaId)}, {item.inicio} – {item.fim} de {dia === hoje ? "hoje" : dataBr(dia)}. O serviço roda sem {item.faltamAjudantes} ajudante(s) e a parte do auxiliar fica agendada como pendência.</DialogDescription>}
      </DialogHeader>
      {item && <div className="space-y-3">
        {operadores > 0 && <p className="rounded-lg border border-warning/40 bg-warning/5 p-2.5 text-sm"><TriangleAlert className="mr-1 inline h-4 w-4 text-warning" />Ainda falta(m) {operadores} operador(es) neste serviço: o dia continua travado até completar a equipe.</p>}
        <div className="space-y-1">
          <Label htmlFor="aux-titulo">O que o auxiliar vai fazer depois</Label>
          <Input id="aux-titulo" value={titulo} maxLength={160} onChange={e => setTitulo(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Quem vai fazer</Label>
          <Select value={pessoa} onValueChange={setPessoa}>
            <SelectTrigger aria-label="Quem vai fazer" data-testid="auxiliar-depois-pessoa"><SelectValue placeholder="Escolha o funcionário" /></SelectTrigger>
            <SelectContent>{pessoas.map(p => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="aux-quando">Em que dia</Label>
            <Input id="aux-quando" type="date" min={dia} value={quando} onChange={e => setQuando(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="aux-minutos">Tempo previsto (min)</Label>
            <Input id="aux-minutos" type="number" min={1} max={1440} value={minutos} onChange={e => setMinutos(e.target.value)} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Esse tempo entra no dia do funcionário escolhido e a pendência fica na Rotina do Dia até ser marcada como feita.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={aoFechar}>Cancelar</Button>
          <Button size="sm" disabled={!valido || salvando} onClick={salvar} data-testid="auxiliar-depois-salvar"><CalendarClock className="mr-1 h-4 w-4" />{salvando ? "Salvando..." : "Deixar para depois"}</Button>
        </div>
      </div>}
    </DialogContent>
  </Dialog>;
}
