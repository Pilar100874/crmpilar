/** Screen point of an address in the 3D map, in pixels from the top-left of the map. */
export interface PontoTela { id: string; x: number; y: number; /** False when the address is behind the camera or outside its range. */ visivel: boolean }
export interface RetanguloTela { x1: number; y1: number; x2: number; y2: number }

/** A drag shorter than this (px) is a slip of the hand, not an area. */
export const AREA_MINIMA_PX = 6;
export const areaValida = (r: RetanguloTela) => Math.abs(r.x2 - r.x1) >= AREA_MINIMA_PX && Math.abs(r.y2 - r.y1) >= AREA_MINIMA_PX;

/** Addresses whose centre is inside the dragged rectangle, whatever the direction it was dragged in. */
export function enderecosNaArea(pontos: PontoTela[], r: RetanguloTela): string[] {
  if (!areaValida(r)) return [];
  const minX = Math.min(r.x1, r.x2), maxX = Math.max(r.x1, r.x2), minY = Math.min(r.y1, r.y2), maxY = Math.max(r.y1, r.y2);
  return pontos.filter(p => p.visivel && p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY).map(p => p.id);
}
/** A new area replaces the count, or joins it without repeating an address. */
export function juntarContagem(atual: string[], novos: string[], somar: boolean): string[] {
  return somar ? [...new Set([...atual, ...novos])] : novos;
}
