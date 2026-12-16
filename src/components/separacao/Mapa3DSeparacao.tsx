import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { carregarTodosPaginado } from "@/lib/estoque/contexto";
import type { LocalizacaoEstoque, SetorEstoque } from "@/lib/estoque/localizacoes";
import type { AjusteLongarina } from "@/lib/estoque/longarinas";

const Canvas3D = lazy(() => import("@/components/estoque/LocalizacoesCanvas3D"));

interface Props {
  aberto: boolean;
  onFechar: () => void;
  setor: SetorEstoque | undefined;
  titulo: string;
  descricao: string;
  /** Address the map opens on. */
  selecionado?: string;
  /** Other addresses painted on the map, such as the picking slots of the stop. */
  destacados?: string[];
  /** Walk on the floor, in plan metres. */
  trajeto?: { x: number; z: number }[];
}
interface Cena { setorId: string; locais: LocalizacaoEstoque[]; ocupados: Set<string>; longarinas: AjusteLongarina[] }

/** The sector's 3D warehouse in a window, opened on request: the address to go to, the walk and the map's own zoom and view controls. Read-only. */
export function Mapa3DSeparacao({ aberto, onFechar, setor, titulo, descricao, selecionado, destacados, trajeto }: Props) {
  const [cena, setCena] = useState<Cena | null>(null);
  const [erro, setErro] = useState(false);
  const setorId = setor?.id;
  useEffect(() => {
    if (!aberto || !setorId || cena?.setorId === setorId) return;
    let ativo = true; setErro(false);
    Promise.all([
      carregarTodosPaginado<LocalizacaoEstoque>((a, b) => supabase.from("estoque_localizacoes").select("id,setor_id,rua,modulo,nivel,posicao,temporaria").eq("setor_id", setorId).order("id").range(a, b)),
      carregarTodosPaginado<{ id: string; localizacao_id: string }>((a, b) => supabase.from("estoque_produto_localizacoes").select("id,localizacao_id,estoque_localizacoes!inner(setor_id)").eq("estoque_localizacoes.setor_id", setorId).order("id").range(a, b)),
      carregarTodosPaginado<AjusteLongarina>((a, b) => supabase.from("estoque_longarinas_config").select("*").eq("setor_id", setorId).order("id").range(a, b).returns<AjusteLongarina[]>()),
    ]).then(([locais, links, longarinas]) => { if (ativo) setCena({ setorId, locais, ocupados: new Set(links.map(l => l.localizacao_id)), longarinas }); },
      () => { if (ativo) setErro(true); });
    return () => { ativo = false; };
  }, [aberto, setorId, cena?.setorId]);
  const pintados = useMemo(() => new Set([...(selecionado ? [selecionado] : []), ...(destacados ?? [])]), [selecionado, destacados]);
  const pronta = !!cena && cena.setorId === setorId;

  return <Dialog open={aberto} onOpenChange={v => { if (!v) onFechar(); }}>
    <DialogContent className="max-h-[92vh] w-[calc(100vw-1rem)] max-w-5xl gap-2 overflow-y-auto p-3 sm:p-4" data-testid="mapa-3d-separacao">
      <DialogHeader className="pr-6 text-left"><DialogTitle className="break-words text-base">{titulo}</DialogTitle><DialogDescription className="text-xs">{descricao}</DialogDescription></DialogHeader>
      {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">Não foi possível abrir o mapa. Verifique a internet e tente de novo.</p>}
      {!erro && (!pronta || !setor) && <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Abrindo o galpão...</p>}
      {!erro && pronta && setor && <Suspense fallback={<p className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Abrindo o galpão...</p>}>
        <Canvas3D config={setor} locais={cena!.locais} vinculados={cena!.ocupados} longarinas={cena!.longarinas} selecionado={selecionado} destacados={pintados} trajeto={trajeto} />
      </Suspense>}
    </DialogContent>
  </Dialog>;
}
