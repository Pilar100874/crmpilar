import { chaveVagaChao, ehVagaChao, geometriaChaoTemporario, geometriaModulo, medidasModulo, medidasVagaChao, setorNoChao, type ConfigSetor, type LocalizacaoEstoque } from "./localizacoes";

export const AVISO_ELEMENTO_OCUPADO = "Elemento bloqueado: mova ou retire os produtos alocados antes de modificar.";
const TOLERANCIA = 0.01;
export function chaveElemento(local: LocalizacaoEstoque) {
  return ehVagaChao(local) ? chaveVagaChao(local.posicao) : `${local.rua}:${local.modulo}`;
}
export function elementosOcupados(locais: LocalizacaoEstoque[], vinculados: ReadonlySet<string>) {
  return new Set(locais.filter(l => vinculados.has(l.id)).map(chaveElemento));
}
/** Effective geometry: occupied racks can move, but their structure stays protected. */
function geometriaElemento(c: ConfigSetor, chave: string) {
  const vaga = /^chao:(\d+)$/.exec(chave);
  if (vaga) {
    const posicao = Number(vaga[1]);
    const g = geometriaChaoTemporario(c, { posicao });
    const m = medidasVagaChao(c, posicao);
    return { x: g.x, z: g.z, angulo: g.angulo, largura: m.largura, profundidade: m.profundidade };
  }
  const [rua, modulo] = chave.split(":").map(Number);
  const g = geometriaModulo(c, rua, modulo);
  const m = medidasModulo(c);
  return { x: g.x, z: g.z, angulo: g.angulo, largura: m.largura, profundidade: m.profundidade };
}
/** Shared dimensions/layout affect every ordinary module, not independent floor bays. */
export function alteracaoAtingeOcupados(antes: ConfigSetor, depois: ConfigSetor, ocupados: ReadonlySet<string>) {
  const ocupado = [...ocupados];
  // As posições dentro do rack se reorganizam quando muda o número de posições.
  const temModulo = ocupado.some(k => !k.startsWith("chao:"));
  if (temModulo && (depois.posicoes !== antes.posicoes || depois.niveis !== antes.niveis || depois.tipo_armazenagem !== antes.tipo_armazenagem || depois.layout !== antes.layout || depois.altura_util_cm !== antes.altura_util_cm || depois.ruas < antes.ruas || depois.modulos < antes.modulos)) return true;
  return ocupado.some(k => {
    const a = geometriaElemento(antes, k), b = geometriaElemento(depois, k);
    const campos = k.startsWith("chao:") || setorNoChao(antes) ? ["x", "z", "angulo", "largura", "profundidade"] as const : ["largura", "profundidade"] as const;
    return campos.some(campo => Math.abs(a[campo] - b[campo]) > TOLERANCIA);
  });
}

/** Only occupied floor slots/areas block transforms; rack movement preserves inventory links. */
export function elementosImoveis(config: ConfigSetor, ocupados: ReadonlySet<string>) {
  return new Set([...ocupados].filter(k => k.startsWith("chao:") || setorNoChao(config)));
}
