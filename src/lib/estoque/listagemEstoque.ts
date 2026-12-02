export type FiltroSituacaoSaldo = "todos" | "alerta" | "zerado" | "positivo";
export type OrdenacaoSaldo = "nome_asc" | "sku_asc" | "saldo_asc" | "saldo_desc" | "minimo_desc";

export interface ItemSaldoBase {
  id: string;
  nome: string;
  codigo?: string | null;
  sku_secundario?: string | null;
}

export function filtrarEOrdenarSaldos<T extends ItemSaldoBase>(
  itens: T[],
  opts: {
    busca: string;
    situacao: FiltroSituacaoSaldo;
    ordenacao: OrdenacaoSaldo;
    saldoDe: (item: T) => number;
    minimoDe: (item: T) => number;
  },
): T[] {
  const termo = opts.busca.trim().toLowerCase();
  const filtrados = itens.filter((item) => {
    if (termo) {
      const texto = `${item.nome} ${item.codigo ?? ""} ${item.sku_secundario ?? ""}`.toLowerCase();
      if (!texto.includes(termo)) return false;
    }
    const saldo = opts.saldoDe(item);
    const minimo = opts.minimoDe(item);
    if (opts.situacao === "alerta") return minimo > 0 ? saldo <= minimo : saldo <= 0;
    if (opts.situacao === "zerado") return saldo <= 0;
    if (opts.situacao === "positivo") return saldo > 0;
    return true;
  });

  return [...filtrados].sort((a, b) => {
    switch (opts.ordenacao) {
      case "sku_asc":
        return (a.codigo ?? "").localeCompare(b.codigo ?? "", "pt-BR", { numeric: true });
      case "saldo_asc":
        return opts.saldoDe(a) - opts.saldoDe(b) || a.nome.localeCompare(b.nome, "pt-BR");
      case "saldo_desc":
        return opts.saldoDe(b) - opts.saldoDe(a) || a.nome.localeCompare(b.nome, "pt-BR");
      case "minimo_desc":
        return opts.minimoDe(b) - opts.minimoDe(a) || a.nome.localeCompare(b.nome, "pt-BR");
      case "nome_asc":
      default:
        return a.nome.localeCompare(b.nome, "pt-BR");
    }
  });
}

export function paginarLista<T>(itens: T[], pagina: number, porPagina: number) {
  const total = itens.length;
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const paginaAtual = Math.min(Math.max(1, pagina), totalPaginas);
  const inicio = (paginaAtual - 1) * porPagina;
  const fim = Math.min(inicio + porPagina, total);
  return {
    itensPagina: itens.slice(inicio, fim),
    paginaAtual,
    totalPaginas,
    inicioExibido: total === 0 ? 0 : inicio + 1,
    fimExibido: fim,
    total,
  };
}