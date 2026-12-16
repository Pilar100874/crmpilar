import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lerNomesUsuarios } from "@/lib/estoque/quemSeparou";
import { descreverEtapa, type RegistroEtapa } from "@/lib/estoque/travasSeparacao";

/** Who did each step of an order's picking, oldest first. Read-only. */
export function EtapasSeparacao({ pedidoId, produtos }: { pedidoId: string; produtos: Map<string, string> }) {
  const [linhas, setLinhas] = useState<{ texto: string; quando: string }[] | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    let ativo = true;
    (async () => {
      const { data, error } = await supabase.from("estoque_separacao_etapas").select("id,etapa,usuario_id,created_at,detalhes").eq("orcamento_id", pedidoId).order("created_at").order("id").limit(500);
      if (!ativo) return;
      if (error) { setErro(true); setLinhas([]); return; }
      const nomes = await lerNomesUsuarios((data ?? []).map(r => r.usuario_id)).catch(() => new Map<string, string>());
      if (!ativo) return;
      setLinhas((data ?? []).map(r => ({ texto: descreverEtapa(r as RegistroEtapa, nomes, produtos), quando: new Date(r.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) })));
    })();
    return () => { ativo = false; };
  }, [pedidoId, produtos]);
  if (!linhas) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Lendo quem fez cada etapa...</p>;
  if (erro) return <p role="alert" className="text-sm text-destructive">Não foi possível ler quem fez cada etapa.</p>;
  if (!linhas.length) return <p className="text-sm text-muted-foreground">Nenhuma etapa registrada para este pedido.</p>;
  return <ol className="space-y-1" data-testid="etapas-separacao">{linhas.map((l, i) => <li key={i} className="flex gap-2 text-sm"><span className="shrink-0 tabular-nums text-muted-foreground">{l.quando}</span><span className="min-w-0 break-words">{l.texto}</span></li>)}</ol>;
}
