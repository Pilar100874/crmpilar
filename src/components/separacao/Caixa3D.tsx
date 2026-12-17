import { useEffect, useRef } from "react";
import { Box, Map as IconeMapa, PanelBottom, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UnidadeColocada } from "@/lib/estoque/arranjoCaixa";
import { desenharCaixa, type CoresCaixa, type UnidadeCena } from "./cenaCaixa";
import { desenharPalete } from "./cenaPalete";

type Vista = "3d" | "cima" | "lado";
const VISTAS: Record<Vista, [number, number]> = { "3d": [0.62, 0.74], cima: [0, Math.PI / 2 - 0.01], lado: [0, 0.16] };
const QUEDA_MS = 520, INTERVALO_MS = 110, ABAS_MS = 900, FITA_MS = 600, ETIQUETA_MS = 350, FECHO_MS = ABAS_MS + FITA_MS + ETIQUETA_MS;
export const TOKENS_ITENS = ["--chart-1", "--info", "--success", "--chart-4", "--chart-5", "--chart-2", "--chart-3", "--wms-reservada"];

/** The volume on the bench as a carton that can be turned: the simulated units drop into their places, and closing the volume folds the flaps, lays the tape and sticks the label. A visual aid only; it never changes the volume. */
export function Caixa3D({ identidade, caixa, unidades, corDoProduto, fechado, rotulo, descricao, tipo = "caixa", detalhe, destaque }: {
  /** Changes when another volume is shown, so nothing animates on the switch. */ identidade: string;
  caixa: { comprimento_cm: number; largura_cm: number; altura_cm: number }; unidades: UnidadeColocada[]; corDoProduto: (produtoId: string) => number;
  fechado: boolean; rotulo?: { titulo: string; subtitulo: string; numero: string }; descricao: string;
  /** "palete" draws the units stacked on a pallet (caixa = base and maximum load height) and closes it with stretch film. */ tipo?: "caixa" | "palete";
  /** Pallet only: the text on a unit and whether it is a closed box. */ detalhe?: (produtoId: string) => { rotulo?: string; caixa?: boolean };
  /** Pallet only: index in `unidades` of the unit of the current assembly step. */ destaque?: number;
}) {
  const tela = useRef<HTMLCanvasElement>(null);
  const dados = useRef({ caixa, unidades, corDoProduto, fechado, rotulo, tipo, detalhe, destaque });
  dados.current = { caixa, unidades, corDoProduto, fechado, rotulo, tipo, detalhe, destaque };
  const estado = useRef({ giro: VISTAS["3d"][0], inclinacao: VISTAS["3d"][1], alvo: null as [number, number] | null, nascimento: new Map<string, number>(), fecho: fechado ? FECHO_MS : 0, identidade, ultimo: 0, quadro: 0, arrasto: null as { x: number; y: number; id: number } | null });
  const pedir = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = tela.current, c = canvas?.getContext("2d");
    if (!canvas || !c) return;
    const e = estado.current, reduzido = window.matchMedia("(prefers-reduced-motion: reduce)");
    let vivo = true;
    function desenhar(agora: number) {
      e.quadro = 0;
      if (!vivo) return;
      const d = dados.current, passo = e.ultimo ? Math.min(64, agora - e.ultimo) : 16;
      e.ultimo = agora;
      const largura = Math.max(1, canvas!.clientWidth), altura = Math.max(1, canvas!.clientHeight), pixel = Math.min(2.5, window.devicePixelRatio || 1);
      if (canvas!.width !== Math.round(largura * pixel) || canvas!.height !== Math.round(altura * pixel)) { canvas!.width = Math.round(largura * pixel); canvas!.height = Math.round(altura * pixel); }
      let animando = false;
      const alvoFecho = d.fechado ? FECHO_MS : 0;
      if (e.fecho !== alvoFecho) {
        e.fecho = reduzido.matches ? alvoFecho : d.fechado ? Math.min(alvoFecho, e.fecho + passo) : Math.max(0, e.fecho - passo * 3);
        animando = e.fecho !== alvoFecho;
      }
      if (e.alvo) {
        const dg = Math.atan2(Math.sin(e.alvo[0] - e.giro), Math.cos(e.alvo[0] - e.giro)), di = e.alvo[1] - e.inclinacao, k = reduzido.matches ? 1 : Math.min(1, passo / 140);
        e.giro += dg * k; e.inclinacao += di * k;
        if (Math.abs(dg) < 0.004 && Math.abs(di) < 0.004) { e.giro = e.alvo[0]; e.inclinacao = e.alvo[1]; e.alvo = null; } else animando = true;
      }
      const contagem = new Map<string, number>();
      const cena: UnidadeCena[] = d.unidades.map((u, indice) => {
        const n = contagem.get(u.produtoId) ?? 0; contagem.set(u.produtoId, n + 1);
        const nasceu = e.nascimento.get(`${u.produtoId}#${n}`) ?? -Infinity, queda = reduzido.matches ? 1 : Math.max(0, Math.min(1, (agora - nasceu) / QUEDA_MS));
        if (queda < 1) animando = true;
        return { ...u, cor: d.corDoProduto(u.produtoId), queda, ...d.detalhe?.(u.produtoId), destaque: indice === d.destaque };
      });
      const estilo = getComputedStyle(canvas!), token = (nome: string, reserva: string) => estilo.getPropertyValue(nome).trim() || reserva;
      const cores: CoresCaixa = { papelao: token("--caixa-papelao", "30 45% 62%"), fita: token("--primary", "25 95% 53%"), fundo: token("--background", "0 0% 100%"), texto: token("--foreground", "222 47% 11%"), suave: token("--muted-foreground", "215 16% 47%"), itens: TOKENS_ITENS.map(t => token(t, "217 91% 60%")) };
      c!.setTransform(pixel, 0, 0, pixel, 0, 0);
      (d.tipo === "palete" ? desenharPalete : desenharCaixa)(c!, largura, altura, { caixa: { c: d.caixa.comprimento_cm, l: d.caixa.largura_cm, a: d.caixa.altura_cm }, unidades: cena, giro: e.giro, inclinacao: e.inclinacao,
        fecho: Math.min(1, e.fecho / ABAS_MS), fita: Math.max(0, Math.min(1, (e.fecho - ABAS_MS) / FITA_MS)), etiqueta: Math.max(0, Math.min(1, (e.fecho - ABAS_MS - FITA_MS) / ETIQUETA_MS)), rotulo: d.rotulo, cores });
      canvas!.dataset.parado = animando ? "nao" : "sim";
      if (animando) pedir.current(); else e.ultimo = 0;
    }
    pedir.current = () => { if (vivo && !e.quadro) { canvas.dataset.parado = "nao"; e.quadro = requestAnimationFrame(desenhar); } };
    const observador = new ResizeObserver(() => pedir.current());
    observador.observe(canvas);
    const tema = new MutationObserver(() => pedir.current());
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-visual-preset"] });
    pedir.current();
    return () => { vivo = false; cancelAnimationFrame(e.quadro); e.quadro = 0; observador.disconnect(); tema.disconnect(); };
  }, []);

  // Units that just entered the volume drop in one after the other; switching volume shows it settled.
  useEffect(() => {
    const e = estado.current, agora = performance.now(), chaves: string[] = [], contagem = new Map<string, number>();
    for (const u of unidades) { const n = contagem.get(u.produtoId) ?? 0; contagem.set(u.produtoId, n + 1); chaves.push(`${u.produtoId}#${n}`); }
    if (e.identidade !== identidade) { e.identidade = identidade; e.nascimento = new Map(chaves.map(k => [k, -Infinity])); e.fecho = fechado ? FECHO_MS : 0; }
    else { let novas = 0; const mapa = new Map<string, number>(); for (const k of chaves) mapa.set(k, e.nascimento.get(k) ?? agora + INTERVALO_MS * novas++); e.nascimento = mapa; }
    pedir.current();
  }, [identidade, unidades, fechado, caixa.comprimento_cm, caixa.largura_cm, caixa.altura_cm, rotulo?.numero, destaque]);

  const olhar = (v: Vista) => { estado.current.alvo = VISTAS[v]; pedir.current(); };
  function repetir() {
    const e = estado.current, agora = performance.now();
    [...e.nascimento.keys()].forEach((k, i) => e.nascimento.set(k, agora + INTERVALO_MS * i));
    if (fechado) e.fecho = 0;
    pedir.current();
  }
  return <div className="min-w-0" data-testid="caixa-3d">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <div className="inline-flex gap-0.5 rounded-lg bg-background/70 p-0.5" role="group" aria-label={tipo === "palete" ? "Como ver o palete" : "Como ver a embalagem"}>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => olhar("3d")}><Box className="mr-1 h-3.5 w-3.5" />3D</Button>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => olhar("cima")}><IconeMapa className="mr-1 h-3.5 w-3.5" />De cima</Button>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => olhar("lado")}><PanelBottom className="mr-1 h-3.5 w-3.5" />De lado</Button>
      </div>
      <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" disabled={!unidades.length} onClick={repetir}><Play className="mr-1 h-3.5 w-3.5" />Ver montagem</Button>
    </div>
    <canvas ref={tela} role="img" aria-label={descricao} className={`block w-full cursor-grab touch-pan-y select-none active:cursor-grabbing ${tipo === "palete" ? "h-64 sm:h-80" : "h-56 sm:h-72"}`}
      onPointerDown={ev => { estado.current.arrasto = { x: ev.clientX, y: ev.clientY, id: ev.pointerId }; estado.current.alvo = null; ev.currentTarget.setPointerCapture(ev.pointerId); }}
      onPointerMove={ev => { const e = estado.current, a = e.arrasto; if (!a || a.id !== ev.pointerId) return;
        e.giro -= (ev.clientX - a.x) * 0.01; if (ev.pointerType !== "touch") e.inclinacao = Math.max(0.08, Math.min(Math.PI / 2 - 0.01, e.inclinacao + (ev.clientY - a.y) * 0.006));
        a.x = ev.clientX; a.y = ev.clientY; pedir.current(); }}
      onPointerUp={() => { estado.current.arrasto = null; }} onPointerCancel={() => { estado.current.arrasto = null; }} />
    <p className="text-center text-[11px] text-muted-foreground">Arraste para girar {tipo === "palete" ? "o palete" : "a embalagem"}.</p>
  </div>;
}
