import { codigoDoCombustivel, type Combustivel } from "./combustiveis";

/** Levantamento semanal de preços da ANP, publicado pelo Painel Commodities (uso livre citando as fontes). */
export const URL_PRECOS_COMBUSTIVEIS = "https://painelcommodities.com.br/api/v1/combustiveis.json";
export const FONTE_PRECOS_COMBUSTIVEIS = "ANP, via Painel Commodities";
/** A fonte traz a média por estado, não por cidade; São Paulo é a origem escolhida pelo usuário. */
export const UF_PRECOS_COMBUSTIVEIS = "SP";

/** Produto da fonte → códigos do cadastro que recebem o preço dele. Diesel comum segue o S10; flex e híbrido, a gasolina. */
const CODIGOS_POR_PRODUTO: Record<string, string[]> = {
  GASOLINA: ["gasolina", "gasolina_comum", "flex", "hibrido"],
  GASOLINA_ADIT: ["gasolina_aditivada"],
  ETANOL_H: ["etanol", "etanol_hidratado"],
  DIESEL_S10: ["diesel", "diesel_s10", "diesel_s_10"],
  DIESEL_S500: ["diesel_s500", "diesel_s_500"],
  GNV: ["gnv"],
};

export interface PrecoDaFonte {
  produto: string;
  nome: string;
  preco: number;
  /** Semana do levantamento (AAAA-MM-DD). */
  semana: string | null;
}

/** Lê da resposta da fonte os preços do estado pedido; ignora produtos sem preço válido para ele. */
export function precosDaFonte(resposta: unknown, uf: string = UF_PRECOS_COMBUSTIVEIS): PrecoDaFonte[] {
  const dados = (resposta as { dados?: unknown } | null)?.dados;
  if (!dados || typeof dados !== "object") return [];
  const precos: PrecoDaFonte[] = [];
  for (const [produto, valor] of Object.entries(dados as Record<string, any>)) {
    const doEstado = valor?.por_uf?.[uf];
    const preco = Number(doEstado?.preco);
    if (!(produto in CODIGOS_POR_PRODUTO) || !Number.isFinite(preco) || preco <= 0) continue;
    precos.push({
      produto,
      nome: typeof valor?.nome === "string" ? valor.nome : produto,
      preco,
      semana: typeof doEstado?.semana === "string" ? doEstado.semana : null,
    });
  }
  return precos;
}

/**
 * Preço novo de cada combustível do cadastro que a fonte cobre, pelo código gravado ou pelo nome atual.
 * Combustíveis fora da fonte (elétrico, ou criados pelo usuário com outro nome) não entram e ficam como estão.
 */
export function aplicarPrecosDaFonte(lista: readonly Combustivel[], precos: readonly PrecoDaFonte[]): { id: string; nome: string; preco: number; origem: string }[] {
  const alteracoes: { id: string; nome: string; preco: number; origem: string }[] = [];
  for (const c of lista) {
    const chaves = [c.codigo, codigoDoCombustivel(c.nome)];
    const achado = precos.find(p => CODIGOS_POR_PRODUTO[p.produto]?.some(codigo => chaves.includes(codigo)));
    if (achado) alteracoes.push({ id: c.id, nome: c.nome, preco: achado.preco, origem: achado.nome });
  }
  return alteracoes;
}

/** Busca os preços atuais na fonte; erro quando ela não responde ou não traz o estado. */
export async function buscarPrecosDaFonte(uf: string = UF_PRECOS_COMBUSTIVEIS): Promise<PrecoDaFonte[]> {
  const resposta = await fetch(URL_PRECOS_COMBUSTIVEIS, { cache: "no-store" });
  if (!resposta.ok) throw new Error(`O Painel Commodities respondeu com erro (${resposta.status})`);
  const precos = precosDaFonte(await resposta.json(), uf);
  if (!precos.length) throw new Error("O Painel Commodities não trouxe preços para São Paulo");
  return precos;
}
