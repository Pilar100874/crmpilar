import { useState, type ReactNode } from "react";
import { Box, Map, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

/** A visual package at the bench, not a fit simulation: top view exposes the real volume contents and 3D shows its open/closed carton. */
export function CaixaEmbalagem({ fechado, nome, medidas, children }: { fechado: boolean; nome: string; medidas?: string; children: ReactNode }) {
  const [modo, setModo] = useState<"3d" | "cima">("3d");
  return <div className="min-w-0 space-y-2">
    <div className="inline-flex gap-1 rounded-lg bg-background/70 p-0.5" role="group" aria-label="Como ver a embalagem">
      <Button type="button" variant={modo === "3d" ? "secondary" : "ghost"} size="sm" className="h-7 px-2 text-xs" aria-pressed={modo === "3d"} onClick={() => setModo("3d")}><Box className="mr-1 h-3.5 w-3.5" />3D</Button>
      <Button type="button" variant={modo === "cima" ? "secondary" : "ghost"} size="sm" className="h-7 px-2 text-xs" aria-pressed={modo === "cima"} onClick={() => setModo("cima")}><Map className="mr-1 h-3.5 w-3.5" />De cima</Button>
    </div>
    {modo === "3d" && <div className="mx-auto max-w-sm" data-testid="caixa-visual-3d">
      <svg viewBox="0 0 400 255" role="img" aria-label={`${fechado ? "Embalagem fechada" : "Embalagem aberta"}: ${nome}${medidas ? `, ${medidas}` : ""}`} className="w-full" strokeLinejoin="round">
        <ellipse cx="205" cy="225" rx="134" ry="16" fill="hsl(var(--foreground) / .06)" />
        {!fechado && <>
          <path d="M90 103 202 48 187 10 61 62Z" fill="hsl(var(--warning) / .24)" stroke="hsl(var(--warning) / .5)" />
          <path d="m202 48 122 54 49-42-126-50Z" fill="hsl(var(--warning) / .19)" stroke="hsl(var(--warning) / .5)" />
          <path d="M90 103 202 48 324 102 214 158Z" fill="hsl(var(--warning) / .35)" stroke="hsl(var(--warning) / .6)" />
          <path d="m109 110 93-45 101 44-90 45Z" fill="hsl(var(--background))" stroke="hsl(var(--warning) / .5)" />
          <path d="m90 103-47 45 114 56 57-46Z" fill="hsl(var(--warning) / .2)" stroke="hsl(var(--warning) / .5)" />
          <path d="m214 158 110-56 54 42-114 59Z" fill="hsl(var(--warning) / .17)" stroke="hsl(var(--warning) / .5)" />
        </>}
        {fechado && <path d="M90 87 202 32 324 86 214 142Z" fill="hsl(var(--warning) / .3)" stroke="hsl(var(--warning) / .65)" />}
        <path d={fechado ? "M90 87 214 142 214 224 90 168Z" : "M90 103 214 158 214 224 90 168Z"} fill="hsl(var(--warning) / .35)" stroke="hsl(var(--warning) / .6)" />
        <path d={fechado ? "M214 142 324 86 324 169 214 224Z" : "M214 158 324 102 324 169 214 224Z"} fill="hsl(var(--warning) / .48)" stroke="hsl(var(--warning) / .65)" />
        {fechado && <>
          <path d="m144 60 122 56 14-7-123-56Z" fill="hsl(var(--primary) / .85)" />
          <path d="m264 116 15-7v82l-15 8Z" fill="hsl(var(--primary) / .85)" />
          <path d="m197 44 65 29-54 26-63-29Z" fill="hsl(var(--background))" stroke="hsl(var(--border))" />
          <path d="m197 54 31 14m-38-9 37 16m-45-12 37 17" stroke="hsl(var(--foreground) / .6)" strokeWidth="2" />
        </>}
        <text x="112" y="125" transform="matrix(1,.45,0,1,0,0)" fontSize="13" fontWeight="700" fill="hsl(var(--foreground) / .65)">PILAR</text>
        <path d="m109 166 8 4v10l-8-4Zm12 6 8 4v10l-8-4Z" fill="hsl(var(--foreground) / .4)" />
        {medidas && <text x="203" y="250" textAnchor="middle" fontSize="11" fill="hsl(var(--muted-foreground))">{medidas}</text>}
      </svg>
      <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground"><PackageCheck className="h-3.5 w-3.5" />{nome} · {fechado ? "fechada" : "aberta"}</p>
    </div>}
    <div className={modo === "3d" ? "mt-2" : "pt-2"}>{children}</div>
  </div>;
}
