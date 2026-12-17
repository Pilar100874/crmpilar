export const LAYOUTS_ESTOQUE = [
  { id: "tradicional", nome: "Tradicional" },
  { id: "escama", nome: "Escama de peixe" },
  { id: "hibrido", nome: "Híbrido" },
] as const;
export type LayoutEstoque = typeof LAYOUTS_ESTOQUE[number]["id"];
export type PosicaoModuloPlanta = { x: number; z: number; angulo: number; largura_cm?: number; profundidade_cm?: number; /** Removed from the sector: a hole in the rack grid, or a saved floor slot waiting to be deleted on save. */ removido?: boolean; /** Only on `placa:<id>` entries: the street number written on a street sign the user placed. */ numero?: number; /** Only on `texto:<id>` and `linha:<id>` entries: floor paint the user wrote or drew (see marcacoesChao). */ texto?: string; altura_cm?: number; comprimento_cm?: number; espessura_cm?: number; cor?: string; tracejada?: boolean; /** Only on the reserved `sequencia` entry: racks whose own left-to-right runs against their line, so their positions count the other way. */ viradas?: Record<string, number>; /** Only on the reserved `sequencia` entry: the number shown for each rack line, street and floor slot. */ linhas?: Record<string, number>; /** `rua:modulo` → line × 1000 + position in the line, for racks whose line the user defined. */ modulos?: Record<string, number>; /** Shown line → street (aisle) number. */ ruaLinha?: Record<string, number>; vagas?: Record<string, number>; /** `rua:modulo` → level number shown for each stored level (index = level − 1), only for racks whose beams were removed or reordered. */ niveis?: Record<string, number[]> };
export interface ConfigSetor { nome: string; layout: LayoutEstoque; ruas: number; modulos: number; niveis: number; posicoes: number; tipo_armazenagem?: "porta_paletes" | "chao"; largura_modulo_cm?: number; profundidade_modulo_cm?: number; altura_util_cm?: number; planta_modulos?: Record<string, PosicaoModuloPlanta>; /** Company unit that owns the sector; users outside it (except administrators) do not see it. */ unidade_id?: string | null; /** Warehouse (depósito) of that unit the sector belongs to, when informed. */ deposito_id?: string | null }
export interface SetorEstoque extends ConfigSetor { id: string; estabelecimento_id: string }
export interface LocalizacaoEstoque { id: string; setor_id: string; rua: number; modulo: number; nivel: number; posicao: number; temporaria?: boolean | null }
export const POSICAO_CHAO_INICIAL = 1001;
export function ehChaoTemporario(l: Pick<LocalizacaoEstoque,"temporaria"|"posicao">) {
  return Boolean(l.temporaria) && l.posicao >= POSICAO_CHAO_INICIAL;
}
export const POSICAO_CHAO_FIXA_INICIAL = 2001;
export const LIMITE_VAGAS_TEMPORARIAS = 50, LIMITE_VAGAS_FIXAS = 200;
/** Fixed floor slots drawn on the sector plan (not temporary, not rack/area addresses). */
export function ehChaoFixo(l: Pick<LocalizacaoEstoque,"temporaria"|"posicao">) { return !l.temporaria && l.posicao >= POSICAO_CHAO_FIXA_INICIAL; }
export function ehVagaChao(l: Pick<LocalizacaoEstoque,"temporaria"|"posicao">) { return ehChaoTemporario(l) || ehChaoFixo(l); }
export const chaveVagaChao = (posicao: number) => `chao:${posicao}`;
/** The sector plan; with `posicoes` (positions per rack level) positions are numbered left to right as seen from the aisle. */
export type ComPlanta = Pick<ConfigSetor, "planta_modulos"> & { /** Floor sectors keep one street per row. */ tipo_armazenagem?: ConfigSetor["tipo_armazenagem"]; posicoes?: number; /** Racks per line: lines the user did not form are numbered from the front rack (the last created) to the back. */ modulos?: number };
/** Removed racks keep their grid coordinates, so the addresses of the other racks never renumber. */
export const moduloRemovido = (c: ComPlanta, rua: number, modulo: number) => c.planta_modulos?.[`${rua}:${modulo}`]?.removido === true;
export const vagaRemovida = (c: ComPlanta, posicao: number) => c.planta_modulos?.[chaveVagaChao(posicao)]?.removido === true;
export function modulosAtivos(c: Pick<ConfigSetor, "ruas" | "modulos" | "planta_modulos">) {
  const lista: { rua: number; modulo: number }[] = [];
  for (let rua = 1; rua <= c.ruas; rua++) for (let modulo = 1; modulo <= c.modulos; modulo++) if (!moduloRemovido(c, rua, modulo)) lista.push({ rua, modulo });
  return lista;
}
export const modulosRemovidos = (c: ComPlanta) => Object.entries(c.planta_modulos ?? {}).filter(([k, v]) => /^\d+:\d+$/.test(k) && v?.removido === true).map(([k]) => k);
export const vagasRemovidas = (c: ComPlanta) => Object.entries(c.planta_modulos ?? {}).flatMap(([k, v]) => { const p = /^chao:(\d+)$/.exec(k)?.[1]; return p && v?.removido === true ? [Number(p)] : []; });
/** Floor slot positions drawn in the plan, temporary ones (1001+) and fixed ones (2001+). */
export function vagasChaoPlanta(c: ConfigSetor) {
  return Object.keys(c.planta_modulos ?? {}).map(k => /^chao:(\d+)$/.exec(k)?.[1]).filter((v): v is string => !!v).map(Number).filter(p => !vagaRemovida(c, p)).sort((a,b)=>a-b);
}
export const CHAVE_SEQUENCIA = "sequencia";
const numeroSalvo = (v: unknown, padrao: number) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 999 ? n : padrao; };
/** Number shown for a rack line (the stored `rua`); the stored value stays the address identity. */
export const numeroLinha = (c: ComPlanta | undefined, rua: number) => numeroSalvo(c?.planta_modulos?.[CHAVE_SEQUENCIA]?.linhas?.[rua], rua);
/** Line and position-in-line shown for a rack. Lines the user formed in the editor are saved per rack; the others keep the creation numbers. Stored rua/modulo stay the address identity. */
export function enderecoExibido(c: ComPlanta | undefined, rua: number, modulo: number) {
  const v = Number(c?.planta_modulos?.[CHAVE_SEQUENCIA]?.modulos?.[`${rua}:${modulo}`]);
  if (Number.isInteger(v) && v > 1000 && v % 1000 > 0) return { linha: Math.floor(v / 1000), modulo: v % 1000 };
  // Not formed by the user: number 1 is the rack at the front of the sector, the end the map faces.
  const total = Number(c?.modulos);
  return { linha: numeroLinha(c, rua), modulo: Number.isInteger(total) && total >= modulo ? total + 1 - modulo : modulo };
}
/**
 * Position number people read: inside each rack and level, left to right as seen from the aisle the line opens to.
 * Lines numbered in the editor save which racks count against their own axis; the others follow the creation pairs (odd line to the left of its street).
 */
export function posicaoExibida(c: ComPlanta | undefined, rua: number, modulo: number, posicao: number) {
  const porNivel = Number(c?.posicoes);
  if (!Number.isInteger(porNivel) || porNivel <= 0 || posicao > porNivel) return posicao;
  const s = c?.planta_modulos?.[CHAVE_SEQUENCIA], k = `${rua}:${modulo}`;
  const virada = s?.modulos?.[k] !== undefined ? Boolean(s.viradas?.[k]) : rua % 2 === 1;
  return virada ? porNivel + 1 - posicao : posicao;
}
/** Level number people read: the levels that still have a support count 1..n from the bottom, so a removed beam leaves no gap. */
export function nivelExibido(c: ComPlanta | undefined, rua: number, modulo: number, nivel: number) {
  const v = Number(c?.planta_modulos?.[CHAVE_SEQUENCIA]?.niveis?.[`${rua}:${modulo}`]?.[nivel - 1]);
  return Number.isInteger(v) && v >= 1 ? v : nivel;
}
/** Street (aisle) painted for a shown line: the one the user chose, otherwise one street for each pair of lines (1-2, 3-4...). */
export const numeroRua = (c: ComPlanta | undefined, linha: number) => numeroSalvo(c?.planta_modulos?.[CHAVE_SEQUENCIA]?.ruaLinha?.[linha], Math.ceil(linha / 2));
export const numeroPadraoVaga = (posicao: number) => posicao - (posicao >= POSICAO_CHAO_FIXA_INICIAL ? POSICAO_CHAO_FIXA_INICIAL : POSICAO_CHAO_INICIAL) + 1;
export const numeroVaga = (c: ComPlanta | undefined, posicao: number) => numeroSalvo(c?.planta_modulos?.[CHAVE_SEQUENCIA]?.vagas?.[posicao], numeroPadraoVaga(posicao));
export const chavePlacaRua = (id: number) => `placa:${id}`;
export const LIMITE_PLACAS_RUA = 60;
export interface PlacaRua { id: number; x: number; z: number; angulo: number; numero: number }
/** Street signs the user placed on the plan: free objects with a number, not tied to any rack. With angle 0 the board spans the plan horizontally. */
export function placasRua(c: ComPlanta | undefined): PlacaRua[] {
  return Object.entries(c?.planta_modulos ?? {}).flatMap(([k, v]) => {
    const id = /^placa:(\d+)$/.exec(k)?.[1];
    return id && v && [v.x, v.z, v.angulo].every(Number.isFinite) ? [{ id: Number(id), x: v.x, z: v.z, angulo: v.angulo, numero: numeroSalvo(v.numero, 1) }] : [];
  }).sort((a, b) => a.id - b.id);
}
/** Adds a street sign; without a number it takes the one after the highest in use. Null when the sector already holds the limit. */
export function adicionarPlacaRua(c: ConfigSetor, x: number, z: number, angulo = 0, numero?: number) {
  const atuais = placasRua(c);
  if (atuais.length >= LIMITE_PLACAS_RUA || ![x, z, angulo].every(Number.isFinite)) return null;
  const id = Math.max(0, ...atuais.map(p => p.id)) + 1;
  const valor = numeroSalvo(numero, Math.min(999, Math.max(0, ...atuais.map(p => p.numero)) + 1));
  return { id, config: { ...c, planta_modulos: { ...c.planta_modulos, [chavePlacaRua(id)]: { x: Math.round(x * 4) / 4, z: Math.round(z * 4) / 4, angulo, numero: valor } } } as ConfigSetor };
}
/** Several signs may carry the same number: a long street can be signed at both ends. */
export function definirNumeroPlacaRua(c: ConfigSetor, id: number, numero: number): ConfigSetor {
  const atual = c.planta_modulos?.[chavePlacaRua(id)];
  if (!atual || !Number.isInteger(numero) || numero < 1 || numero > 999 || atual.numero === numero) return c;
  return { ...c, planta_modulos: { ...c.planta_modulos, [chavePlacaRua(id)]: { ...atual, numero } } };
}
export function proximaVagaChao(c: ConfigSetor, existentes: number[], temporaria: boolean) {
  const inicio = temporaria ? POSICAO_CHAO_INICIAL : POSICAO_CHAO_FIXA_INICIAL, limite = temporaria ? LIMITE_VAGAS_TEMPORARIAS : LIMITE_VAGAS_FIXAS;
  const usadas = new Set([...existentes, ...vagasChaoPlanta(c)]);
  // A new slot never takes a number the user already gave to another slot of the same kind.
  const numeros = new Set([...usadas].filter(p => p >= inicio && p < inicio + limite).map(p => numeroVaga(c, p)));
  for (let p = inicio; p < inicio + limite; p++) if (!usadas.has(p) && !numeros.has(numeroVaga(c, p))) return p;
  return null;
}
const medidaValida = (v: unknown, padrao: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n <= 2000 ? n : padrao; };
/** Floor slot size in metres (default 120 × 240 cm), stored with its plan position. */
export function medidasVagaChao(c: ConfigSetor, posicao: number) {
  const v = c.planta_modulos?.[chaveVagaChao(posicao)];
  return { largura: medidaValida(v?.largura_cm, 120) / 100, profundidade: medidaValida(v?.profundidade_cm, 240) / 100 };
}
export function moverVagaPlanta(c: ConfigSetor, posicao: number, x: number, z: number, angulo = 0, medidas?: { largura_cm: number; profundidade_cm: number }): ConfigSetor {
  if (![x, z, angulo].every(Number.isFinite)) return c;
  const atual = c.planta_modulos?.[chaveVagaChao(posicao)];
  const largura_cm = medidaValida(medidas?.largura_cm ?? atual?.largura_cm, 120), profundidade_cm = medidaValida(medidas?.profundidade_cm ?? atual?.profundidade_cm, 240);
  return { ...c, planta_modulos: { ...c.planta_modulos, [chaveVagaChao(posicao)]: { x: Math.round(x * 4) / 4, z: Math.round(z * 4) / 4, angulo, largura_cm, profundidade_cm } } };
}
export const CHAVE_GALPAO = "galpao";
const LIMITE_GALPAO_M = 500;
/** Warehouse outline in metres, stored with the plan; null while the user has not informed it. */
export function medidasGalpao(c: ConfigSetor) {
  const g = c.planta_modulos?.[CHAVE_GALPAO];
  const largura = Number(g?.largura_cm) / 100, comprimento = Number(g?.profundidade_cm) / 100;
  if (!g || ![g.x, g.z, largura, comprimento].every(Number.isFinite) || largura <= 0 || comprimento <= 0) return null;
  return { x: g.x, z: g.z, largura, comprimento };
}
const metrosGalpao = (v: number) => Math.min(LIMITE_GALPAO_M, Math.max(1, Math.round((Number.isFinite(v) ? v : 1) * 100) / 100));
export function definirGalpao(c: ConfigSetor, larguraM: number, comprimentoM: number, centro?: { x: number; z: number }): ConfigSetor {
  const atual = medidasGalpao(c), x = centro?.x ?? atual?.x ?? 0, z = centro?.z ?? atual?.z ?? 0;
  if (![x, z].every(Number.isFinite)) return c;
  return { ...c, planta_modulos: { ...c.planta_modulos, [CHAVE_GALPAO]: { x: Math.round(x * 4) / 4, z: Math.round(z * 4) / 4, angulo: 0, largura_cm: metrosGalpao(larguraM) * 100, profundidade_cm: metrosGalpao(comprimentoM) * 100 } } };
}
export function removerGalpao(c: ConfigSetor): ConfigSetor {
  const planta = { ...c.planta_modulos }; delete planta[CHAVE_GALPAO];
  return { ...c, planta_modulos: planta };
}
/** How many of the given object centres fall outside the informed warehouse. */
export function foraDoGalpao(c: ConfigSetor, pontos: { x: number; z: number }[]) {
  const g = medidasGalpao(c);
  return g ? pontos.filter(p => Math.abs(p.x - g.x) > g.largura / 2 || Math.abs(p.z - g.z) > g.comprimento / 2).length : 0;
}
export function setorNoChao(c: ConfigSetor) { return c.tipo_armazenagem === "chao"; }
export function posicaoNoChao(c: ConfigSetor, l: Pick<LocalizacaoEstoque,"temporaria"|"posicao">) { return setorNoChao(c) || ehVagaChao(l); }
export function medidasModulo(c: ConfigSetor) {
  return { largura: Number(c.largura_modulo_cm ?? 250) / 100, profundidade: Number(c.profundidade_modulo_cm ?? 120) / 100, altura: Number(c.altura_util_cm ?? 300) / 100 };
}
export function medidasPosicao(c: ConfigSetor, l: Pick<LocalizacaoEstoque,"temporaria"|"posicao">) {
  if (ehVagaChao(l)) return medidasVagaChao(c, l.posicao);
  const m = medidasModulo(c);
  return { largura: m.profundidade, profundidade: m.largura / c.posicoes };
}
export function validarSetor(c: ConfigSetor): string | null {
  if (!c.nome.trim() || c.nome.trim().length > 80) return "Informe um depósito com até 80 caracteres.";
  if (!LAYOUTS_ESTOQUE.some(l => l.id === c.layout)) return "Escolha um layout válido.";
  if (c.tipo_armazenagem && !["porta_paletes", "chao"].includes(c.tipo_armazenagem)) return "Escolha o tipo de armazenamento.";
  if (setorNoChao(c) && c.niveis !== 1) return "Áreas no chão possuem um nível de endereços.";
  for (const medida of [c.largura_modulo_cm ?? 250, c.profundidade_modulo_cm ?? 120, c.altura_util_cm ?? 300]) {
    if (!Number.isFinite(Number(medida)) || Number(medida) <= 0 || Number(medida) > 2000) return "Informe medidas maiores que zero e até 2.000 cm.";
  }
  for (const [campo, max] of [["ruas",20],["modulos",30],["niveis",10],["posicoes",10]] as const) {
    if (!Number.isInteger(c[campo]) || c[campo] < 1 || c[campo] > max) return `Informe ${campo} entre 1 e ${max}.`;
  }
  if (c.ruas * c.modulos * c.niveis * c.posicoes > 2000) return "Crie até 2.000 posições por depósito.";
  return null;
}
export const DIMENSOES_SETOR = [["ruas",20],["modulos",30],["niveis",10],["posicoes",10]] as const;
export type DimensaoSetor = typeof DIMENSOES_SETOR[number][0];
const MAX_DIMENSOES: Record<DimensaoSetor, number> = { ruas: 20, modulos: 30, niveis: 10, posicoes: 10 };
/** Em setor salvo as quantidades só crescem: diminuir apagaria endereços e vínculos existentes. */
export function crescerDimensao(c: ConfigSetor, campo: DimensaoSetor, valor: number): ConfigSetor {
  const novo = Math.min(Math.max(Math.trunc(valor) || 1, c[campo]), MAX_DIMENSOES[campo]);
  return novo === c[campo] ? c : { ...c, [campo]: novo };
}
/** Quantidades a gravar quando o setor salvo cresce, ou null quando nada cresceu. */
export function expansaoSetor(antes: ConfigSetor, depois: ConfigSetor) {
  const campos = Object.keys(MAX_DIMENSOES) as DimensaoSetor[];
  if (campos.some(campo => depois[campo] < antes[campo])) return null;
  if (!campos.some(campo => depois[campo] > antes[campo])) return null;
  return { ruas: depois.ruas, modulos: depois.modulos, niveis: setorNoChao(depois) ? 1 : depois.niveis, posicoes: depois.posicoes };
}
export function gerarEnderecos(c: ConfigSetor): Omit<LocalizacaoEstoque, "id" | "setor_id">[] {
  const erro = validarSetor(c); if (erro) throw new Error(erro);
  return Array.from({ length: c.ruas * c.modulos * c.niveis * c.posicoes }, (_, i) => ({
    rua: Math.floor(i / (c.modulos*c.niveis*c.posicoes)) + 1,
    modulo: Math.floor(i / (c.niveis*c.posicoes)) % c.modulos + 1,
    nivel: Math.floor(i / c.posicoes) % c.niveis + 1, posicao: i % c.posicoes + 1,
  })).filter(l => !moduloRemovido(c, l.rua, l.modulo));
}
const numero = (n: number) => String(n).padStart(2,"0");
/** Address code as shown to people, street-line-module-level-position (R01-L02-M03-N02-P01); with the sector it follows the sequence the user defined, without it the stored numbers. */
export function codigoLocalizacao(l: Pick<LocalizacaoEstoque,"rua"|"modulo"|"nivel"|"posicao"|"temporaria">, c?: ComPlanta) {
  if (ehChaoTemporario(l)) return `CHÃO · T${numero(numeroVaga(c, l.posicao))}`;
  if (ehChaoFixo(l)) return `CHÃO · F${numero(numeroVaga(c, l.posicao))}`;
  const e = enderecoExibido(c, l.rua, l.modulo);
  return `R${numero(c?.tipo_armazenagem === "chao" ? e.linha : numeroRua(c, e.linha))}-L${numero(e.linha)}-M${numero(e.modulo)}-N${numero(nivelExibido(c, l.rua, l.modulo, l.nivel))}-P${numero(posicaoExibida(c, l.rua, l.modulo, l.posicao))}`;
}
/** Standardized rack geometry; layout is schematic, not a surveyed floor plan. */
export function geometriaModulo(c: ConfigSetor, rua: number, modulo: number) {
  const salvo = c.planta_modulos?.[`${rua}:${modulo}`];
  if (salvo && [salvo.x, salvo.z, salvo.angulo].every(Number.isFinite)) return { x: salvo.x, z: salvo.z, angulo: salvo.angulo };
  const medidas = medidasModulo(c);
  const passo = medidas.largura + 0.1;
  const diagonal = c.layout === "escama" || (c.layout === "hibrido" && rua > Math.ceil(c.ruas/2));
  const lado = rua <= Math.ceil(c.ruas / 2) ? -1 : 1;
  const angulo = diagonal ? lado * Math.PI/4 : 0;
  const distancia = (modulo-0.5)*passo;
  // Allocate streets from left to right; diagonal shelves keep their own lane.
  const alcanceDiagonal = c.layout === "tradicional" ? 0 : c.modulos * passo * Math.sin(Math.PI/4);
  const eixoRua = (rua - (c.ruas + 1) / 2) * (medidas.profundidade + 2.8 + alcanceDiagonal);
  return { x: eixoRua + (diagonal ? lado * distancia * Math.sin(Math.PI/4) : 0),
    z: diagonal ? distancia*Math.cos(Math.PI/4) : distancia,
    angulo };
}
/** Grava a posição atual de todos os módulos na planta para que nada se mova quando o setor crescer. */
export function congelarPlanta(c: ConfigSetor, vagasSalvas: readonly number[] = []): ConfigSetor {
  const planta = { ...c.planta_modulos };
  // Vagas no chão sem posição desenhada ficam ao lado dos porta-paletes; sem fixá-las, crescer o setor as deslocaria.
  for (const posicao of vagasSalvas) {
    const chave = chaveVagaChao(posicao);
    if (planta[chave]) continue;
    const g = geometriaChaoTemporario(c, { posicao });
    planta[chave] = { x: Math.round(g.x * 1e4) / 1e4, z: Math.round(g.z * 1e4) / 1e4, angulo: g.angulo };
  }
  for (let rua = 1; rua <= c.ruas; rua++) for (let modulo = 1; modulo <= c.modulos; modulo++) {
    const chave = `${rua}:${modulo}`;
    if (planta[chave]) continue;
    const g = geometriaModulo(c, rua, modulo);
    planta[chave] = { x: Math.round(g.x * 1e4) / 1e4, z: Math.round(g.z * 1e4) / 1e4, angulo: g.angulo };
  }
  return { ...c, planta_modulos: planta };
}
export function moverModuloPlanta(c: ConfigSetor, rua: number, modulo: number, x: number, z: number, angulo = geometriaModulo(c, rua, modulo).angulo): ConfigSetor {
  if (![x, z, angulo].every(Number.isFinite)) return c;
  return { ...c, planta_modulos: { ...c.planta_modulos, [`${rua}:${modulo}`]: { x: Math.round(x * 4) / 4, z: Math.round(z * 4) / 4, angulo } } };
}
export function geometriaPosicao(c: ConfigSetor, l: Pick<LocalizacaoEstoque,"rua"|"modulo"|"nivel"|"posicao"|"temporaria">) {
  if (ehVagaChao(l)) return geometriaChaoTemporario(c,l);
  const m = geometriaModulo(c,l.rua,l.modulo);
  const offset = ((l.posicao-0.5)/c.posicoes-0.5)*(medidasModulo(c).largura-0.1);
  return { x:m.x+Math.sin(m.angulo)*offset, z:m.z+Math.cos(m.angulo)*offset, y:setorNoChao(c) ? 0.02 : (l.nivel-1)*1.25+0.6, angulo:m.angulo };
}
export function geometriaChaoTemporario(c: ConfigSetor, l: Pick<LocalizacaoEstoque,"posicao">) {
  const salvo = c.planta_modulos?.[chaveVagaChao(l.posicao)];
  if (salvo && [salvo.x, salvo.z, salvo.angulo].every(Number.isFinite)) return { x: salvo.x, y: .13, z: salvo.z, angulo: salvo.angulo };
  const modulos = Array.from({length:c.ruas*c.modulos},(_,i)=>geometriaModulo(c,Math.floor(i/c.modulos)+1,i%c.modulos+1));
  const minX=Math.min(...modulos.map(m=>m.x))-1.5,maxX=Math.max(...modulos.map(m=>m.x))+1.5,maxZ=Math.max(...modulos.map(m=>m.z));
  const indice=l.posicao>=POSICAO_CHAO_FIXA_INICIAL?LIMITE_VAGAS_TEMPORARIAS+l.posicao-POSICAO_CHAO_FIXA_INICIAL:Math.max(0,l.posicao-POSICAO_CHAO_INICIAL),colunas=Math.max(1,Math.min(5,Math.ceil((maxX-minX)/2)));
  const linha=Math.floor(indice/colunas),coluna=indice%colunas;
  return {x:colunas===1?(minX+maxX)/2:minX+(maxX-minX)*coluna/(colunas-1),y:.13,z:maxZ+4+linha*2.8,angulo:0};
}
export const CHAVE_SEPARACAO = "separacao";
/** Fixed floor slots the user marked as picking slots; kept in a reserved plan entry so marking an occupied slot never touches its protected geometry. */
export const vagaDeSeparacao = (c: ComPlanta | undefined, posicao: number) => posicao >= POSICAO_CHAO_FIXA_INICIAL && Number(c?.planta_modulos?.[CHAVE_SEPARACAO]?.vagas?.[posicao]) === 1;
export function definirVagaSeparacao(c: ConfigSetor, posicao: number, marcada: boolean): ConfigSetor {
  if (posicao < POSICAO_CHAO_FIXA_INICIAL || vagaDeSeparacao(c, posicao) === marcada) return c;
  const vagas = { ...c.planta_modulos?.[CHAVE_SEPARACAO]?.vagas };
  if (marcada) vagas[posicao] = 1; else delete vagas[posicao];
  const planta = { ...c.planta_modulos }; delete planta[CHAVE_SEPARACAO];
  if (Object.keys(vagas).length) planta[CHAVE_SEPARACAO] = { x: 0, z: 0, angulo: 0, vagas };
  return { ...c, planta_modulos: planta };
}
