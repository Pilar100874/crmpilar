import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Administrador ou gestor: aprova pedidos e altera alçada de desconto, limite de crédito e baixa de títulos. */
export function useAprovadorPedidos() {
  const { data } = useQuery({
    queryKey: ["pedido-usuario-aprovador"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("pedido_usuario_aprovador");
      if (error) return false;
      return data === true;
    },
  });
  return data === true;
}
