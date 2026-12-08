/** A rack line as drawn in the scene: its racks and the rack at its entrance end. */
export interface LinhaCena { linha: number; rua: number; racks: { x: number; z: number; angulo: number }[]; entrada: { x: number; z: number; angulo: number } }

/**
 * Where each street's board hangs. A street is signed over a real aisle: between two lines of that street that run
 * side by side with room to walk between them. Lines standing back to back, or a line crossing the others, are not
 * an aisle. The board belongs to the lower line of the closest such pair and hangs `meio` metres to its side, i.e.
 * exactly halfway to the other line. Streets without such a pair are left to the caller's fallback.
 */
export function corredoresDasRuas(linhas: LinhaCena[], medidas: { largura: number; profundidade: number }) {
  const corredores = new Map<number, { linha: number; meio: number }>();
  const ordenadas = [...linhas].sort((a, b) => a.linha - b.linha);
  for (const m of ordenadas) for (const o of ordenadas) {
    if (o.linha <= m.linha || o.rua !== m.rua || Math.abs(Math.sin(m.entrada.angulo - o.entrada.angulo)) > 0.2) continue;
    const dx = Math.sin(m.entrada.angulo), dz = Math.cos(m.entrada.angulo), px = dz, pz = -dx;
    const afastamento = (o.entrada.x - m.entrada.x) * px + (o.entrada.z - m.entrada.z) * pz;
    if (Math.abs(afastamento) < medidas.profundidade + 0.6) continue;
    const alcance = (l: LinhaCena) => { const v = l.racks.map(r => r.x * dx + r.z * dz); return [Math.min(...v) - medidas.largura / 2, Math.max(...v) + medidas.largura / 2]; };
    const [a0, a1] = alcance(m), [b0, b1] = alcance(o);
    if (Math.min(a1, b1) - Math.max(a0, b0) <= 0) continue;
    const atual = corredores.get(m.rua);
    if (!atual || Math.abs(afastamento / 2) < Math.abs(atual.meio)) corredores.set(m.rua, { linha: m.linha, meio: afastamento / 2 });
  }
  return corredores;
}
