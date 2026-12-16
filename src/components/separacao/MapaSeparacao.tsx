import { useMemo, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dentroDoObstaculo, type Obstaculo, type PontoPlanta } from "@/lib/estoque/rotaPicking";

export interface MarcaMapa extends PontoPlanta { rotulo: string; tipo: "destino" | "vaga" | "voce" }
interface Props {
  obstaculos: Obstaculo[];
  /** The walk to show, corner by corner. */
  trecho: PontoPlanta[];
  marcas: MarcaMapa[];
  animar: boolean;
  /** Read by screen readers in place of the drawing. */
  descricao: string;
}
const COR: Record<MarcaMapa["tipo"], string> = { destino: "hsl(var(--primary))", vaga: "hsl(var(--success))", voce: "hsl(var(--foreground))" };
const cantos = (o: Obstaculo): PontoPlanta[] => {
  const c = Math.cos(o.angulo), s = Math.sin(o.angulo);
  return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => ({ x: o.x + a * o.meiaLargura * c + b * o.meiaProfundidade * s, z: o.z - a * o.meiaLargura * s + b * o.meiaProfundidade * c }));
};

/** Top view of a sector for the picker: racks and floor slots, the walk to the next place and where it ends. Read-only. */
export function MapaSeparacao({ obstaculos, trecho, marcas, animar, descricao }: Props) {
  const [inteiro, setInteiro] = useState(false);
  const caixa = useMemo(() => {
    const foco = [...trecho, ...marcas];
    const pontos = inteiro || !foco.length ? [...obstaculos.flatMap(cantos), ...foco] : foco;
    const margem = inteiro ? 2 : 5;
    const xs = pontos.length ? pontos.map(p => p.x) : [0], zs = pontos.length ? pontos.map(p => p.z) : [0];
    const minX = Math.min(...xs) - margem, minZ = Math.min(...zs) - margem;
    const largura = Math.max(Math.max(...xs) + margem - minX, 8), altura = Math.max(Math.max(...zs) + margem - minZ, 8);
    return { minX, minZ, largura, altura, escala: Math.max(largura, altura) };
  }, [obstaculos, trecho, marcas, inteiro]);
  const u = caixa.escala / 100;
  const caminho = trecho.length > 1 ? `M ${trecho.map(p => `${p.x.toFixed(2)} ${p.z.toFixed(2)}`).join(" L ")}` : "";
  const destino = marcas.find(m => m.tipo === "destino");

  return <div className="relative w-full overflow-hidden rounded-xl border border-border bg-muted/40">
    <svg role="img" aria-label={descricao} viewBox={`${caixa.minX} ${caixa.minZ} ${caixa.largura} ${caixa.altura}`} className="block aspect-[4/3] w-full" preserveAspectRatio="xMidYMid meet">
      {obstaculos.map((o, i) => {
        const alvo = !!destino && dentroDoObstaculo(o, destino);
        return <rect key={i} x={-o.meiaLargura} y={-o.meiaProfundidade} width={o.meiaLargura * 2} height={o.meiaProfundidade * 2} rx={u * 0.4}
          transform={`translate(${o.x} ${o.z}) rotate(${(-o.angulo * 180) / Math.PI})`}
          fill={alvo ? "hsl(var(--primary) / 0.25)" : o.soLaterais ? "hsl(var(--muted-foreground) / 0.35)" : "hsl(var(--muted-foreground) / 0.12)"}
          stroke={alvo ? "hsl(var(--primary))" : "hsl(var(--muted-foreground) / 0.6)"} strokeWidth={u * (alvo ? 0.6 : 0.25)} strokeDasharray={o.soLaterais ? undefined : `${u} ${u}`} />;
      })}
      {caminho && <path d={caminho} fill="none" stroke="hsl(var(--primary))" strokeWidth={u * 1.1} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${u * 2.5} ${u * 2}`}>
        {animar && <animate attributeName="stroke-dashoffset" from={u * 4.5} to="0" dur="0.8s" repeatCount="indefinite" />}
      </path>}
      {caminho && animar && <circle r={u * 1.6} fill="hsl(var(--primary))" stroke="hsl(var(--background))" strokeWidth={u * 0.5}>
        <animateMotion dur={`${Math.min(8, Math.max(2.5, trecho.length * 0.6))}s`} repeatCount="indefinite" path={caminho} />
      </circle>}
      {marcas.map((m, i) => <g key={i}>
        {m.tipo === "destino" && <circle cx={m.x} cy={m.z} r={u * 2.4} fill="hsl(var(--primary) / 0.25)">
          {animar && <animate attributeName="r" values={`${u * 2};${u * 4.5};${u * 2}`} dur="1.4s" repeatCount="indefinite" />}
        </circle>}
        <circle cx={m.x} cy={m.z} r={u * (m.tipo === "voce" ? 1.3 : 1.9)} fill={COR[m.tipo]} stroke="hsl(var(--background))" strokeWidth={u * 0.5} />
        {/* Slot codes go below the slot, on alternating lines, so neighbouring slots and the destination label do not run into each other. */}
        <text x={m.x} y={m.tipo === "vaga" ? m.z + u * (5.6 + 3.8 * (marcas.slice(0, i).filter(x => x.tipo === "vaga").length % 2)) : m.z - u * 3.2} textAnchor="middle" fontSize={u * 3.4} fontWeight={700} fill={COR[m.tipo]} stroke="hsl(var(--background))" strokeWidth={u * 0.9} paintOrder="stroke">{m.rotulo}</text>
      </g>)}
    </svg>
    <Button type="button" variant="secondary" size="sm" className="absolute bottom-2 right-2 h-10 gap-1.5 shadow" onClick={() => setInteiro(v => !v)}>
      {inteiro ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}{inteiro ? "Aproximar" : "Ver o galpão todo"}
    </Button>
  </div>;
}
