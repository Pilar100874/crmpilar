import { Suspense } from "react";
import { Outlet } from "react-router-dom";

/**
 * Área onde a tela escolhida no menu aparece.
 * Enquanto a tela é carregada pela primeira vez, só esta área mostra o
 * indicador de carregamento; o menu e o restante da página ficam no lugar.
 */
export function ConteudoDaRota() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-label="Carregando tela"
          data-testid="carregando-conteudo-rota"
          className="flex min-h-[40vh] w-full items-center justify-center"
        >
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
        </div>
      }
    >
      <Outlet />
    </Suspense>
  );
}

export default ConteudoDaRota;
