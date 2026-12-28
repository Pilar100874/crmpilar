import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { metasDoDia, type LinhaFechamento } from "./rotinaDoDia";

const n = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const pct = (v: number | null) => (v == null ? "—" : `${n(v)}%`);
const SITUACAO: Record<LinhaFechamento["situacao"], string> = { aguardando: "Aguardando apontamento", parcial: "Apontado em parte", apontado: "Apontado" };

export interface DadosDocumentoMetas {
  dia: string; liberacao: string; fechamento: LinhaFechamento[]; ausentes: string[]; paradas: string[];
  nomeProduto: (id: string) => string; nomeMaquina: (id: string) => string;
}
/** Goals follow-up document for the supervisor: partial during the shift, final at the end of the day. */
export function gerarPdfAcompanhamentoMetas(d: DadosDocumentoMetas) {
  const doc = new jsPDF(), { maquinas, total } = metasDoDia(d.fechamento), dataBr = d.dia.split("-").reverse().join("/");
  doc.setFontSize(14); doc.text(`Acompanhamento de metas da produção — ${dataBr}`, 14, 16);
  doc.setFontSize(9);
  doc.text(`Emitido em ${new Date().toLocaleString("pt-BR")} · ${d.liberacao}`, 14, 22);
  doc.text(`Meta do dia: ${n(total.planejado)} · Produzido: ${n(total.boa)} (${pct(total.atingido)}) · Perda: ${n(total.perda)}`, 14, 27);
  autoTable(doc, {
    startY: 32, head: [["Máquina", "Meta do dia", "Produzido", "% da meta", "Perda", "Falta produzir"]],
    body: maquinas.map(m => [d.nomeMaquina(m.maquinaId), n(m.planejado), n(m.boa), pct(m.atingido), n(m.perda), n(Math.max(0, m.planejado - m.boa))]),
    foot: [["Total", n(total.planejado), n(total.boa), pct(total.atingido), n(total.perda), n(Math.max(0, total.planejado - total.boa))]],
    styles: { fontSize: 8 },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let y = (doc as any).lastAutoTable.finalY + 8;
  autoTable(doc, {
    startY: y, head: [["Máquina", "Ordem", "Produto", "Meta", "Produzido", "Perda", "Situação"]],
    body: maquinas.flatMap(m => m.linhas.map((l, i) => [i ? "" : d.nomeMaquina(m.maquinaId), `OP nº ${l.numero}`, d.nomeProduto(l.produtoId), n(l.planejado), n(l.boa), n(l.perda), SITUACAO[l.situacao]])),
    styles: { fontSize: 8 },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 8;
  autoTable(doc, {
    startY: y, head: [["Ocorrências do dia", ""]],
    body: [["Funcionários ausentes", d.ausentes.length ? d.ausentes.join(", ") : "Nenhum"], ["Máquinas paradas", d.paradas.length ? d.paradas.join(", ") : "Nenhuma"]],
    styles: { fontSize: 8 }, columnStyles: { 0: { cellWidth: 45 } },
  });
  doc.save(`acompanhamento-metas-${d.dia}.pdf`);
}
