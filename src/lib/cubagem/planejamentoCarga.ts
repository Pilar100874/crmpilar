import { pack2D } from 'binpackingjs/2d';
import { capacidadeEfetivaPesoKg, numeroPositivo, type DadosCubagemProduto, type DadosCubagemVeiculo } from './calculosCubagem';
import type { TipoMercadoria3D } from './simuladorStore';

export interface VolumeCarga {
  id: string; nome: string; sku: string; produtoIds: string[]; quantidade: number;
  comprimento: number; largura: number; altura: number; peso: number;
  formato: 'retangular' | 'cilindrico'; tipo: 'individual' | 'caixa' | 'palete'; destino: string;
  embalagem?: TipoMercadoria3D;
  cliente?: string;
  fragil?: boolean;
  ordemEntrega?: number;
}
export interface PosicaoCarga {
  id: string; linhaId: string; nome: string; x: number; y: number; z: number;
  comprimento: number; largura: number; altura: number; peso: number; formato: string; tipo: string;
  embalagem?: TipoMercadoria3D;
  destino?: string;
  cliente?: string;
  fragil?: boolean;
  ordemEntrega?: number;
  sequencia?: number;
}
export interface ResultadoCarga {
  posicoes: PosicaoCarga[]; pendentes: { linhaId: string; nome: string; quantidade: number; motivo: string }[];
  peso: number; volume: number; ocupacao: number; capacidade: number; veiculo: DadosCubagemVeiculo;
}

export function inferirTipoMercadoria(formato: string, tipo: string, embalagem?: TipoMercadoria3D): TipoMercadoria3D {
  if (embalagem) return embalagem;
  if (tipo === 'palete') return 'palete_stretch';
  if (formato === 'cilindrico') return 'tambor';
  if (tipo === 'caixa') return 'caixa_papelao';
  return 'embalagem_industrial';
}

export function volumeDoProduto(p: DadosCubagemProduto & { id: string; nome: string; sku?: string | null }): VolumeCarga {
  const agrupado = p.tipo_agrupamento === 'caixa' || p.tipo_agrupamento === 'palete';
  const qtd = numeroPositivo(p.quantidade_por_agrupamento) ?? 1;
  const cilindro = !agrupado && p.formato_geometrico === 'cilindrico';
  const formato = cilindro ? 'cilindrico' : 'retangular';
  const tipo = agrupado ? (p.tipo_agrupamento as 'caixa' | 'palete') : 'individual';
  return {
    id: crypto.randomUUID(), produtoIds: [p.id], nome: p.nome, sku: p.sku ?? '', quantidade: 1,
    comprimento: numeroPositivo(agrupado ? p.embalagem_comprimento : cilindro ? p.diametro : p.comprimento) ?? 0,
    largura: numeroPositivo(agrupado ? p.embalagem_largura : cilindro ? p.diametro : p.largura) ?? 0,
    altura: numeroPositivo(agrupado ? p.embalagem_altura : p.altura) ?? 0,
    peso: agrupado ? numeroPositivo(p.embalagem_peso) ?? (numeroPositivo(p.peso_unitario) ?? 0) * qtd : numeroPositivo(p.peso_unitario) ?? 0,
    formato, tipo, destino: '',
    embalagem: inferirTipoMercadoria(formato, tipo),
    cliente: '',
    fragil: false,
    ordemEntrega: 1,
  };
}
export function validarMontagem(veiculo: DadosCubagemVeiculo, linhas: VolumeCarga[]): string | null {
  if (![veiculo.comprimento_interno_cm, veiculo.largura_interna_cm, veiculo.altura_interna_cm].every(v => numeroPositivo(v) !== null)) return 'Cadastre as três medidas internas do veículo.';
  if (capacidadeEfetivaPesoKg(veiculo) === null) return 'Cadastre a capacidade de carga do veículo.';
  if (!linhas.length) return 'Adicione ao menos um volume à carga.';
  for (const l of linhas) {
    if (!l.nome.trim() || ![l.comprimento, l.largura, l.altura, l.peso].every(v => Number.isFinite(v) && v > 0)) return `Informe medidas e peso de ${l.nome || 'todos os volumes'}.`;
    if (!Number.isInteger(l.quantidade) || l.quantidade < 1) return `Informe uma quantidade inteira de volumes para ${l.nome}.`;
  }
  if (linhas.reduce((n, l) => n + l.quantidade, 0) > 5000) return 'Separe este planejamento em cargas de até 5.000 volumes.';
  return null;
}
export function consolidarVolumes(linhas: VolumeCarga[], dados: Pick<VolumeCarga, 'nome' | 'tipo' | 'comprimento' | 'largura' | 'altura' | 'peso'>): VolumeCarga {
  return {
    ...dados,
    id: crypto.randomUUID(),
    sku: '',
    produtoIds: [...new Set(linhas.flatMap(l => l.produtoIds))],
    quantidade: 1,
    formato: 'retangular',
    destino: linhas[0]?.destino ?? '',
    cliente: linhas[0]?.cliente ?? '',
    fragil: linhas.some(l => l.fragil),
    ordemEntrega: linhas[0]?.ordemEntrega ?? 1,
    embalagem: dados.tipo === 'palete' ? 'palete_stretch' : 'caixa_papelao',
  };
}
/** Conservative floor-only packing: no packaging resistance is known, so no load is placed on another volume. */
export function simularCarga(veiculo: DadosCubagemVeiculo, linhas: VolumeCarga[]): ResultadoCarga {
  const erro = validarMontagem(veiculo, linhas);
  if (erro) throw new Error(erro);
  const comprimento = Number(veiculo.comprimento_interno_cm), largura = Number(veiculo.largura_interna_cm), altura = Number(veiculo.altura_interna_cm);
  const capacidade = capacidadeEfetivaPesoKg(veiculo) ?? 0;
  const pendentes: ResultadoCarga['pendentes'] = [], candidatos: { linha: VolumeCarga; id: string }[] = [];
  let pesoCandidato = 0;
  for (const l of linhas) {
    let excesso = 0;
    if (l.altura > altura || !((l.largura <= largura && l.comprimento <= comprimento) || (l.comprimento <= largura && l.largura <= comprimento))) {
      pendentes.push({ linhaId: l.id, nome: l.nome, quantidade: l.quantidade, motivo: 'Dimensões maiores que o compartimento' }); continue;
    }
    for (let i = 0; i < l.quantidade; i++) {
      if (pesoCandidato + l.peso > capacidade + 1e-8) { excesso++; continue; }
      pesoCandidato += l.peso; candidatos.push({ linha: l, id: `${l.id}:${i}` });
    }
    if (excesso) pendentes.push({ linhaId: l.id, nome: l.nome, quantidade: excesso, motivo: 'Limite de peso atingido' });
  }
  const boxes = candidatos.map(c => ({ width: c.linha.largura, height: c.linha.comprimento, ref: c }));
  const tentativas = [boxes, boxes.map(b => ({ ...b, constrainRotation: true })), boxes.map(b => ({ ...b, width: b.height, height: b.width, constrainRotation: true }))].map(caixas => pack2D({ bins: [{ width: largura, height: comprimento }], boxes: caixas }));
  const packing = tentativas.sort((a,b) => (b.packedBins[0]?.boxes.length ?? 0) - (a.packedBins[0]?.boxes.length ?? 0))[0];
  const posicoes: PosicaoCarga[] = (packing.packedBins[0]?.boxes ?? []).map(b => {
    const c = (b.sourceBox as typeof boxes[number]).ref, l = c.linha;
    return {
      id: c.id, linhaId: l.id, nome: l.nome, x: b.x, y: 0, z: b.y,
      largura: b.width, comprimento: b.height, altura: l.altura, peso: l.peso,
      formato: l.formato, tipo: l.tipo,
      embalagem: inferirTipoMercadoria(l.formato, l.tipo, l.embalagem),
      destino: l.destino || '',
      cliente: l.cliente || '',
      fragil: Boolean(l.fragil),
      ordemEntrega: l.ordemEntrega ?? 1,
    };
  });
  posicoes.sort((a, b) => a.z - b.z || a.x - b.x || b.peso - a.peso);
  posicoes.forEach((p, idx) => { p.sequencia = idx + 1; });
  for (const b of packing.unpackedBoxes) {
    const l = (b as typeof boxes[number]).ref.linha;
    const existente = pendentes.find(p => p.linhaId === l.id && p.motivo === 'Sem espaço livre no piso');
    if (existente) existente.quantidade++; else pendentes.push({ linhaId: l.id, nome: l.nome, quantidade: 1, motivo: 'Sem espaço livre no piso' });
  }
  const peso = posicoes.reduce((n,p) => n+p.peso,0);
  const volume = posicoes.reduce((n,p) => n+p.comprimento*p.largura*p.altura/1e6,0);
  return { posicoes, pendentes, peso, volume, ocupacao: volume / (comprimento*largura*altura/1e6) * 100, capacidade, veiculo: { ...veiculo } };
}
