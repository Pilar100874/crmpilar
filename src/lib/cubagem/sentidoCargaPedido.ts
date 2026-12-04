import { numeroPositivo, type DadosCubagemProduto } from "./calculosCubagem";
import { volumeDoProduto, type SentidoObrigatorioCarga, type VolumeCarga } from "./planejamentoCarga";

export function lerSentidoCarga(valor: unknown): SentidoObrigatorioCarga {
  switch (valor) {
    case "longitudinal": case "transversal": case "deitado_longitudinal": case "deitado_transversal": return valor;
    default: return "livre";
  }
}

/** Mesma entrada para a prévia, sugestão de veículo e montagem do pedido salvo. */
export function volumeDoItemPedido(
  produto: DadosCubagemProduto & { id: string; nome: string; sku?: string | null },
  quantidade: number,
  sentido: unknown,
): VolumeCarga {
  const volume = volumeDoProduto(produto);
  const agrupado = produto.tipo_agrupamento === "caixa" || produto.tipo_agrupamento === "palete";
  const unidades = agrupado ? numeroPositivo(produto.quantidade_por_agrupamento) ?? 1 : 1;
  return { ...volume, id: produto.id, quantidade: Math.ceil(quantidade / unidades), sentidoObrigatorio: lerSentidoCarga(sentido) };
}