import { chaveVagaChao, ehVagaChao, type ConfigSetor, type LocalizacaoEstoque } from "./localizacoes";

export const AVISO_ELEMENTO_OCUPADO = "Elemento bloqueado: mova ou retire os produtos alocados antes de modificar.";
export function chaveElemento(local: LocalizacaoEstoque) {
  return ehVagaChao(local) ? chaveVagaChao(local.posicao) : `${local.rua}:${local.modulo}`;
}
export function elementosOcupados(locais: LocalizacaoEstoque[], vinculados: ReadonlySet<string>) {
  return new Set(locais.filter(l => vinculados.has(l.id)).map(chaveElemento));
}
/** Shared dimensions/layout affect every ordinary module, not independent floor bays. */
export function alteracaoAtingeOcupados(antes: ConfigSetor, depois: ConfigSetor, ocupados: ReadonlySet<string>) {
  const gerais = ["layout", "tipo_armazenagem", "ruas", "modulos", "niveis", "posicoes", "largura_modulo_cm", "profundidade_modulo_cm", "altura_util_cm"] as const;
  if ([...ocupados].some(k => !k.startsWith("chao:")) && gerais.some(k => antes[k] !== depois[k])) return true;
  return [...ocupados].some(k => JSON.stringify(antes.planta_modulos?.[k] ?? null) !== JSON.stringify(depois.planta_modulos?.[k] ?? null));
}