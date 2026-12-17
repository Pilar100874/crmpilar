/** Canvas drawing of a pallet being built: wooden base, the simulated boxes and loose products stacked on it, then stretch film and the label when it closes. Same orthographic projection as the carton. */
import { ordemDeDesenho, suavizar, type CenaCaixa, type Vec } from "./cenaCaixa";

/** Height of the wooden pallet drawn under the load, in cm. */
export const ALTURA_PALETE_CM = 14;
const mais = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const tinta = (cor: string, alfa = 1) => `hsl(${cor} / ${alfa})`;
const cm = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} cm`;

/** `cena.caixa` is the pallet base (c × l) and the maximum load height (a); units rest on the deck at z = 0. */
export function desenharPalete(c: CanvasRenderingContext2D, largura: number, altura: number, cena: CenaCaixa) {
  const { c: C, l: L, a: A } = cena.caixa, { cores } = cena, P = ALTURA_PALETE_CM;
  const sa = Math.sin(cena.giro), ca = Math.cos(cena.giro), se = Math.sin(cena.inclinacao), ce = Math.cos(cena.inclinacao);
  const sx = sa >= 0 ? 1 : -1, sy = ca >= 0 ? 1 : -1, x = C / 2, y = L / 2;
  const topo = cena.unidades.reduce((maior, u) => Math.max(maior, u.z + u.cz), 0);
  // The frame follows the load but never grows past the allowed height, so a tall limit does not shrink the drawing.
  const quadro = Math.min(A, Math.max(topo * 1.12, Math.max(C, L) * 0.7));
  const bruto = ([u, v, h]: Vec): [number, number] => [ca * u - sa * v, se * (sa * u + ca * v) - ce * h];
  const folga = Math.max(C, L) * 0.12, cantos: Vec[] = [];
  for (const u of [-x - folga, x + folga]) for (const v of [-y - folga, y + folga]) cantos.push([u, v, -P], [u, v, quadro]);
  const pts = cantos.map(bruto), minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0])), minY = Math.min(...pts.map(p => p[1])), maxY = Math.max(...pts.map(p => p[1]));
  const escala = Math.max(0.01, Math.min((largura - 24) / (maxX - minX), (altura - 24) / (maxY - minY)));
  const ox = largura / 2 - ((minX + maxX) / 2) * escala, oy = altura / 2 - ((minY + maxY) / 2) * escala;
  const proj = (p: Vec): [number, number] => { const q = bruto(p); return [ox + q[0] * escala, oy + q[1] * escala]; };
  function face(o: Vec, u: Vec, v: Vec, cor: string, sombra = 0, alfa = 1, contorno = 0.35, largo = 0.8, corContorno = cores.texto) {
    c.beginPath(); [o, mais(o, u), mais(mais(o, u), v), mais(o, v)].forEach((p, i) => { const q = proj(p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); c.closePath();
    if (alfa > 0) { c.fillStyle = tinta(cor, alfa); c.fill(); if (sombra > 0) { c.fillStyle = `rgba(0,0,0,${sombra * alfa})`; c.fill(); } }
    if (contorno > 0) { c.strokeStyle = tinta(corContorno, contorno); c.lineWidth = largo; c.stroke(); }
  }
  const linha = (a: Vec, b: Vec, cor: string, w = 1, tracejado = false) => { const p = proj(a), q = proj(b); c.beginPath(); c.setLineDash(tracejado ? [4, 4] : []); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.strokeStyle = cor; c.lineWidth = w; c.stroke(); c.setLineDash([]); };
  /** The three faces of a block that the current view shows. */
  function bloco(o: Vec, d: Vec, cor: string, alfa = 1, contorno = 0.35, largo = 0.8, corContorno = cores.texto) {
    face(mais(o, [sx > 0 ? d[0] : 0, 0, 0]), [0, d[1], 0], [0, 0, d[2]], cor, 0.26, alfa, contorno, largo, corContorno);
    face(mais(o, [0, sy > 0 ? d[1] : 0, 0]), [d[0], 0, 0], [0, 0, d[2]], cor, 0.12, alfa, contorno, largo, corContorno);
    face(mais(o, [0, 0, d[2]]), [d[0], 0, 0], [0, d[1], 0], cor, 0, alfa, contorno, largo, corContorno);
  }

  c.clearRect(0, 0, largura, altura); c.lineJoin = "round";
  for (let i = 3; i >= 1; i--) { const r = i * Math.max(C, L) * 0.03; face([-x - r, -y - r, -P], [C + 2 * r, 0, 0], [0, L + 2 * r, 0], cores.texto, 0, 0.035, 0); }

  // Wooden pallet: three runners along the length and the deck boards across them.
  const trilho = L * 0.14, pe = P * 0.68, posicoes = [-y, -trilho / 2, y - trilho];
  for (const v of sy > 0 ? posicoes : [...posicoes].reverse()) bloco([-x, v, -P], [C, trilho, pe], cores.papelao);
  bloco([-x, -y, -P + pe], [C, L, P - pe], cores.papelao);
  for (let i = 1; i < 7; i++) linha([-x + (C * i) / 7, -y, 0], [-x + (C * i) / 7, y, 0], tinta(cores.texto, 0.22), 0.8);

  // Allowed load height: dashed posts and, when it is in view, the dashed ceiling.
  for (const [u, v] of [[-x, -y], [x, -y], [-x, y], [x, y]] as [number, number][]) linha([u, v, 0], [u, v, quadro], tinta(cores.suave, 0.35), 0.8, true);
  if (A <= quadro + 1e-6) for (const [a, b] of [[[-x, -y, A], [x, -y, A]], [[x, -y, A], [x, y, A]], [[x, y, A], [-x, y, A]], [[-x, y, A], [-x, -y, A]]] as [Vec, Vec][]) linha(a, b, tinta(cores.suave, 0.5), 0.9, true);

  const rotulos: { p: [number, number]; texto: string; alfa: number }[] = [];
  for (const i of ordemDeDesenho(cena.unidades, sx, sy)) {
    const u = cena.unidades[i], cor = u.caixa ? cores.papelao : cores.itens[u.cor % cores.itens.length];
    const cai = (1 - suavizar(u.queda)) * (quadro * 0.6 + P * 2), alfa = suavizar(u.queda * 3);
    if (alfa <= 0) continue;
    const o: Vec = [u.x - x, u.y - y, u.z + cai];
    bloco(o, [u.cx, u.cy, u.cz], cor, alfa, u.destaque ? 1 : 0.35 * Math.max(alfa, 0.5), u.destaque ? 2.4 : 0.8, u.destaque ? cores.fita : cores.texto);
    if (u.caixa) { // Tape along the longer side of the box top.
      const lf = Math.min(u.cx, u.cy) * 0.14;
      if (u.cx >= u.cy) face(mais(o, [0, u.cy / 2 - lf / 2, u.cz + 0.1]), [u.cx, 0, 0], [0, lf, 0], cores.fita, 0, 0.75 * alfa, 0);
      else face(mais(o, [u.cx / 2 - lf / 2, 0, u.cz + 0.1]), [lf, 0, 0], [0, u.cy, 0], cores.fita, 0, 0.75 * alfa, 0);
    }
    if (u.rotulo) rotulos.push({ p: proj(mais(o, [u.cx / 2, u.cy / 2, u.cz + 0.2])), texto: u.rotulo, alfa });
  }
  c.save(); c.font = "700 10px ui-sans-serif, system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
  for (const r of rotulos) {
    const w = c.measureText(r.texto).width + 8; c.globalAlpha = r.alfa * (1 - 0.6 * cena.fecho);
    c.fillStyle = tinta(cores.fundo, 0.9); c.beginPath(); c.roundRect(r.p[0] - w / 2, r.p[1] - 7, w, 14, 4); c.fill();
    c.fillStyle = tinta(cores.texto); c.fillText(r.texto, r.p[0], r.p[1]);
  }
  c.restore();

  // Stretch film rising around the load, then the pallet label on the near side.
  if (cena.fecho > 0 && topo > 0) {
    const h = topo * suavizar(cena.fecho), filme = 0.3;
    face([sx * x, -y, 0], [0, L, 0], [0, 0, h], cores.fundo, 0, filme, 0.3);
    face([-x, sy * y, 0], [C, 0, 0], [0, 0, h], cores.fundo, 0, filme, 0.3);
    for (let z = 10; z < h; z += 10) { linha([sx * x, -y, z], [sx * x, y, z], tinta(cores.suave, 0.28), 0.7); linha([-x, sy * y, z], [x, sy * y, z], tinta(cores.suave, 0.28), 0.7); }
    if (cena.fecho >= 1) face([-x, -y, topo + 0.2], [C, 0, 0], [0, L, 0], cores.fundo, 0, 0.2, 0.3);
  }
  if (cena.etiqueta > 0 && cena.rotulo && topo > 0) {
    const le = Math.min(C * 0.45, 42), ae = Math.min(le * 0.62, topo * 0.8), dir = ca >= 0 ? 1 : -1, v = sy * (y + 0.3), zc = topo / 2;
    const o = proj([-dir * le / 2, v, zc + ae / 2]), p = proj([dir * le / 2, v, zc + ae / 2]), q = proj([-dir * le / 2, v, zc - ae / 2]);
    const xx = p[0] - o[0], xy = p[1] - o[1], yx = q[0] - o[0], yy = q[1] - o[1];
    if (ae > 4 && Math.abs(xx * yy - xy * yx) > 60) {
      const W = 200, H = (W * ae) / le;
      c.save(); c.globalAlpha = suavizar(cena.etiqueta); c.transform(xx / W, xy / W, yx / H, yy / H, o[0], o[1]);
      c.fillStyle = tinta(cores.fundo); c.fillRect(0, 0, W, H); c.strokeStyle = tinta(cores.texto, 0.5); c.lineWidth = 2; c.strokeRect(0, 0, W, H);
      c.fillStyle = tinta(cores.texto); c.textBaseline = "top";
      c.font = "700 20px ui-sans-serif, system-ui, sans-serif"; c.fillText(cena.rotulo.titulo, 10, 8, W - 20);
      c.font = "500 15px ui-sans-serif, system-ui, sans-serif"; c.fillText(cena.rotulo.subtitulo, 10, 34, W - 20);
      c.font = "800 34px ui-sans-serif, system-ui, sans-serif"; c.textAlign = "right"; c.textBaseline = "bottom"; c.fillText(cena.rotulo.numero, W - 10, H - 6, W * 0.6);
      c.restore();
    }
  }

  function regua(a: Vec, b: Vec, texto: string) {
    linha(a, b, tinta(cores.suave, 0.7), 1);
    const p = proj(a), q = proj(b), tamanho = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (tamanho < 46) return;
    c.save(); c.font = "600 10px ui-monospace, SFMono-Regular, monospace"; c.textAlign = "center"; c.textBaseline = "middle";
    const w = c.measureText(texto).width + 8, mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    c.fillStyle = tinta(cores.fundo, 0.92); c.fillRect(mx - w / 2, my - 7, w, 14);
    c.fillStyle = tinta(cores.suave); c.fillText(texto, mx, my); c.restore();
  }
  const afasta = Math.max(C, L) * 0.07;
  regua([-x, sy * (y + afasta), -P], [x, sy * (y + afasta), -P], cm(C));
  regua([sx * (x + afasta), -y, -P], [sx * (x + afasta), y, -P], cm(L));
  if (ce > 0.25 && topo > 0) regua([sx * (x + afasta * 0.5), -sy * y, 0], [sx * (x + afasta * 0.5), -sy * y, topo], cm(topo));
}
