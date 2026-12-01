export const CHAVE_MINIMO_VENDA = '_quantidade_minima_venda';

export interface MinimoVenda {
  exigir: boolean;
  quantidade: string;
}

export function lerMinimoVenda(campos: Record<string, unknown>): MinimoVenda {
  const valor = campos[CHAVE_MINIMO_VENDA];
  if (!valor || typeof valor !== 'object') return { exigir: false, quantidade: '' };
  const config = valor as Record<string, unknown>;
  return { exigir: config.exigir === true, quantidade: config.quantidade == null ? '' : String(config.quantidade) };
}

export function minimoVendaValido(config: MinimoVenda): boolean {
  const quantidade = Number(config.quantidade);
  return !config.exigir || (config.quantidade.trim() !== '' && Number.isFinite(quantidade) && quantidade > 0);
}

export function salvarMinimoVenda(campos: Record<string, unknown>): Record<string, unknown> {
  const config = lerMinimoVenda(campos);
  if (!minimoVendaValido(config)) throw new Error('Informe uma quantidade mínima para venda maior que zero.');
  return { ...campos, [CHAVE_MINIMO_VENDA]: { exigir: config.exigir, quantidade: config.exigir ? Number(config.quantidade) : null } };
}