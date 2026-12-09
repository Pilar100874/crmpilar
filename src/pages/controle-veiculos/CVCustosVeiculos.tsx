import { useQuery } from "@tanstack/react-query";
import { Calculator } from "lucide-react";
import { CustosVeiculosCRUD } from "@/components/config/CustosVeiculosCRUD";
import { getEstabelecimentoId } from "@/lib/estabelecimentoUtils";
import { CVPageHeader } from "./CVPageHeader";

/** Custos de Veículos (combustível, fórmulas e custo por tipo) dentro das configurações do Controle de Veículos. */
export default function CVCustosVeiculos() {
  const { data: estabelecimentoId, isLoading, isError } = useQuery({
    queryKey: ["user-estabelecimento-vendas"],
    queryFn: () => getEstabelecimentoId(),
  });

  return (
    <div className="space-y-4">
      <CVPageHeader
        icon={Calculator}
        title="Custos de Veículos"
        subtitle="Configure os custos operacionais por tipo de veículo"
      />
      {isLoading ? (
        <p className="p-4 text-center text-sm text-muted-foreground">Carregando...</p>
      ) : isError || !estabelecimentoId ? (
        <p className="p-4 text-center text-sm text-muted-foreground">Não foi possível identificar a empresa do usuário.</p>
      ) : (
        <CustosVeiculosCRUD estabelecimentoId={estabelecimentoId} />
      )}
    </div>
  );
}
