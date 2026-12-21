import { useEffect, useRef, useState, type FormEvent, type HTMLAttributes, type ReactNode } from "react";
import JsBarcode from "jsbarcode";
import { Camera, Check, Loader2, Package, ScanLine, TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QRScanner } from "@/components/ferramentas/QRScanner";
import { cn } from "@/lib/utils";

/** Whether the screen is wide enough (tablet or computer) to keep the map and side panels on screen. */
export function useTelaLarga(minimo = 600) {
  const consulta = `(min-width: ${minimo}px)`;
  const [larga, setLarga] = useState(() => typeof window !== "undefined" && window.matchMedia(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia(consulta), ouvir = () => setLarga(m.matches);
    ouvir(); m.addEventListener("change", ouvir);
    return () => m.removeEventListener("change", ouvir);
  }, [consulta]);
  return larga;
}

/** One panel of the picking and packing stations: icon, title, a status slot on the right and the content. */
export function PainelEstacao({ icone: Icone, titulo, lateral, children, className, ...resto }: { icone: LucideIcon; titulo: string; lateral?: ReactNode } & HTMLAttributes<HTMLElement>) {
  return <section className={cn("min-w-0 rounded-2xl border border-border/70 bg-card p-3 shadow-sm sm:p-4", className)} {...resto}>
    <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-tight"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted/60"><Icone className="h-4 w-4 text-muted-foreground" /></span>{titulo}</h3>
      {lateral}
    </header>
    {children}
  </section>;
}

export type TomEstado = "pronto" | "ok" | "aviso" | "erro";
const TOM: Record<TomEstado, string> = { pronto: "bg-primary/10 text-primary", ok: "bg-success/10 text-success", aviso: "bg-warning/10 text-warning", erro: "bg-destructive/10 text-destructive" };
export function SeloEstado({ tom, children }: { tom: TomEstado; children: ReactNode }) {
  return <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium", TOM[tom])}><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />{children}</span>;
}

/** Progress in equal segments, like the lines of a check list. */
export function Segmentos({ total, feitos, rotulo }: { total: number; feitos: number; rotulo: string }) {
  const n = Math.min(Math.max(total, 1), 24);
  return <div className="flex gap-1" role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitos}>
    {Array.from({ length: n }, (_, i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < Math.round((feitos / Math.max(total, 1)) * n) ? "bg-success" : "bg-muted")} />)}
  </div>;
}

export function FotoProduto({ src, nome, grande = false, destaque = false }: { src?: string | null; nome: string; grande?: boolean; destaque?: boolean }) {
  const [falhou, setFalhou] = useState(false);
  const lado = destaque ? "h-full w-full border-0 bg-transparent p-5" : grande ? "h-16 w-16" : "h-10 w-10";
  return src && !falhou
    ? <img src={src} alt={`Foto de ${nome}`} loading="lazy" onError={() => setFalhou(true)} className={cn("shrink-0 rounded-xl border border-border bg-background object-contain", lado)} />
    : <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-xl border border-border bg-muted/50", lado)}><Package className={cn("text-muted-foreground", destaque ? "h-20 w-20 stroke-1" : grande ? "h-7 w-7" : "h-5 w-5")} /></span>;
}

/** The product's barcode drawn as it is printed on the package, so the operator can compare before reading. */
export function CodigoBarras({ codigo }: { codigo: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [ok, setOk] = useState(true);
  useEffect(() => {
    if (!ref.current) return;
    try {
      // A barcode needs pure black on white to be readable by scanners, whatever the theme.
      JsBarcode(ref.current, codigo, { format: /^\d{13}$/.test(codigo) ? "EAN13" : "CODE128", height: 34, width: 1.4, fontSize: 11, margin: 4, lineColor: "#000", background: "#fff" });
      setOk(true);
    } catch { setOk(false); }
  }, [codigo]);
  if (!ok) return <p className="rounded-lg border border-dashed border-border px-2 py-1.5 text-center font-mono text-xs">{codigo}</p>;
  return <div className="flex justify-center overflow-hidden rounded-lg border border-dashed border-border bg-background p-1"><svg ref={ref} role="img" aria-label={`Código de barras ${codigo}`} className="h-auto max-w-full" /></div>;
}

interface LeitorProps {
  /** Receives the text read; returns a message when the code is wrong. */
  onLer: (texto: string) => Promise<string | void> | string | void;
  rotulo: string;
  ajuda?: string;
  desabilitado?: boolean;
}
/** Reads a barcode or QR code from a hand reader (types and sends Enter), the camera or the keyboard. */
export function LeitorCodigo({ onLer, rotulo, ajuda, desabilitado }: LeitorProps) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [lendo, setLendo] = useState(false);
  const [camera, setCamera] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  // Hand readers type into the focused field; on touch screens focusing would open the keyboard over the screen.
  useEffect(() => { if (window.matchMedia("(pointer: fine)").matches) campo.current?.focus(); }, []);
  async function ler(valor: string) {
    if (lendo || !valor.trim()) return;
    setCamera(false); setLendo(true);
    try {
      const falha = await onLer(valor.trim());
      setErro(falha || ""); if (!falha) setTexto("");
    } catch { setErro("Não foi possível conferir o código. Tente de novo."); }
    finally { setLendo(false); if (window.matchMedia("(pointer: fine)").matches) campo.current?.focus(); }
  }
  const enviar = (e: FormEvent) => { e.preventDefault(); void ler(texto); };
  return <div className="space-y-2" data-testid="leitor-codigo">
    <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={enviar}>
      <Input ref={campo} autoComplete="off" className="col-span-2 h-9 min-w-0 text-sm" aria-label={rotulo} aria-invalid={!!erro} placeholder="Bipe ou digite o código" disabled={desabilitado} value={texto} onChange={e => { setTexto(e.target.value); setErro(""); }} />
      <Button type="submit" size="sm" className="h-9 min-w-0" disabled={desabilitado || lendo || !texto.trim()}>{lendo ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ScanLine className="mr-1.5 h-4 w-4" />}Conferir</Button>
      <Button type="button" size="sm" variant="outline" className="h-9 w-9 shrink-0 p-0" aria-label="Ler com a câmera" title="Ler com a câmera" aria-pressed={camera} disabled={desabilitado} onClick={() => setCamera(v => !v)}><Camera className="h-4 w-4" /></Button>
    </form>
    {erro && <p role="alert" className="flex gap-2 rounded-lg bg-destructive/10 p-2 text-sm font-medium text-destructive" data-testid="erro-leitura"><TriangleAlert className="h-4 w-4 shrink-0" />{erro}</p>}
    {!erro && ajuda && <p className="text-xs text-muted-foreground">{ajuda}</p>}
    {camera && <QRScanner onScan={valor => void ler(valor)} onClose={() => setCamera(false)} />}
  </div>;
}
export const SeloLido = () => <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success"><Check className="h-3.5 w-3.5" />Código conferido</span>;
