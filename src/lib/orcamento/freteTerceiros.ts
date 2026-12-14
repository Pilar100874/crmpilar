import { numeroPositivo, type DadosCubagemProduto } from "@/lib/cubagem/calculosCubagem";
import { volumeDoItemPedido } from "@/lib/cubagem/sentidoCargaPedido";

type ProdutoCarga = DadosCubagemProduto & { id: string; nome: string; sku?: string | null };

/** Um tipo de volume do pedido, como as transportadoras pedem: peso em kg, medidas em cm, valor em reais por volume. */
export interface VolumeCotacao { pesoKg: number; alturaCm: number; larguraCm: number; comprimentoCm: number; quantidade: number; valor: number }

export interface CargaCotacao {
  volumes: VolumeCotacao[];
  totalVolumes: number;
  pesoKg: number;
  valor: number;
  /** Produtos sem peso ou medidas no cadastro, que não entram na cotação automática. */
  faltando: { nome: string; campos: string[] }[];
}

export interface CotacaoFrete {
  id: string;
  origem: "integracao" | "manual";
  provider?: string | null;
  /** Transportadora ou serviço de frete. */
  nome: string;
  servico?: string | null;
  valor: number;
  prazoDias?: number | null;
  prazoMinutos?: number | null;
  /** Empresa cadastrada como transportadora, quando a cotação manual veio do cadastro. */
  transportadoraId?: string | null;
  /** Carga e destino para os quais a cotação foi feita (ver `assinaturaCarga`). */
  carga: string;
}

export interface FreteTerceiros { cotacoes: CotacaoFrete[]; escolhidaId: string | null }

export const FRETE_TERCEIROS_VAZIO: FreteTerceiros = { cotacoes: [], escolhidaId: null };
export const MAX_COTACOES_FRETE = 20;

const duasCasas = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Volumes do pedido para cotar com terceiros, pela mesma contagem de volumes da análise de carga. */
export function prepararCargaCotacao(itens: { produto: ProdutoCarga; quantidade: number; preco: number; sentidoCarga?: unknown }[]): CargaCotacao {
  const volumes: VolumeCotacao[] = [];
  const faltando: CargaCotacao["faltando"] = [];
  for (const { produto, quantidade, preco, sentidoCarga } of itens) {
    const qtd = Number(quantidade) || 0;
    if (qtd <= 0) continue;
    const agrupado = produto.tipo_agrupamento === "caixa" || produto.tipo_agrupamento === "palete";
    const porVolume = agrupado ? numeroPositivo(produto.quantidade_por_agrupamento) ?? 1 : 1;
    const unitario = numeroPositivo(produto.peso_unitario);
    const peso = agrupado ? numeroPositivo(produto.embalagem_peso) ?? (unitario !== null ? unitario * porVolume : null) : unitario;
    const cilindro = !agrupado && produto.formato_geometrico === "cilindrico";
    const comprimento = numeroPositivo(agrupado ? produto.embalagem_comprimento : cilindro ? produto.diametro : produto.comprimento);
    const largura = numeroPositivo(agrupado ? produto.embalagem_largura : cilindro ? produto.diametro : produto.largura);
    const altura = numeroPositivo(agrupado ? produto.embalagem_altura : produto.altura);
    const campos = [peso === null && "peso", comprimento === null && (cilindro ? "diâmetro" : "comprimento"), !cilindro && largura === null && "largura", altura === null && "altura"].filter(Boolean) as string[];
    if (campos.length) { faltando.push({ nome: produto.nome, campos }); continue; }
    const numero = volumeDoItemPedido(produto, qtd, sentidoCarga).quantidade;
    volumes.push({
      pesoKg: duasCasas(peso as number), alturaCm: altura as number, larguraCm: largura as number, comprimentoCm: comprimento as number,
      quantidade: numero, valor: duasCasas(((Number(preco) || 0) * qtd) / numero),
    });
  }
  return {
    volumes, faltando,
    totalVolumes: volumes.reduce((s, v) => s + v.quantidade, 0),
    pesoKg: duasCasas(volumes.reduce((s, v) => s + v.pesoKg * v.quantidade, 0)),
    valor: duasCasas(volumes.reduce((s, v) => s + v.valor * v.quantidade, 0)),
  };
}

const soDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");

/** Identifica a carga cotada: origem, destino, peso e número de volumes. Mudou algum, a cotação deixa de valer. */
export function assinaturaCarga(carga: Pick<CargaCotacao, "totalVolumes" | "pesoKg">, origemCep: unknown, destinoCep: unknown): string {
  return [soDigitos(origemCep), soDigitos(destinoCep), carga.totalVolumes, carga.pesoKg.toFixed(2)].join("|");
}

/** Lê o que está gravado no orçamento, descartando o que não for uma cotação válida. */
export function lerFreteTerceiros(valor: unknown): FreteTerceiros {
  const bruto = valor && typeof valor === "object" ? (valor as Record<string, unknown>) : {};
  const cotacoes = (Array.isArray(bruto.cotacoes) ? bruto.cotacoes : [])
    .filter((c: any) => c && typeof c.id === "string" && typeof c.nome === "string" && Number(c.valor) > 0 && typeof c.carga === "string")
    .map((c: any): CotacaoFrete => ({
      id: c.id, origem: c.origem === "manual" ? "manual" : "integracao", provider: c.provider ?? null, nome: c.nome, servico: c.servico ?? null,
      valor: duasCasas(Number(c.valor)), prazoDias: numeroPositivo(c.prazoDias), prazoMinutos: numeroPositivo(c.prazoMinutos),
      transportadoraId: c.transportadoraId ?? null, carga: c.carga,
    }))
    .slice(0, MAX_COTACOES_FRETE);
  const escolhidaId = typeof bruto.escolhidaId === "string" && cotacoes.some((c) => c.id === bruto.escolhidaId) ? bruto.escolhidaId : null;
  return { cotacoes, escolhidaId };
}

export const cotacaoEscolhida = (ft: FreteTerceiros): CotacaoFrete | null => ft.cotacoes.find((c) => c.id === ft.escolhidaId) ?? null;

/** A cotação escolhida só vale enquanto o pedido tiver a mesma carga e o mesmo destino para os quais foi cotada. */
export function cotacaoVigente(ft: FreteTerceiros, assinatura: string): CotacaoFrete | null {
  const escolhida = cotacaoEscolhida(ft);
  return escolhida && escolhida.carga === assinatura ? escolhida : null;
}

/** Cotação digitada pelo vendedor; devolve a mensagem do que falta quando não pode ser lançada. */
export function novaCotacaoManual(d: { nome: string; valor: number; prazoDias?: number | null; transportadoraId?: string | null; carga: string; id: string }): CotacaoFrete | string {
  const nome = (d.nome ?? "").trim();
  if (!nome) return "Informe a transportadora.";
  if (!(Number(d.valor) > 0)) return "Informe o valor do frete.";
  const prazo = d.prazoDias == null || String(d.prazoDias) === "" ? null : Number(d.prazoDias);
  if (prazo !== null && (!Number.isInteger(prazo) || prazo < 0 || prazo > 365)) return "Prazo inválido: informe os dias de entrega.";
  return { id: d.id, origem: "manual", nome: nome.slice(0, 80), valor: duasCasas(Number(d.valor)), prazoDias: prazo, transportadoraId: d.transportadoraId || null, carga: d.carga };
}

/** Junta cotações novas às existentes: as automáticas anteriores saem, as manuais ficam; a escolhida só fica se ainda existir. */
export function substituirCotacoesAutomaticas(ft: FreteTerceiros, novas: CotacaoFrete[]): FreteTerceiros {
  const escolhida = cotacaoEscolhida(ft);
  const mantidas = ft.cotacoes.filter((c) => c.origem === "manual" || c.id === escolhida?.id);
  const cotacoes = [...mantidas, ...novas.filter((n) => !mantidas.some((m) => m.id === n.id))].slice(0, MAX_COTACOES_FRETE);
  return { cotacoes, escolhidaId: escolhida && cotacoes.some((c) => c.id === escolhida.id) ? escolhida.id : null };
}

const prazoEmMinutos = (c: CotacaoFrete) => (c.prazoMinutos != null ? c.prazoMinutos : c.prazoDias != null ? c.prazoDias * 1440 : null);

export function prazoTexto(c: Pick<CotacaoFrete, "prazoDias" | "prazoMinutos">): string {
  if (c.prazoMinutos != null) return c.prazoMinutos >= 120 ? `cerca de ${Math.round(c.prazoMinutos / 60)} h` : `cerca de ${Math.round(c.prazoMinutos)} min`;
  if (c.prazoDias != null) return c.prazoDias === 0 ? "no mesmo dia" : c.prazoDias === 1 ? "1 dia" : `${c.prazoDias} dias`;
  return "prazo não informado";
}

export interface LinhaComparacao {
  cotacao: CotacaoFrete;
  /** Só cotações feitas para a carga atual podem ser usadas. */
  atual: boolean;
  /** Valor da cotação menos a referência: no CIF o custo da nossa frota, no FOB a cotação mais barata. Negativo = mais barato. */
  diferenca: number | null;
  menorValor: boolean;
  menorPrazo: boolean;
}

/**
 * Compara as cotações de terceiros, da mais barata para a mais cara.
 * `custoProprio` é o custo da nossa frota já calculado (CIF); sem ele a referência é a cotação mais barata.
 */
export function compararFretes(cotacoes: CotacaoFrete[], assinatura: string, custoProprio: number | null = null): LinhaComparacao[] {
  const atuais = cotacoes.filter((c) => c.carga === assinatura);
  const menorValor = atuais.length ? Math.min(...atuais.map((c) => c.valor)) : null;
  const prazos = atuais.map(prazoEmMinutos).filter((p): p is number => p !== null);
  const menorPrazo = prazos.length ? Math.min(...prazos) : null;
  const referencia = custoProprio !== null ? custoProprio : menorValor;
  return [...cotacoes]
    .sort((a, b) => Number(b.carga === assinatura) - Number(a.carga === assinatura) || a.valor - b.valor)
    .map((cotacao) => {
      const atual = cotacao.carga === assinatura;
      return {
        cotacao, atual,
        diferenca: atual && referencia !== null ? duasCasas(cotacao.valor - referencia) : null,
        menorValor: atual && cotacao.valor === menorValor && (custoProprio === null || cotacao.valor < custoProprio),
        menorPrazo: atual && menorPrazo !== null && prazoEmMinutos(cotacao) === menorPrazo && prazos.length > 1,
      };
    });
}
