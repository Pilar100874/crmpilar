import { useEffect, useState } from "react";
import { CalendarCheck, CalendarOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dataBr } from "@/lib/estoque/contexto";
import { rotinaAtivaNoDia, type DadosProducao, type DiaCalendarioProducao } from "@/lib/producao/dadosProducao";
import { rodarPilotoAutomatico } from "@/hooks/useProducao";
import { Chip, mensagemErro, sb } from "./comum";

const SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const diaSemanaTexto = (iso: string) => SEMANA[new Date(`${iso}T00:00:00Z`).getUTCDay()];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dados: DadosProducao;
  hoje: string;
  dataInicial?: string;
  estabelecimentoId: string;
  usuarioId?: string | null;
  recarregar: () => void | Promise<unknown>;
}

/** Lets the supervisor disable the production routine on any date or enable a weekend/day off to work. */
export function DiasRotinaDialog({ open, onOpenChange, dados, hoje, dataInicial, estabelecimentoId, usuarioId, recarregar }: Props) {
  const [data, setData] = useState(dataInicial && dataInicial >= hoje ? dataInicial : hoje);
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [remover, setRemover] = useState<DiaCalendarioProducao | null>(null);

  useEffect(() => {
    if (!open) return;
    const alvo = dataInicial && dataInicial >= hoje ? dataInicial : hoje;
    setData(alvo);
    const existente = (dados.diasCalendario ?? []).find(d => d.data === alvo);
    setMotivo(existente?.motivo ?? "");
  }, [open, dataInicial, hoje]); // eslint-disable-line react-hooks/exhaustive-deps

  const aoTrocarData = (novaData: string) => {
    const d = novaData && novaData >= hoje ? novaData : hoje;
    setData(d);
    const existente = (dados.diasCalendario ?? []).find(x => x.data === d);
    setMotivo(existente?.motivo ?? "");
  };

  const status = rotinaAtivaNoDia(dados, data);
  const configuradas = (dados.diasCalendario ?? []).filter(d => d.data >= hoje);

  const alternarData = async () => {
    if (salvando || !data || data < hoje) return;
    setSalvando(true);
    const novoAtivo = !status.ativa;
    try {
      const { error } = await sb.from("producao_dias_calendario").upsert(
        { estabelecimento_id: estabelecimentoId, data, ativo: novoAtivo, motivo: motivo.trim() || null, atualizado_por: usuarioId ?? null, updated_at: new Date().toISOString() },
        { onConflict: "estabelecimento_id,data" },
      );
      if (error) throw error;
      await rodarPilotoAutomatico();
      await recarregar();
      toast.success(novoAtivo ? `Rotina habilitada em ${dataBr(data)}.` : `Rotina desativada em ${dataBr(data)}. Ordens replanejadas.`);
      setMotivo("");
    } catch (e) {
      toast.error(mensagemErro(e, "Não foi possível salvar a alteração da data."));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarRemocao = async () => {
    if (!remover) return;
    const alvo = remover;
    setRemover(null);
    setSalvando(true);
    try {
      const { error } = await sb.from("producao_dias_calendario").delete().eq("id", alvo.id);
      if (error) throw error;
      await rodarPilotoAutomatico();
      await recarregar();
      toast.success(`Data ${dataBr(alvo.data)} voltou à regra padrão da semana.`);
    } catch (e) {
      toast.error(mensagemErro(e, "Não foi possível remover a configuração da data."));
    } finally {
      setSalvando(false);
    }
  };

  const situacaoTexto = status.motivo === "desativada_usuario"
    ? "Rotina desativada manualmente"
    : status.motivo === "fim_de_semana"
      ? "Fim de semana / folga — desativada por padrão"
      : status.motivo === "habilitada_usuario"
        ? "Habilitada manualmente para trabalho"
        : status.motivo === "hora_extra"
          ? "Ativa por hora extra aprovada"
          : "Dia de trabalho normal — rotina ativa";

  return <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="dias-rotina-dialog">
        <DialogHeader>
          <DialogTitle>Desativar ou habilitar datas da produção</DialogTitle>
          <DialogDescription>Desative a rotina em feriados ou paradas, ou habilite um fim de semana para trabalhar naquele dia. O planejamento se ajusta sozinho.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="dia-rotina-data">Data</Label>
                <Input id="dia-rotina-data" type="date" min={hoje} value={data} onChange={e => aoTrocarData(e.target.value)} data-testid="dia-rotina-input" />
              </div>
              <div className="space-y-1">
                <Label>Situação atual</Label>
                <div className="flex min-h-9 items-center rounded-md border bg-background px-2.5 py-1.5 text-xs" data-testid="dia-rotina-situacao">
                  <span className="font-medium">{diaSemanaTexto(data)}:</span>&nbsp;<span className="text-muted-foreground">{situacaoTexto}</span>
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="dia-rotina-motivo">Motivo (opcional)</Label>
              <Input id="dia-rotina-motivo" maxLength={120} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder={status.ativa ? "Ex.: Feriado, emenda, parada coletiva" : "Ex.: Turno extra de sábado, demanda urgente"} data-testid="dia-rotina-motivo" />
            </div>
            <Button type="button" disabled={salvando} variant={status.ativa ? "destructive" : "default"} className="w-full gap-1.5" onClick={alternarData} data-testid="dia-rotina-alternar">
              {status.ativa ? <CalendarOff className="h-4 w-4" /> : <CalendarCheck className="h-4 w-4" />}
              {salvando ? "Salvando e replanejando..." : status.ativa ? `Desativar rotina em ${dataBr(data)}` : `Habilitar rotina em ${dataBr(data)}`}
            </Button>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Datas configuradas ({configuradas.length})</h3>
            {!configuradas.length ? (
              <p className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">Nenhuma data personalizada. Finais de semana ficam desativados automaticamente.</p>
            ) : (
              <ul className="max-h-52 space-y-1.5 overflow-y-auto" data-testid="dias-rotina-lista">
                {configuradas.map(item => (
                  <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{dataBr(item.data)} · {diaSemanaTexto(item.data)}</p>
                      {item.motivo && <p className="break-words text-muted-foreground">{item.motivo}</p>}
                    </div>
                    <Chip tom={item.ativo ? "bom" : "ruim"}>{item.ativo ? "Habilitada" : "Desativada"}</Chip>
                    <button type="button" disabled={salvando} onClick={() => setRemover(item)} aria-label={`Voltar ${dataBr(item.data)} ao padrão`} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
    <DeleteConfirmDialog
      open={!!remover}
      onOpenChange={a => !a && setRemover(null)}
      onConfirm={confirmarRemocao}
      title="Restaurar padrão da data?"
      description={remover ? `A configuração manual de ${dataBr(remover.data)} será removida e essa data voltará a seguir os dias de trabalho da semana.` : ""}
      confirmLabel="Restaurar padrão"
      loadingLabel="Restaurando..."
    />
  </>;
}