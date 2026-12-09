import { supabase } from "@/integrations/supabase/client";
import { cubagemVeiculoCompleta, type DadosCubagemProduto } from "./calculosCubagem";
import { type SentidoObrigatorioCarga, type VolumeCarga } from "./planejamentoCarga";
import { volumeDoItemPedido } from "./sentidoCargaPedido";
import type { SugestaoVeiculo } from "./sugerirVeiculoCarga";
import { analiseSemVeiculo, selecionarMenorEixos, type ResultadoAnaliseEixos } from "./eixosFrete";

export interface SugestaoVeiculoPedido {
  veiculoId: string;
  placa: string;
  nome: string;
  origem: "automatica" | "manual";
  volumes: number;
  pesoKg: number;
  ocupacaoPct: number;
}

export function selecionarVeiculoPadraoPedido(
  sugestoes: SugestaoVeiculo[],
  preferidoId?: string | null,
  cargaCompleta = true,
): SugestaoVeiculoPedido | null {
  if (!cargaCompleta) return null;
  const compativeis = sugestoes.filter(s => s.disponivel && s.cabeTudo);
  const manual = compativeis.find(s => s.veiculo.id === preferidoId);
  const escolhido = manual ?? compativeis.find(s => s.recomendado) ?? compativeis[0];
  if (!escolhido) return null;
  return {
    veiculoId: escolhido.veiculo.id,
    placa: escolhido.veiculo.plate,
    nome: escolhido.veiculo.name,
    origem: manual ? "manual" : "automatica",
    volumes: escolhido.totalVolumes,
    pesoKg: escolhido.pesoCargaKg,
    ocupacaoPct: escolhido.ocupacaoPct,
  };
}

type ItemPedidoCarga = { produtoId: string; quantidade: number; sentidoCarga?: SentidoObrigatorioCarga };

/** Avalia a frota ativa para os itens do pedido no motor de planejamento de carga. */
async function avaliarFrotaPedido(
  estabelecimentoId: string,
  itens: ItemPedidoCarga[],
): Promise<{ sugestoes: SugestaoVeiculo[] } | { motivo: string }> {
  if (!itens.length) return { motivo: "Adicione produtos ao pedido para analisar a carga." };
  const [frota, produtos] = await Promise.all([
    supabase.from("cv_vehicles")
      .select("id,name,plate,vehicle_type,unidade_id,comprimento_interno_cm,largura_interna_cm,altura_interna_cm,capacidade_peso_kg,tara_kg,peso_bruto_maximo_kg,numero_eixos,tipo_carroceria,tipo_combustivel,possui_tag")
      .eq("estabelecimento_id", estabelecimentoId).eq("active", true).order("name"),
    supabase.from("produtos")
      .select("id,nome,formato_geometrico,comprimento,largura,altura,diametro,peso_unitario,tipo_agrupamento,quantidade_por_agrupamento,embalagem_comprimento,embalagem_largura,embalagem_altura,embalagem_peso,permite_empilhamento_acima,peso_maximo_empilhamento_kg,permite_girar_qualquer_angulo")
      .eq("estabelecimento_id", estabelecimentoId).in("id", itens.map(i => i.produtoId)),
  ]);
  if (frota.error) throw frota.error;
  if (produtos.error) throw produtos.error;
  const mapa = new Map((produtos.data ?? []).map(p => [p.id, p as DadosCubagemProduto & { id: string; nome: string }]));
  const linhas: VolumeCarga[] = [];
  for (const item of itens) {
    const produto = mapa.get(item.produtoId);
    if (!produto || item.quantidade <= 0) return { motivo: "Há itens do pedido sem produto cadastrado ou sem quantidade." };
    const volume = volumeDoItemPedido(produto, item.quantidade, item.sentidoCarga);
    if (![volume.comprimento, volume.largura, volume.altura, volume.peso].every(n => Number.isFinite(n) && n > 0)) {
      return { motivo: `O produto "${produto.nome}" está sem medidas ou peso cadastrados.` };
    }
    linhas.push(volume);
  }
  const frotaComCubagem = (frota.data ?? []).filter(cubagemVeiculoCompleta);
  if (!frotaComCubagem.length) return { motivo: "Não há veículos ativos com cubagem cadastrada na frota." };
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./planejamentoCarga.worker.ts", import.meta.url), { type: "module" });
    const timeout = setTimeout(() => {
      worker.terminate();
      reject(new Error("A análise do veículo demorou mais que o esperado."));
    }, 120_000);
    const encerrar = () => { clearTimeout(timeout); worker.terminate(); };
    worker.onmessage = e => {
      if (e.data?.tipo === "concluido") {
        encerrar();
        resolve({ sugestoes: e.data.sugestoes });
      } else if (e.data?.erro) {
        encerrar();
        reject(new Error(e.data.erro));
      }
    };
    worker.onerror = () => { encerrar(); reject(new Error("Não foi possível calcular o veículo sugerido.")); };
    worker.postMessage({ tipo: "sugerir_veiculos", veiculos: frotaComCubagem, linhas });
  });
}

export async function calcularVeiculoPadraoPedido(
  estabelecimentoId: string,
  itens: ItemPedidoCarga[],
  preferidoId?: string | null,
): Promise<SugestaoVeiculoPedido | null> {
  const avaliacao = await avaliarFrotaPedido(estabelecimentoId, itens);
  return "sugestoes" in avaliacao ? selecionarVeiculoPadraoPedido(avaliacao.sugestoes, preferidoId) : null;
}

/** Menor número de eixos capaz de levar o pedido inteiro, pelo mesmo motor do planejamento de carga. */
export async function analisarEixosMinimosPedido(
  estabelecimentoId: string,
  itens: ItemPedidoCarga[],
): Promise<ResultadoAnaliseEixos> {
  const avaliacao = await avaliarFrotaPedido(estabelecimentoId, itens);
  return "sugestoes" in avaliacao ? selecionarMenorEixos(avaliacao.sugestoes) : analiseSemVeiculo((avaliacao as { motivo: string }).motivo);
}
