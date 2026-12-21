import { useState } from 'react';
import { AlertTriangle, CloudUpload, Trash2, WifiOff } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DeleteConfirmDialog } from '@/components/ui/delete-confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { bloqueioPorBaixa, pedidosAguardandoBaixa, problemasDaColeta, rotuloPedido, validarPendente, type ColetaPendente, type ItemOffline } from '@/lib/estoque/offlineSeparacao';
import { useSeparacaoOffline } from '@/hooks/useSeparacaoOffline';

interface Confirmacao { item: ItemOffline; quantidade: number; codigo: string; problemas: string[] }

export function ColetaOffline({ estado, onVoltar }: { estado: ReturnType<typeof useSeparacaoOffline>; onVoltar?: () => void }) {
  const { preparacao: p, online, salvar, sincronizar, sincronizando, erro } = estado;
  const [falha, setFalha] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [codigos, setCodigos] = useState<Record<string, string>>({});
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);
  const [descarte, setDescarte] = useState<ColetaPendente | null>(null);
  const aguardando = p ? pedidosAguardandoBaixa(p) : [];
  const nomes = aguardando.map(rotuloPedido).join(', ');

  /** Nothing is stored before the operator reads the risks and accepts them. */
  function pedirConfirmacao(item: ItemOffline, k: string) {
    if (!p || salvando) return;
    const quantidade = Number((valores[k] ?? String(item.quantidade)).replace(',', '.'));
    const codigo = codigos[k] ?? '';
    const problema = bloqueioPorBaixa(item, p) ?? validarPendente(item, quantidade, codigo, p.pendentes);
    if (problema) { setFalha(problema); return; }
    setFalha(''); setConfirmacao({ item, quantidade, codigo, problemas: problemasDaColeta(item, quantidade, p, online) });
  }
  async function guardar() {
    if (!p || !confirmacao || salvando) return;
    const { item, quantidade, codigo } = confirmacao;
    setSalvando(true);
    try { await salvar({ ...p, pendentes: [...p.pendentes, { ...item, id: crypto.randomUUID(), quantidade, codigo: codigo.trim() || null, criadaEm: new Date().toISOString() }] }); setConfirmacao(null); }
    catch { setConfirmacao(null); setFalha('Não foi possível guardar no aparelho. Não feche a tela; tente novamente.'); }
    finally { setSalvando(false); }
  }
  async function descartar() {
    if (!p || !descarte || salvando) return;
    setSalvando(true);
    try { await salvar({ ...p, pendentes: p.pendentes.filter(i => i.id !== descarte.id) }); setDescarte(null); }
    catch { setDescarte(null); setFalha('Não foi possível descartar no aparelho. Tente novamente.'); }
    finally { setSalvando(false); }
  }
  return <section className="mx-auto max-w-5xl space-y-3 p-3 sm:p-4" aria-label="Coleta offline">
    {!online && <div role="alert" data-testid="aviso-sem-internet" className="sticky top-0 z-20 flex items-start gap-2 rounded-xl bg-destructive p-3 text-sm font-medium text-destructive-foreground shadow-sm">
      <WifiOff className="mt-0.5 h-4 w-4 shrink-0" /><span className="min-w-0 break-words">Você está sem internet. Nada do que fizer agora dá baixa no estoque: as coletas ficam guardadas só neste aparelho.</span>
    </div>}
    {!!aguardando.length && <div role="alert" data-testid="aviso-baixa" className="flex flex-wrap items-center gap-2 rounded-xl border border-destructive/50 bg-destructive/10 p-3 text-sm">
      <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
      <span className="min-w-0 flex-1 break-words">{aguardando.length > 1 ? `Pedidos ${nomes} separados.` : `Pedido ${nomes} separado.`} {online ? 'Dê baixa agora para continuar.' : 'Conecte-se à rede para dar baixa.'} Os outros pedidos ficam bloqueados até a baixa.</span>
      {online && <Button size="sm" disabled={sincronizando} onClick={() => void sincronizar()}><CloudUpload className="mr-2 h-4 w-4" />{sincronizando ? 'Dando baixa...' : 'Dar baixa agora'}</Button>}
    </div>}
    <div className="rounded-xl border border-warning/40 bg-warning/10 p-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><WifiOff className="h-4 w-4" />{online ? 'Coletas pendentes no aparelho' : 'Separação sem internet'}</h2>
      <p className="mt-1 text-xs text-muted-foreground">Coletas aqui são pendências, não confirmações. Sem internet não há reserva exclusiva: evite pegar o mesmo item que outro operador. A cada pedido separado é obrigatório conectar à rede e dar baixa antes de seguir para o próximo.</p>
      {p && <p className="mt-1 text-xs">Preparado em {new Date(p.preparadaEm).toLocaleString('pt-BR')} · {p.pendentes.length} pendências</p>}
    </div>
    {(falha || erro) && <p role="alert" className="break-words text-sm text-destructive">{falha || erro}</p>}
    {!p && <p className="text-sm text-muted-foreground">Nenhum pedido preparado neste aparelho para sua conta. Conecte à internet e use Preparar uso offline na etapa Separar.</p>}
    {p && <>
      <ul className="grid gap-3 sm:grid-cols-2">{p.itens.map(item => {
        const k = `${item.pedidoId}:${item.produtoId}:${item.origem}`;
        const pendente = p.pendentes.find(i => i.pedidoId === item.pedidoId && i.produtoId === item.produtoId);
        const bloqueio = pendente ? null : bloqueioPorBaixa(item, p);
        return <li key={k} className={`min-w-0 space-y-2 rounded-xl border bg-card p-3 ${bloqueio ? 'opacity-60' : ''}`}>
          <p className="break-words text-sm font-semibold">{item.nome}</p>
          <p className="break-words text-xs text-muted-foreground">Pedido {rotuloPedido(item.pedidoId)} · {p.pedidos.find(o => o.id === item.pedidoId)?.cliente}</p>
          <p className="break-words text-xs">Pegar: {item.endereco}<br />Colocar: {item.destino}</p>
          {pendente ? <div className="rounded-lg bg-muted p-2 text-xs"><strong>Guardado no aparelho: {pendente.quantidade} {item.unidade}</strong><p>Aguardando baixa no sistema.</p>
            {pendente.erro && <><p role="alert" className="mt-1 break-words text-destructive">Recusada pelo sistema: {pendente.erro}</p>
              <Button size="sm" variant="outline" className="mt-2 w-full" disabled={salvando || sincronizando} onClick={() => setDescarte(pendente)}><Trash2 className="mr-2 h-4 w-4" />Descartar coleta recusada</Button></>}</div>
            : bloqueio ? <p className="rounded-lg bg-muted p-2 text-xs" data-testid="item-bloqueado">Bloqueado até a baixa do pedido {nomes}.</p>
            : <><Label htmlFor={`codigo-${k}`}>Código do produto{item.exigeLeitura ? ' (obrigatório)' : ''}</Label><Input id={`codigo-${k}`} value={codigos[k] ?? ''} onChange={e => setCodigos(v => ({ ...v, [k]: e.target.value }))} placeholder="Bipe ou digite o código" />
              <Label htmlFor={`qtd-${k}`}>Quantidade coletada de {item.nome}</Label><Input id={`qtd-${k}`} inputMode="decimal" value={valores[k] ?? String(item.quantidade)} onChange={e => setValores(v => ({ ...v, [k]: e.target.value }))} />
              <Button size="sm" className="w-full" disabled={salvando || sincronizando} onClick={() => pedirConfirmacao(item, k)}>Guardar coleta pendente</Button></>}
        </li>;
      })}</ul>
      {online && !aguardando.length && <Button disabled={sincronizando || !p.pendentes.length} onClick={() => void sincronizar()}><CloudUpload className="mr-2 h-4 w-4" />{sincronizando ? 'Validando coletas...' : 'Validar e sincronizar pendências'}</Button>}
      {online && !p.pendentes.length && <p role="status" className="text-sm text-muted-foreground">Nenhuma coleta pendente. Reabra a separação para conferir o saldo atual.</p>}
    </>}
    {online && onVoltar && !aguardando.length && <Button variant="outline" onClick={onVoltar}>Voltar à separação online</Button>}

    <AlertDialog open={!!confirmacao} onOpenChange={aberto => { if (!aberto && !salvando) setConfirmacao(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Guardar coleta sem baixa no estoque?</AlertDialogTitle>
          <AlertDialogDescription asChild><div className="space-y-2 text-sm text-muted-foreground">
            {confirmacao && <p className="break-words font-medium text-foreground">{confirmacao.item.nome} · {confirmacao.quantidade} {confirmacao.item.unidade} · Pedido {rotuloPedido(confirmacao.item.pedidoId)}</p>}
            <ul className="list-disc space-y-1 pl-4">{confirmacao?.problemas.map(t => <li key={t} className="break-words">{t}</li>)}</ul>
          </div></AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={salvando}>Voltar</AlertDialogCancel>
          <AlertDialogAction disabled={salvando} onClick={e => { e.preventDefault(); void guardar(); }}>Estou ciente, guardar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <DeleteConfirmDialog open={!!descarte} onOpenChange={aberto => { if (!aberto) setDescarte(null); }} onConfirm={() => void descartar()} isLoading={salvando}
      title="Descartar coleta recusada" confirmLabel="Descartar coleta" loadingLabel="Descartando..."
      description={descarte ? `O sistema não aceitou a coleta de ${descarte.quantidade} ${descarte.unidade ?? ''} de ${descarte.nome}. Devolva o material ao endereço ${descarte.endereco} antes de descartar. Esta ação não pode ser desfeita.` : undefined} />
  </section>;
}
