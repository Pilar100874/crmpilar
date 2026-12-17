import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";

/** Cancels the picking of an order after a confirmation. The stock is not moved: what was picked stays in the picking slot. The host draws the trigger through `children`. */
export function CancelarSeparacao({ pedidoId, cliente, onFeito, children }: { pedidoId: string; cliente?: string | null; onFeito: () => void; children: (abrir: () => void, cancelando: boolean) => ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  async function confirmar() {
    setCancelando(true);
    try {
      const { error } = await (supabase as any).rpc("estoque_cancelar_separacao", { p_orcamento: pedidoId });
      if (error) throw error;
      toast.success("Separação cancelada. O material continua na vaga.");
      setAberto(false); onFeito();
    } catch (e) { toast.error(`Não foi possível cancelar a separação. ${e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Tente novamente."}`); }
    finally { setCancelando(false); }
  }
  return <>
    {children(() => setAberto(true), cancelando)}
    <DeleteConfirmDialog open={aberto} onOpenChange={v => { if (!cancelando) setAberto(v); }} onConfirm={() => void confirmar()} isLoading={cancelando}
      title="Cancelar a separação?" confirmLabel="Cancelar separação" loadingLabel="Cancelando..." cancelLabel="Voltar"
      description={`O pedido #${pedidoId.slice(0, 8)}${cliente ? ` de ${cliente}` : ""} volta para a lista de pedidos a separar. O material não é movimentado: continua na vaga onde está, como material sem pedido, e a vaga só fica livre quando ele for retirado. Volumes e etiquetas montados para o pedido são apagados.`} />
  </>;
}
