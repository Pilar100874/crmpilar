import { numeroPositivo, type DadosCubagemProduto } from "@/lib/cubagem/calculosCubagem";
import { volumeDoItemPedido } from "@/lib/cubagem/sentidoCargaPedido";

type ProdutoCarga = DadosCubagemProduto & { id: string; nome: string; sku?: string | null };

export interface ResumoCarga {
  /** Volumes (caixas, paletes ou unidades soltas), pela mesma conta da análise de carga. */
  volumes: number;
  pesoBrutoKg: number;
  pesoLiquidoKg: number;
  /** Itens sem peso cadastrado, que ficaram fora da soma. */
  semPeso: number;
}

const duasCasas = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Peso bruto, peso líquido e número de volumes do pedido, como vão para o transporte da NF-e. */
export function resumoCarga(itens: { produto: ProdutoCarga; quantidade: number; sentidoCarga?: unknown }[]): ResumoCarga {
  let volumes = 0, bruto = 0, liquido = 0, semPeso = 0;
  for (const { produto, quantidade, sentidoCarga } of itens) {
    const qtd = Number(quantidade) || 0;
    if (qtd <= 0) continue;
    volumes += volumeDoItemPedido(produto, qtd, sentidoCarga).quantidade;
    const agrupado = produto.tipo_agrupamento === "caixa" || produto.tipo_agrupamento === "palete";
    const porVolume = agrupado ? numeroPositivo(produto.quantidade_por_agrupamento) ?? 1 : 1;
    const unitario = numeroPositivo(produto.peso_unitario);
    const embalagem = agrupado ? numeroPositivo(produto.embalagem_peso) : null;
    if (unitario === null && embalagem === null) { semPeso += 1; continue; }
    const liquidoItem = unitario !== null ? unitario * qtd : (embalagem as number) * (qtd / porVolume);
    // O peso da embalagem fechada já inclui o produto; nunca fica abaixo do peso líquido
    const brutoItem = embalagem !== null ? Math.max(embalagem * (qtd / porVolume), liquidoItem) : liquidoItem;
    liquido += liquidoItem;
    bruto += brutoItem;
  }
  return { volumes, pesoBrutoKg: duasCasas(bruto), pesoLiquidoKg: duasCasas(liquido), semPeso };
}

/** Placa só com letras e números, em maiúsculas (padrão antigo ABC1234 ou Mercosul ABC1D23). */
export const normalizarPlaca = (valor: string) => (valor ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7);
export const placaValida = (placa: string) => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa);

export type CampoTransporteFob = "transportadora" | "placa" | "uf";

/**
 * O que falta nos dados de transporte de um pedido FOB para a NF-e:
 * a transportadora é obrigatória; a placa é opcional, mas, se informada, precisa ser válida e ter a UF.
 */
export function pendenciaTransporteFob(d: { tipoFrete: "cif" | "fob" | null; transportadoraId?: string | null; placa?: string | null; uf?: string | null }): { campo: CampoTransporteFob; mensagem: string } | null {
  if (d.tipoFrete !== "fob") return null;
  if (!d.transportadoraId) return { campo: "transportadora", mensagem: "Frete FOB: escolha a transportadora do pedido." };
  const placa = normalizarPlaca(d.placa ?? "");
  if (placa && !placaValida(placa)) return { campo: "placa", mensagem: "Placa do veículo inválida. Use ABC1234 ou ABC1D23." };
  if (placa && !d.uf) return { campo: "uf", mensagem: "Informe a UF da placa do veículo." };
  return null;
}

/** Modalidade do frete da NF-e: CIF por conta do remetente (0), FOB por conta do destinatário (1). */
export const modalidadeFreteNfe = (tipo: unknown): 0 | 1 | null => (tipo === "cif" ? 0 : tipo === "fob" ? 1 : null);
