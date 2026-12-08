import { useEffect, useState, type ReactNode, type RefObject } from "react";
import type { LucideIcon } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

/** Painéis e barra que flutuam por cima da cena, no mesmo formato do construtor de bots. */
const PAINEL_BASE = "pointer-events-auto flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border-2 border-border/60 bg-gradient-to-b from-background to-border shadow-lg";
/** Lado a lado quando a área é larga; empilhados embaixo, deixando os controles do 3D livres, quando é estreita. */
export const painel = (largo: boolean, largura: string) => `${PAINEL_BASE} ${largo ? `max-h-full ${largura}` : "max-h-[45%] w-full"}`;
export const laterais = (largo: boolean) => largo ? "flex min-h-0 flex-1 items-start justify-between gap-2" : "flex min-h-0 flex-1 flex-col justify-end gap-2 pb-[5.5rem]";
/** Largura mínima da área de trabalho para os painéis caberem ao lado da cena. */
export function useAreaLarga(ref: RefObject<HTMLElement>, minimo = 900) {
  const [largo, setLargo] = useState(() => window.innerWidth >= minimo + 280);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const o = new ResizeObserver(([e]) => setLargo(e.contentRect.width >= minimo));
    o.observe(el); return () => o.disconnect();
  }, [ref, minimo]);
  return largo;
}
export const BARRA = "pointer-events-auto flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border-2 border-border/60 bg-card/95 px-2.5 py-2 shadow-lg backdrop-blur";
/** Added to a bar on narrow workspaces: finger-sized buttons and fields. */
export const BARRA_TOQUE = "[&_button]:min-h-10 [&_button]:min-w-10 [&_input]:h-10";
export const CAMADA = "pointer-events-none absolute inset-0 z-10 flex flex-col gap-2 p-2";

export function Grupo({ nome, icone: Icone, total, aberto, onAlternar, children }: { nome: string; icone: LucideIcon; total?: number; aberto: boolean; onAlternar: () => void; children: ReactNode }) {
  return <Collapsible open={aberto} onOpenChange={onAlternar}>
    <CollapsibleTrigger className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors ${aberto ? "bg-foreground text-background" : "text-foreground hover:bg-muted/60"}`}>
      <span className="flex min-w-0 items-center gap-3"><Icone className={`h-4 w-4 shrink-0 ${aberto ? "" : "text-muted-foreground"}`}/><span className="truncate text-xs font-medium">{nome}</span></span>
      <span className="flex shrink-0 items-center gap-2">{total !== undefined && <span className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-semibold ${aberto ? "bg-background/20" : "bg-foreground text-background"}`}>{total}</span>}<span className={`text-xs ${aberto ? "opacity-70" : "text-muted-foreground"}`}>{aberto ? "−" : "+"}</span></span>
    </CollapsibleTrigger>
    <CollapsibleContent><div className="relative ml-4 space-y-0.5 py-1 pl-2"><span className="absolute bottom-0 left-0 top-0 w-px bg-foreground/40"/>{children}</div></CollapsibleContent>
  </Collapsible>;
}
