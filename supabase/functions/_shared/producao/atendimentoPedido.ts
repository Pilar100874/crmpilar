/**
 * Análise de atendimento dos pedidos: o que já tem em estoque, o que está em produção,
 * o que está comprado (com a data provável) e o que ficou sem cobertura.
 * O estoque é reservado por ordem de data: pedidos mais antigos têm prioridade.
 */
export type SituacaoItem = "em_estoque" | "em_producao" | "comprado" | "sem_cobertura";
export type SituacaoPedido = "pronto" | "aguardando" | "sem_cobertura";

export interface ItemPedidoEntrada { produtoId: string; nome?: string; quantidade: number; produzido?: boolean }
export interface PedidoEntrada { id: string; criado: string; unidadeId?: string | null; dataEntregaCliente?: string | null; itens: ItemPedidoEntrada[] }
export interface OrdemProducaoEntrada { id: string; numero?: number | null; produtoId: string; quantidade: number; dataPrevista: string; orcamentoId?: string | null }
export interface CompraEntrada { id: string; numero?: number | null; produtoId: string; quantidade: number; dataPrevista: string }
export interface SaldoEntrada { produtoId: string; unidadeId?: string | null; saldo: number }

export interface ItemAnalisado extends ItemPedidoEntrada {
  situacao: SituacaoItem;
  doEstoque: number;
  coberto: number;
  falta: number;
  /** Data (AAAA-MM-DD) em que a última parte coberta deve ficar disponível; `null` se já está em estoque ou sem cobertura total. */
  previsao: string | null;
  origens: { tipo: "producao" | "compra"; id: string; numero?: number | null; quantidade: number; data: string }[];
}
export interface PedidoAnalisado { id: string; situacao: SituacaoPedido; previsao: string | null; atrasaEntrega: boolean; itens: ItemAnalisado[] }

/** Maior data (AAAA-MM-DD) da lista, ignorando vazias. */
const ultima = (datas: (string | null)[]): string | null => datas.filter((d): d is string => !!d).sort().pop() ?? null;
const chave = (produtoId: string, unidadeId?: string | null) => `${produtoId}|${unidadeId ?? ""}`;

export function analisarAtendimento(
  pedidos: PedidoEntrada[], saldos: SaldoEntrada[], ordens: OrdemProducaoEntrada[], compras: CompraEntrada[],
): Map<string, PedidoAnalisado> {
  const estoque = new Map<string, number>();
  for (const s of saldos) estoque.set(chave(s.produtoId, s.unidadeId), (estoque.get(chave(s.produtoId, s.unidadeId)) ?? 0) + Math.max(0, Number(s.saldo) || 0));
  const comSaldoPorUnidade = new Set(saldos.filter((s) => s.unidadeId).map((s) => s.produtoId));
  // Pedidos antigos sem unidade usam o consolidado das unidades quando há
  // controle por filial, nunca um saldo geral divergente desse controle.
  for (const produtoId of comSaldoPorUnidade) {
    estoque.set(chave(produtoId), saldos.filter((s) => s.produtoId === produtoId && s.unidadeId)
      .reduce((total, s) => total + Math.max(0, Number(s.saldo) || 0), 0));
  }
  const restoOrdem = new Map(ordens.map((o) => [o.id, Math.max(0, Number(o.quantidade) || 0)]));
  const restoCompra = new Map(compras.map((c) => [c.id, Math.max(0, Number(c.quantidade) || 0)]));
  const porData = <T extends { dataPrevista: string }>(a: T, b: T) => a.dataPrevista.localeCompare(b.dataPrevista);
  const resultado = new Map<string, PedidoAnalisado>();

  const fila = [...pedidos].sort((a, b) => (Date.parse(a.criado) || 0) - (Date.parse(b.criado) || 0));
  for (const pedido of fila) {
    const itens: ItemAnalisado[] = pedido.itens.map((item) => {
      const qtd = Math.max(0, Number(item.quantidade) || 0);
      // Uma unidade sem lançamento tem saldo zero, não o saldo de outra filial.
      const porUnidade = !!pedido.unidadeId;
      const kGeral = chave(item.produtoId, null);
      const k = porUnidade ? chave(item.produtoId, pedido.unidadeId) : kGeral;
      const disponivel = estoque.get(k) ?? 0;
      const doEstoque = Math.min(qtd, disponivel);
      estoque.set(k, disponivel - doEstoque);
      // O que sai de uma unidade também sai do saldo geral, para não ser prometido duas vezes
      if (porUnidade && estoque.has(kGeral)) estoque.set(kGeral, Math.max(0, (estoque.get(kGeral) ?? 0) - doEstoque));
      if (!porUnidade && comSaldoPorUnidade.has(item.produtoId)) {
        let reservar = doEstoque;
        for (const unidadeId of [...new Set(saldos.filter((s) => s.produtoId === item.produtoId && s.unidadeId).map((s) => s.unidadeId))].sort()) {
          const kUnidade = chave(item.produtoId, unidadeId);
          const saldoUnidade = estoque.get(kUnidade) ?? 0;
          const usa = Math.min(reservar, saldoUnidade);
          estoque.set(kUnidade, saldoUnidade - usa);
          reservar -= usa;
          if (reservar <= 0) break;
        }
      }
      let falta = qtd - doEstoque;
      const origens: ItemAnalisado["origens"] = [];

      if (falta > 0 && item.produzido) {
        const candidatas = ordens.filter((o) => o.produtoId === item.produtoId && (!o.orcamentoId || o.orcamentoId === pedido.id))
          .sort((a, b) => Number(b.orcamentoId === pedido.id) - Number(a.orcamentoId === pedido.id) || porData(a, b));
        for (const o of candidatas) {
          if (falta <= 0) break;
          const usa = Math.min(falta, restoOrdem.get(o.id) ?? 0);
          if (usa <= 0) continue;
          restoOrdem.set(o.id, (restoOrdem.get(o.id) ?? 0) - usa);
          falta -= usa;
          origens.push({ tipo: "producao", id: o.id, numero: o.numero, quantidade: usa, data: o.dataPrevista });
        }
      } else if (falta > 0) {
        for (const c of compras.filter((x) => x.produtoId === item.produtoId).sort(porData)) {
          if (falta <= 0) break;
          const usa = Math.min(falta, restoCompra.get(c.id) ?? 0);
          if (usa <= 0) continue;
          restoCompra.set(c.id, (restoCompra.get(c.id) ?? 0) - usa);
          falta -= usa;
          origens.push({ tipo: "compra", id: c.id, numero: c.numero, quantidade: usa, data: c.dataPrevista });
        }
      }

      const situacao: SituacaoItem = falta > 0 ? "sem_cobertura" : origens.length === 0 ? "em_estoque" : item.produzido ? "em_producao" : "comprado";
      const previsao = falta > 0 || origens.length === 0 ? null : ultima(origens.map((o) => o.data));
      return { ...item, quantidade: qtd, situacao, doEstoque, coberto: qtd - falta, falta, previsao, origens };
    });

    const semCobertura = itens.some((i) => i.situacao === "sem_cobertura");
    const pronto = itens.length > 0 && itens.every((i) => i.situacao === "em_estoque");
    const previsao = semCobertura || pronto ? null : ultima(itens.map((i) => i.previsao));
    const entrega = pedido.dataEntregaCliente?.slice(0, 10) || null;
    resultado.set(pedido.id, {
      id: pedido.id, itens, previsao,
      situacao: semCobertura ? "sem_cobertura" : pronto ? "pronto" : "aguardando",
      atrasaEntrega: !!entrega && (semCobertura || (!!previsao && previsao > entrega)),
    });
  }
  return resultado;
}

export const ROTULO_SITUACAO_ITEM: Record<SituacaoItem, string> = {
  em_estoque: "Em estoque", em_producao: "Em produção", comprado: "Comprado", sem_cobertura: "Sem cobertura",
};
export const ROTULO_SITUACAO_PEDIDO: Record<SituacaoPedido, string> = {
  pronto: "Pronto para faturar", aguardando: "Aguardando material", sem_cobertura: "Sem cobertura",
};
