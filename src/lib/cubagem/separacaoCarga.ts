import type { DadosCubagemProduto } from "./calculosCubagem";
import type { VolumeCarga } from "./planejamentoCarga";
import { volumeDoItemPedido } from "./sentidoCargaPedido";

/** Como a carga é organizada dentro do veículo. */
export type SeparacaoCarga = "pedido" | "produto";

export const SEPARACOES_CARGA: { valor: SeparacaoCarga; rotulo: string; descricao: string }[] = [
  {
    valor: "pedido",
    rotulo: "Por pedido",
    descricao: "Cada pedido fica junto, na ordem de entrega. Um pedido pode ir em cima de outro que sai depois.",
  },
  {
    valor: "produto",
    rotulo: "Por produto",
    descricao: "O mesmo produto fica junto, mesmo vindo de pedidos diferentes. Um produto pode ir em cima de outro.",
  },
];

export function lerSeparacaoCarga(valor: unknown): SeparacaoCarga {
  return valor === "produto" ? "produto" : "pedido";
}

const chaveProduto = (l: VolumeCarga) =>
  [
    l.produtoIds.length ? [...l.produtoIds].sort().join("+") : l.id,
    l.formato, l.tipo, l.comprimento, l.largura, l.altura, l.peso,
    l.permiteEmpilharEmCima ? 1 : 0, l.pesoMaximoEmCimaKg ?? "", l.permiteQualquerAngulo ? 1 : 0,
    l.sentidoObrigatorio ?? "livre",
  ].join("|");

/**
 * Entrada do motor conforme a separação escolhida.
 * - pedido: seções por ordem de entrega (um pedido que sai antes pode ser empilhado sobre o que sai depois).
 * - produto: o mesmo produto forma um bloco único, sem seção por entrega, aceitando outro produto em cima.
 */
export function prepararLinhasSeparacao(linhas: VolumeCarga[], separacao: SeparacaoCarga): VolumeCarga[] {
  if (separacao !== "produto") return linhas;
  return linhas.map((l) => ({
    ...l,
    manterAgrupado: true,
    semSecaoEntrega: true,
    blocoAbertoEmCima: true,
    grupoId: chaveProduto(l),
  }));
}

export interface PedidoCarga {
  id: string;
  rotulo: string;
  cliente: string;
}

export interface ItemPedidoCarga {
  produtoId: string | null;
  quantidade: number;
  sentidoCarga?: unknown;
}

type ProdutoCarga = DadosCubagemProduto & { id: string; nome: string; sku?: string | null };

/** Transforma os itens de um pedido em volumes da carga; itens sem produto cadastrado ficam de fora e são contados. */
export function linhasDoPedido(
  pedido: PedidoCarga,
  itens: ItemPedidoCarga[],
  produtos: Map<string, ProdutoCarga>,
  ordemEntrega: number,
): { linhas: VolumeCarga[]; ignorados: number } {
  const porChave = new Map<string, VolumeCarga>();
  let ignorados = 0;
  for (const item of itens) {
    const produto = item.produtoId ? produtos.get(item.produtoId) : undefined;
    const quantidade = Number(item.quantidade);
    if (!produto || !Number.isFinite(quantidade) || quantidade <= 0) {
      ignorados++;
      continue;
    }
    const volume = volumeDoItemPedido(produto, quantidade, item.sentidoCarga);
    const chave = `${produto.id}|${volume.sentidoObrigatorio}`;
    const existente = porChave.get(chave);
    if (existente) {
      existente.quantidade += volume.quantidade;
      continue;
    }
    porChave.set(chave, {
      ...volume,
      id: crypto.randomUUID(),
      cliente: pedido.cliente,
      ordemEntrega,
      pedidoId: pedido.id,
      pedidoRotulo: pedido.rotulo,
    });
  }
  return { linhas: [...porChave.values()], ignorados };
}

export interface ResumoPedidoNaCarga extends PedidoCarga {
  ordemEntrega: number;
  itens: number;
  volumes: number;
  pesoKg: number;
}

/** Pedidos presentes na carga, na ordem de entrega. */
export function pedidosNaCarga(linhas: VolumeCarga[]): ResumoPedidoNaCarga[] {
  const mapa = new Map<string, ResumoPedidoNaCarga>();
  for (const l of linhas) {
    if (!l.pedidoId) continue;
    const atual = mapa.get(l.pedidoId) ?? {
      id: l.pedidoId,
      rotulo: l.pedidoRotulo || "Pedido",
      cliente: l.cliente || "",
      ordemEntrega: Math.max(1, Math.round(l.ordemEntrega ?? 1)),
      itens: 0, volumes: 0, pesoKg: 0,
    };
    atual.itens += 1;
    atual.volumes += Number(l.quantidade) || 0;
    atual.pesoKg += (Number(l.peso) || 0) * (Number(l.quantidade) || 0);
    mapa.set(l.pedidoId, atual);
  }
  return [...mapa.values()].sort((a, b) => a.ordemEntrega - b.ordemEntrega);
}

/** Próxima parada livre para um pedido novo (depois de tudo o que já está na carga). */
export function proximaOrdemEntrega(linhas: VolumeCarga[]): number {
  if (!linhas.length) return 1;
  return Math.max(...linhas.map((l) => Math.max(1, Math.round(l.ordemEntrega ?? 1)))) + 1;
}

/** Troca a parada de um pedido com o vizinho (direcao -1 = sai antes, +1 = sai depois), mantendo as demais linhas. */
export function moverPedidoNaEntrega(linhas: VolumeCarga[], pedidoId: string, direcao: -1 | 1): VolumeCarga[] {
  const pedidos = pedidosNaCarga(linhas);
  const idx = pedidos.findIndex((p) => p.id === pedidoId);
  const vizinho = pedidos[idx + direcao];
  if (idx < 0 || !vizinho) return linhas;
  const atual = pedidos[idx]!;
  return linhas.map((l) =>
    l.pedidoId === atual.id
      ? { ...l, ordemEntrega: vizinho.ordemEntrega }
      : l.pedidoId === vizinho.id
        ? { ...l, ordemEntrega: atual.ordemEntrega }
        : l,
  );
}
