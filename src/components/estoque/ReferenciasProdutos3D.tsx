import { useMemo } from "react";
import { Color } from "three";
import type { ThreeEvent } from "@react-three/fiber";
import { dimensoesProduto3D, distribuirReferencias, quantidadePilha3D, referenciasPorLocalizacao, type ReferenciaProdutoWMS, type VinculoWMS } from "@/lib/estoque/referenciasProdutos";
import { geometriaPosicao, medidasPosicao, posicaoNoChao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { apoioProduto3D, type AjusteLongarina } from "@/lib/estoque/longarinas";

function corDoTema(token: string) {
  const valor = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return new Color(`hsl(${valor.split(/\s+/).join(",")})`);
}

/** Products outside the located set are drawn at 20% opacity (80% transparent). */
export const opacidadeFora = (fora: boolean) => fora ? { transparent: true, opacity: 0.2, depthWrite: false } : { transparent: false, opacity: 1, depthWrite: true };

function ModeloProduto({ esmaecido = false, produto, largura, profundidadeMaxima, alturaMaxima = 0.95, noChao = false, selecionado, corSelecionado, corProduto, corDetalhe, onSelecionar }: {
  esmaecido?: boolean;
  produto: ReferenciaProdutoWMS;
  largura: number;
  profundidadeMaxima: number;
  alturaMaxima?: number;
  noChao?: boolean;
  selecionado: boolean;
  corSelecionado: Color;
  corProduto: Color;
  corDetalhe: Color;
  onSelecionar: (id: string) => void;
}) {
  const dimensoes = dimensoesProduto3D(produto, largura * 0.9, alturaMaxima, profundidadeMaxima, noChao ? 0.01 : Infinity);
  const { w, h, d, cilindro } = dimensoes;
  const pilha = noChao ? quantidadePilha3D(produto, h, alturaMaxima) : 1;
  const fora = opacidadeFora(esmaecido);
  const cor = selecionado ? corSelecionado : corProduto;
  const detalhe = selecionado ? corSelecionado : corDetalhe;
  const selecionar = (evento: ThreeEvent<MouseEvent>) => {
    evento.stopPropagation();
    onSelecionar(produto.localizacaoId);
  };

  return <group onClick={selecionar}>
    {cilindro ? Array.from({length:pilha}, (_,indice) => <group key={indice} position={[0,indice*h,0]}>
      <mesh position={[0, h / 2, 0]} castShadow={!esmaecido} receiveShadow>
        <cylinderGeometry args={[w / 2, w / 2, h, 20]} />
        <meshStandardMaterial color={cor} roughness={0.48} metalness={0.28} {...fora} />
      </mesh>
      {[h * 0.18, h * 0.82].map((y) => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[w / 2 * 1.012, Math.max(0.006, w * 0.018), 6, 20]} />
        <meshStandardMaterial color={detalhe} roughness={0.42} metalness={0.55} {...fora} />
      </mesh>)}
    </group>) : <>
      <mesh position={[0, h / 2, 0]} castShadow={!esmaecido} receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={cor} roughness={0.82} metalness={0.02} {...fora} />
      </mesh>
      {/* Juntas das caixas empilhadas e etiqueta, como carga paletizada real */}
      {(h > 0.3 ? [h / 3, h * 2 / 3] : [h / 2]).map((y) => <mesh key={y} position={[0, y, 0]}>
        <boxGeometry args={[w * 1.003, 0.008, d * 1.003]} />
        <meshStandardMaterial color={detalhe} roughness={0.8} {...fora} />
      </mesh>)}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[0.008, h * 0.998, d * 1.003]} />
        <meshStandardMaterial color={detalhe} roughness={0.8} {...fora} />
      </mesh>
      {!selecionado && <mesh position={[w * 0.25, h * 0.84, d / 2 + 0.004]}>
        <planeGeometry args={[Math.min(0.14, w * 0.3), Math.min(0.08, h * 0.2)]} />
        <meshStandardMaterial color="white" roughness={0.6} {...fora} />
      </mesh>}
    </>}
  </group>;
}

export function ReferenciasProdutos3D({ config, locais, vinculos, vinculados, longarinas, selecionado, produtosFoco, corSelecionado, onSelecionar }: { produtosFoco?: Set<string>; config: ConfigSetor; locais: LocalizacaoEstoque[]; vinculos: VinculoWMS[]; vinculados: Set<string>; longarinas: AjusteLongarina[]; selecionado?: string; corSelecionado: Color; onSelecionar: (id: string) => void }) {
  const referencias = useMemo(() => referenciasPorLocalizacao(vinculos), [vinculos]);
  const ocupados = useMemo(() => locais.filter((local) => vinculados.has(local.id)).slice(0, 64), [locais, vinculados]);
  const corProduto = useMemo(() => corDoTema("--galpao-produto"), [corSelecionado]);
  const corDetalhe = useMemo(() => corDoTema("--galpao-produto-detalhe"), [corSelecionado]);

  return <>{ocupados.map((local) => {
    const produtos = referencias[local.id] ?? [];
    if (!produtos.length) return null;
    const ponto = geometriaPosicao(config, local);
    const noChao = posicaoNoChao(config, local);
    const medidas = medidasPosicao(config, local);
    const { base, alturaDisponivel } = apoioProduto3D(config, local, longarinas);
    if (alturaDisponivel <= 0) return null;
    const distribuicao = noChao ? distribuirReferencias(produtos.length, medidas.largura, medidas.largura * 0.95) : distribuirReferencias(produtos.length, Math.min(0.72,medidas.largura*0.85),medidas.largura*0.95);
    const profundidadeMaxima = noChao ? medidas.profundidade*0.95 : Math.min(0.82, medidas.profundidade*0.8);
    return <group key={local.id} position={[ponto.x, base, ponto.z]} rotation={[0, ponto.angulo, 0]}>
      {produtos.map((produto, indice) => <group key={produto.id} position={[distribuicao.deslocamentos[indice], 0, 0]}>
        <ModeloProduto esmaecido={!!produtosFoco && local.id !== selecionado && !produtosFoco.has(produto.id)} produto={produto} largura={distribuicao.largura} profundidadeMaxima={profundidadeMaxima} alturaMaxima={noChao ? alturaDisponivel : Math.min(0.95, alturaDisponivel)} noChao={noChao} selecionado={local.id === selecionado} corSelecionado={corSelecionado} corProduto={corProduto} corDetalhe={corDetalhe} onSelecionar={onSelecionar} />
      </group>)}
    </group>;
  })}</>;
}
