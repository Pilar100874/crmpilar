import { useState, type ReactNode } from "react";
import { useQuery } from '@tanstack/react-query';
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { validarLocalCancelamento, type LocalCancelamento } from '@/lib/estoque/cancelamentoSeparacao';
import { Ban } from 'lucide-react';

/** Cancels the picking of an order after a confirmation. The stock is not moved: what was picked stays in the picking slot. The host draws the trigger through `children`. */
export function CancelarSeparacao({ pedidoId, cliente, onFeito, children }: { pedidoId: string; cliente?: string | null; onFeito: () => void; children: (abrir: () => void, cancelando: boolean) => ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [informando, setInformando] = useState(false);
  const [local, setLocal] = useState('');
  const { data: locais = [], isFetching, error: erroLocais, refetch } = useQuery({
    queryKey: ['locais-cancelamento-separacao', pedidoId], enabled: informando || aberto, staleTime: 0,
    queryFn: async () => {
      const lista: LocalCancelamento[] = [];
      for (let inicio = 0; ; ) {
        const { data, error } = await supabase.rpc('estoque_locais_cancelamento').range(inicio, inicio + 499);
        if (error) throw error;
        if (!data?.length) return lista;
        lista.push(...data); inicio += data.length;
      }
    },
  });
  const selecionado = locais.find(l => l.id === local);
  const descricaoLocal = selecionado ? `${selecionado.deposito} — ${selecionado.codigo}` : '';
  const erroLocal = validarLocalCancelamento(local, locais);
  async function confirmar() {
    if (erroLocal) { toast.error(erroLocal); return; }
    setCancelando(true);
    try {
      const { error } = await (supabase as any).rpc("estoque_cancelar_separacao", { p_orcamento: pedidoId, p_local_material: local });
      if (error) throw error;
      toast.success("Separação, embalagens e paletes cancelados. O local informado ficou registrado.");
      setAberto(false); onFeito();
    } catch (e) { toast.error(`Não foi possível cancelar a separação. ${e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Tente novamente."}`); }
    finally { setCancelando(false); }
  }
  return <>
    {children(() => { setLocal(''); setInformando(true); }, cancelando)}
    {informando && <Dialog open={informando} onOpenChange={setInformando}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
        <DialogHeader><DialogTitle>Onde ficaram os produtos?</DialogTitle>
          <DialogDescription>Para cancelar a separação, embalagens e paletes do pedido #{pedidoId.slice(0, 8)}, escolha a posição de separação onde ficaram os produtos.</DialogDescription></DialogHeader>
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`local-cancelamento-${pedidoId}`}>Posição de separação *</Label>
          <Select value={local} onValueChange={setLocal} disabled={isFetching || !!erroLocais}>
            <SelectTrigger id={`local-cancelamento-${pedidoId}`} aria-required="true" className="w-full min-w-0 [&>span]:truncate"><SelectValue placeholder={isFetching ? 'Carregando posições...' : 'Escolha o depósito e a posição'} /></SelectTrigger>
            <SelectContent className="max-w-[calc(100vw-3rem)]">{locais.map(l => <SelectItem key={l.id} value={l.id}>{l.deposito} — {l.codigo}</SelectItem>)}</SelectContent>
          </Select>
          {!!erroLocais && <p role="alert" className="text-xs text-destructive">Não foi possível carregar as posições. <button type="button" className="underline" onClick={() => void refetch()}>Tentar novamente</button></p>}
          {!isFetching && !erroLocais && !locais.length && <p className="text-xs text-muted-foreground">Nenhuma posição marcada para separação nos depósitos desta unidade. Cadastre uma nas Localizações 3D antes de cancelar.</p>}
          <p className="text-xs text-muted-foreground">Este registro não transfere o estoque automaticamente. Se houve mudança de endereço, registre também a movimentação no estoque.</p>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => setInformando(false)}>Voltar</Button>
          <Button disabled={!!erroLocal || isFetching || !!erroLocais} onClick={() => { setInformando(false); setAberto(true); }}>Continuar</Button></DialogFooter>
      </DialogContent>
    </Dialog>}
    {aberto && <DeleteConfirmDialog open={aberto} onOpenChange={v => { if (!cancelando) setAberto(v); }} onConfirm={() => void confirmar()} isLoading={cancelando}
      title="Cancelar a separação?" confirmLabel="Cancelar separação" loadingLabel="Cancelando..." cancelLabel="Voltar"
      description={`O pedido #${pedidoId.slice(0, 8)}${cliente ? ` de ${cliente}` : ""} volta para a lista de pedidos a separar. Todos os volumes, paletes e vínculos de etiquetas do pedido serão removidos; etiquetas já impressas não devem ser reutilizadas. Local informado: ${descricaoLocal}. O estoque não será movimentado automaticamente. O local e quem cancelou ficam no histórico.`} />}
  </>;
}

/** Shared whole-order cancellation entry point for picking, packing and pallet assembly. */
export function BotaoCancelarPreparacao({ pedidoId, cliente, onFeito }: { pedidoId: string; cliente?: string | null; onFeito: () => void }) {
  return <CancelarSeparacao pedidoId={pedidoId} cliente={cliente} onFeito={onFeito}>{(abrir, cancelando) =>
    <Button type="button" variant="outline" size="sm" disabled={cancelando} onClick={abrir} className="h-8 text-xs text-destructive">
      <Ban className="mr-1.5 h-3.5 w-3.5" />Cancelar preparação do pedido
    </Button>}
  </CancelarSeparacao>;
}
