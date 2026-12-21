import jsPDF from "jspdf";
import QRCode from "qrcode";

/** Volume labels of a picked order: one label per volume, numbered 1/5, 2/5... when there is more than one. */
export const MAX_VOLUMES_ETIQUETA = 500;
export interface DadosEtiquetaSeparacao { pedido: string; cliente: string; ordemCompra?: string | null; nfe?: string | null; vaga?: string | null; volumes: number }
export interface EtiquetaVolume { pedido: string; cliente: string; ordemCompra: string; nfe: string; vaga: string; volumes: number; /** "2/5"; empty for a single volume. */ sequencia: string; /** Filled when the volume was packed at the packing bench. */ peso?: string; embalagem?: string; conteudo?: string; /** Text of the QR code that opens the order's packing. */ qr?: string; /** Lines the customer's label model demands (CNPJ, address, its product codes, fixed text). */ extras?: string[] }
/** One packed volume of the order, as closed at the packing bench. */
export interface VolumeEmbalado { pesoKg?: number | null; embalagem?: string | null; /** Number of different products inside. */ itens?: number; /** Volume number: goes into the QR so the pallet station knows which box was read. */ numero?: number; /** Own QR text, replacing the shared link. */ qr?: string }
export type FormatoEtiquetaSeparacao = "termica" | "a4";

/** Text of the QR on a box label: the order's packing link plus the volume number, so the pallet station knows which box was read. */
export const qrDoVolume = (linkDoPedido: string, numero: number) => `${linkDoPedido}&volume=${numero}`;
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
/** Labels of the volumes packed at the bench: one per closed volume, with its weight, package and content. */
export function etiquetasDosVolumes(d: Omit<DadosEtiquetaSeparacao, "volumes">, volumes: VolumeEmbalado[], qr?: string): EtiquetaVolume[] {
  return etiquetasDaSeparacao({ ...d, volumes: volumes.length }).map((e, i) => {
    const v = volumes[i], peso = Number(v.pesoKg);
    return { ...e, peso: peso > 0 ? `${peso.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} kg` : "", embalagem: limpo(v.embalagem), conteudo: v.itens ? (v.itens === 1 ? "1 item" : `${v.itens} itens`) : "", qr: limpo(v.qr ?? (qr && v.numero ? qrDoVolume(qr, v.numero) : qr)) };
  });
}
/** Adds what the customer's label model demands to every label; `linhas` receives the label position to narrow by volume. */
export const comModeloDoCliente = (etiquetas: EtiquetaVolume[], linhas: (indice: number) => string[]): EtiquetaVolume[] => etiquetas.map((e, i) => ({ ...e, extras: linhas(i) }));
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
  const metade = largura * 0.52, topoDoBloco = linha;
  // With the customer's label model the fields get tighter, leaving a full-width strip at the bottom for what it demands.
  const comModelo = !!e.extras?.length, passo = comModelo ? 9.2 : 11.5;
  for (const [nomeCampo, valor] of campos) {
    rotulo(nomeCampo, x + m, linha + 1.5);
    doc.setFont("helvetica", "bold"); ajustar(doc, valor, metade - 2, comModelo ? 10 : 12);
    doc.text(valor, x + m, linha + (comModelo ? 5.8 : 7));
    linha += passo;
  }
  const detalhe = [e.peso && `PESO ${e.peso}`, e.embalagem, e.conteudo].filter(Boolean).join(" · ");
  if (detalhe) { doc.setFont("helvetica", "bold"); ajustar(doc, detalhe, metade - 2, 8, 5); doc.text(detalhe, x + m, Math.min(linha + 2.5, y + h - m - 4)); }
  // Customer's label model: as many lines as fit between the fields and the slot line, in the customer's order.
  const base = y + h - m - (e.vaga ? 3.5 : 0), inicio = linha + (detalhe ? 4.5 : 1);
  doc.setFont("helvetica", "bold"); doc.setFontSize(6);
  const linhasModelo = (e.extras ?? []).flatMap(t => doc.splitTextToSize(t, largura) as string[]).slice(0, Math.max(0, Math.floor((base - inicio) / 2.6)));
  const topoModelo = base - linhasModelo.length * 2.6;
  linhasModelo.forEach((t, i) => doc.text(t, x + m, topoModelo + 2 + i * 2.6));
  if (e.vaga) { rotulo(`VAGA ${e.vaga}`, x + m, y + h - m); }
  // Right block: which volume this is and how many the order has.
  const bx = x + m + metade, bw = largura - metade, by = topoDoBloco, bh = (linhasModelo.length ? topoModelo - 1 : y + h - m) - by;
  doc.rect(bx, by, bw, bh);
  rotulo(e.sequencia ? "VOLUME" : "VOLUMES", bx + bw / 2, by + 5, true);
  const grande = e.sequencia || "1";
  // With a QR code the number takes the upper part of the block and the code sits below it.
  const lado = e.qr ? Math.min(bw - 8, bh * 0.42) : 0, altoNumero = bh - (lado ? lado + 4 : 0);
  doc.setFont("helvetica", "bold"); ajustar(doc, grande, bw - 4, Math.min(44, altoNumero * 1.6), 10);
  doc.text(grande, bx + bw / 2, by + altoNumero / 2 + 1.5, { align: "center", baseline: "middle" });
  if (e.qr) {
    const qr = QRCode.create(e.qr, { errorCorrectionLevel: "M" }), n = qr.modules.size, celula = lado / n, qx = bx + (bw - lado) / 2, qy = by + bh - lado - 2.5;
    doc.setFillColor(0, 0, 0);
    for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (qr.modules.data[l * n + c]) doc.rect(qx + c * celula, qy + l * celula, celula + 0.02, celula + 0.02, "F");
  } else rotulo(e.volumes === 1 ? "1 volume" : `${e.volumes} volumes`, bx + bw / 2, by + bh - 2.5, true);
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
