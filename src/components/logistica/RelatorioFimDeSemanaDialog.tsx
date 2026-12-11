import React, { useEffect, useMemo, useState } from 'react';
import { format, subMonths } from 'date-fns';
import { Download, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { erroDoPeriodo, diasConsiderados, agruparPorUnidade } from '@/lib/logistica/diasFimDeSemanaFeriado';
import {
  gerarRelatorioFimDeSemanaPDF, type ResultadoRelatorioFds, type VeiculoRelatorioFds,
} from '@/lib/logistica/relatorioFimDeSemana';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Veículos que entram no relatório, já com o nome da unidade. */
  veiculos: VeiculoRelatorioFds[];
  /** Verdadeiro quando a lista veio da seleção feita na tela; falso quando são todos os do filtro. */
  selecaoManual: boolean;
}

function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const RelatorioFimDeSemanaDialog: React.FC<Props> = ({ open, onOpenChange, veiculos, selecaoManual }) => {
  const mesAnterior = format(subMonths(new Date(), 1), 'yyyy-MM');
  const mesAtual = format(new Date(), 'yyyy-MM');
  const [mesInicio, setMesInicio] = useState(mesAnterior);
  const [mesFim, setMesFim] = useState(mesAnterior);
  const [facultativos, setFacultativos] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [progresso, setProgresso] = useState('');
  const [resultado, setResultado] = useState<ResultadoRelatorioFds | null>(null);

  // Qualquer mudança nas escolhas invalida o arquivo já gerado.
  useEffect(() => { setResultado(null); }, [mesInicio, mesFim, facultativos, veiculos, open]);

  const erro = erroDoPeriodo(mesInicio, mesFim);
  const dias = useMemo(
    () => (erro ? [] : diasConsiderados({ mesInicio, mesFim, incluirFacultativos: facultativos })),
    [erro, mesInicio, mesFim, facultativos],
  );
  const unidades = useMemo(() => agruparPorUnidade(veiculos), [veiculos]);

  const gerar = async () => {
    if (erro) { toast.error(erro); return; }
    if (!veiculos.length) { toast.error('Nenhum veículo para o relatório.'); return; }
    setGerando(true);
    setResultado(null);
    try {
      const r = await gerarRelatorioFimDeSemanaPDF({
        veiculos, mesInicio, mesFim, incluirFacultativos: facultativos, onProgresso: setProgresso,
      });
      setResultado(r);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar o relatório.');
    } finally {
      setGerando(false);
      setProgresso('');
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!gerando) onOpenChange(v); }}>
      <DialogContent className="max-w-md" data-testid="relatorio-fds-dialogo">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Relatório de finais de semana e feriados
          </DialogTitle>
          <DialogDescription>
            PDF com o mapa do percurso e os km rodados em sábados, domingos e feriados, separado por unidade.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="fds-mes-inicio">Mês inicial</Label>
              <Input id="fds-mes-inicio" type="month" value={mesInicio} max={mesAtual} disabled={gerando}
                onChange={(e) => setMesInicio(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fds-mes-fim">Mês final</Label>
              <Input id="fds-mes-fim" type="month" value={mesFim} max={mesAtual} disabled={gerando}
                onChange={(e) => setMesFim(e.target.value)} />
            </div>
          </div>
          {erro && <p className="text-sm text-destructive" role="alert">{erro}</p>}

          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <Checkbox checked={facultativos} disabled={gerando} className="mt-0.5"
              onCheckedChange={(v) => setFacultativos(v === true)} />
            <span>
              Contar também Carnaval e Corpus Christi
              <span className="block text-xs text-muted-foreground">
                Feriados nacionais e os cadastrados no Ponto entram sempre.
              </span>
            </span>
          </label>

          <div className="rounded-md border bg-muted/40 p-3 text-sm space-y-1" data-testid="relatorio-fds-resumo">
            <p>
              <span className="font-medium">{veiculos.length} veículo(s)</span>{' '}
              {selecaoManual ? 'selecionado(s) na tela' : 'do filtro de unidade (nenhum selecionado na tela)'}
              {unidades.length > 0 && ` em ${unidades.length} unidade(s)`}
            </p>
            {!erro && <p className="text-muted-foreground">{dias.length} dia(s) entre sábados, domingos e feriados</p>}
          </div>

          {gerando && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" />
              {progresso || 'Gerando…'}
            </p>
          )}
          {resultado && (
            <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm" data-testid="relatorio-fds-pronto">
              Relatório pronto: {resultado.veiculosComUso} veículo(s) com uso e{' '}
              {resultado.kmTotal.toLocaleString('pt-BR', { minimumFractionDigits: 1 })} km no período.
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={gerando}>Fechar</Button>
          {resultado ? (
            <Button onClick={() => baixar(resultado.blob, resultado.filename)} className="gap-2">
              <Download className="h-4 w-4" />
              Baixar PDF
            </Button>
          ) : (
            <Button onClick={gerar} disabled={gerando || !!erro || !veiculos.length} className="gap-2">
              {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              Gerar relatório
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
