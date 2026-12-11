import { Suspense, lazy, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ShoppingCart,
  ClipboardList,
  Send,
  Wallet,
  Truck,
  PanelLeft,
  PanelLeftClose,
  Loader2,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useModulosPermitidos } from "@/components/permissoes/ContextoPermissao";
import { getEstabelecimentoId } from "@/lib/estabelecimentoUtils";

const Compras = lazy(() => import("./Compras"));
const PedidosCompra = lazy(() => import("./PedidosCompra"));
const CondicoesPagamentoCRUD = lazy(async () => ({
  default: (await import("@/components/config/CondicoesPagamentoCRUD")).CondicoesPagamentoCRUD,
}));

interface ComprasTabItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  description: string;
}

const TAB_ITEMS: ComprasTabItem[] = [
  { id: "necessidade", label: "Necessidade de Compra", path: "/compras/necessidade", icon: ClipboardList, description: "Cálculo automático do que comprar com base em vendas, produção e estoque mínimo" },
  { id: "cotacoes", label: "Cotações", path: "/compras/cotacoes", icon: Send, description: "Cotações geradas por fornecedor com acompanhamento de status e preços" },
  { id: "pedidos", label: "Pedidos de Compra", path: "/compras/pedidos", icon: Truck, description: "Compras feitas com a data prevista de recebimento de cada item" },
  { id: "condicoes", label: "Condições de Pagamento", path: "/compras/configuracoes", icon: Wallet, description: "Gerencie as condições de pagamento usadas nas compras" },
];

function tabFromPath(pathname: string): string {
  if (pathname.startsWith("/compras/cotacoes")) return "cotacoes";
  if (pathname.startsWith("/compras/pedidos")) return "pedidos";
  if (pathname.startsWith("/compras/configuracoes") || pathname.startsWith("/configuracoes/compras")) return "condicoes";
  return "necessidade";
}

export default function ComprasHub() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMenuCollapsed, setIsMenuCollapsed] = useState(false);

  const activeTab = tabFromPath(location.pathname);
  const handleTabChange = (tabId: string) => {
    const destino = TAB_ITEMS.find((t) => t.id === tabId);
    if (destino && destino.path !== location.pathname) navigate(destino.path);
  };

  const { itensPermitidos: tabsPermitidas } = useModulosPermitidos("Compras", TAB_ITEMS, activeTab, handleTabChange);
  const currentTabItem = tabsPermitidas.find((t) => t.id === activeTab) || tabsPermitidas[0] || TAB_ITEMS[0];
  const CurrentIcon = currentTabItem.icon;
  const { data: estabelecimentoId } = useQuery({
    queryKey: ["user-estabelecimento-vendas"],
    queryFn: () => getEstabelecimentoId(),
    enabled: currentTabItem.id === "condicoes",
  });

  const renderContent = () => {
    switch (currentTabItem.id) {
      case "necessidade":
        return <Compras secao="necessidade" />;
      case "cotacoes":
        return <Compras secao="cotacoes" />;
      case "pedidos":
        return <PedidosCompra />;
      case "condicoes":
        return estabelecimentoId ? <CondicoesPagamentoCRUD estabelecimentoId={estabelecimentoId} /> : null;
      default:
        return null;
    }
  };

  return (
    <div className="h-full flex flex-col min-w-0">
      <div className="border-b bg-card px-3 sm:px-6 py-3 sm:py-4">
        <h1 className="text-lg sm:text-2xl font-bold flex items-center gap-2">
          <ShoppingCart className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
          Compras
        </h1>
        <p className="text-muted-foreground text-xs sm:text-sm mt-1">
          Gestão de necessidades de compra, cotações com fornecedores e condições de pagamento
        </p>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col lg:flex-row min-w-0">
        <div className="lg:hidden border-b bg-muted/30 p-3">
          <Select value={currentTabItem.id} onValueChange={handleTabChange}>
            <SelectTrigger className="w-full bg-background">
              <SelectValue>
                <div className="flex items-center gap-2">
                  <CurrentIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{currentTabItem.label}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="bg-popover">
              {tabsPermitidas.map((tab) => {
                const Icon = tab.icon;
                return (
                  <SelectItem key={tab.id} value={tab.id}>
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{tab.label}</span>
                    </div>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>

        <div
          className={cn(
            "hub-menu hidden lg:flex lg:flex-col lg:p-3 lg:gap-1 lg:overflow-y-auto lg:shrink-0 transition-all duration-300",
            isMenuCollapsed ? "lg:w-16" : "lg:w-64"
          )}
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsMenuCollapsed(!isMenuCollapsed)}
            className="mb-2 self-end"
          >
            {isMenuCollapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </Button>
          <TooltipProvider delayDuration={0}>
            {tabsPermitidas.map((tab) => {
              const Icon = tab.icon;
              const isActive = currentTabItem.id === tab.id;
              const menuButton = (
                <button
                  key={tab.id}
                  onClick={() => handleTabChange(tab.id)}
                  className={cn(
                    "hub-menu-item flex items-center gap-3 px-3 py-2.5 text-left w-full text-muted-foreground",
                    isActive && "is-active",
                    isMenuCollapsed && "justify-center"
                  )}
                >
                  <Icon className={cn("h-4 w-4 shrink-0", !isActive && "opacity-70")} />
                  {!isMenuCollapsed && <span className="truncate">{tab.label}</span>}
                </button>
              );
              if (isMenuCollapsed) {
                return (
                  <Tooltip key={tab.id}>
                    <TooltipTrigger asChild>{menuButton}</TooltipTrigger>
                    <TooltipContent side="right">{tab.label}</TooltipContent>
                  </Tooltip>
                );
              }
              return menuButton;
            })}
          </TooltipProvider>
        </div>

        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6">
          <Card className="min-w-0">
            <CardHeader className="px-3 sm:px-6 py-3 sm:pb-4">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <CurrentIcon className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
                <span>{currentTabItem.label}</span>
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm">
                {currentTabItem.description}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-3 sm:px-6 min-w-0">
              <Suspense
                fallback={
                  <div className="flex justify-center py-10">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                }
              >
                {renderContent()}
              </Suspense>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}