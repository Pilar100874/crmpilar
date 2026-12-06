import { useEffect, useMemo } from "react";
import { Billboard } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { CanvasTexture, Color, LinearMipmapLinearFilter, SRGBColorSpace } from "three";
import { distribuirReferencias, referenciasPorLocalizacao, type ReferenciaProdutoWMS, type VinculoWMS } from "@/lib/estoque/referenciasProdutos";
import { geometriaPosicao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { obterAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";

function textoLimitado(ctx: CanvasRenderingContext2D, texto: string, largura: number) {
  if (ctx.measureText(texto).width <= largura) return texto;
  let saida = texto;
  while (saida.length > 1 && ctx.measureText(`${saida}…`).width > largura) saida = saida.slice(0, -1);
  return `${saida}…`;
}

function desenharReferencia(canvas: HTMLCanvasElement, produto: ReferenciaProdutoWMS, imagem?: HTMLImageElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(6, 6, 244, 244);
  if (imagem) {
    const escala = Math.min(244 / imagem.naturalWidth, 244 / imagem.naturalHeight);
    const largura = imagem.naturalWidth * escala;
    const altura = imagem.naturalHeight * escala;
    ctx.drawImage(imagem, 6 + (244 - largura) / 2, 6 + (244 - altura) / 2, largura, altura);
  } else {
    const iniciais = produto.nome.split(/\s+/).filter(Boolean).slice(0, 2).map((parte) => parte[0]).join("").toLocaleUpperCase("pt-BR") || "P";
    ctx.fillStyle = "#475569";
    ctx.font = "700 76px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(iniciais, 128, 155);
  }
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 256, 256, 64);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 21px sans-serif";
  ctx.fillText(textoLimitado(ctx, produto.nome, 238), 128, 282);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "16px monospace";
  ctx.fillText(textoLimitado(ctx, produto.codigo || "Sem código", 238), 128, 306);
}

function useTexturaProduto(produto: ReferenciaProdutoWMS) {
  const invalidate = useThree((estado) => estado.invalidate);
  const textura = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 320;
    desenharReferencia(canvas, produto);
    const nova = new CanvasTexture(canvas);
    nova.colorSpace = SRGBColorSpace;
    nova.minFilter = LinearMipmapLinearFilter;
    nova.generateMipmaps = true;
    return nova;
  }, [produto.id, produto.nome, produto.codigo]);
  useEffect(() => {
    if (!produto.url) return;
    let ativo = true;
    const imagem = new Image();
    imagem.crossOrigin = "anonymous";
    imagem.onload = () => {
      if (!ativo) return;
      try {
        desenharReferencia(textura.image as HTMLCanvasElement, produto, imagem);
        textura.needsUpdate = true;
        invalidate();
      } catch {
        // Keep the named fallback when an external image does not allow canvas reading.
      }
    };
    imagem.src = produto.url;
    return () => { ativo = false; imagem.onload = null; };
  }, [produto, textura, invalidate]);
  useEffect(() => () => textura.dispose(), [textura]);
  return textura;
}

function CartaoProduto({ produto, posicao, largura, altura, selecionado, corSelecionado, onSelecionar }: { produto: ReferenciaProdutoWMS; posicao: [number, number, number]; largura: number; altura: number; selecionado: boolean; corSelecionado: Color; onSelecionar: (id: string) => void }) {
  const textura = useTexturaProduto(produto);
  const selecionar = (evento: ThreeEvent<MouseEvent>) => { evento.stopPropagation(); onSelecionar(produto.localizacaoId); };
  return <group position={posicao} onClick={selecionar}>
    {selecionado && <mesh position={[0, 0, -0.012]} renderOrder={3}>
      <planeGeometry args={[largura + 0.045, altura + 0.045]} />
      <meshBasicMaterial color={corSelecionado} depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>}
    <mesh renderOrder={4}>
      <planeGeometry args={[largura, altura]} />
      <meshBasicMaterial map={textura} depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  </group>;
}

export function ReferenciasProdutos3D({ config, locais, vinculos, vinculados, longarinas, selecionado, corSelecionado, onSelecionar }: { config: ConfigSetor; locais: LocalizacaoEstoque[]; vinculos: VinculoWMS[]; vinculados: Set<string>; longarinas: AjusteLongarina[]; selecionado?: string; corSelecionado: Color; onSelecionar: (id: string) => void }) {
  const referencias = useMemo(() => referenciasPorLocalizacao(vinculos), [vinculos]);
  const ocupados = useMemo(() => locais.filter((local) => vinculados.has(local.id)).slice(0, 64), [locais, vinculados]);
  return <>{ocupados.map((local) => {
    const produtos = referencias[local.id] ?? [];
    if (!produtos.length) return null;
    const ponto = geometriaPosicao(config, local);
    const base = obterAjusteLongarina(longarinas, local).altura_cm / 100;
    const distribuicao = distribuirReferencias(produtos.length);
    const emDestaque = local.id === selecionado;
    return <Billboard key={local.id} position={[ponto.x, base + (emDestaque ? 0.67 : 0.59), ponto.z]} follow scale={emDestaque ? 1.6 : 1}>
      {produtos.map((produto, indice) => <CartaoProduto key={produto.id} produto={produto} posicao={[distribuicao.deslocamentos[indice], 0, 0]} largura={distribuicao.largura} altura={distribuicao.altura} selecionado={local.id === selecionado} corSelecionado={corSelecionado} onSelecionar={onSelecionar} />)}
    </Billboard>;
  })}</>;
}
