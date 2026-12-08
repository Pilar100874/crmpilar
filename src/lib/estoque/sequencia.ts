import { CHAVE_SEQUENCIA, POSICAO_CHAO_FIXA_INICIAL, numeroLinha, numeroPadraoVaga, numeroRua, numeroVaga, setorNoChao, type ConfigSetor } from "./localizacoes";

/** What the user can renumber in the editor: rack lines, streets (aisles) and floor slots. */
export type TipoSequencia = "linhas" | "ruas" | "vagas";
const LEITOR = { linhas: numeroLinha, ruas: numeroRua, vagas: numeroVaga };
const PADRAO: Record<TipoSequencia, (chave: number) => number> = { linhas: k => k, ruas: k => k, vagas: numeroPadraoVaga };
const intervalo = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => i + 1);

export const linhasSetor = (c: ConfigSetor) => intervalo(c.ruas);
/** With racks a street is the aisle shared by a pair of lines (1-2, 3-4...). */
export const corredorDaLinha = (rua: number) => Math.ceil(rua / 2);
/** Floor sectors have no aisles of their own: each row is a street and follows the line numbering. */
export const corredoresSetor = (c: ConfigSetor) => intervalo(setorNoChao(c) ? 0 : Math.ceil(c.ruas / 2));
export const linhasDoCorredor = (c: ConfigSetor, corredor: number) => linhasSetor(c).filter(rua => corredorDaLinha(rua) === corredor);
/** Fixed and temporary slots are numbered apart (F01..., T01...). */
export const vagasDoTipo = (vagas: readonly number[], posicao: number) => vagas.filter(p => (p >= POSICAO_CHAO_FIXA_INICIAL) === (posicao >= POSICAO_CHAO_FIXA_INICIAL));
export const numeroSequencia = (c: ConfigSetor, tipo: TipoSequencia, chave: number) => LEITOR[tipo](c, chave);
export const temSequencia = (c: ConfigSetor) => Boolean(c.planta_modulos?.[CHAVE_SEQUENCIA]);

/**
 * Gives `numero` to one item. Whoever showed that number takes the old one, so a number never repeats;
 * only what people read changes, the stored address (and its QR code) stays the same.
 * `universo` lists the items numbered together (all lines, all streets, or the slots of one kind).
 */
export function definirNumeroSequencia(c: ConfigSetor, tipo: TipoSequencia, chave: number, numero: number, universo: readonly number[]): ConfigSetor {
  const maximo = tipo === "vagas" ? 999 : universo.length;
  if (!Number.isInteger(numero) || numero < 1 || numero > maximo || !universo.includes(chave)) return c;
  const ler = LEITOR[tipo], atual = ler(c, chave);
  if (atual === numero) return c;
  const outro = universo.find(k => k !== chave && ler(c, k) === numero);
  const salva = c.planta_modulos?.[CHAVE_SEQUENCIA];
  const mapa: Record<string, number> = { ...salva?.[tipo], [chave]: numero };
  if (outro !== undefined) mapa[outro] = atual;
  for (const k of Object.keys(mapa)) if (mapa[k] === PADRAO[tipo](Number(k))) delete mapa[k];
  const nova = { linhas: salva?.linhas, ruas: salva?.ruas, vagas: salva?.vagas, [tipo]: mapa };
  const planta = { ...c.planta_modulos };
  delete planta[CHAVE_SEQUENCIA];
  const usados = (["linhas", "ruas", "vagas"] as const).filter(t => Object.keys(nova[t] ?? {}).length);
  if (usados.length) planta[CHAVE_SEQUENCIA] = { x: 0, z: 0, angulo: 0, ...Object.fromEntries(usados.map(t => [t, nova[t]])) };
  return { ...c, planta_modulos: planta };
}
/** Back to the numbering in creation order. */
export function restaurarSequencia(c: ConfigSetor): ConfigSetor {
  if (!temSequencia(c)) return c;
  const planta = { ...c.planta_modulos }; delete planta[CHAVE_SEQUENCIA];
  return { ...c, planta_modulos: planta };
}
