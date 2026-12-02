import { Suspense, lazy, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Receipt,
  FilePlus2,
  FileText,
  FilePen,
  FileX,
  Ban,
  Undo2,
  History,
  ShieldCheck,
  Calculator,
  Activity,
  Hash,
  ListChecks,
  Scale,
  Server,
  PanelLeft,
  PanelLeftClose,
  Loader2,
  type LucideIcon,
} from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useModulosPermitidos } from "@/components/permissoes/ContextoPermissao";

const PainelFaturamento = lazy(() => import("./PainelFaturamento"));
const FaturarPedidos = lazy(() => import("./FaturarPedidos"));
const NovaNfe = lazy(() => import("./NovaNfe"));
const NotasSaida = lazy(() => import("./NotasSaida"));
const EventosFiscais = lazy(() => import("./EventosFiscais"));
const AuditoriaSystax = lazy(() => import("./AuditoriaSystax"));
const SimuladorTributario = lazy(() => import("./SimuladorTributario"));
const RelatoriosFiscais = lazy(() => import("./RelatoriosFiscais"));
const MonitorFiscal = lazy(() => import("./MonitorFiscal"));
const SeriesNumeracao = lazy(() => import("./SeriesNumeracao"));
const TiposOperacao = lazy(() => import("./TiposOperacao"));
const ConfigSystax = lazy(() => import("./ConfigSystax"));
const ConfigMotorFiscal = lazy(() => import("./ConfigMotorFiscal"));

interface FaturamentoTabItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
}

const TAB_ITEMS: FaturamentoTabItem[] = [
  { id: "painel", label: "Painel", path: "/faturamento/painel", icon: BarChart3 },
  { id: "faturar", label: "Faturar Pedidos", path: "/faturamento", icon: Receipt },
  { id: "nova", label: "Nova NF-e", path: "/faturamento/nova", icon: FilePlus2 },
  { id: "emitidas", label: "NF-e Emitidas", path: "/faturamento/notas/emitidas", icon: FileText },
  { id: "rascunhos", label: "Rascunhos", path: "/faturamento/notas/rascunhos", icon: FilePen },
  { id: "rejeitadas", label: "Rejeitadas", path: "/faturamento/notas/rejeitadas", icon: FileX },
  { id: "canceladas", label: "Canceladas", path: "/faturamento/notas/canceladas", icon: Ban },
  { id: "devolucoes", label: "Devoluções", path: "/faturamento/notas/devolucoes", icon: Undo2 },
  { id: "eventos", label: "Eventos e Inutilização", path: "/faturamento/eventos", icon: History },
  { id: "auditoria", label: "Auditoria Systax", path: "/fiscal/auditoria", icon: ShieldCheck },
  { id: "simulador", label: "Simulador Tributário", path: "/fiscal/simulador", icon: Calculator },
  { id: "relatorios", label: "Relatórios", path: "/fiscal/relatorios", icon: BarChart3 },
  { id: "monitor", label: "Monitor e Certificados", path: "/fiscal/monitor", icon: Activity },
  { id: "series", label: "Séries e Numeração", path: "/faturamento/series", icon: Hash },
  { id: "tipos-operacao", label: "Tipos de operação", path: "/fiscal/tipos-operacao", icon: ListChecks },
  { id: "systax", label: "Configuração Systax", path: "/fiscal/configuracao-systax", icon: Scale },
  { id: "motor-proprio", label: "Emissor NF-e próprio", path: "/fiscal/motor-proprio", icon: Server },
];

function tabFromPath(pathname: string, search: string): string {
  if (pathname.startsWith("/configuracoes/mais-faturamento") || pathname.startsWith("/configuracoes/faturamento")) {
    const tab = new URLSearchParams(search).get("tab");
    if (tab && TAB_ITEMS.some((t) => t.id === tab)) return tab;
    return pathname.startsWith("/configuracoes/faturamento") ? "series" : "canceladas";
  }
  if (pathname.startsWith("/faturamento/painel")) return "painel";
  if (pathname.startsWith("/faturamento/nova") || pathname.startsWith("/faturamento/nfe/")) return "nova";
  if (pathname.startsWith("/faturamento/notas/emitidas")) return "emitidas";
  if (pathname.startsWith("/faturamento/notas/rascunhos")) return "rascunhos";
  if (pathname.startsWith("/faturamento/notas/rejeitadas")) return "rejeitadas";
  if (pathname.startsWith("/faturamento/notas/canceladas")) return "canceladas";
  if (pathname.startsWith("/faturamento/notas/devolucoes")) return "devolucoes";
  if (pathname.startsWith("/faturamento/eventos")) return "eventos";
  if (pathname.startsWith("/faturamento/series")) return "series";
  if (pathname.startsWith("/fiscal/auditoria")) return "auditoria";
  if (pathname.startsWith("/fiscal/simulador")) return "simulador";
  if (pathname.startsWith("/fiscal/relatorios")) return "relatorios";
  if (pathname.startsWith("/fiscal/monitor")) return "monitor";
  if (pathname.startsWith("/fiscal/tipos-operacao")) return "tipos-operacao";
  if (pathname.startsWith("/fiscal/configuracao-systax")) return "systax";
  if (pathname.startsWith("/fiscal/motor-proprio")) return "motor-proprio";
  return "faturar";
}

export default function FaturamentoHub() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMenuCollapsed, setIsMenuCollapsed] = useState(false);

  const activeTab = tabFromPath(location.pathname, location.search);
  const handleTabChange = (tabId: string) => {
    const destino = TAB_ITEMS.find((t) => t.id === tabId);
    if (destino && destino.path !== location.pathname) navigate(destino.path);
  };

  const { itensPermitidos: tabsPermitidas } = useModulosPermitidos("Faturamento", TAB_ITEMS, activeTab, handleTabChange);
  const currentTabItem = tabsPermitidas.find((t) => t.id === activeTab) || tabsPermitidas[0] || TAB_ITEMS[0];
  const CurrentIcon = currentTabItem.icon;

  const renderContent = () => {
    switch (currentTabItem.id) {
      case "painel": return <PainelFaturamento />;
      case "faturar": return <FaturarPedidos />;
      case "nova": return <NovaNfe key={location.pathname + location.search} />;
      case "emitidas": return <NotasSaida key="emitidas" visaoFixa="emitidas" />;
      case "rascunhos": return <NotasSaida key="rascunhos" visaoFixa="rascunhos" />;
      case "rejeitadas": return <NotasSaida key="rejeitadas" visaoFixa="rejeitadas" />;
      case "canceladas": return <NotasSaida key="canceladas" visaoFixa="canceladas" />;
      case "devolucoes": return <NotasSaida key="devolucoes" visaoFixa="devolucoes" />;
      case "eventos": return <EventosFiscais />;
      case "auditoria": return <AuditoriaSystax />;
      case "simulador": return <SimuladorTributario />;
      case "relatorios": return <RelatoriosFiscais />;
      case "monitor": return <MonitorFiscal />;
      case "series": return <SeriesNumeracao />;
      case "tipos-operacao": return <TiposOperacao />;
      case "systax": return <ConfigSystax />;
      case "motor-proprio": return <ConfigMotorFiscal />;
      default: return null;
    }
  };

  return (
    <div className="h-full flex flex-col min-w-0">
      <div className="border-b bg-card px-3 sm:px-6 py-3 sm:py-4">
        <h1 className="text-lg sm:text-2xl font-bold flex items-center gap-2">
          <Receipt className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
          Faturamento
        </h1>
        <p className="text-muted-foreground text-xs sm:text-sm mt-1">
          Emissão de NF-e, faturamento de pedidos, notas fiscais e configurações fiscais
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

        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden">
          <Suspense
            fallback={
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            }
          >
            {renderContent()}
          </Suspense>
        </div>
      </div>
    </div>
  );
}