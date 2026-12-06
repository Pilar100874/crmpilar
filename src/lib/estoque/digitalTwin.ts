import { geometriaModulo, geometriaPosicao, ehChaoTemporario, type ConfigSetor, type LocalizacaoEstoque } from "./localizacoes";

export const STATUS_ARMAZENAGEM = [
  { id: "disponivel", nome: "Disponível", token: "--wms-disponivel" },
  { id: "ocupada", nome: "Ocupada", token: "--wms-ocupada" },
  { id: "reservada", nome: "Reservada", token: "--wms-reservada" },
  { id: "bloqueada", nome: "Bloqueada", token: "--wms-bloqueada" },
  { id: "inativa", nome: "Inativa", token: "--wms-inativa" },
] as const;
export type StatusArmazenagem = typeof STATUS_ARMAZENAGEM[number]["id"];
export interface PosicaoWMS extends LocalizacaoEstoque {
  status_armazenagem?: StatusArmazenagem | null;
  capacidade?: number | null;
  capacidade_unidade?: string | null;
}
export function statusPosicao(local: PosicaoWMS, vinculado: boolean): StatusArmazenagem {
  return local.status_armazenagem ?? (vinculado ? "ocupada" : "disponivel");
}
export function quantidadeInformada(valor: number | null | undefined): number | null {
  return valor === null || valor === undefined ? null : Number.isFinite(Number(valor)) && Number(valor) >= 0 ? Number(valor) : null;
}
export function quantidadeLancamentoValida(valor: string): number | null {
  if (!valor.trim()) return null;
  const quantidade = Number(valor);
  return Number.isFinite(quantidade) && quantidade > 0 ? quantidade : null;
}
export function limitesGalpao(config: ConfigSetor, locais: LocalizacaoEstoque[] = []) {
  const modulos = Array.from({length:config.ruas * config.modulos}, (_,i) => ({
    ...geometriaModulo(config, Math.floor(i/config.modulos)+1, i%config.modulos+1),
    rua:Math.floor(i/config.modulos)+1, modulo:i%config.modulos+1,
  }));
  const chao = locais.filter(ehChaoTemporario).map(l => geometriaPosicao(config,l));
  const minX = Math.min(...modulos.map(m=>m.x),...chao.map(p=>p.x-1.5))-5;
  const maxX = Math.max(...modulos.map(m=>m.x),...chao.map(p=>p.x+1.5))+5;
  const minZ = Math.min(...modulos.map(m=>m.z),...chao.map(p=>p.z-1.5))-6;
  const maxZ = Math.max(...modulos.map(m=>m.z+7),...chao.map(p=>p.z+2));
  const altura = Math.max(7, config.niveis*1.25+2);
  return {modulos,minX,maxX,minZ,maxZ,altura,largura:maxX-minX,comprimento:maxZ-minZ,
    centro:[(minX+maxX)/2,config.niveis*.5,(minZ+maxZ)/2] as [number,number,number],
    escala:Math.max(maxX-minX,maxZ-minZ,altura)};
}