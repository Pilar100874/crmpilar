import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function OrcamentoTelaCheia({ children }: { children: ReactNode }) {
  const [maximizado, setMaximizado] = useState(false);
  const [destino] = useState(() => document.createElement("div"));
  const [encaixe, setEncaixe] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    destino.className = maximizado
      ? "fixed inset-0 z-[10000] flex h-dvh w-full min-w-0 flex-col overflow-hidden bg-background"
      : "flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background";
    const pai = maximizado ? document.body : encaixe;
    pai?.appendChild(destino);
    return () => { destino.remove(); };
  }, [destino, encaixe, maximizado]);

  useEffect(() => {
    if (!maximizado) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const sair = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector('[role="dialog"]')) setMaximizado(false);
    };
    window.addEventListener("keydown", sair);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener("keydown", sair);
    };
  }, [maximizado]);

  return <>
    <div ref={setEncaixe} className="h-full min-h-0 min-w-0 flex-1" />
    {createPortal(<>
      {maximizado && <style>{`body > [data-radix-portal], body > [role="dialog"], body > [data-state][class*="fixed"] { z-index: 10020 !important; }`}</style>}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-card px-3 py-2">
        <span className="text-sm font-semibold">Orçamento</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 gap-1.5"
          onClick={() => setMaximizado(atual => !atual)}
          aria-label={maximizado ? "Restaurar orçamento" : "Maximizar orçamento"}
          title={maximizado ? "Restaurar orçamento" : "Maximizar orçamento"}
        >
          {maximizado ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          {maximizado ? "Restaurar" : "Maximizar"}
        </Button>
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{children}</div>
    </>, destino)}
  </>;
}