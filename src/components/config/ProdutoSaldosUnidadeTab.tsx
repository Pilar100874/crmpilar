import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Building2, Boxes, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { qtd } from "@/lib/estoque/contexto";

const sb = supabase as any;

interface UnidadeLinha {
  id: string;
  nome: string;
  cidade?: string | null;
  uf?: string | null;
  cnpj?: string | null;
  saldo: number;
  updatedAt: string | null;
}

export function ProdutoSaldosUnidadeTab({
  produtoId,
  estabelecimentoId,
  unidadeMedida,
  saldoGeral,
}: {
  produtoId?: string;
  estabelecimentoId: string;
  unidadeMedida?: string | null;
  saldoGeral?: number | null;
}) {
  const [linhas, setLinhas] = useState<UnidadeLinha[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!produtoId || !estabelecimentoId) return;
    let ativo = true;
    setLoading(true);
    Promise.all([
      sb.from("unidades").select("id, nome, cidade, uf, cnpj").eq("estabelecimento_id", estabelecimentoId).order("nome"),
      sb.from("estoque_saldos_unidade").select("unidade_id, saldo, updated_at").eq("estabelecimento_id", estabelecimentoId).eq("produto_id", produtoId),
    ]).then(([uRes, sRes]: any[]) => {
      if (!ativo) return;
      const mapa = new Map<string, { saldo: number; updated_at: string | null }>();
      for (const s of sRes.data ?? []) {
        mapa.set(s.unidade_id, { saldo: Number(s.saldo ?? 0), updated_at: s.updated_at ?? null });
      }
      const montado: UnidadeLinha[] = (uRes.data ?? []).map((u: any) => {
        const reg = mapa.get(u.id);
        return {
          id: u.id,
          nome: u.nome,
          cidade: u.cidade,
          uf: u.uf,
          cnpj: u.cnpj,
          saldo: reg ? reg.saldo : 0,
          updatedAt: reg?.updated_at ?? null,
        };
      });
      setLinhas(montado);
      setLoading(false);
    });
    return () => { ativo = false; };
  }, [produtoId, estabelecimentoId]);

  if (!produtoId) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Salve o produto primeiro para visualizar o saldo de estoque por unidade.
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando saldos por unidade...
      </div>
    );
  }

  const totalUnidades = linhas.reduce((acc, l) => acc + l.saldo, 0);
  const geral = Number(saldoGeral ?? 0);
  const un = unidadeMedida || "UN";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3">
        <div className="flex items-center gap-2 min-w-0">
          <Boxes className="h-4 w-4 shrink-0 text-primary" />
          <span className="text-sm font-medium">Saldo por unidade (somente visualização)</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="secondary">Total nas unidades: {qtd(totalUnidades)} {un}</Badge>
          {Math.abs(geral - totalUnidades) > 0.0001 && (
            <Badge variant="outline">Saldo geral: {qtd(geral)} {un}</Badge>
          )}
        </div>
      </div>

      {!linhas.length ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma unidade (filial) cadastrada nesta empresa.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {linhas.map((u) => (
            <Card key={u.id}>
              <CardContent className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-medium text-sm">
                    <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{u.nome}</span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {[u.cidade && u.uf ? `${u.cidade}/${u.uf}` : u.uf, u.updatedAt ? `Atualizado em ${new Date(u.updatedAt).toLocaleString("pt-BR")}` : "Sem movimentação"].filter(Boolean).join(" • ")}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <div className={`text-base font-semibold ${u.saldo < 0 ? "text-destructive" : "text-foreground"}`}>
                    {qtd(u.saldo)} <span className="text-xs font-normal text-muted-foreground">{un}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}