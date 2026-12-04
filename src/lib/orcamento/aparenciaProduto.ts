import { Produto } from "@/types/orcamento";
import { statusEstoqueProduto } from "./statusEstoque";

/** Iniciais usadas como imagem provisória quando o produto não tem foto. */
export function iniciaisDoNome(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  return partes
    .slice(0, 2)
    .map((parte) => parte[0])
    .join("")
    .toUpperCase();
}

/** Marca do produto, ou o grupo quando não há marca cadastrada. */
export function classificacaoProduto(produto: Produto): string | null {
  return produto.marca || produto.grupo?.nome || null;
}

/** Código de referência: próprio, SKU secundário ou EAN. */
export function codigoProduto(produto: Produto): string | null {
  return produto.codigo || produto.sku_secundario || produto.ean_13 || null;
}

/** Selo de disponibilidade: rótulo em português e as cores do token correspondente. */
export function etiquetaEstoqueProduto(
  produto: Produto
): { rotulo: string; cores: string } | null {
  const status = statusEstoqueProduto(produto.estoque, produto.estoque_minimo);
  const saldo = produto.estoque;

  if (status === "desconhecido") return null;

  if (status === "sem_estoque") {
    return {
      rotulo: "Sem estoque",
      cores: "border-destructive bg-destructive text-destructive-foreground",
    };
  }

  if (status === "baixo") {
    return {
      rotulo: `Baixo: ${saldo}`,
      cores: "border-warning/40 bg-background/95 text-warning",
    };
  }

  return {
    rotulo: `Estoque: ${saldo}`,
    cores: "border-success/40 bg-background/95 text-success",
  };
}
