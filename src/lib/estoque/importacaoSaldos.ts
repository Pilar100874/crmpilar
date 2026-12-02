import { encontrarProdutoParaEstoque, normalizarChaveProduto, type ProdutoExistenteChaves } from "@/lib/produtos/importacaoProduto";
import type { FieldMappingConfig } from "@/components/config/ImportacaoApiTab";

export interface UnidadeSaldoRef {
  id: string;
  nome: string;
  cnpj?: string | null;
  cidade?: string | null;
  uf?: string | null;
}

export interface ProdutoSaldoRef extends ProdutoExistenteChaves {
  id: string;
  nome: string;
  unidade?: string | null;
}

export interface FiltroImportacao {
  field: string;
  operator: string;
  value: string;
}

export interface LinhaSaldoPreparada {
  index: number;
  codigoInformado: string;
  skuSecundarioInformado: string;
  filialInformada: string;
  produto?: ProdutoSaldoRef;
  unidade?: UnidadeSaldoRef;
  saldoAtual: number;
  saldoNovo: number | null;
  diferenca: number;
  custoUnitario: number | null;
  observacao: string;
  status: "pronto" | "erro" | "duplicado";
  mensagem: string;
}

const soDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const normTexto = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

export function parseNumeroSaldo(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  let txt = String(valor).trim().replace(/\s+/g, "");
  if (!txt) return null;
  if (txt.includes(",") && txt.includes(".")) {
    txt = txt.lastIndexOf(",") > txt.lastIndexOf(".")
      ? txt.replace(/\./g, "").replace(",", ".")
      : txt.replace(/,/g, "");
  } else if (txt.includes(",")) {
    txt = txt.replace(",", ".");
  }
  const n = Number(txt);
  return Number.isFinite(n) ? n : null;
}

export function encontrarUnidadeSaldo(valor: unknown, unidades: UnidadeSaldoRef[]): UnidadeSaldoRef | undefined {
  const bruto = normalizarChaveProduto(valor);
  if (!bruto) return undefined;
  const porId = unidades.find((u) => u.id === bruto);
  if (porId) return porId;
  const dig = soDigitos(bruto);
  if (dig.length >= 11) {
    const porCnpj = unidades.find((u) => soDigitos(u.cnpj) === dig);
    if (porCnpj) return porCnpj;
  }
  const alvo = normTexto(bruto);
  return unidades.find((u) => normTexto(u.nome) === alvo);
}

export function aplicarFiltrosImportacao<T extends Record<string, unknown>>(
  data: T[],
  filters: FiltroImportacao[],
): T[] {
  if (!filters.length) return data;
  return data.filter((item) =>
    filters.every((f) => {
      const v = item[f.field];
      const fv = f.value ?? "";
      switch (f.operator) {
        case "equals": return String(v ?? "") === fv;
        case "not_equals": return String(v ?? "") !== fv;
        case "contains": return String(v ?? "").toLowerCase().includes(fv.toLowerCase());
        case "not_contains": return !String(v ?? "").toLowerCase().includes(fv.toLowerCase());
        case "starts_with": return String(v ?? "").toLowerCase().startsWith(fv.toLowerCase());
        case "ends_with": return String(v ?? "").toLowerCase().endsWith(fv.toLowerCase());
        case "greater_than": return Number(v) > Number(fv);
        case "less_than": return Number(v) < Number(fv);
        case "is_empty": return v === null || v === undefined || v === "";
        case "is_not_empty": return v !== null && v !== undefined && v !== "";
        default: return true;
      }
    }),
  );
}

function lerCampoMapeado(row: Record<string, unknown>, cfg?: FieldMappingConfig): unknown {
  if (!cfg || !cfg.value) return "";
  return cfg.type === "fixed" ? cfg.value : row[cfg.value];
}

export function prepararLinhasSaldosIniciais(params: {
  rawData: Record<string, unknown>[];
  filters: FiltroImportacao[];
  fieldMapping: Record<string, FieldMappingConfig>;
  unidadeModo: "fixa" | "coluna";
  unidadeFixaId: string;
  produtos: ProdutoSaldoRef[];
  unidades: UnidadeSaldoRef[];
  saldosAtuais: Map<string, number>;
}): {
  linhas: LinhaSaldoPreparada[];
  validas: LinhaSaldoPreparada[];
  erros: LinhaSaldoPreparada[];
  duplicadas: LinhaSaldoPreparada[];
} {
  const filtradas = aplicarFiltrosImportacao(params.rawData, params.filters);
  const unidadeFixa = params.unidadeModo === "fixa"
    ? params.unidades.find((u) => u.id === params.unidadeFixaId)
    : undefined;

  const chavesLote = new Set<string>();
  const linhas: LinhaSaldoPreparada[] = [];

  filtradas.forEach((row, index) => {
    const codigo = normalizarChaveProduto(lerCampoMapeado(row, params.fieldMapping.codigo));
    const skuSec = normalizarChaveProduto(lerCampoMapeado(row, params.fieldMapping.sku_secundario));
    const filialBruta = params.unidadeModo === "fixa"
      ? (unidadeFixa?.nome ?? "")
      : normalizarChaveProduto(lerCampoMapeado(row, params.fieldMapping.filial));
    const saldoRaw = lerCampoMapeado(row, params.fieldMapping.saldo);
    const custoRaw = lerCampoMapeado(row, params.fieldMapping.custo_unitario);
    const observacao = normalizarChaveProduto(lerCampoMapeado(row, params.fieldMapping.observacao));

    const produto = encontrarProdutoParaEstoque(
      { codigo, sku_secundario: skuSec },
      params.produtos,
    ) as ProdutoSaldoRef | undefined;
    const unidade = params.unidadeModo === "fixa"
      ? unidadeFixa
      : encontrarUnidadeSaldo(filialBruta, params.unidades);
    const saldoNovo = parseNumeroSaldo(saldoRaw);
    const custoParsed = custoRaw === "" || custoRaw === null || custoRaw === undefined ? null : parseNumeroSaldo(custoRaw);

    let status: "pronto" | "erro" | "duplicado" = "pronto";
    let mensagem = "Pronto para importar";

    if (!codigo && !skuSec) {
      status = "erro";
      mensagem = "Informe SKU ou SKU secundário";
    } else if (!produto) {
      status = "erro";
      mensagem = "Produto não encontrado no cadastro";
    } else if (!unidade) {
      status = "erro";
      mensagem = params.unidadeModo === "fixa" ? "Filial fixa não selecionada" : "Filial não encontrada";
    } else if (saldoNovo === null || saldoNovo < 0) {
      status = "erro";
      mensagem = "Saldo inicial inválido (deve ser número >= 0)";
    } else if (custoParsed !== null && custoParsed < 0) {
      status = "erro";
      mensagem = "Custo unitário não pode ser negativo";
    } else {
      const chave = `${produto.id}:${unidade.id}`;
      if (chavesLote.has(chave)) {
        status = "duplicado";
        mensagem = "Produto + filial repetido na importação — será ignorado";
      } else {
        chavesLote.add(chave);
      }
    }

    const saldoAtual = produto && unidade ? (params.saldosAtuais.get(`${produto.id}:${unidade.id}`) ?? 0) : 0;
    const diferenca = status === "pronto" && saldoNovo !== null
      ? Number((saldoNovo - saldoAtual).toFixed(4))
      : 0;

    linhas.push({
      index,
      codigoInformado: codigo,
      skuSecundarioInformado: skuSec,
      filialInformada: filialBruta,
      produto,
      unidade,
      saldoAtual,
      saldoNovo,
      diferenca,
      custoUnitario: custoParsed,
      observacao,
      status,
      mensagem,
    });
  });

  return {
    linhas,
    validas: linhas.filter((l) => l.status === "pronto"),
    erros: linhas.filter((l) => l.status === "erro"),
    duplicadas: linhas.filter((l) => l.status === "duplicado"),
  };
}