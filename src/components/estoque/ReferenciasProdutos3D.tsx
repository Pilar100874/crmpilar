import { useMemo } from "react";
import { Color } from "three";
import type { ThreeEvent } from "@react-three/fiber";
import { dimensoesProduto3D, distribuirReferencias, referenciasPorLocalizacao, type ReferenciaProdutoWMS, type VinculoWMS } from "@/lib/estoque/referenciasProdutos";
import { geometriaPosicao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { obterAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";

function corDoTema(token: string) {
  const valor = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return new Color(`hsl(${valor.split(/\s+/).join(",")})`);
}

function ModeloProduto({ produto, largura, profundidadeMaxima, selecionado, corSelecionado, corProduto, corDetalhe, onSelecionar }: {
  produto: ReferenciaProdutoWMS;
  largura: number;
  profundidadeMaxima: number;
  selecionado: boolean;
  corSelecionado: Color;
  corProduto: Color;
  corDetalhe: Color;
  onSelecionar: (id: string) => void;
}) {
  const dimensoes = dimensoesProduto3D(produto, largura * 0.9, 0.95, profundidadeMaxima);
  const { w, h, d, cilindro } = dimensoes;
  const cor = selecionado ? corSelecionado : corProduto;
  const detalhe = selecionado ? corSelecionado : corDetalhe;
  const selecionar = (evento: ThreeEvent<MouseEvent>) => {
    evento.stopPropagation();
    onSelecionar(produto.localizacaoId);
  };

  return <group onClick={selecionar}>
    {cilindro ? <>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[w / 2, w / 2, h, 20]} />
        <meshStandardMaterial color={cor} roughness={0.48} metalness={0.28} />
      </mesh>
      {[h * 0.18, h * 0.82].map((y) => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[w / 2 * 1.012, Math.max(0.006, w * 0.018), 6, 20]} />
        <meshStandardMaterial color={detalhe} roughness={0.42} metalness={0.55} />
      </mesh>)}
    </> : <>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={cor} roughness={0.82} metalness={0.02} />
      </mesh>
      <mesh position={[0, h + 0.003, 0]}>
        <boxGeometry args={[Math.max(0.006, w * 0.13), 0.006, d * 1.002]} />
        <meshStandardMaterial color={detalhe} roughness={0.72} />
      </mesh>
      <mesh position={[0, h / 2, d / 2 + 0.003]}>
        <boxGeometry args={[Math.max(0.006, w * 0.13), h * 0.96, 0.006]} />
        <meshStandardMaterial color={detalhe} roughness={0.72} />
      </mesh>
    </>}
  </group>;
}

export function ReferenciasProdutos3D({ config, locais, vinculos, vinculados, longarinas, selecionado, corSelecionado, onSelecionar }: { config: ConfigSetor; locais: LocalizacaoEstoque[]; vinculos: VinculoWMS[]; vinculados: Set<string>; longarinas: AjusteLongarina[]; selecionado?: string; corSelecionado: Color; onSelecionar: (id: string) => void }) {
  const referencias = useMemo(() => referenciasPorLocalizacao(vinculos), [vinculos]);
  const ocupados = useMemo(() => locais.filter((local) => vinculados.has(local.id)).slice(0, 64), [locais, vinculados]);
  const corProduto = useMemo(() => corDoTema("--galpao-produto"), [corSelecionado]);
  const corDetalhe = useMemo(() => corDoTema("--galpao-produto-detalhe"), [corSelecionado]);

  return <>{ocupados.map((local) => {
    const produtos = referencias[local.id] ?? [];
    if (!produtos.length) return null;
    const ponto = geometriaPosicao(config, local);
    const base = obterAjusteLongarina(longarinas, local).altura_cm / 100 + 0.14;
    const distribuicao = distribuirReferencias(produtos.length);
    const profundidadeMaxima = Math.min(0.82, 1.9 / config.posicoes);
    return <group key={local.id} position={[ponto.x, base, ponto.z]} rotation={[0, ponto.angulo, 0]}>
      {produtos.map((produto, indice) => <group key={produto.id} position={[distribuicao.deslocamentos[indice], 0, 0]}>
        <ModeloProduto produto={produto} largura={distribuicao.largura} profundidadeMaxima={profundidadeMaxima} selecionado={local.id === selecionado} corSelecionado={corSelecionado} corProduto={corProduto} corDetalhe={corDetalhe} onSelecionar={onSelecionar} />
      </group>)}
    </group>;
  })}</>;
}
