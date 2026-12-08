import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Building2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { qtd } from "@/lib/estoque/contexto";

const sb = supabase as any;

interface LinhaMinimo {
  unidadeId: string;
  nome: string;
  cidade?: string | null;
  uf?: string | null;
  saldo: number;
  minimo: string;
}

export function ProdutoEstoqueMinimoFilialTab({
  produtoId,
  estabelecimentoId,
  unidadeMedida,
  onTotalAtualizado,
  somenteLeitura = false,
}: {
  produtoId?: string;
  estabelecimentoId: string;
  unidadeMedida?: string | null;
  onTotalAtualizado?: (somaTotal: number) => void;
  /** Peça para manutenção: os mínimos vêm das máquinas de cada unidade. */
  somenteLeitura?: boolean;
}) {
  const [linhas, setLinhas] = useState<LinhaMinimo[]>([]);
  const [loading, setLoading] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!produtoId || !estabelecimentoId) return;
    let ativo = true;
    setLoading(true);
    Promise.all([
      sb.from("unidades").select("id, nome, cidade, uf").eq("estabelecimento_id", estabelecimentoId).order("nome"),
      sb.from("estoque_saldos_unidade").select("unidade_id, saldo, estoque_minimo").eq("estabelecimento_id", estabelecimentoId).eq("produto_id", produtoId),
    ]).then(([uRes, sRes]: any[]) => {
      if (!ativo) return;
      const mapa = new Map<string, { saldo: number; minimo: number }>();
      for (const s of sRes.data ?? []) {
        mapa.set(s.unidade_id, { saldo: Number(s.saldo ?? 0), minimo: Number(s.estoque_minimo ?? 0) });
      }
      setLinhas(
        (uRes.data ?? []).map((u: any) => {
          const reg = mapa.get(u.id);
          return {
            unidadeId: u.id,
            nome: u.nome,
            cidade: u.cidade,
            uf: u.uf,
            saldo: reg?.saldo ?? 0,
            minimo: String(reg?.minimo ?? 0),
          };
        })
      );
      setLoading(false);
    });
    return () => { ativo = false; };
  }, [produtoId, estabelecimentoId]);

  const atualizarValor = (unidadeId: string, valor: string) => {
    setLinhas((prev) => prev.map((l) => (l.unidadeId === unidadeId ? { ...l, minimo: valor } : l)));
  };

  const salvar = async () => {
    if (!produtoId || !estabelecimentoId) return;
    for (const l of linhas) {
      const n = Number(String(l.minimo).replace(",", "."));
      if (Number.isNaN(n) || n < 0) {
        toast.error(`Informe um estoque mínimo válido (zero ou positivo) para ${l.nome}`);
        return;
      }
    }
    setSalvando(true);
    try {
      const payload = linhas.map((l) => ({
        estabelecimento_id: estabelecimentoId,
        produto_id: produtoId,
        unidade_id: l.unidadeId,
        saldo: l.saldo,
        estoque_minimo: Number(String(l.minimo).replace(",", ".")) || 0,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await sb
        .from("estoque_saldos_unidade")
        .upsert(payload, { onConflict: "estabelecimento_id,produto_id,unidade_id" });
      if (error) throw error;

      const somaTotal = payload.reduce((acc, p) => acc + p.estoque_minimo, 0);
      await sb.from("produtos").update({ estoque_minimo: somaTotal }).eq("id", produtoId);
      onTotalAtualizado?.(somaTotal);
      toast.success("Estoque mínimo por filial salvo");
    } catch (e: any) {
      toast.error(e.message || "Erro ao salvar estoque mínimo por filial");
    } finally {
      setSalvando(false);
    }
  };

  if (!produtoId) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Salve o produto primeiro para definir o estoque mínimo de cada filial.
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando filiais...
      </div>
    );
  }

  const un = unidadeMedida || "UN";
  const somaTotal = linhas.reduce((acc, l) => acc + (Number(String(l.minimo).replace(",", ".")) || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="text-sm font-medium">Estoque mínimo por filial</p>
            <p className="text-xs text-muted-foreground">{somenteLeitura ? 'Peça para manutenção: o mínimo de cada unidade é a soma das quantidades exigidas pelas máquinas dela.' : 'Defina a quantidade mínima ideal em cada unidade. A soma atualiza o mínimo consolidado do produto.'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Mínimo total: {qtd(somaTotal)} {un}</Badge>
          {!somenteLeitura && <Button type="button" size="sm" disabled={salvando || !linhas.length} onClick={salvar}>
            {salvando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
            Salvar mínimos
          </Button>}
        </div>
      </div>

      {!linhas.length ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma filial cadastrada nesta empresa.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {linhas.map((l) => {
            const minNum = Number(String(l.minimo).replace(",", ".")) || 0;
            const abaixo = minNum > 0 && l.saldo < minNum;
            return (
              <Card key={l.unidadeId}>
                <CardContent className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{l.nome}</span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {[l.cidade && l.uf ? `${l.cidade}/${l.uf}` : l.uf, `Saldo atual: ${qtd(l.saldo)} ${un}`].filter(Boolean).join(" • ")}
                    </p>
                    {abaixo && <span className="text-[11px] font-medium text-destructive">Saldo abaixo do mínimo</span>}
                  </div>
                  <div className="w-28 shrink-0">
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      aria-label={`Estoque mínimo ${l.nome}`}
                      value={l.minimo}
                      readOnly={somenteLeitura}
                      onChange={(e) => atualizarValor(l.unidadeId, e.target.value)}
                    />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}