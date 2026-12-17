/** Canvas drawing of a carton on the packing bench: open with the simulated units inside, then flaps, tape and label as it closes. Orthographic, so every face is a parallelogram and no WebGL context is needed. */
export type Vec = [number, number, number]; // length, width, height in cm, centred on the carton floor
export interface UnidadeCena { x: number; y: number; z: number; cx: number; cy: number; cz: number; /** Index in CoresCaixa.itens. */ cor: number; /** 0 = still above the carton, 1 = resting in place. */ queda: number; /** Pallet scene only: text shown on the unit, a closed box drawn as cardboard, and the unit of the current assembly step. */ rotulo?: string; caixa?: boolean; destaque?: boolean }
/** Colours as "H S% L%" triplets read from the theme tokens. */
export interface CoresCaixa { papelao: string; fita: string; fundo: string; texto: string; suave: string; itens: string[] }
export interface CenaCaixa {
  caixa: { c: number; l: number; a: number }; unidades: UnidadeCena[]; giro: number; inclinacao: number;
  /** 0 = open, 1 = flaps folded. */ fecho: number; /** 0..1 tape laid along the seam. */ fita: number; /** 0..1 label on top. */ etiqueta: number;
  rotulo?: { titulo: string; subtitulo: string; numero: string }; cores: CoresCaixa;
}
const limitar = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
export const suavizar = (v: number) => { const t = limitar(v); return t * t * (3 - 2 * t); };
const mais = (a: Vec, b: Vec, t = 1): Vec => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const tinta = (cor: string, alfa = 1) => `hsl(${cor} / ${alfa})`;
const cm = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} cm`;

/** Far-to-near order of disjoint boxes for the current view: a box is drawn after every box it can hide. */
export function ordemDeDesenho(unidades: UnidadeCena[], sx: number, sy: number): number[] {
  const atras = (a: UnidadeCena, b: UnidadeCena) => a.z + a.cz <= b.z + 1e-6 || (sx > 0 ? a.x + a.cx <= b.x + 1e-6 : b.x + b.cx <= a.x + 1e-6) || (sy > 0 ? a.y + a.cy <= b.y + 1e-6 : b.y + b.cy <= a.y + 1e-6);
  const n = unidades.length, pendentes = new Array(n).fill(0), depois: number[][] = unidades.map(() => []);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && atras(unidades[i], unidades[j]) && !atras(unidades[j], unidades[i])) { depois[i].push(j); pendentes[j]++; }
  const fila = pendentes.map((p, i) => p ? -1 : i).filter(i => i >= 0), ordem: number[] = [], feito = new Array(n).fill(false);
  while (fila.length) { const i = fila.shift()!; ordem.push(i); feito[i] = true; for (const j of depois[i]) if (--pendentes[j] === 0) fila.push(j); }
  for (let i = 0; i < n; i++) if (!feito[i]) ordem.push(i);
  return ordem;
}

export function desenharCaixa(c: CanvasRenderingContext2D, largura: number, altura: number, cena: CenaCaixa) {
  const { c: C, l: L, a: A } = cena.caixa, { cores } = cena;
  const sa = Math.sin(cena.giro), ca = Math.cos(cena.giro), se = Math.sin(cena.inclinacao), ce = Math.cos(cena.inclinacao);
  const sx = sa >= 0 ? 1 : -1, sy = ca >= 0 ? 1 : -1, x = C / 2, y = L / 2;
  const aba = Math.min(L, C) / 2, aberto = 1 - cena.fecho;
  const bruto = ([u, v, h]: Vec): [number, number] => [ca * u - sa * v, se * (sa * u + ca * v) - ce * h];
  // Fit the carton, its open flaps and the rulers into the canvas.
  const folga = aba * 0.85 * aberto + Math.max(C, L) * 0.09;
  const cantos: Vec[] = [];
  for (const u of [-x - folga, x + folga]) for (const v of [-y - folga, y + folga]) cantos.push([u, v, 0]);
  for (const u of [-x, x]) for (const v of [-y, y]) cantos.push([u, v, A + aba * aberto]);
  const pts = cantos.map(bruto), minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0])), minY = Math.min(...pts.map(p => p[1])), maxY = Math.max(...pts.map(p => p[1]));
  const escala = Math.max(0.01, Math.min((largura - 24) / (maxX - minX), (altura - 24) / (maxY - minY)));
  const ox = largura / 2 - ((minX + maxX) / 2) * escala, oy = altura / 2 - ((minY + maxY) / 2) * escala;
  const proj = (p: Vec): [number, number] => { const q = bruto(p); return [ox + q[0] * escala, oy + q[1] * escala]; };
  const caminho = (pontos: Vec[]) => { c.beginPath(); pontos.forEach((p, i) => { const q = proj(p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); c.closePath(); };
  function face(o: Vec, u: Vec, v: Vec, cor: string, sombra = 0, alfa = 1, contorno = 0.35) {
    caminho([o, mais(o, u), mais(mais(o, u), v), mais(o, v)]);
    c.fillStyle = tinta(cor, alfa); c.fill();
    if (sombra > 0) { c.fillStyle = `rgba(0,0,0,${sombra * alfa})`; c.fill(); }
    if (contorno > 0) { c.strokeStyle = tinta(cores.texto, contorno * Math.max(alfa, 0.5)); c.lineWidth = 0.8; c.stroke(); }
  }
  const linha = (a: Vec, b: Vec, cor: string, w = 1) => { const p = proj(a), q = proj(b); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.strokeStyle = cor; c.lineWidth = w; c.stroke(); };

  c.clearRect(0, 0, largura, altura); c.lineJoin = "round";
  // Soft contact shadow on the bench.
  for (let i = 3; i >= 1; i--) { const r = i * Math.max(C, L) * 0.025; face([-x - r, -y - r, 0], [C + 2 * r, 0, 0], [0, L + 2 * r, 0], cores.texto, 0, 0.035, 0); }

  /** A flap hinged on a top edge: `lado` true hinges on the edges along the width (the short flaps), false on the edges along the length. */
  function abaDaCaixa(lado: boolean, sinal: number) {
    const dobra = lado ? suavizar(cena.fecho / 0.5) : suavizar((cena.fecho - 0.4) / 0.6);
    const inicio = lado ? 0.45 : 0.62, angulo = inicio + (Math.PI - inicio) * dobra;
    const fora: Vec = lado ? [sinal, 0, 0] : [0, sinal, 0];
    const base: Vec = lado ? [sinal * x, -y, A] : [-x, sinal * y, A + 0.15 * dobra];
    const eixo: Vec = lado ? [0, L, 0] : [C, 0, 0];
    const folha: Vec = mais([fora[0] * Math.cos(angulo) * aba, fora[1] * Math.cos(angulo) * aba, 0], [0, 0, 1], Math.sin(angulo) * aba);
    face(base, eixo, folha, cores.papelao, 0.04 + 0.16 * Math.abs(Math.cos(angulo)) * (lado ? 1 : 0.6));
  }
  const ordemAbas: [boolean, number][] = [[true, -sx], [false, -sy]];
  if (cena.fecho < 0.5) ordemAbas.forEach(([lado, s]) => abaDaCaixa(lado, s));

  face([-x, -y, 0], [C, 0, 0], [0, L, 0], cores.papelao, 0.3);
  face([-sx * x, -y, 0], [0, L, 0], [0, 0, A], cores.papelao, 0.2);
  face([-x, -sy * y, 0], [C, 0, 0], [0, 0, A], cores.papelao, 0.12);

  if (cena.fecho < 1) for (const i of ordemDeDesenho(cena.unidades, sx, sy)) {
    const u = cena.unidades[i], cor = cores.itens[u.cor % cores.itens.length];
    const cai = (1 - suavizar(u.queda)) * (A * 0.9 + aba), alfa = suavizar(u.queda * 3);
    if (alfa <= 0) continue;
    const o: Vec = [u.x - x, u.y - y, u.z + cai];
    face(mais(o, [sx > 0 ? u.cx : 0, 0, 0]), [0, u.cy, 0], [0, 0, u.cz], cor, 0.26, alfa);
    face(mais(o, [0, sy > 0 ? u.cy : 0, 0]), [u.cx, 0, 0], [0, 0, u.cz], cor, 0.12, alfa);
    face(mais(o, [0, 0, u.cz]), [u.cx, 0, 0], [0, u.cy, 0], cor, 0, alfa);
  }

  // Near walls: see-through while the carton is open, so the arrangement stays visible.
  const parede = 0.22 + 0.78 * suavizar(cena.fecho / 0.6);
  face([sx * x, -y, 0], [0, L, 0], [0, 0, A], cores.papelao, 0.2, parede, 0.5);
  face([-x, sy * y, 0], [C, 0, 0], [0, 0, A], cores.papelao, 0.08, parede, 0.5);
  if (cena.fecho >= 0.5) { abaDaCaixa(true, -sx); abaDaCaixa(true, sx); abaDaCaixa(false, -sy); abaDaCaixa(false, sy); }
  else { abaDaCaixa(true, sx); abaDaCaixa(false, sy); }

  const lf = Math.min(L * 0.2, 6);
  if (cena.fita > 0) {
    const topo = A + 0.3, comp = C * suavizar(cena.fita);
    face([-x, -lf / 2, topo], [comp, 0, 0], [0, lf, 0], cores.fita, 0, 0.9, 0);
    const desce = Math.min(A * 0.35, 7);
    if (sx < 0 || cena.fita >= 1) face([sx * x, -lf / 2, topo], [0, lf, 0], [0, 0, -desce], cores.fita, 0.18, 0.9, 0);
  }
  if (cena.etiqueta > 0 && cena.rotulo) {
    const le = Math.min(C * 0.62, 18), ae = Math.min(L / 2 - lf / 2 - 1, le * 0.62);
    if (ae > 1.5) {
      const o = proj([-le / 2, lf / 2 + (L / 2 - lf / 2 - ae) / 2, A + 0.4]), p = proj([le / 2, lf / 2 + (L / 2 - lf / 2 - ae) / 2, A + 0.4]), q = proj([-le / 2, lf / 2 + (L / 2 - lf / 2 - ae) / 2 + ae, A + 0.4]);
      const xx = p[0] - o[0], xy = p[1] - o[1], yx = q[0] - o[0], yy = q[1] - o[1];
      if (Math.abs(xx * yy - xy * yx) > 4) {
        const W = 200, H = (W * ae) / le;
        c.save(); c.globalAlpha = suavizar(cena.etiqueta); c.transform(xx / W, xy / W, yx / H, yy / H, o[0], o[1]);
        c.fillStyle = tinta(cores.fundo); c.fillRect(0, 0, W, H); c.strokeStyle = tinta(cores.texto, 0.5); c.lineWidth = 2; c.strokeRect(0, 0, W, H);
        c.fillStyle = tinta(cores.texto); c.textBaseline = "top";
        c.font = "700 20px ui-sans-serif, system-ui, sans-serif"; c.fillText(cena.rotulo.titulo, 10, 8, W - 20);
        c.font = "500 15px ui-sans-serif, system-ui, sans-serif"; c.fillText(cena.rotulo.subtitulo, 10, 34, W - 20);
        for (let i = 0, px = 10; px < W * 0.55; i++) { const w = [2, 4, 1, 3, 2, 5, 1, 2][i % 8]; c.fillRect(px, H - 34, w, 24); px += w + [2, 1, 3, 1][i % 4]; }
        c.font = "800 34px ui-sans-serif, system-ui, sans-serif"; c.textAlign = "right"; c.textBaseline = "bottom"; c.fillText(cena.rotulo.numero, W - 10, H - 6, W * 0.4);
        c.restore();
      }
    }
  }

  // Rulers along the near edges and up the visible corner, with the package's inside measures.
  function regua(a: Vec, b: Vec, texto: string) {
    linha(a, b, tinta(cores.suave, 0.7), 1);
    const p = proj(a), q = proj(b), tamanho = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (tamanho < 46) return;
    c.save(); c.font = "600 10px ui-monospace, SFMono-Regular, monospace"; c.textAlign = "center"; c.textBaseline = "middle";
    const w = c.measureText(texto).width + 8, mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    c.fillStyle = tinta(cores.fundo, 0.92); c.fillRect(mx - w / 2, my - 7, w, 14);
    c.fillStyle = tinta(cores.suave); c.fillText(texto, mx, my); c.restore();
  }
  const afasta = Math.max(C, L) * 0.06 + aba * 0.25 * aberto;
  regua([-x, sy * (y + afasta), 0], [x, sy * (y + afasta), 0], cm(C));
  regua([sx * (x + afasta), -y, 0], [sx * (x + afasta), y, 0], cm(L));
  if (ce > 0.25) regua([sx * (x + afasta * 0.5), -sy * y, 0], [sx * (x + afasta * 0.5), -sy * y, A], cm(A));
}
