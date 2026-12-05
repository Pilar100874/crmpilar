import { Component, useCallback, useEffect, useState, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function useRecuperacaoCanvas3D() {
  const [chaveCena, setChaveCena] = useState(0);
  const [contextoPerdido, setContextoPerdido] = useState(false);
  const recuperar = useCallback(() => {
    setContextoPerdido(false);
    setChaveCena((valor) => valor + 1);
  }, []);
  const aoPerderContexto = useCallback(() => setContextoPerdido(true), []);
  const aoRestaurarContexto = useCallback(() => setContextoPerdido(false), []);
  return { chaveCena, contextoPerdido, recuperar, aoPerderContexto, aoRestaurarContexto };
}

export function MonitorContextoCanvas3D({
  aoPerder,
  aoRestaurar,
}: {
  aoPerder: () => void;
  aoRestaurar: () => void;
}) {
  const gl = useThree((estado) => estado.gl);
  const invalidate = useThree((estado) => estado.invalidate);

  useEffect(() => {
    const canvas = gl.domElement;
    const perder = (evento: Event) => {
      evento.preventDefault();
      aoPerder();
    };
    const restaurar = () => {
      gl.resetState();
      aoRestaurar();
      invalidate();
    };
    canvas.addEventListener("webglcontextlost", perder);
    canvas.addEventListener("webglcontextrestored", restaurar);
    return () => {
      canvas.removeEventListener("webglcontextlost", perder);
      canvas.removeEventListener("webglcontextrestored", restaurar);
    };
  }, [gl, invalidate, aoPerder, aoRestaurar]);

  return null;
}

export function AvisoRecuperacaoCanvas3D({ onRecuperar }: { onRecuperar: () => void }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-background/95 p-6 text-center">
      <div className="max-w-sm space-y-3">
        <p className="text-sm font-medium text-foreground">A visualização 3D foi pausada pelo aparelho.</p>
        <p className="text-xs text-muted-foreground">Seus dados continuam salvos nesta tela. Reabra somente o desenho para continuar.</p>
        <Button type="button" size="sm" variant="outline" onClick={onRecuperar}>
          <RefreshCw className="mr-2 h-4 w-4" /> Reabrir visualização
        </Button>
      </div>
    </div>
  );
}

export class LimiteErroCanvas3D extends Component<
  { children: ReactNode; chaveCena: number; mensagem: string; onRecuperar: () => void },
  { erro: boolean }
> {
  state = { erro: false };

  static getDerivedStateFromError() {
    return { erro: true };
  }

  componentDidCatch(erro: unknown) {
    console.error("Falha na visualização 3D", erro);
  }

  private recuperar = () => {
    this.setState({ erro: false });
    this.props.onRecuperar();
  };

  render() {
    if (this.state.erro) {
      return (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-background p-6 text-center">
          <div className="max-w-md space-y-3">
            <p className="text-sm text-muted-foreground">{this.props.mensagem}</p>
            <Button type="button" size="sm" variant="outline" onClick={this.recuperar}>
              <RefreshCw className="mr-2 h-4 w-4" /> Tentar novamente
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
