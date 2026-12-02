export interface ProdutoExistenteChaves {
  id?: string;
  codigo?: string | null;
  sku_secundario?: string | null;
  nome?: string | null;
}

export type MotivoIgnorado =
  | "codigo_existente"
  | "sku_secundario_existente"
  | "nome_existente"
  | "codigo_duplicado_lote"
  | "sku_secundario_duplicado_lote"
  | "nome_duplicado_lote";

export interface ItemIgnorado<T> {
  index: number;
  item: T;
  motivo: MotivoIgnorado;
  mensagem: string;
}

export function normalizarChaveProduto(valor: unknown): string {
  return valor === null || valor === undefined ? "" : String(valor).trim();
}

export function analisarExistenciaImportacao<T extends Record<string, unknown>>(
  itens: T[],
  existentes: ProdutoExistenteChaves[],
): {
  paraImportar: T[];
  ignorados: ItemIgnorado<T>[];
  motivoPorIndice: Map<number, { motivo: MotivoIgnorado; mensagem: string }>;
} {
  const codigosExistentes = new Set(existentes.map((p) => normalizarChaveProduto(p.codigo)).filter(Boolean));
  const skusSecExistentes = new Set(existentes.map((p) => normalizarChaveProduto(p.sku_secundario)).filter(Boolean));
  const nomesExistentes = new Set(existentes.map((p) => normalizarChaveProduto(p.nome)).filter(Boolean));

  const codigosNoLote = new Set<string>();
  const skusSecNoLote = new Set<string>();
  const nomesNoLote = new Set<string>();

  const paraImportar: T[] = [];
  const ignorados: ItemIgnorado<T>[] = [];
  const motivoPorIndice = new Map<number, { motivo: MotivoIgnorado; mensagem: string }>();

  itens.forEach((item, index) => {
    const codigo = normalizarChaveProduto(item.codigo);
    const skuSec = normalizarChaveProduto(item.sku_secundario);
    const nome = normalizarChaveProduto(item.nome);

    let conflito: { motivo: MotivoIgnorado; mensagem: string } | null = null;

    if (codigo && codigosExistentes.has(codigo)) {
      conflito = { motivo: "codigo_existente", mensagem: "Produto já existe no cadastro (SKU) — será ignorado" };
    } else if (skuSec && skusSecExistentes.has(skuSec)) {
      conflito = { motivo: "sku_secundario_existente", mensagem: "Produto já existe no cadastro (SKU secundário) — será ignorado" };
    } else if (nome && nomesExistentes.has(nome)) {
      conflito = { motivo: "nome_existente", mensagem: "Produto já existe no cadastro (nome) — será ignorado" };
    } else if (codigo && codigosNoLote.has(codigo)) {
      conflito = { motivo: "codigo_duplicado_lote", mensagem: "SKU repetido na importação — será ignorado" };
    } else if (skuSec && skusSecNoLote.has(skuSec)) {
      conflito = { motivo: "sku_secundario_duplicado_lote", mensagem: "SKU secundário repetido na importação — será ignorado" };
    } else if (nome && nomesNoLote.has(nome)) {
      conflito = { motivo: "nome_duplicado_lote", mensagem: "Nome repetido na importação — será ignorado" };
    }

    if (conflito) {
      ignorados.push({ index, item, ...conflito });
      motivoPorIndice.set(index, conflito);
      return;
    }

    if (codigo) codigosNoLote.add(codigo);
    if (skuSec) skusSecNoLote.add(skuSec);
    if (nome) nomesNoLote.add(nome);
    paraImportar.push(item);
  });

  return { paraImportar, ignorados, motivoPorIndice };
}

export function encontrarProdutoParaEstoque(
  item: Record<string, unknown>,
  existentes: ProdutoExistenteChaves[],
): ProdutoExistenteChaves | undefined {
  const skuSec = normalizarChaveProduto(item.sku_secundario);
  const codigo = normalizarChaveProduto(item.codigo);
  if (skuSec) {
    const porSec = existentes.find((p) => normalizarChaveProduto(p.sku_secundario) === skuSec);
    if (porSec) return porSec;
  }
  if (codigo) {
    return existentes.find(
      (p) => normalizarChaveProduto(p.codigo) === codigo || normalizarChaveProduto(p.sku_secundario) === codigo,
    );
  }
  return undefined;
}