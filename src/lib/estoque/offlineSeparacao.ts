import type { DadosPicking, PedidoOpcao } from '@/hooks/usePickingPedidos';
import type { ParadaPicking } from './picking';
import { leituraConfere } from './leituraProduto';
import { chaveVaga } from './picking';

export interface ItemOffline {
  pedidoId: string; produtoId: string; nome: string; unidade: string | null;
  origem: string; endereco: string; vaga: string; destino: string;
  quantidade: number; pedida: number; coletada: number; saldo: number;
  exigeLeitura: boolean; codigos: string[];
}
export interface ColetaPendente extends ItemOffline { id: string; codigo: string | null; criadaEm: string; erro?: string }
export interface PreparacaoOffline {
  authId: string; usuarioId: string; estabelecimentoId: string; preparadaEm: string;
  pedidos: PedidoOpcao[]; itens: ItemOffline[]; pendentes: ColetaPendente[];
}

export function itensParaOffline(dados: DadosPicking, paradas: ParadaPicking[], vagas: Record<string, string>): ItemOffline[] {
  return paradas.flatMap(parada => parada.linhas.flatMap(l => {
    const pedido = dados.pedidos.find(p => p.id === l.pedidoId);
    const produto = pedido?.itens.find(i => i.produtoId === l.produtoId);
    const vaga = dados.vagas.find(v => v.id === vagas[chaveVaga(l.pedidoId, parada.setorId)]);
    if (!produto || !vaga) return [];
    return [{ pedidoId: l.pedidoId, produtoId: l.produtoId, nome: produto.nome, unidade: produto.unidade,
      origem: parada.localizacaoId, endereco: `${parada.setor} · ${parada.codigo}`, vaga: vaga.id, destino: `${vaga.setor} · ${vaga.codigo}`,
      quantidade: l.quantidade, pedida: pedido.itens.filter(i => i.produtoId === l.produtoId).reduce((s, i) => s + i.quantidade, 0),
      coletada: dados.coletas.filter(c => c.pedidoId === l.pedidoId && c.produtoId === l.produtoId).reduce((s, c) => s + c.quantidade, 0),
      saldo: dados.estoque.filter(e => e.localizacaoId === parada.localizacaoId && e.produtoId === l.produtoId).reduce((s, e) => s + e.quantidade, 0),
      exigeLeitura: !!produto.exigeLeitura, codigos: produto.codigos ?? [] }];
  }));
}
export function validarPendente(item: ItemOffline, quantidade: number, codigo: string, pendentes: ColetaPendente[]) {
  if (!Number.isFinite(quantidade) || quantidade <= 0) return 'Informe uma quantidade maior que zero.';
  if (pendentes.some(p => p.pedidoId === item.pedidoId && p.produtoId === item.produtoId)) return 'Este item já tem uma coleta pendente. Sincronize antes de pegar mais.';
  const usado = pendentes.filter(p => p.origem === item.origem && p.produtoId === item.produtoId).reduce((s, p) => s + p.quantidade, 0);
  if (quantidade > Math.min(item.pedida - item.coletada, item.saldo - usado)) return 'A quantidade supera o saldo preparado. Reconecte para conferir.';
  if ((item.exigeLeitura || codigo.trim()) && !leituraConfere(codigo, { id: item.produtoId, codigos: item.codigos })) return 'Leia o código correto deste produto.';
  return null;
}

/** Orders whose prepared items are all collected on the device: they must be written off online before anything else. */
export function pedidosAguardandoBaixa(p: PreparacaoOffline): string[] {
  const tem = (pedidoId: string, produtoId: string) => p.pendentes.some(x => x.pedidoId === pedidoId && x.produtoId === produtoId);
  return [...new Set(p.pendentes.map(x => x.pedidoId))].filter(id => p.itens.filter(i => i.pedidoId === id).every(i => tem(id, i.produtoId)));
}
export const rotuloPedido = (id: string) => `#${id.slice(0, 8)}`;
/** A finished order blocks every other order until the operator reconnects and writes it off. */
export function bloqueioPorBaixa(item: ItemOffline, p: PreparacaoOffline): string | null {
  const outro = pedidosAguardandoBaixa(p).find(id => id !== item.pedidoId);
  return outro ? `O pedido ${rotuloPedido(outro)} já foi separado. Conecte-se à rede e dê baixa antes de separar outro pedido.` : null;
}
/** Everything the operator must accept before a collection is kept only on the device. */
export function problemasDaColeta(item: ItemOffline, quantidade: number, p: PreparacaoOffline, online: boolean): string[] {
  const lista = [
    online ? 'Esta coleta fica guardada só neste aparelho até você dar baixa.' : 'Sem internet o item não fica reservado: outro operador pode pegar o mesmo material.',
    `O saldo mostrado é o de ${new Date(p.preparadaEm).toLocaleString('pt-BR')} e pode ter mudado desde então.`,
    'A coleta não dá baixa no estoque e o pedido não avança para embalagem, carga ou faturamento.',
    'Ao reconectar, o sistema pode recusar esta coleta; nesse caso o material deve voltar ao endereço.',
  ];
  if (quantidade < item.quantidade) lista.push(`Você vai guardar ${quantidade} de ${item.quantidade} ${item.unidade ?? ''} sugeridos; o restante só poderá ser pego depois da baixa.`.replace('  ', ' '));
  const completa = p.itens.filter(i => i.pedidoId === item.pedidoId).every(i => i.produtoId === item.produtoId || p.pendentes.some(x => x.pedidoId === i.pedidoId && x.produtoId === i.produtoId));
  if (completa) lista.push(`Este é o último item do pedido ${rotuloPedido(item.pedidoId)}: depois dele será obrigatório conectar à rede e dar baixa antes de separar outro pedido.`);
  return lista;
}

/** Only unconfirmed device drafts live here. Confirmed inventory always lives in Cloud. */
function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('pilar-separacao-offline', 2);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('preparacoes')) r.result.createObjectStore('preparacoes', { keyPath: 'authId' });
      if (!r.result.objectStoreNames.contains('identidade')) r.result.createObjectStore('identidade');
    };
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
  });
}
export async function lerPreparacao(authId: string): Promise<PreparacaoOffline | null> {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('preparacoes', 'readonly'); const r = tx.objectStore('preparacoes').get(authId);
    r.onsuccess = () => resolve(r.result ?? null); r.onerror = () => reject(r.error);
    tx.oncomplete = () => db.close();
  });
}
export async function salvarPreparacao(preparacao: PreparacaoOffline): Promise<void> {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['preparacoes', 'identidade'], 'readwrite'); tx.objectStore('preparacoes').put(preparacao);
    tx.objectStore('identidade').put(preparacao.authId, 'ativa');
    tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

/** Local identity is only a pointer to prepared drafts, never an authentication credential. */
export async function lerPreparacaoAtiva(): Promise<PreparacaoOffline | null> {
  const db = await abrir();
  const authId = await new Promise<string | undefined>((resolve, reject) => {
    const tx = db.transaction('identidade', 'readonly'); const r = tx.objectStore('identidade').get('ativa');
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); tx.oncomplete = () => db.close();
  });
  return authId ? lerPreparacao(authId) : null;
}
export async function desativarPreparacao(): Promise<void> {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('identidade', 'readwrite'); tx.objectStore('identidade').delete('ativa');
    tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function sincronizarPendentes(preparacao: PreparacaoOffline, enviar: (p: ColetaPendente) => Promise<void>, salvar: (p: PreparacaoOffline) => Promise<void>) {
  let atual = preparacao;
  for (const p of preparacao.pendentes) {
    try { await enviar(p); }
    catch (e) {
      const erro = e && typeof e === 'object' && 'message' in e ? String(e.message) : 'Não foi possível confirmar. Tente novamente.';
      atual = { ...atual, pendentes: atual.pendentes.map(i => i.id === p.id ? { ...i, erro } : i) };
      await salvar(atual); return atual; // Never skip an unresolved/ambiguous item.
    }
    // A failed local acknowledgement is safe to retry: the server recognizes the same UUID.
    atual = { ...atual, pendentes: atual.pendentes.filter(i => i.id !== p.id), itens: atual.itens.filter(i => !(i.pedidoId === p.pedidoId && i.produtoId === p.produtoId)) };
    await salvar(atual);
  }
  return atual;
}