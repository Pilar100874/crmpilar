import React, { useEffect, useMemo, useState } from 'react';
import { format, subMonths } from 'date-fns';
import JSZip from 'jszip';
import { ChevronDown, ChevronRight, Download, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { erroDoPeriodo, diasConsiderados, agruparPorUnidade } from '@/lib/logistica/diasFimDeSemanaFeriado';
import {
  gerarRelatorioFimDeSemanaPDF, nomeVeiculo, type ResultadoRelatorioFds, type VeiculoRelatorioFds,
} from '@/lib/logistica/relatorioFimDeSemana';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Todos os veículos disponíveis, já com o nome da unidade. */
  veiculos: VeiculoRelatorioFds[];
  /** Veículos que já vêm marcados ao abrir (os selecionados na tela ou os da unidade filtrada). */
  selecaoInicial: string[];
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

const kmBr = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const RelatorioFimDeSemanaDialog: React.FC<Props> = ({ open, onOpenChange, veiculos, selecaoInicial }) => {
  const mesAnterior = format(subMonths(new Date(), 1), 'yyyy-MM');
  const mesAtual = format(new Date(), 'yyyy-MM');
  const [mesInicio, setMesInicio] = useState(mesAnterior);
  const [mesFim, setMesFim] = useState(mesAnterior);
  const [facultativos, setFacultativos] = useState(false);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [gerando, setGerando] = useState(false);
  const [progresso, setProgresso] = useState('');
  const [resultado, setResultado] = useState<(ResultadoRelatorioFds & { zip: Blob | null }) | null>(null);

  const unidades = useMemo(
    () => agruparPorUnidade(veiculos).map((g) => ({
      ...g, itens: [...g.itens].sort((a, b) => a.placa.localeCompare(b.placa, 'pt-BR')),
    })),
    [veiculos],
  );

  // Ao abrir, parte da seleção feita na tela e mostra abertas as unidades que já têm veículo marcado.
  useEffect(() => {
    if (!open) return;
    const inicial = new Set(selecaoInicial);
    setSelecionados(inicial);
    const comMarcados = unidades.filter((u) => u.itens.some((v) => inicial.has(v.id))).map((u) => u.unidade);
    setAbertas(new Set(comMarcados.length ? comMarcados : unidades.length === 1 ? [unidades[0].unidade] : []));
    setResultado(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Qualquer mudança nas escolhas invalida os arquivos já gerados.
  useEffect(() => { setResultado(null); }, [mesInicio, mesFim, facultativos, selecionados]);

  const erro = erroDoPeriodo(mesInicio, mesFim);
  const dias = useMemo(
    () => (erro ? [] : diasConsiderados({ mesInicio, mesFim, incluirFacultativos: facultativos })),
    [erro, mesInicio, mesFim, facultativos],
  );
  const escolhidos = useMemo(() => veiculos.filter((v) => selecionados.has(v.id)), [veiculos, selecionados]);
  const unidadesEscolhidas = unidades.filter((u) => u.itens.some((v) => selecionados.has(v.id))).length;

  const marcar = (ids: string[], marcado: boolean) => {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      ids.forEach((id) => (marcado ? novo.add(id) : novo.delete(id)));
      return novo;
    });
  };
  const alternarAberta = (unidade: string) => {
    setAbertas((atual) => {
      const novo = new Set(atual);
      if (novo.has(unidade)) novo.delete(unidade); else novo.add(unidade);
      return novo;
    });
  };

  const gerar = async () => {
    if (erro) { toast.error(erro); return; }
    if (!escolhidos.length) { toast.error('Marque pelo menos um veículo.'); return; }
    setGerando(true);
    setResultado(null);
    try {
      const r = await gerarRelatorioFimDeSemanaPDF({
        veiculos: escolhidos, mesInicio, mesFim, incluirFacultativos: facultativos, onProgresso: setProgresso,
      });
      // O arquivo com todos os PDFs fica pronto antes do clique, para o navegador não barrar o download.
      let zip: Blob | null = null;
      if (r.arquivos.length > 1) {
        const pacote = new JSZip();
        r.arquivos.forEach((a) => pacote.file(a.filename, a.blob));
        zip = await pacote.generateAsync({ type: 'blob' });
      }
      setResultado({ ...r, zip });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar o relatório.');
    } finally {
      setGerando(false);
      setProgresso('');
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!gerando) onOpenChange(v); }}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto" data-testid="relatorio-fds-dialogo">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Relatório de finais de semana e feriados
          </DialogTitle>
          <DialogDescription>
            Um PDF para cada unidade, com o mapa do percurso e os km rodados em sábados, domingos e feriados.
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

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label>Veículos por unidade</Label>
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" disabled={gerando}
                  onClick={() => marcar(veiculos.map((v) => v.id), true)}>Marcar todos</Button>
                <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" disabled={gerando}
                  onClick={() => setSelecionados(new Set())}>Limpar</Button>
              </div>
            </div>
            <div className="rounded-md border max-h-64 overflow-y-auto divide-y" data-testid="relatorio-fds-unidades">
              {unidades.length === 0 && (
                <p className="p-3 text-sm text-muted-foreground">Nenhum veículo disponível.</p>
              )}
              {unidades.map((u) => {
                const ids = u.itens.map((v) => v.id);
                const marcados = ids.filter((id) => selecionados.has(id)).length;
                const aberta = abertas.has(u.unidade);
                return (
                  <div key={u.unidade} data-testid={`relatorio-fds-unidade-${u.unidade}`}>
                    <div className="flex items-center gap-2 px-2 py-1.5 bg-muted/40">
                      <Checkbox
                        aria-label={`Marcar todos os veículos de ${u.unidade}`}
                        disabled={gerando}
                        checked={marcados === 0 ? false : marcados === ids.length ? true : 'indeterminate'}
                        onCheckedChange={(v) => marcar(ids, v === true)}
                      />
                      <button type="button" className="flex flex-1 items-center gap-1 text-left text-sm font-medium min-w-0"
                        onClick={() => alternarAberta(u.unidade)} aria-expanded={aberta}>
                        {aberta ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                        <span className="truncate">{u.unidade}</span>
                      </button>
                      <span className="text-xs text-muted-foreground shrink-0">{marcados} de {ids.length}</span>
                    </div>
                    {aberta && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 px-3 py-1.5">
                        {u.itens.map((v) => (
                          <label key={v.id} className="flex items-center gap-2 py-1 text-sm cursor-pointer min-w-0">
                            <Checkbox disabled={gerando} checked={selecionados.has(v.id)}
                              onCheckedChange={(c) => marcar([v.id], c === true)} />
                            <span className="truncate" title={nomeVeiculo(v)}>{nomeVeiculo(v)}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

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

          <p className="text-sm text-muted-foreground" data-testid="relatorio-fds-resumo">
            <span className="font-medium text-foreground">{escolhidos.length} veículo(s)</span> em {unidadesEscolhidas} unidade(s)
            {!erro && ` · ${dias.length} dia(s) entre sábados, domingos e feriados`}
          </p>

          {gerando && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" />
              {progresso || 'Gerando…'}
            </p>
          )}

          {resultado && (
            <div className="rounded-md border border-primary/30 bg-primary/5 divide-y divide-primary/20" data-testid="relatorio-fds-pronto">
              {resultado.arquivos.map((a) => (
                <div key={a.filename} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{a.unidade}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.veiculosComUso} de {a.veiculos} veículo(s) com uso · {kmBr(a.kmTotal)} km
                    </p>
                  </div>
                  <Button size="sm" variant="outline" className="gap-1.5 shrink-0" onClick={() => baixar(a.blob, a.filename)}>
                    <Download className="h-4 w-4" />
                    Baixar PDF
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={gerando}>Fechar</Button>
          {resultado?.zip ? (
            <Button className="gap-2"
              onClick={() => baixar(resultado.zip!, `fim-de-semana-feriados_${resultado.periodoArquivo}.zip`)}>
              <Download className="h-4 w-4" />
              Baixar todos (.zip)
            </Button>
          ) : !resultado ? (
            <Button onClick={gerar} disabled={gerando || !!erro || !escolhidos.length} className="gap-2">
              {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              Gerar relatório
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
