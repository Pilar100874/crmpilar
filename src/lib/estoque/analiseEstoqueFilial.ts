export interface UnidadeAnaliseInput {
  id: string;
  nome: string;
  cidade?: string | null;
  uf?: string | null;
}

export interface SaldoFilialInput {
  unidade_id: string;
  saldo: number;
  estoque_minimo: number;
  updated_at?: string | null;
}

export interface PedidoItemAnaliseInput {
  unidade_id?: string | null;
  status: string;
  quantidade: number;
  comprometido: boolean;
  em_producao?: boolean;
}

export interface StatusResumo {
  status: string;
  label: string;
  quantidade: number;
  comprometido: boolean;
}

export type SituacaoEstoqueFilial = "critico" | "abaixo_minimo" | "ok";

export interface AnaliseFilialResultado {
  unidadeId: string;
  nome: string;
  cidade?: string | null;
  uf?: string | null;
  updatedAt: string | null;
  saldoAtual: number;
  estoqueMinimo: number;
  pedidosComprometidos: number;
  pedidosEmAberto: number;
  producaoEmAndamento: number;
  saldoDisponivel: number;
  saldoComAbertos: number;
  necessidadeMinimo: number;
  situacao: SituacaoEstoqueFilial;
  porStatus: StatusResumo[];
}

export interface AnaliseEstoqueConsolidada {
  filiais: AnaliseFilialResultado[];
  semFilial: {
    pedidosComprometidos: number;
    pedidosEmAberto: number;
    producaoEmAndamento: number;
    porStatus: StatusResumo[];
  };
  totais: {
    saldoAtual: number;
    estoqueMinimo: number;
    pedidosComprometidos: number;
    pedidosEmAberto: number;
    producaoEmAndamento: number;
    saldoDisponivel: number;
    saldoComAbertos: number;
    necessidadeMinimo: number;
    porStatus: StatusResumo[];
  };
}

const LABELS_STATUS: Record<string, string> = {
  orcamento: "Orçamento",
  negociacao: "Negociação",
  aprovacao_gerencia: "Aprovação gerência",
  aguardando_aprovacao: "Pedido aguardando aprovação",
  pedido: "Pedido",
  a_faturar: "Pedido a faturar (aguard. NF-e)",
  finalizado: "Pedido aprovado (aguard. NF-e)",
  em_producao: "Em produção",
  pendente: "E-commerce (pendente)",
  confirmado: "E-commerce (confirmado)",
  pago: "E-commerce (pago)",
  em_separacao: "Em separação",
  processando: "Em processamento",
};

export function rotuloStatusPedido(status: string): string {
  const chave = (status || "").trim().toLowerCase();
  return LABELS_STATUS[chave] ?? (status ? status.replace(/_/g, " ") : "Outro");
}

export function isStatusProducao(status?: string | null): boolean {
  const s = (status || "").toLowerCase();
  return s.includes("produc") || s.includes("fabric");
}

function agruparStatus(itens: PedidoItemAnaliseInput[]): StatusResumo[] {
  const mapa = new Map<string, StatusResumo>();
  for (const it of itens) {
    const q = Number(it.quantidade) || 0;
    if (q <= 0) continue;
    const chave = `${it.status}::${it.comprometido ? "1" : "0"}`;
    const atual = mapa.get(chave);
    if (atual) {
      atual.quantidade += q;
    } else {
      mapa.set(chave, {
        status: it.status,
        label: rotuloStatusPedido(it.status),
        quantidade: q,
        comprometido: it.comprometido,
      });
    }
  }
  return Array.from(mapa.values()).sort((a, b) => Number(b.comprometido) - Number(a.comprometido) || b.quantidade - a.quantidade);
}

export function calcularAnaliseEstoquePorFilial(
  unidades: UnidadeAnaliseInput[],
  saldos: SaldoFilialInput[],
  pedidos: PedidoItemAnaliseInput[],
): AnaliseEstoqueConsolidada {
  const mapaSaldo = new Map<string, SaldoFilialInput>();
  for (const s of saldos) mapaSaldo.set(s.unidade_id, s);

  const idsUnidades = new Set(unidades.map((u) => u.id));
  const pedidosPorUnidade = new Map<string, PedidoItemAnaliseInput[]>();
  const pedidosSemFilial: PedidoItemAnaliseInput[] = [];

  for (const p of pedidos) {
    if (p.unidade_id && idsUnidades.has(p.unidade_id)) {
      const arr = pedidosPorUnidade.get(p.unidade_id) ?? [];
      arr.push(p);
      pedidosPorUnidade.set(p.unidade_id, arr);
    } else {
      pedidosSemFilial.push(p);
    }
  }

  const filiais: AnaliseFilialResultado[] = unidades.map((u) => {
    const reg = mapaSaldo.get(u.id);
    const saldoAtual = Number(reg?.saldo ?? 0);
    const estoqueMinimo = Math.max(0, Number(reg?.estoque_minimo ?? 0));
    const peds = pedidosPorUnidade.get(u.id) ?? [];

    let pedidosComprometidos = 0;
    let pedidosEmAberto = 0;
    let producaoEmAndamento = 0;
    for (const p of peds) {
      const q = Math.max(0, Number(p.quantidade) || 0);
      if (p.comprometido) pedidosComprometidos += q;
      else pedidosEmAberto += q;
      if (p.em_producao) producaoEmAndamento += q;
    }

    const saldoDisponivel = saldoAtual + producaoEmAndamento - pedidosComprometidos;
    const saldoComAbertos = saldoDisponivel - pedidosEmAberto;
    const necessidadeMinimo = Math.max(0, estoqueMinimo - saldoDisponivel);
    const situacao: SituacaoEstoqueFilial =
      saldoDisponivel < 0 ? "critico" : estoqueMinimo > 0 && saldoDisponivel < estoqueMinimo ? "abaixo_minimo" : "ok";

    return {
      unidadeId: u.id,
      nome: u.nome,
      cidade: u.cidade,
      uf: u.uf,
      updatedAt: reg?.updated_at ?? null,
      saldoAtual,
      estoqueMinimo,
      pedidosComprometidos,
      pedidosEmAberto,
      producaoEmAndamento,
      saldoDisponivel,
      saldoComAbertos,
      necessidadeMinimo,
      situacao,
      porStatus: agruparStatus(peds),
    };
  });

  let sfComp = 0;
  let sfAberto = 0;
  let sfProd = 0;
  for (const p of pedidosSemFilial) {
    const q = Math.max(0, Number(p.quantidade) || 0);
    if (p.comprometido) sfComp += q;
    else sfAberto += q;
    if (p.em_producao) sfProd += q;
  }

  const saldoAtualTotal = filiais.reduce((s, f) => s + f.saldoAtual, 0);
  const minimoTotal = filiais.reduce((s, f) => s + f.estoqueMinimo, 0);
  const compTotal = filiais.reduce((s, f) => s + f.pedidosComprometidos, 0) + sfComp;
  const abertoTotal = filiais.reduce((s, f) => s + f.pedidosEmAberto, 0) + sfAberto;
  const prodTotal = filiais.reduce((s, f) => s + f.producaoEmAndamento, 0) + sfProd;
  const dispTotal = saldoAtualTotal + prodTotal - compTotal;

  return {
    filiais,
    semFilial: {
      pedidosComprometidos: sfComp,
      pedidosEmAberto: sfAberto,
      producaoEmAndamento: sfProd,
      porStatus: agruparStatus(pedidosSemFilial),
    },
    totais: {
      saldoAtual: saldoAtualTotal,
      estoqueMinimo: minimoTotal,
      pedidosComprometidos: compTotal,
      pedidosEmAberto: abertoTotal,
      producaoEmAndamento: prodTotal,
      saldoDisponivel: dispTotal,
      saldoComAbertos: dispTotal - abertoTotal,
      necessidadeMinimo: Math.max(0, minimoTotal - dispTotal),
      porStatus: agruparStatus(pedidos),
    },
  };
}