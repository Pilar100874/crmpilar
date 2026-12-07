import { chaveVagaChao, ehVagaChao, geometriaChaoTemporario, geometriaModulo, medidasModulo, medidasVagaChao, type ConfigSetor, type LocalizacaoEstoque } from "./localizacoes";

export const AVISO_ELEMENTO_OCUPADO = "Elemento bloqueado: mova ou retire os produtos alocados antes de modificar.";
const TOLERANCIA = 0.01;
export function chaveElemento(local: LocalizacaoEstoque) {
  return ehVagaChao(local) ? chaveVagaChao(local.posicao) : `${local.rua}:${local.modulo}`;
}
export function elementosOcupados(locais: LocalizacaoEstoque[], vinculados: ReadonlySet<string>) {
  return new Set(locais.filter(l => vinculados.has(l.id)).map(chaveElemento));
}
/** Posição e tamanho efetivos de um elemento: é isso que não pode mudar enquanto houver produto alocado. */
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
  if (ocupado.some(k => !k.startsWith("chao:")) && (depois.posicoes !== antes.posicoes || depois.tipo_armazenagem !== antes.tipo_armazenagem)) return true;
  return ocupado.some(k => {
    const a = geometriaElemento(antes, k), b = geometriaElemento(depois, k);
    return (["x", "z", "angulo", "largura", "profundidade"] as const).some(campo => Math.abs(a[campo] - b[campo]) > TOLERANCIA);
  });
}
