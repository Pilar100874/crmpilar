import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { supabase } from '@/integrations/supabase/client';
import { getEstabelecimentoId } from '@/lib/estabelecimentoUtils';
import { carregarLogo } from '@/lib/logistica/relatorioVelocidade';
import { gerarMapaEstatico, type TrilhaMapa } from '@/lib/logistica/mapaEstatico';
import {
  KM_MINIMO_DIA, agruparPorUnidade, diaComUso, diasConsiderados, limitesDoPeriodo, resumirUso, resumoVazio,
  type DiaRelatorio, type ResumoUso,
} from '@/lib/logistica/diasFimDeSemanaFeriado';

export interface VeiculoRelatorioFds {
  id: string;
  placa: string;
  descricao?: string | null;
  unidadeNome?: string | null;
}

export interface OpcoesRelatorioFds {
  veiculos: VeiculoRelatorioFds[];
  /** 'yyyy-MM' */
  mesInicio: string;
  mesFim: string;
  incluirFacultativos?: boolean;
  onProgresso?: (texto: string) => void;
}

export interface ArquivoUnidadeFds {
  unidade: string;
  blob: Blob;
  filename: string;
  veiculos: number;
  veiculosComUso: number;
  kmTotal: number;
}

/** Um PDF para cada unidade dos veículos escolhidos. */
export interface ResultadoRelatorioFds {
  arquivos: ArquivoUnidadeFds[];
  periodoArquivo: string;
}

interface LinhaUso {
  veiculoId: string;
  data: string;
  km: number;
  primeira: string | null;
  ultima: string | null;
  trilha: Array<[number, number]>;
}

const CORES = [
  '#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#db2777',
  '#0891b2', '#ea580c', '#4d7c0f', '#9333ea', '#0f766e', '#b91c1c',
];

const km = (n: number) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesBr = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const diaSemana = (iso: string) => SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const soLetras = (t: string) => t.replace(/[^a-z0-9]/gi, '').toUpperCase();
/** Placa e descrição, sem repetir a placa quando a descrição já começa por ela. */
export const nomeVeiculo = (v: VeiculoRelatorioFds) => {
  const desc = (v.descricao || '').trim();
  if (!desc) return v.placa;
  return soLetras(desc).startsWith(soLetras(v.placa)) ? desc : `${v.placa} – ${desc}`;
};
/** Faz o título e o total da coluna seguirem o mesmo alinhamento dos valores. */
const alinharCabecalho = (c: any) => {
  const h = c.column?.index != null ? c.table.styles?.columnStyles?.[c.column.index]?.halign : undefined;
  if (h && c.section !== 'body') c.cell.styles.halign = h;
};
/** Nome da unidade em formato seguro para nome de arquivo. */
const nomeArquivo = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'unidade';
const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16),
];

async function buscarFeriadosCadastrados(inicio: string, fim: string) {
  try {
    const { data } = await supabase.from('ponto_feriados').select('data, nome').gte('data', inicio).lte('data', fim);
    return (data ?? []) as Array<{ data: string; nome: string }>;
  } catch {
    return [];
  }
}

/** Km por dia de cada veículo, um veículo por consulta e poucos em paralelo. */
async function buscarUsos(opts: OpcoesRelatorioFds, dias: DiaRelatorio[]): Promise<LinhaUso[]> {
  const { inicioIso, fimIso } = limitesDoPeriodo(opts.mesInicio, opts.mesFim);
  const datas = dias.map((d) => d.data);
  const fila = [...opts.veiculos];
  const linhas: LinhaUso[] = [];
  let feitos = 0;

  const trabalhar = async () => {
    for (let v = fila.shift(); v; v = fila.shift()) {
      const { data, error } = await (supabase as any).rpc('logistica_km_por_dia', {
        p_veiculos: [v.id], p_inicio: inicioIso, p_fim: fimIso, p_dias: datas,
      });
      if (error) throw new Error(`Não foi possível ler o percurso de ${v.placa}: ${error.message}`);
      for (const r of (data ?? []) as any[]) {
        linhas.push({
          veiculoId: r.veiculo_id,
          data: String(r.dia).slice(0, 10),
          km: Number(r.km) || 0,
          primeira: r.primeira ?? null,
          ultima: r.ultima ?? null,
          trilha: Array.isArray(r.trilha) ? r.trilha : [],
        });
      }
      feitos += 1;
      opts.onProgresso?.(`Lendo percursos: ${feitos} de ${opts.veiculos.length} veículos`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, opts.veiculos.length) }, trabalhar));
  return linhas.filter((l) => diaComUso(l.km));
}

export async function gerarRelatorioFimDeSemanaPDF(opts: OpcoesRelatorioFds): Promise<ResultadoRelatorioFds> {
  if (!opts.veiculos.length) throw new Error('Selecione pelo menos um veículo.');

  opts.onProgresso?.('Preparando os dias do período…');
  const { inicioIso, fimIso } = limitesDoPeriodo(opts.mesInicio, opts.mesFim);
  const feriadosCadastrados = await buscarFeriadosCadastrados(inicioIso.slice(0, 10), fimIso.slice(0, 10));
  const dias = diasConsiderados({
    mesInicio: opts.mesInicio, mesFim: opts.mesFim, feriadosCadastrados, incluirFacultativos: opts.incluirFacultativos,
  });
  const diaPorData = new Map(dias.map((d) => [d.data, d]));

  const usos = await buscarUsos(opts, dias);
  const usosPorVeiculo = new Map<string, LinhaUso[]>();
  for (const u of usos) {
    if (!usosPorVeiculo.has(u.veiculoId)) usosPorVeiculo.set(u.veiculoId, []);
    usosPorVeiculo.get(u.veiculoId)!.push(u);
  }

  const grupos = agruparPorUnidade(opts.veiculos).map((g) => {
    // A cor só é gasta com quem aparece no mapa, para não repetir entre veículos com percurso.
    let proximaCor = 0;
    const veiculos = [...g.itens].sort((a, b) => a.placa.localeCompare(b.placa, 'pt-BR')).map((v) => {
      const linhas = (usosPorVeiculo.get(v.id) ?? []).sort((a, b) => a.data.localeCompare(b.data));
      const cor = linhas.length ? CORES[proximaCor++ % CORES.length] : '#94a3b8';
      return { veiculo: v, cor, linhas, resumo: resumirUso(linhas, dias) };
    });
    const total = veiculos.reduce<ResumoUso>((t, v) => ({
      kmSabado: t.kmSabado + v.resumo.kmSabado,
      kmDomingo: t.kmDomingo + v.resumo.kmDomingo,
      kmFeriado: t.kmFeriado + v.resumo.kmFeriado,
      kmTotal: t.kmTotal + v.resumo.kmTotal,
      diasComUso: t.diasComUso + v.resumo.diasComUso,
    }), resumoVazio());
    return { unidade: g.unidade, veiculos, total, comUso: veiculos.filter((v) => v.resumo.diasComUso > 0).length };
  });

  const estabelecimentoId = await getEstabelecimentoId().catch(() => null);
  const logo = estabelecimentoId ? await carregarLogo(estabelecimentoId) : null;
  const periodo = opts.mesInicio === opts.mesFim ? mesBr(opts.mesInicio) : `${mesBr(opts.mesInicio)} a ${mesBr(opts.mesFim)}`;
  const feriados = dias.filter((d) => d.tipo === 'feriado');
  const estilos = { fontSize: 8, cellPadding: 1.6, overflow: 'linebreak' as const };
  const cabecalho = { fillColor: [30, 64, 175] as [number, number, number], textColor: 255 };
  const margem = 12;

  // ---------- Um PDF para cada unidade ----------
  const arquivos: ArquivoUnidadeFds[] = [];
  for (let gi = 0; gi < grupos.length; gi++) {
    const g = grupos[gi];
    opts.onProgresso?.(`Montando o PDF da unidade ${g.unidade} (${gi + 1} de ${grupos.length})`);

    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const largura = doc.internal.pageSize.getWidth();
    const alturaPagina = doc.internal.pageSize.getHeight();
    const util = largura - 2 * margem;
    const fimTabela = () => ((doc as any).lastAutoTable?.finalY ?? margem) as number;

    let y = 14;
    if (logo) {
      try {
        const escala = Math.min(32 / logo.largura, 18 / logo.altura);
        const formato = logo.dataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
        doc.addImage(logo.dataUrl, formato, margem, y - 4, logo.largura * escala, logo.altura * escala, undefined, 'FAST');
      } catch { /* logo inválido */ }
    }
    doc.setFont('helvetica', 'bold').setFontSize(14);
    doc.text('Uso de veículos em finais de semana e feriados', largura / 2, y + 3, { align: 'center' });
    doc.setFontSize(12);
    doc.text(`Unidade: ${g.unidade}`, largura / 2, y + 9.5, { align: 'center' });
    doc.setFont('helvetica', 'normal').setFontSize(9);
    doc.text(
      `${periodo}  ·  ${g.comUso} de ${g.veiculos.length} veículo(s) com uso  ·  ${km(g.total.kmTotal)} no total`,
      largura / 2, y + 15, { align: 'center' },
    );
    y += 22;

    const trilhas: TrilhaMapa[] = g.veiculos
      .filter((v) => v.linhas.length)
      .map((v) => ({ cor: v.cor, trechos: v.linhas.map((l) => l.trilha).filter((t) => t.length > 0) }));
    const mapa = await gerarMapaEstatico(trilhas, { largura: 1200, altura: 680 });
    if (mapa) {
      const alturaMapa = (util * 680) / 1200;
      doc.addImage(mapa, 'JPEG', margem, y, util, alturaMapa, undefined, 'FAST');
      doc.setDrawColor(180).rect(margem, y, util, alturaMapa);
      y += alturaMapa + 5;
    } else {
      doc.setFontSize(9).setTextColor(100);
      doc.text('Nenhum veículo desta unidade rodou em finais de semana ou feriados no período.', margem, y + 4);
      doc.setTextColor(0);
      y += 10;
    }

    autoTable(doc, {
      startY: y,
      margin: { left: margem, right: margem },
      head: [['', 'Veículo', 'Dias com uso', 'Sábados', 'Domingos', 'Feriados', 'Total']],
      body: g.veiculos.map((v) => [
        '', nomeVeiculo(v.veiculo),
        v.resumo.diasComUso ? String(v.resumo.diasComUso) : 'Sem uso',
        km(v.resumo.kmSabado), km(v.resumo.kmDomingo), km(v.resumo.kmFeriado), km(v.resumo.kmTotal),
      ]),
      foot: [['', 'Total da unidade', String(g.total.diasComUso), km(g.total.kmSabado), km(g.total.kmDomingo), km(g.total.kmFeriado), km(g.total.kmTotal)]],
      styles: estilos,
      didParseCell: alinharCabecalho,
      headStyles: cabecalho,
      footStyles: { fillColor: [226, 232, 240], textColor: 20, fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 7 }, 2: { halign: 'center' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
      didDrawCell: (c) => {
        if (c.section !== 'body' || c.column.index !== 0) return;
        const v = g.veiculos[c.row.index];
        if (!v || !v.linhas.length) return;
        doc.setFillColor(...rgb(v.cor));
        doc.rect(c.cell.x + 1.5, c.cell.y + c.cell.height / 2 - 1.2, 4, 2.4, 'F');
      },
    });
    y = fimTabela() + 6;

    const detalhes = g.veiculos
      .flatMap((v) => v.linhas.map((l) => ({ v, l })))
      .sort((a, b) => a.l.data.localeCompare(b.l.data) || a.v.veiculo.placa.localeCompare(b.v.veiculo.placa, 'pt-BR'));
    if (detalhes.length) {
      if (y > alturaPagina - 40) { doc.addPage(); y = 16; }
      doc.setFont('helvetica', 'bold').setFontSize(10);
      doc.text('Uso por dia', margem, y);
      autoTable(doc, {
        startY: y + 2.5,
        margin: { left: margem, right: margem },
        head: [['Data', 'Dia', 'Veículo', 'Km rodados']],
        body: detalhes.map(({ v, l }) => {
          const d = diaPorData.get(l.data);
          return [
            dataBr(l.data),
            d?.tipo === 'feriado' ? `Feriado – ${d.nome} (${diaSemana(l.data)})` : d?.nome ?? diaSemana(l.data),
            nomeVeiculo(v.veiculo), km(Math.round(l.km * 10) / 10),
          ];
        }),
        styles: estilos,
        didParseCell: alinharCabecalho,
        headStyles: cabecalho,
        alternateRowStyles: { fillColor: [246, 247, 250] },
        columnStyles: { 3: { halign: 'right' } },
      });
      y = fimTabela() + 7;
    }

    const textoFeriados = feriados.length
      ? feriados.map((f) => `${dataBr(f.data)} (${diaSemana(f.data)}) – ${f.nome}`).join('   ·   ')
      : 'Nenhum feriado no período.';
    doc.setFont('helvetica', 'normal').setFontSize(8);
    const linhasFeriados = doc.splitTextToSize(textoFeriados, util) as string[];
    const nota = doc.splitTextToSize(
      `Entram no relatório todos os sábados, domingos e feriados do período (${dias.length} dias). Os km são calculados pelo rastreamento, contando apenas trechos em movimento; dias com menos de ${KM_MINIMO_DIA} km são tratados como veículo parado.`,
      util,
    ) as string[];
    if (y + 8 + (linhasFeriados.length + nota.length) * 3.6 > alturaPagina - 12) { doc.addPage(); y = 16; }
    doc.setFont('helvetica', 'bold').setFontSize(9);
    doc.text('Feriados considerados no período', margem, y);
    doc.setFont('helvetica', 'normal').setFontSize(8);
    doc.text(linhasFeriados, margem, y + 4.5);
    y += 4.5 + linhasFeriados.length * 3.6 + 3;
    doc.setTextColor(100);
    doc.text(nota, margem, y);
    doc.setTextColor(0);

    const paginas = doc.getNumberOfPages();
    for (let p = 1; p <= paginas; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(120);
      doc.text(`Gerado em ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`, margem, alturaPagina - 6);
      doc.text(`Página ${p} de ${paginas}`, largura - margem, alturaPagina - 6, { align: 'right' });
      doc.setTextColor(0);
    }

    arquivos.push({
      unidade: g.unidade,
      blob: doc.output('blob'),
      filename: `fim-de-semana-feriados_${nomeArquivo(g.unidade)}_${opts.mesInicio}_${opts.mesFim}.pdf`,
      veiculos: g.veiculos.length,
      veiculosComUso: g.comUso,
      kmTotal: Math.round(g.total.kmTotal * 10) / 10,
    });
  }

  return { arquivos, periodoArquivo: `${opts.mesInicio}_${opts.mesFim}` };
}
