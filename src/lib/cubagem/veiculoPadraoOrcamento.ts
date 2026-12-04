import { supabase } from "@/integrations/supabase/client";
import { numeroPositivo, type DadosCubagemProduto } from "./calculosCubagem";
import { volumeDoProduto, type VolumeCarga } from "./planejamentoCarga";
import type { SugestaoVeiculo } from "./sugerirVeiculoCarga";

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

export async function calcularVeiculoPadraoPedido(
  estabelecimentoId: string,
  itens: { produtoId: string; quantidade: number }[],
  preferidoId?: string | null,
): Promise<SugestaoVeiculoPedido | null> {
  if (!itens.length) return null;
  const [frota, produtos] = await Promise.all([
    supabase.from("cv_vehicles")
      .select("id,name,plate,vehicle_type,unidade_id,comprimento_interno_cm,largura_interna_cm,altura_interna_cm,capacidade_peso_kg,tara_kg,peso_bruto_maximo_kg,numero_eixos,tipo_carroceria")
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
    if (!produto || item.quantidade <= 0) return null;
    const volume = volumeDoProduto(produto);
    if (![volume.comprimento, volume.largura, volume.altura, volume.peso].every(n => Number.isFinite(n) && n > 0)) return null;
    const agrupado = produto.tipo_agrupamento === "caixa" || produto.tipo_agrupamento === "palete";
    const unidades = agrupado ? numeroPositivo(produto.quantidade_por_agrupamento) ?? 1 : 1;
    linhas.push({ ...volume, id: item.produtoId, quantidade: Math.ceil(item.quantidade / unidades) });
  }
  if (!frota.data?.length) return null;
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
        resolve(selecionarVeiculoPadraoPedido(e.data.sugestoes, preferidoId));
      } else if (e.data?.erro) {
        encerrar();
        reject(new Error(e.data.erro));
      }
    };
    worker.onerror = () => { encerrar(); reject(new Error("Não foi possível calcular o veículo sugerido.")); };
    worker.postMessage({ tipo: "sugerir_veiculos", veiculos: frota.data, linhas });
  });
}