import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

export interface ConjuntoTexturaPbr {
  map: CanvasTexture;
  roughnessMap?: CanvasTexture;
  bumpMap?: CanvasTexture;
}

const cache = new Map<string, ConjuntoTexturaPbr>();

function criarCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function finalizar(canvas: HTMLCanvasElement, cor = true, repX = 1, repY = 1): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  if (cor) tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function ruidoDeterministico(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function texturaConcreto(): ConjuntoTexturaPbr {
  const [c, ctx] = criarCanvas(512, 512);
  const [r, rctx] = criarCanvas(512, 512);
  const [b, bctx] = criarCanvas(512, 512);
  const rand = ruidoDeterministico(101);

  ctx.fillStyle = "#1c2026";
  ctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = "#c0c0c0";
  rctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4800; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const sz = 1 + rand() * 5;
    const v = 22 + Math.floor(rand() * 24);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
    ctx.fillRect(x, y, sz, sz);
    const rv = 155 + Math.floor(rand() * 75);
    rctx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rctx.fillRect(x, y, sz * 1.4, sz * 1.4);
    const bv = 100 + Math.floor(rand() * 55);
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.3)`;
    bctx.fillRect(x, y, sz, sz);
  }

  // Juntas de dilatação do piso industrial
  ctx.strokeStyle = "rgba(9,11,14,0.8)";
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 509, 509);
  ctx.beginPath();
  ctx.moveTo(256, 0); ctx.lineTo(256, 512);
  ctx.moveTo(0, 256); ctx.lineTo(512, 256);
  ctx.stroke();

  bctx.strokeStyle = "#202020";
  bctx.lineWidth = 3;
  bctx.strokeRect(1.5, 1.5, 509, 509);

  return {
    map: finalizar(c, true, 10, 10),
    roughnessMap: finalizar(r, false, 10, 10),
    bumpMap: finalizar(b, false, 10, 10),
  };
}

function texturaPapelao(industrial = false): ConjuntoTexturaPbr {
  const [c, ctx] = criarCanvas(512, 512);
  const [b, bctx] = criarCanvas(512, 512);
  const rand = ruidoDeterministico(industrial ? 303 : 202);

  ctx.fillStyle = industrial ? "#e8eaee" : "#b98d5c";
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 512, 512);

  // Fibras do papelão / acabamento
  for (let i = 0; i < 2200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 4 + rand() * 18;
    ctx.fillStyle = industrial ? "rgba(180,188,198,0.16)" : rand() > 0.5 ? "rgba(135,96,55,0.16)" : "rgba(218,176,125,0.14)";
    ctx.fillRect(x, y, w, 1.5);
    bctx.fillStyle = rand() > 0.5 ? "rgba(155,155,155,0.22)" : "rgba(105,105,105,0.22)";
    bctx.fillRect(x, y, w, 1.5);
  }

  // Borda sutil e vinco
  ctx.strokeStyle = industrial ? "rgba(120,128,138,0.4)" : "rgba(92,62,32,0.45)";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 506);

  // Fita adesiva central
  ctx.fillStyle = industrial ? "#c63737" : "#9c7244";
  ctx.fillRect(228, 0, 56, 512);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(232, 0, 10, 512);

  // Etiqueta logística com código de barras
  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(54, 62, 146, 102);
  ctx.strokeStyle = "#cbd2d9";
  ctx.lineWidth = 2;
  ctx.strokeRect(54, 62, 146, 102);
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(66, 76, 84, 8);
  ctx.fillStyle = "#6b7280";
  ctx.fillRect(66, 90, 110, 5);
  for (let x = 66; x < 186; x += 5) {
    const bw = rand() > 0.45 ? 3 : 1.5;
    ctx.fillStyle = "#111827";
    ctx.fillRect(x, 106, bw, 44);
  }

  // Ícones logísticos no canto inferior direito
  ctx.strokeStyle = industrial ? "#991b1b" : "#4a331c";
  ctx.lineWidth = 4;
  ctx.strokeRect(352, 386, 108, 72);
  ctx.beginPath();
  ctx.moveTo(384, 444); ctx.lineTo(384, 404);
  ctx.moveTo(374, 416); ctx.lineTo(384, 402); ctx.lineTo(394, 416);
  ctx.moveTo(426, 444); ctx.lineTo(426, 404);
  ctx.moveTo(416, 416); ctx.lineTo(426, 402); ctx.lineTo(436, 416);
  ctx.stroke();

  return {
    map: finalizar(c, true),
    bumpMap: finalizar(b, false),
  };
}

function texturaMadeira(escuro = false): ConjuntoTexturaPbr {
  const [c, ctx] = criarCanvas(512, 512);
  const [b, bctx] = criarCanvas(512, 512);
  const rand = ruidoDeterministico(escuro ? 505 : 404);

  ctx.fillStyle = escuro ? "#7c5838" : "#c49a6c";
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 512, 512);

  const faixas = 8;
  const hFaixa = 512 / faixas;
  for (let f = 0; f < faixas; f++) {
    const y0 = f * hFaixa;
    const tom = (rand() - 0.5) * 18;
    ctx.fillStyle = escuro
      ? `rgb(${120 + tom}, ${86 + tom * 0.7}, ${54 + tom * 0.5})`
      : `rgb(${194 + tom}, ${152 + tom * 0.8}, ${104 + tom * 0.6})`;
    ctx.fillRect(0, y0, 512, hFaixa);
    for (let i = 0; i < 45; i++) {
      const y = y0 + rand() * hFaixa;
      ctx.fillStyle = "rgba(58,34,14,0.16)";
      ctx.fillRect(0, y, 512, 1 + rand() * 1.5);
      bctx.fillStyle = "rgba(65,65,65,0.25)";
      bctx.fillRect(0, y, 512, 1.5);
    }
    ctx.fillStyle = "rgba(42,24,10,0.65)";
    ctx.fillRect(0, y0, 512, 3);
    bctx.fillStyle = "#202020";
    bctx.fillRect(0, y0, 512, 3);
  }

  if (!escuro) {
    // Moldura de ripas da caixa de madeira
    ctx.strokeStyle = "rgba(96,64,32,0.55)";
    ctx.lineWidth = 28;
    ctx.strokeRect(14, 14, 484, 484);
  }

  return {
    map: finalizar(c, true, escuro ? 2 : 1, escuro ? 4 : 1),
    bumpMap: finalizar(b, false, escuro ? 2 : 1, escuro ? 4 : 1),
  };
}

function texturaChapaBau(): ConjuntoTexturaPbr {
  const [c, ctx] = criarCanvas(512, 512);
  const [b, bctx] = criarCanvas(512, 512);
  ctx.fillStyle = "#dfe3e8";
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = "rgba(140,148,158,0.28)";
    ctx.fillRect(x, 0, 4, 512);
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fillRect(x + 4, 0, 3, 512);
    bctx.fillStyle = "#b0b0b0";
    bctx.fillRect(x + 4, 0, 6, 512);
    bctx.fillStyle = "#484848";
    bctx.fillRect(x, 0, 4, 512);
  }

  return {
    map: finalizar(c, true, 3, 1),
    bumpMap: finalizar(b, false, 3, 1),
  };
}

function texturaRefletiva(): ConjuntoTexturaPbr {
  const [c, ctx] = criarCanvas(256, 64);
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? "#dc2626" : "#f3f4f6";
    ctx.fillRect(x, 0, 32, 64);
  }
  return { map: finalizar(c, true, 6, 1) };
}

function texturaSacaria(): ConjuntoTexturaPbr {
  const [c, ctx] = criarCanvas(256, 256);
  const [b, bctx] = criarCanvas(256, 256);
  ctx.fillStyle = "#d8d1c2";
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = "rgba(110,98,80,0.16)";
    ctx.fillRect(0, y, 256, 2);
    bctx.fillStyle = "#a5a5a5";
    bctx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 6) {
    ctx.fillStyle = "rgba(110,98,80,0.14)";
    ctx.fillRect(x, 0, 2, 256);
  }
  ctx.fillStyle = "#2b5998";
  ctx.fillRect(0, 108, 256, 28);
  return { map: finalizar(c, true), bumpMap: finalizar(b, false) };
}

export type NomeTexturaPbr =
  | "concreto"
  | "papelao"
  | "industrial"
  | "madeira"
  | "piso_bau"
  | "chapa_bau"
  | "refletiva"
  | "sacaria";

export function obterTexturaPbr(nome: NomeTexturaPbr): ConjuntoTexturaPbr {
  const existente = cache.get(nome);
  if (existente) return existente;
  let criada: ConjuntoTexturaPbr;
  switch (nome) {
    case "concreto":
      criada = texturaConcreto();
      break;
    case "papelao":
      criada = texturaPapelao(false);
      break;
    case "industrial":
      criada = texturaPapelao(true);
      break;
    case "madeira":
      criada = texturaMadeira(false);
      break;
    case "piso_bau":
      criada = texturaMadeira(true);
      break;
    case "chapa_bau":
      criada = texturaChapaBau();
      break;
    case "refletiva":
      criada = texturaRefletiva();
      break;
    case "sacaria":
      criada = texturaSacaria();
      break;
  }
  cache.set(nome, criada);
  return criada;
}