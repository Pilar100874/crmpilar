import { useMemo, useState } from "react";
import jsPDF from "jspdf";
import QRCode from "qrcode";
import { Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ehVagaChao, enderecoExibido, type ComPlanta, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { etiquetasDoSetor, urlLeitura, type EtiquetaEndereco, type TipoEtiqueta } from "@/lib/estoque/leituraEndereco";

const TIPOS: { id: TipoEtiqueta; nome: string }[] = [
  { id: "posicao", nome: "Uma por posição" }, { id: "coluna", nome: "Uma por coluna (módulo)" }, { id: "rua", nome: "Uma por linha" }, { id: "setor", nome: "Depósito inteiro" },
];
const FORMATOS = [{ id: "a4", nome: "Folha A4 · 24 por folha" }, { id: "termica", nome: "Etiqueta 100 × 50 mm" }] as const;
const LIMITE = 3000;
/** Labels printed from a preview address would open the preview, so they always point at the published app. */
const origemEtiqueta = () => /localhost|lovable\.app|lovableproject\.com/.test(window.location.hostname) ? "https://crm.pilar.com.br" : window.location.origin;

function desenharQr(doc: jsPDF, texto: string, x: number, y: number, lado: number) {
  const qr = QRCode.create(texto, { errorCorrectionLevel: "M" });
  const n = qr.modules.size, celula = lado / n;
  doc.setFillColor(0, 0, 0);
  for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (qr.modules.data[l * n + c]) doc.rect(x + c * celula, y + l * celula, celula + 0.02, celula + 0.02, "F");
}
function desenharEtiqueta(doc: jsPDF, e: EtiquetaEndereco, x: number, y: number, w: number, h: number, origem: string) {
  const margem = Math.min(w, h) * 0.09, lado = h - margem * 2, textoX = x + margem * 2 + lado, larguraTexto = w - lado - margem * 3;
  desenharQr(doc, urlLeitura(origem, e.alvo), x + margem, y + margem, lado);
  doc.setTextColor(0, 0, 0); doc.setFont("helvetica", "bold");
  let tamanho = h * 0.62;
  doc.setFontSize(tamanho);
  while (tamanho > 6 && doc.getTextWidth(e.titulo) > larguraTexto) { tamanho -= 0.5; doc.setFontSize(tamanho); }
  doc.text(e.titulo, textoX, y + h * 0.5, { baseline: "middle" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(Math.max(6, h * 0.2));
  doc.text(doc.splitTextToSize(e.detalhe, larguraTexto)[0], textoX, y + h - margem, { baseline: "bottom" });
}
export function gerarPdf(etiquetas: EtiquetaEndereco[], formato: typeof FORMATOS[number]["id"], origem: string) {
  if (formato === "termica") {
    const doc = new jsPDF({ unit: "mm", format: [100, 50], orientation: "landscape" });
    etiquetas.forEach((e, i) => { if (i) doc.addPage([100, 50], "landscape"); desenharEtiqueta(doc, e, 0, 0, 100, 50, origem); });
    return doc;
  }
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const colunas = 3, linhas = 8, margem = 8, w = (210 - margem * 2) / colunas, h = (297 - margem * 2) / linhas;
  etiquetas.forEach((e, i) => {
    const naFolha = i % (colunas * linhas);
    if (i && !naFolha) doc.addPage();
    const x = margem + (naFolha % colunas) * w, y = margem + Math.floor(naFolha / colunas) * h;
    doc.setDrawColor(190); doc.setLineWidth(0.1); doc.rect(x, y, w, h);
    desenharEtiqueta(doc, e, x, y, w, h, origem);
  });
  return doc;
}

/** Prints QR labels for the saved addresses of a sector: per position, column, street or the whole sector. */
export function EtiquetasEnderecoPainel({ setorId, nomeSetor, locais, config }: { setorId: string; nomeSetor: string; locais: LocalizacaoEstoque[]; /** Saved sector plan: labels print the sequence defined in the editor. */ config?: ComPlanta }) {
  const [tipo, setTipo] = useState<TipoEtiqueta>("posicao");
  const [rua, setRua] = useState("todas");
  const [modulo, setModulo] = useState("todos");
  const [formato, setFormato] = useState<typeof FORMATOS[number]["id"]>("a4");
  const [gerando, setGerando] = useState(false);
  // The filters list what people read on the racks: the shown line and its position.
  const racks = useMemo(() => locais.filter(l => !ehVagaChao(l)).map(l => { const e = enderecoExibido(config, l.rua, l.modulo); return { rua: e.linha, modulo: e.modulo }; }), [locais, config]);
  const ruas = useMemo(() => [...new Set(racks.map(l => l.rua))].sort((a, b) => a - b), [racks]);
  const modulos = useMemo(() => rua === "todas" ? [] : [...new Set(racks.filter(l => l.rua === Number(rua)).map(l => l.modulo))].sort((a, b) => a - b), [racks, rua]);
  const filtraRua = tipo !== "setor", filtraModulo = (tipo === "posicao" || tipo === "coluna") && rua !== "todas";
  const etiquetas = useMemo(() => etiquetasDoSetor(setorId, nomeSetor, locais, tipo, { rua: filtraRua && rua !== "todas" ? Number(rua) : undefined, modulo: filtraModulo && modulo !== "todos" ? Number(modulo) : undefined }, config), [setorId, nomeSetor, locais, tipo, rua, modulo, filtraRua, filtraModulo, config]);
  const campo = "h-8 text-xs";

  const gerar = () => {
    if (!etiquetas.length) return;
    if (etiquetas.length > LIMITE) { toast.error(`São ${etiquetas.length.toLocaleString("pt-BR")} etiquetas. Escolha uma linha para gerar até ${LIMITE.toLocaleString("pt-BR")} por vez.`); return; }
    setGerando(true);
    // Lets the button show progress before the document is drawn.
    setTimeout(() => {
      try { gerarPdf(etiquetas, formato, origemEtiqueta()).save(`etiquetas-${nomeSetor.trim().replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase() || "setor"}-${tipo}.pdf`); toast.success(`${etiquetas.length.toLocaleString("pt-BR")} etiquetas geradas.`); }
      catch { toast.error("Não foi possível gerar as etiquetas."); }
      finally { setGerando(false); }
    }, 30);
  };

  if (!locais.length) return <p className="px-1 py-1 text-[11px] text-muted-foreground">Salve o armazenamento para gerar as etiquetas dos endereços.</p>;
  return <div className="space-y-2 py-1 pr-1">
    <div className="space-y-1"><Label className="text-[10px] text-muted-foreground">O que cada etiqueta lê</Label>
      <Select value={tipo} onValueChange={v => setTipo(v as TipoEtiqueta)}><SelectTrigger className={campo} aria-label="O que cada etiqueta lê"><SelectValue /></SelectTrigger><SelectContent>{TIPOS.map(t => <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>)}</SelectContent></Select></div>
    {filtraRua && !!ruas.length && <div className="grid grid-cols-2 gap-1.5">
      <div className="min-w-0 space-y-1"><Label className="text-[10px] text-muted-foreground">Rua</Label>
        <Select value={rua} onValueChange={v => { setRua(v); setModulo("todos"); }}><SelectTrigger className={campo} aria-label="Linha das etiquetas"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas</SelectItem>{ruas.map(r => <SelectItem key={r} value={String(r)}>Linha {String(r).padStart(2, "0")}</SelectItem>)}</SelectContent></Select></div>
      {filtraModulo && <div className="min-w-0 space-y-1"><Label className="text-[10px] text-muted-foreground">Coluna</Label>
        <Select value={modulo} onValueChange={setModulo}><SelectTrigger className={campo} aria-label="Coluna das etiquetas"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todas</SelectItem>{modulos.map(m => <SelectItem key={m} value={String(m)}>Módulo {String(m).padStart(2, "0")}</SelectItem>)}</SelectContent></Select></div>}
    </div>}
    <div className="space-y-1"><Label className="text-[10px] text-muted-foreground">Formato</Label>
      <Select value={formato} onValueChange={v => setFormato(v as typeof formato)}><SelectTrigger className={campo} aria-label="Formato das etiquetas"><SelectValue /></SelectTrigger><SelectContent>{FORMATOS.map(f => <SelectItem key={f.id} value={f.id}>{f.nome}</SelectItem>)}</SelectContent></Select></div>
    <Button type="button" size="sm" className="h-8 w-full text-xs" disabled={gerando || !etiquetas.length} onClick={gerar}>{gerando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Printer className="mr-1.5 h-4 w-4" />}Gerar {etiquetas.length.toLocaleString("pt-BR")} {etiquetas.length === 1 ? "etiqueta" : "etiquetas"} (PDF)</Button>
    <p className="text-[10px] text-muted-foreground">Cada etiqueta traz o QR code e o número do endereço. Vale para os endereços já salvos.</p>
  </div>;
}
