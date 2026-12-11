/**
 * Mapa em imagem para relatórios em PDF: monta o fundo com os mesmos mapas usados na tela
 * e desenha os percursos por cima. Se o fundo não puder ser carregado, o traçado sai sobre fundo liso.
 */

export interface TrilhaMapa {
  cor: string;
  /** Trechos independentes (um por dia); cada ponto é [lat, lng]. */
  trechos: Array<Array<[number, number]>>;
}

const LADO = 256;
const ZOOM_MAX = 16;

export function projetar(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const escala = LADO * 2 ** zoom;
  const s = Math.min(0.9999, Math.max(-0.9999, Math.sin((lat * Math.PI) / 180)));
  return {
    x: ((lng + 180) / 360) * escala,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * escala,
  };
}

/** Maior aproximação em que todos os pontos cabem na imagem, com folga nas bordas. */
export function escolherZoom(pontos: Array<[number, number]>, largura: number, altura: number, folga = 60): number {
  for (let z = ZOOM_MAX; z >= 2; z--) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [lat, lng] of pontos) {
      const p = projetar(lat, lng, z);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    if (maxX - minX <= largura - 2 * folga && maxY - minY <= altura - 2 * folga) return z;
  }
  return 2;
}

function carregarQuadro(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const limite = setTimeout(() => resolve(null), 8000);
    img.crossOrigin = 'anonymous';
    img.onload = () => { clearTimeout(limite); resolve(img); };
    img.onerror = () => { clearTimeout(limite); resolve(null); };
    img.src = url;
  });
}

function desenharTrilhas(
  ctx: CanvasRenderingContext2D, trilhas: TrilhaMapa[], zoom: number, origemX: number, origemY: number,
) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const passo of ['contorno', 'linha'] as const) {
    for (const t of trilhas) {
      for (const trecho of t.trechos) {
        if (trecho.length === 0) continue;
        ctx.beginPath();
        trecho.forEach(([lat, lng], i) => {
          const p = projetar(lat, lng, zoom);
          if (i === 0) ctx.moveTo(p.x - origemX, p.y - origemY);
          else ctx.lineTo(p.x - origemX, p.y - origemY);
        });
        if (trecho.length === 1) {
          const p = projetar(trecho[0][0], trecho[0][1], zoom);
          ctx.lineTo(p.x - origemX + 0.1, p.y - origemY + 0.1);
        }
        ctx.strokeStyle = passo === 'contorno' ? 'rgba(255,255,255,0.9)' : t.cor;
        ctx.lineWidth = passo === 'contorno' ? 6 : 3.5;
        ctx.stroke();
      }
    }
  }
}

/** Gera a imagem (JPEG em data URL) com o percurso; null quando não há pontos. */
export async function gerarMapaEstatico(
  trilhas: TrilhaMapa[], opts: { largura?: number; altura?: number } = {},
): Promise<string | null> {
  const largura = opts.largura ?? 1200;
  const altura = opts.altura ?? 680;
  const pontos = trilhas.flatMap((t) => t.trechos.flat());
  if (pontos.length === 0) return null;

  const zoom = escolherZoom(pontos, largura, altura);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [lat, lng] of pontos) {
    const p = projetar(lat, lng, zoom);
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const origemX = Math.round((minX + maxX) / 2 - largura / 2);
  const origemY = Math.round((minY + maxY) / 2 - altura / 2);

  const pintar = async (comFundo: boolean): Promise<string> => {
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#eef1f4';
    ctx.fillRect(0, 0, largura, altura);

    if (comFundo) {
      const total = 2 ** zoom;
      const tarefas: Promise<void>[] = [];
      for (let tx = Math.floor(origemX / LADO); tx * LADO < origemX + largura; tx++) {
        for (let ty = Math.floor(origemY / LADO); ty * LADO < origemY + altura; ty++) {
          if (ty < 0 || ty >= total) continue;
          const x = ((tx % total) + total) % total;
          tarefas.push(
            carregarQuadro(`https://tile.openstreetmap.org/${zoom}/${x}/${ty}.png`).then((img) => {
              if (img) ctx.drawImage(img, tx * LADO - origemX, ty * LADO - origemY);
            }),
          );
        }
      }
      await Promise.all(tarefas);
    }

    desenharTrilhas(ctx, trilhas, zoom, origemX, origemY);

    if (comFundo) {
      const credito = '© OpenStreetMap';
      ctx.font = '12px sans-serif';
      const w = ctx.measureText(credito).width + 10;
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillRect(largura - w, altura - 20, w, 20);
      ctx.fillStyle = '#333';
      ctx.fillText(credito, largura - w + 5, altura - 6);
    }
    return canvas.toDataURL('image/jpeg', 0.85);
  };

  try {
    return await pintar(true);
  } catch {
    // O navegador recusou exportar a imagem com o fundo do mapa: mantém só o traçado.
    return pintar(false);
  }
}
