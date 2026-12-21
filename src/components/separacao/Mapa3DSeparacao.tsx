import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Box, Loader2, Map as MapaIcone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { carregarTodosPaginado } from "@/lib/estoque/contexto";
import { codigoLocalizacao, ehVagaChao, geometriaPosicao, type LocalizacaoEstoque, type SetorEstoque } from "@/lib/estoque/localizacoes";
import type { AjusteLongarina } from "@/lib/estoque/longarinas";
import { obstaculosDoSetor } from "@/lib/estoque/rotaPicking";
import { MapaSeparacao, type MarcaMapa } from "./MapaSeparacao";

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
  selecionaveis?: string[];
  onSelecionar?: (id: string) => void;
  controlesNoCabecalho?: boolean;
}
interface Cena { setorId: string; locais: LocalizacaoEstoque[]; ocupados: Set<string>; longarinas: AjusteLongarina[] }
type Modo = "3d" | "simples";
const PREFERENCIA = "separacao:mapa";
const modoSalvo = (): Modo => { try { return localStorage.getItem(PREFERENCIA) === "simples" ? "simples" : "3d"; } catch { return "3d"; } };
const curto = (codigo: string) => codigo.replace("CHÃO · ", "");

/** The sector's map with only two choices: the 3D warehouse or the simple top-view drawing. Read-only unless selectable address ids and a selection callback are supplied; `aberto` delays loading until it is shown. */
export function MapaSeparacaoConteudo({ aberto, setor, titulo, descricao, selecionado, destacados, trajeto, selecionaveis, onSelecionar, controlesNoCabecalho = false }: Omit<Props, "onFechar">) {
  const [cena, setCena] = useState<Cena | null>(null);
  const [erro, setErro] = useState(false);
  const [modo, setModo] = useState<Modo>(modoSalvo);
  const escolher = (m: Modo) => { setModo(m); try { localStorage.setItem(PREFERENCIA, m); } catch { /* the choice just is not remembered */ } };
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
  // The simple drawing: racks and floor slots seen from above, the place to go to, the picking slots and the walk.
  const simples = useMemo(() => {
    if (!cena || !setor || cena.setorId !== setor.id) return null;
    const marca = (id: string, tipo: MarcaMapa["tipo"]): MarcaMapa[] => {
      const local = cena.locais.find(l => l.id === id);
      if (!local) return [];
      const g = geometriaPosicao(setor, local);
      return [{ id, x: g.x, z: g.z, tipo, rotulo: curto(codigoLocalizacao(local, setor)) }];
    };
    const marcas: MarcaMapa[] = [
      ...(trajeto?.length ? [{ ...trajeto[0], tipo: "voce" as const, rotulo: "Você" }] : []),
      ...(destacados ?? []).filter(id => id !== selecionado).flatMap(id => marca(id, "vaga")),
      ...(selecionado ? marca(selecionado, "destino") : []),
    ];
    return { obstaculos: obstaculosDoSetor(setor, cena.locais.filter(ehVagaChao).map(l => l.posicao)), marcas };
  }, [cena, setor, selecionado, destacados, trajeto]);
  const selecionar = (id: string) => { if (selecionaveis?.includes(id)) onSelecionar?.(id); };
  const abrindo = <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Abrindo o galpão...</p>;

  return <div className="relative flex min-w-0 flex-col gap-2" data-testid="mapa-separacao-conteudo">
      <div className={`flex gap-1 rounded-lg bg-muted/60 p-0.5 ${controlesNoCabecalho ? 'absolute -top-12 right-0 z-10' : 'self-start'}`} role="group" aria-label="Como ver o mapa">
        <Button type="button" size="sm" variant={modo === "3d" ? "secondary" : "ghost"} aria-label="Ver em 3D" aria-pressed={modo === "3d"} onClick={() => escolher("3d")}><Box className="mr-1.5 h-4 w-4" />{controlesNoCabecalho ? '3D' : 'Ver em 3D'}</Button>
        <Button type="button" size="sm" variant={modo === "simples" ? "secondary" : "ghost"} aria-label="Ver sem 3D" aria-pressed={modo === "simples"} onClick={() => escolher("simples")}><MapaIcone className="mr-1.5 h-4 w-4" />{controlesNoCabecalho ? 'Planta' : 'Ver sem 3D'}</Button>
      </div>
      {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">Não foi possível abrir o mapa. Verifique a internet e tente de novo.</p>}
      {!erro && (!pronta || !setor) && abrindo}
      {!erro && pronta && setor && modo === "3d" && <Suspense fallback={abrindo}>
        <Canvas3D semControles config={setor} locais={cena!.locais} vinculados={cena!.ocupados} longarinas={cena!.longarinas} selecionado={selecionado} destacados={pintados} trajeto={trajeto} onSelecionar={onSelecionar ? selecionar : undefined} />
      </Suspense>}
      {!erro && pronta && setor && modo === "simples" && simples && <MapaSeparacao obstaculos={simples.obstaculos} trecho={trajeto ?? []} marcas={simples.marcas} descricao={`${titulo}. ${descricao}`} selecionaveis={selecionaveis} onSelecionar={onSelecionar ? selecionar : undefined} />}
  </div>;
}

/** The same map in a window, opened on request (phones and screens without room for a fixed map). */
export function Mapa3DSeparacao({ onFechar, ...mapa }: Props) {
  return <Dialog open={mapa.aberto} onOpenChange={v => { if (!v) onFechar(); }}>
    <DialogContent className="max-h-[92vh] w-[calc(100vw-1rem)] max-w-5xl gap-2 overflow-y-auto p-3 sm:p-4" data-testid="mapa-3d-separacao">
      <DialogHeader className="pr-6 text-left"><DialogTitle className="break-words text-base">{mapa.titulo}</DialogTitle><DialogDescription className="text-xs">{mapa.descricao}</DialogDescription></DialogHeader>
      <MapaSeparacaoConteudo {...mapa} />
    </DialogContent>
  </Dialog>;
}
