import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { lerPrecoDigitado } from "@/lib/orcamento/alcadaDesconto";
import { ROTULO_SITUACAO_PARCELA, resumirCredito, situacaoDaParcela, type ParcelaCliente, type SituacaoParcela } from "@/lib/orcamento/parcelasCliente";

interface Props {
  empresaId?: string | null;
  limiteDigitado: string;
  onLimiteChange: (valor: string) => void;
  podeDefinirCredito: boolean;
}

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const data = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const hojeLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

const CLASSE: Record<SituacaoParcela, string> = {
  em_aberto: "bg-primary/10 text-primary border-primary/30",
  vencida: "bg-destructive/10 text-destructive border-destructive/40",
  paga: "bg-muted text-foreground border-border",
  cancelada: "bg-muted text-muted-foreground border-border line-through",
};

type Filtro = "todas" | SituacaoParcela;
const ROTULO_FILTRO: Record<Filtro, string> = { todas: "Todas", em_aberto: "Em aberto", vencida: "Vencidas", paga: "Pagas", cancelada: "Canceladas" };
const FILTROS: Filtro[] = ["todas", "em_aberto", "vencida", "paga", "cancelada"];

/** Aba Financeiro do cadastro da empresa: limite de crédito e parcelas (em aberto, vencidas, pagas, canceladas). */
export function EmpresaFinanceiroTab({ empresaId, limiteDigitado, onLimiteChange, podeDefinirCredito }: Props) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const hoje = hojeLocal();

  const { data: parcelas = [], isLoading, error } = useQuery({
    queryKey: ["empresa-parcelas", empresaId],
    enabled: !!empresaId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("fiscal_titulos")
        .select("id, tipo, parcela, vencimento, valor, situacao, recebido_em, nota:notas_fiscais(numero, serie)")
        .eq("empresa_id", empresaId)
        .order("vencimento", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ParcelaCliente[];
    },
  });

  const limite = limiteDigitado.trim() === "" ? null : lerPrecoDigitado(limiteDigitado);
  const resumo = useMemo(() => resumirCredito(parcelas, limite ?? null, hoje), [parcelas, limite, hoje]);
  const comSituacao = useMemo(() => parcelas.map((p) => ({ ...p, sit: situacaoDaParcela(p, hoje) })), [parcelas, hoje]);
  const contagem = (f: Filtro) => (f === "todas" ? comSituacao.length : comSituacao.filter((p) => p.sit === f).length);
  const visiveis = filtro === "todas" ? comSituacao : comSituacao.filter((p) => p.sit === filtro);
  const temPagar = parcelas.some((p) => p.tipo === "pagar");

  return (
    <div className="space-y-4" data-testid="empresa-financeiro">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="col-span-2 min-w-0 space-y-1 rounded-md border p-3 xl:col-span-4">
          <Label htmlFor="empresa-limite-credito" className="text-xs">Limite de crédito (R$)</Label>
          <Input id="empresa-limite-credito" className="h-8 max-w-xs" inputMode="decimal" placeholder="Não informado" disabled={!podeDefinirCredito}
            value={limiteDigitado} onChange={(e) => onLimiteChange(e.target.value)} />
          <p className="text-[11px] text-muted-foreground">
            {podeDefinirCredito ? "Em aberto mais o pedido acima deste valor vai para aprovação." : "Somente administrador altera o limite."}
          </p>
        </div>
        <Quadro titulo="Em aberto" valor={moeda(resumo.emAberto)} />
        <Quadro titulo="Vencido" valor={moeda(resumo.vencido)} destaque={resumo.vencido > 0 ? "text-destructive" : undefined} />
        <Quadro titulo="Crédito disponível" valor={resumo.disponivel == null ? "Sem limite" : moeda(resumo.disponivel)}
          destaque={resumo.disponivel != null && resumo.disponivel < 0 ? "text-destructive" : undefined} />
        <Quadro titulo="Já pago" valor={moeda(resumo.pago)} />
      </div>

      <div className="rounded-md border">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <span className="mr-2 text-sm font-medium">Parcelas</span>
          {FILTROS.map((f) => (
            <Button key={f} type="button" size="sm" variant={filtro === f ? "default" : "outline"} className="h-7 text-xs" onClick={() => setFiltro(f)}>
              {ROTULO_FILTRO[f]} ({contagem(f)})
            </Button>
          ))}
        </div>

        {!empresaId ? (
          <p className="p-6 text-center text-sm text-muted-foreground">As parcelas aparecem depois que a empresa for salva.</p>
        ) : isLoading ? (
          <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : error ? (
          <p className="p-6 text-center text-sm text-destructive">Não foi possível carregar as parcelas desta empresa.</p>
        ) : visiveis.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {parcelas.length === 0 ? "Esta empresa ainda não tem parcelas. Elas são criadas quando uma nota fiscal é emitida." : "Nenhuma parcela nesta situação."}
          </p>
        ) : (
          <>
            {/* Celular: cartões, para não haver rolagem horizontal */}
            <ul className="divide-y md:hidden">
              {visiveis.map((p) => (
                <li key={p.id} className="space-y-1 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{moeda(Number(p.valor))}</span>
                    <Badge variant="outline" className={CLASSE[p.sit]}>{ROTULO_SITUACAO_PARCELA[p.sit]}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Nota {p.nota?.numero ?? "—"} · Parcela {p.parcela}{temPagar ? ` · ${p.tipo === "pagar" ? "A pagar" : "A receber"}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">Vencimento {data(p.vencimento)}{p.recebido_em ? ` · Pago em ${data(p.recebido_em)}` : ""}</p>
                </li>
              ))}
            </ul>
            <table className="hidden w-full text-sm md:table">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="p-3 font-medium">Nota</th>
                  <th className="p-3 font-medium">Parcela</th>
                  {temPagar && <th className="p-3 font-medium">Tipo</th>}
                  <th className="p-3 font-medium">Vencimento</th>
                  <th className="p-3 text-right font-medium">Valor</th>
                  <th className="p-3 font-medium">Pago em</th>
                  <th className="p-3 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="p-3">{p.nota?.numero ?? "—"}{p.nota?.serie ? ` / ${p.nota.serie}` : ""}</td>
                    <td className="p-3">{p.parcela}</td>
                    {temPagar && <td className="p-3">{p.tipo === "pagar" ? "A pagar" : "A receber"}</td>}
                    <td className="p-3">{data(p.vencimento)}</td>
                    <td className="p-3 text-right tabular-nums">{moeda(Number(p.valor))}</td>
                    <td className="p-3">{data(p.recebido_em)}</td>
                    <td className="p-3"><Badge variant="outline" className={CLASSE[p.sit]}>{ROTULO_SITUACAO_PARCELA[p.sit]}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}

function Quadro({ titulo, valor, destaque }: { titulo: string; valor: string; destaque?: string }) {
  return (
    <div className="min-w-0 rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className={`mt-1 truncate text-base font-semibold ${destaque ?? ""}`}>{valor}</p>
    </div>
  );
}
