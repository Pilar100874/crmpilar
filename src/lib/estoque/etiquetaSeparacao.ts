import jsPDF from "jspdf";

/** Volume labels of a picked order: one label per volume, numbered 1/5, 2/5... when there is more than one. */
export const MAX_VOLUMES_ETIQUETA = 500;
export interface DadosEtiquetaSeparacao { pedido: string; cliente: string; ordemCompra?: string | null; nfe?: string | null; vaga?: string | null; volumes: number }
export interface EtiquetaVolume { pedido: string; cliente: string; ordemCompra: string; nfe: string; vaga: string; volumes: number; /** "2/5"; empty for a single volume. */ sequencia: string }
export type FormatoEtiquetaSeparacao = "termica" | "a4";

/** Whole number of volumes between 1 and the limit, or null when the typed value cannot be printed. */
export function volumesValidos(valor: unknown): number | null {
  const n = typeof valor === "string" ? Number(valor.trim().replace(",", ".")) : Number(valor);
  return Number.isInteger(n) && n >= 1 && n <= MAX_VOLUMES_ETIQUETA ? n : null;
}
const limpo = (v?: string | null) => (v ?? "").trim();
export function etiquetasDaSeparacao(d: DadosEtiquetaSeparacao): EtiquetaVolume[] {
  const total = volumesValidos(d.volumes);
  if (!total) return [];
  return Array.from({ length: total }, (_, i) => ({ pedido: limpo(d.pedido), cliente: limpo(d.cliente), ordemCompra: limpo(d.ordemCompra), nfe: limpo(d.nfe), vaga: limpo(d.vaga), volumes: total, sequencia: total > 1 ? `${i + 1}/${total}` : "" }));
}
/** NF-e number of the order: an authorized note wins over the others; cancelled notes and drafts without number never appear. */
export function numeroNfeDoPedido(notas: { numero?: string | number | null; serie?: string | number | null; situacao?: string | null; created_at?: string | null }[]): string {
  const validas = notas.filter(n => limpo(String(n.numero ?? "")) && n.situacao !== "cancelada" && n.situacao !== "inutilizada")
    .sort((a, b) => Number(b.situacao === "autorizada") - Number(a.situacao === "autorizada") || String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  const n = validas[0];
  return n ? `${limpo(String(n.numero))}${limpo(String(n.serie ?? "")) ? ` / série ${limpo(String(n.serie))}` : ""}` : "";
}

function ajustar(doc: jsPDF, texto: string, largura: number, tamanho: number, minimo = 6) {
  doc.setFontSize(tamanho);
  while (tamanho > minimo && doc.getTextWidth(texto) > largura) { tamanho -= 0.5; doc.setFontSize(tamanho); }
}
function desenhar(doc: jsPDF, e: EtiquetaVolume, x: number, y: number, w: number, h: number) {
  const m = 4, largura = w - m * 2, rotulo = (t: string, px: number, py: number, centro = false) => { doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.text(t, px, py, centro ? { align: "center" } : undefined); };
  doc.setTextColor(0, 0, 0); doc.setDrawColor(0); doc.setLineWidth(0.3);
  rotulo("CLIENTE", x + m, y + m + 2);
  doc.setFont("helvetica", "bold"); doc.setFontSize(13);
  const nome = doc.splitTextToSize(e.cliente || "Cliente não informado", largura).slice(0, 2) as string[];
  doc.text(nome, x + m, y + m + 8);
  let linha = y + m + 8 + nome.length * 5.5;
  doc.line(x + m, linha - 2.5, x + w - m, linha - 2.5);
  const campos: [string, string][] = [["PEDIDO", e.pedido || "-"], ["ORDEM DE COMPRA", e.ordemCompra || "-"], ["NF-E", e.nfe || "-"]];
  const metade = largura * 0.52;
  for (const [nomeCampo, valor] of campos) {
    rotulo(nomeCampo, x + m, linha + 1.5);
    doc.setFont("helvetica", "bold"); ajustar(doc, valor, metade - 2, 12);
    doc.text(valor, x + m, linha + 7);
    linha += 11.5;
  }
  if (e.vaga) { rotulo(`VAGA ${e.vaga}`, x + m, y + h - m); }
  // Right block: which volume this is and how many the order has.
  const bx = x + m + metade, bw = largura - metade, by = y + m + 8 + nome.length * 5.5, bh = y + h - m - by;
  doc.rect(bx, by, bw, bh);
  rotulo(e.sequencia ? "VOLUME" : "VOLUMES", bx + bw / 2, by + 5, true);
  const grande = e.sequencia || "1";
  doc.setFont("helvetica", "bold"); ajustar(doc, grande, bw - 4, Math.min(44, bh * 1.6), 10);
  doc.text(grande, bx + bw / 2, by + bh / 2 + 1, { align: "center", baseline: "middle" });
  rotulo(e.volumes === 1 ? "1 volume" : `${e.volumes} volumes`, bx + bw / 2, by + bh - 2.5, true);
}
export function gerarPdfEtiquetasSeparacao(etiquetas: EtiquetaVolume[], formato: FormatoEtiquetaSeparacao) {
  if (formato === "termica") {
    const doc = new jsPDF({ unit: "mm", format: [100, 75], orientation: "landscape" });
    etiquetas.forEach((e, i) => { if (i) doc.addPage([100, 75], "landscape"); desenhar(doc, e, 0, 0, 100, 75); });
    return doc;
  }
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const colunas = 2, linhas = 4, margem = 8, w = (210 - margem * 2) / colunas, h = (297 - margem * 2) / linhas;
  etiquetas.forEach((e, i) => {
    const naFolha = i % (colunas * linhas);
    if (i && !naFolha) doc.addPage();
    const x = margem + (naFolha % colunas) * w, y = margem + Math.floor(naFolha / colunas) * h;
    doc.setDrawColor(190); doc.setLineWidth(0.1); doc.rect(x, y, w, h);
    desenhar(doc, e, x, y, w, h);
  });
  return doc;
}
