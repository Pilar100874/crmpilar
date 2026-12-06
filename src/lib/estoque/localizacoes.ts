export const LAYOUTS_ESTOQUE = [
  { id: "tradicional", nome: "Tradicional" },
  { id: "escama", nome: "Escama de peixe" },
  { id: "hibrido", nome: "Híbrido" },
] as const;
export type LayoutEstoque = typeof LAYOUTS_ESTOQUE[number]["id"];
export interface ConfigSetor { nome: string; layout: LayoutEstoque; ruas: number; modulos: number; niveis: number; posicoes: number }
export interface SetorEstoque extends ConfigSetor { id: string; estabelecimento_id: string }
export interface LocalizacaoEstoque { id: string; setor_id: string; rua: number; modulo: number; nivel: number; posicao: number; temporaria?: boolean | null }
export const POSICAO_CHAO_INICIAL = 1001;
export function ehChaoTemporario(l: Pick<LocalizacaoEstoque,"temporaria"|"posicao">) {
  return Boolean(l.temporaria) && l.posicao >= POSICAO_CHAO_INICIAL;
}
export function validarSetor(c: ConfigSetor): string | null {
  if (!c.nome.trim() || c.nome.trim().length > 80) return "Informe um setor com até 80 caracteres.";
  if (!LAYOUTS_ESTOQUE.some(l => l.id === c.layout)) return "Escolha um layout válido.";
  for (const [campo, max] of [["ruas",20],["modulos",30],["niveis",10],["posicoes",10]] as const) {
    if (!Number.isInteger(c[campo]) || c[campo] < 1 || c[campo] > max) return `Informe ${campo} entre 1 e ${max}.`;
  }
  if (c.ruas * c.modulos * c.niveis * c.posicoes > 2000) return "Crie até 2.000 posições por setor.";
  return null;
}
export function gerarEnderecos(c: ConfigSetor): Omit<LocalizacaoEstoque, "id" | "setor_id">[] {
  const erro = validarSetor(c); if (erro) throw new Error(erro);
  return Array.from({ length: c.ruas * c.modulos * c.niveis * c.posicoes }, (_, i) => ({
    rua: Math.floor(i / (c.modulos*c.niveis*c.posicoes)) + 1,
    modulo: Math.floor(i / (c.niveis*c.posicoes)) % c.modulos + 1,
    nivel: Math.floor(i / c.posicoes) % c.niveis + 1, posicao: i % c.posicoes + 1,
  }));
}
const numero = (n: number) => String(n).padStart(2,"0");
export function codigoLocalizacao(l: Pick<LocalizacaoEstoque,"rua"|"modulo"|"nivel"|"posicao"|"temporaria">) {
  if (ehChaoTemporario(l)) return `CHÃO · T${numero(l.posicao-POSICAO_CHAO_INICIAL+1)}`;
  return `R${numero(l.rua)} · M${numero(l.modulo)} · N${numero(l.nivel)} · P${numero(l.posicao)}`;
}
/** Standardized rack geometry; layout is schematic, not a surveyed floor plan. */
export function geometriaModulo(c: ConfigSetor, rua: number, modulo: number) {
  const diagonal = c.layout === "escama" || (c.layout === "hibrido" && rua > Math.ceil(c.ruas/2));
  const lado = rua <= Math.ceil(c.ruas / 2) ? -1 : 1;
  const angulo = diagonal ? lado * Math.PI/4 : 0;
  const distancia = (modulo-0.5)*2.6;
  // Allocate streets from left to right; diagonal shelves keep their own lane.
  const alcanceDiagonal = c.layout === "tradicional" ? 0 : c.modulos * 2.6 * Math.sin(Math.PI/4);
  const eixoRua = (rua - (c.ruas + 1) / 2) * (4 + alcanceDiagonal);
  return { x: eixoRua + (diagonal ? lado * distancia * Math.sin(Math.PI/4) : 0),
    z: diagonal ? distancia*Math.cos(Math.PI/4) : distancia,
    angulo };
}
export function geometriaPosicao(c: ConfigSetor, l: Pick<LocalizacaoEstoque,"rua"|"modulo"|"nivel"|"posicao"|"temporaria">) {
  if (ehChaoTemporario(l)) return geometriaChaoTemporario(c,l);
  const m = geometriaModulo(c,l.rua,l.modulo);
  const offset = ((l.posicao-0.5)/c.posicoes-0.5)*2.4;
  return { x:m.x+Math.sin(m.angulo)*offset, z:m.z+Math.cos(m.angulo)*offset, y:(l.nivel-1)*1.25+0.6, angulo:m.angulo };
}
export function geometriaChaoTemporario(c: ConfigSetor, l: Pick<LocalizacaoEstoque,"posicao">) {
  const modulos = Array.from({length:c.ruas*c.modulos},(_,i)=>geometriaModulo(c,Math.floor(i/c.modulos)+1,i%c.modulos+1));
  const minX=Math.min(...modulos.map(m=>m.x))-1.5,maxX=Math.max(...modulos.map(m=>m.x))+1.5,maxZ=Math.max(...modulos.map(m=>m.z));
  const indice=Math.max(0,l.posicao-POSICAO_CHAO_INICIAL),colunas=Math.max(1,Math.min(5,Math.ceil((maxX-minX)/2)));
  const linha=Math.floor(indice/colunas),coluna=indice%colunas;
  return {x:colunas===1?(minX+maxX)/2:minX+(maxX-minX)*coluna/(colunas-1),y:.13,z:maxZ+4+linha*2.8,angulo:0};
}