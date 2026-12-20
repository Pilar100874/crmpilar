import { Suspense, lazy, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Boxes,
  MapPin,
  ArrowLeftRight,
  Upload,
  FileInput,
  ClipboardCheck,
  PackageCheck,
  Download,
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

const Estoque = lazy(() => import("./Estoque"));
const LocalizacoesEstoque = lazy(() => import("./LocalizacoesEstoque"));
const SeparacaoPedidos = lazy(() => import("./SeparacaoPedidos"));
const ImportacaoSaldosIniciais = lazy(() => import("./ImportacaoSaldosIniciais"));
const PainelEntradas = lazy(() => import("../fiscal/PainelEntradas"));
const DocumentosDfe = lazy(() => import("../fiscal/DocumentosDfe"));

interface EstoqueTabItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  description: string;
}

const TAB_ITEMS: EstoqueTabItem[] = [
  { id: "saldos", label: "Saldos", path: "/estoque/saldos", icon: Boxes, description: "Saldos atuais, estoque mínimo e ajustes manuais" },
  { id: "localizacoes", label: "Localizações · 3D", path: "/estoque/localizacoes", icon: MapPin, description: "Depósitos, ruas, módulos, níveis e posições dos produtos" },
  { id: "separacao", label: "Separação de pedidos", path: "/estoque/separacao", icon: PackageCheck, description: "Passo a passo para o operador: separar pedidos, ver as vagas de separação e localizar produtos" },
  { id: "movimentacoes", label: "Movimentações", path: "/estoque/movimentacoes", icon: ArrowLeftRight, description: "Histórico de entradas, saídas e ajustes de estoque" },
  { id: "importar-saldos", label: "Importar Saldos Iniciais", path: "/estoque/importar-saldos", icon: Upload, description: "Importe o saldo inicial dos produtos por filial via planilha ou API" },
  { id: "entrada", label: "Importar NF-e / XML", path: "/estoque/entrada", icon: FileInput, description: "Importação e lançamento de notas fiscais de entrada" },
  { id: "painel", label: "Painel e Conferência de Entradas", path: "/entradas/painel", icon: ClipboardCheck, description: "Notas de entrada recebidas e situação da conferência" },
  { id: "documentos", label: "Documentos e Manifestação", path: "/entradas/documentos", icon: Download, description: "Notas emitidas contra a empresa (DF-e) e manifestação do destinatário" },
];

function tabFromPath(pathname: string): string {
  if (pathname.startsWith("/estoque/localizacoes")) return "localizacoes";
  if (pathname.startsWith("/estoque/separacao")) return "separacao";
  if (pathname.startsWith("/estoque/movimentacoes")) return "movimentacoes";
  if (pathname.startsWith("/estoque/importar-saldos")) return "importar-saldos";
  if (pathname.startsWith("/estoque/entrada")) return "entrada";
  if (pathname.startsWith("/entradas/painel")) return "painel";
  if (pathname.startsWith("/entradas/documentos")) return "documentos";
  return "saldos";
}

export default function EstoqueHub() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMenuCollapsed, setIsMenuCollapsed] = useState(false);

  const activeTab = tabFromPath(location.pathname);
  const handleTabChange = (tabId: string) => {
    const destino = TAB_ITEMS.find((t) => t.id === tabId);
    if (destino && destino.path !== location.pathname) navigate(destino.path);
  };

  const { itensPermitidos: tabsPermitidas } = useModulosPermitidos("Estoque", TAB_ITEMS, activeTab, handleTabChange);
  const currentTabItem = tabsPermitidas.find((t) => t.id === activeTab) || tabsPermitidas[0] || TAB_ITEMS[0];
  const CurrentIcon = currentTabItem.icon;

  const renderContent = () => {
    switch (currentTabItem.id) {
      case "localizacoes":
        return <LocalizacoesEstoque />;
      case "separacao":
        return <SeparacaoPedidos />;
      case "saldos":
        return <Estoque secao="saldos" />;
      case "movimentacoes":
        return <Estoque secao="movimentacoes" />;
      case "importar-saldos":
        return <ImportacaoSaldosIniciais embedded />;
      case "entrada":
        return <Estoque secao="entrada" />;
      case "painel":
        return <PainelEntradas embedded />;
      case "documentos":
        return <DocumentosDfe embedded />;
      default:
        return null;
    }
  };

  return (
    <div className="h-full flex flex-col min-w-0">
      <div className="border-b bg-card px-3 sm:px-6 py-3 sm:py-4">
        <h1 className="text-lg sm:text-2xl font-bold flex items-center gap-2">
          <Boxes className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
          Estoque
        </h1>
        <p className="text-muted-foreground text-xs sm:text-sm mt-1">
          Gestão de saldos, movimentações, importações e entradas de mercadorias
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

        {currentTabItem.id === "localizacoes" ? (
          <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden p-2">
            <Suspense fallback={<div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}>
              <LocalizacoesEstoque />
            </Suspense>
          </div>
        ) : currentTabItem.id === "separacao" ? (
          // A tela do operador já tem título próprio: sem o quadro em volta ela aproveita toda a largura no celular e no tablet.
          <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden p-2 sm:p-4">
            <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-background shadow-sm">
              <Suspense fallback={<div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}>
                <SeparacaoPedidos />
              </Suspense>
            </div>
          </div>
        ) : (
        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6">
          <Card className={cn("min-w-0", currentTabItem.id === "localizacoes" && "border-0 shadow-none bg-transparent")}>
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
        )}
      </div>
    </div>
  );
}