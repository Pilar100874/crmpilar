import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { resumoSeparacao, type LinhaProdutoLocalizacao, type ProdutoProcurado } from "./localizarProduto";

const numero = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/** Read-only picking sheet: requested quantities are never confused with stock or confirmed picks. */
export function dadosPicking(produtos: ProdutoProcurado[], linhas: LinhaProdutoLocalizacao[]) {
  return resumoSeparacao(produtos, linhas).map(s => ({
    produto: s.produto,
    solicitado: s.produto.necessario ?? null,
    disponivel: s.total,
    falta: s.falta,
    semQuantidade: s.semQuantidade,
    enderecos: s.linhas.map(l => ({ setor: l.setor, codigo: l.codigo, disponivel: l.quantidade != null && l.quantidade > 0 ? l.quantidade : null })),
  }));
}

export function gerarPdfPicking(produtos: ProdutoProcurado[], linhas: LinhaProdutoLocalizacao[], pedido: { rotulo: string } | null, data = new Date()) {
  if (!produtos.length) throw new Error("Selecione um pedido ou produtos para imprimir.");
  const dados = dadosPicking(produtos, linhas);
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  doc.setProperties({ title: "Lista de separação de materiais", subject: pedido?.rotulo ?? "Produtos pesquisados" });
  const corpo: { content: string; colSpan?: number; styles?: { fontStyle: "bold" } }[][] = [];
  for (const item of dados) {
    const unidade = item.produto.unidade ? ` ${item.produto.unidade}` : "";
    corpo.push([{ content: `${item.produto.codigo ?? "Sem código"} · ${item.produto.nome}`, colSpan: 4, styles: { fontStyle: "bold" } }]);
    corpo.push([{ content: `${item.solicitado == null ? "Quantidade a separar: __________" : `Solicitado: ${numero(item.solicitado)}${unidade}`}  |  Disponível nos endereços: ${numero(item.disponivel)}${unidade}${item.solicitado != null ? `  |  Falta: ${numero(item.falta)}${unidade}` : ""}`, colSpan: 4 }]);
    if (!item.enderecos.length) corpo.push([{ content: "Sem localização cadastrada", colSpan: 4 }]);
    for (const endereco of item.enderecos) corpo.push([
      { content: endereco.setor }, { content: endereco.codigo },
      { content: endereco.disponivel == null ? "Sem quantidade" : `${numero(endereco.disponivel)}${unidade}` }, { content: "" },
    ]);
    if (item.semQuantidade) corpo.push([{ content: `${item.semQuantidade} endereço(s) sem quantidade válida não entram no total disponível.`, colSpan: 4 }]);
  }
  const referencia = pedido?.rotulo ?? `${produtos.length} produto(s) pesquisado(s)`;
  doc.setFontSize(10);
  const referenciaLinhas: string[] = doc.splitTextToSize(referencia, 182);
  const inicioTabela = 29 + referenciaLinhas.length * 4.5;
  autoTable(doc, {
    startY: inicioTabela, margin: { top: inicioTabela, bottom: 25, left: 14, right: 14 },
    theme: "grid", head: [["Depósito", "Endereço", "Disponível", "Separado / conferir"]], body: corpo,
    styles: { font: "helvetica", fontSize: 9, cellPadding: 2.5, overflow: "linebreak", textColor: 20, lineColor: 190, lineWidth: 0.15 },
    headStyles: { fillColor: 235, textColor: 20, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 33 }, 1: { cellWidth: 65 }, 2: { cellWidth: 37 }, 3: { cellWidth: 47 } },
    didDrawPage: () => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.text("Lista de separação de materiais", 14, 15);
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.text(referenciaLinhas, 14, 22);
      doc.setFontSize(8); doc.text(`Emitido em ${data.toLocaleString("pt-BR")}`, 14, inicioTabela - 3);
      doc.text("Consulta do estoque cadastrado: não reserva, não baixa e não confirma separação.", 14, 278);
    },
  });
  const paginas = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina++) {
    doc.setPage(pagina); doc.setFontSize(8); doc.text(`Página ${pagina} de ${paginas}`, 196, 288, { align: "right" });
  }
  const ultima = doc.getNumberOfPages();
  doc.setPage(ultima);
  // Paper fields stay outside the data table and never imply confirmed stock movements.
  doc.text("Separador: ______________________    Conferente: ______________________", 14, 284);
  return doc;
}