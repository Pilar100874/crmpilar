import type { VehicleType } from "@/types/vehicle";
import { formatarCubagem, numeroPositivo, volumeVeiculoM3 } from "@/lib/cubagem/calculosCubagem";

interface Props {
  vehicleType: VehicleType;
  comprimentoCm?: number | null;
  larguraCm?: number | null;
  alturaCm?: number | null;
}

const COS30 = 0.866;
const SIN30 = 0.5;

function formatarMedida(cm: number | null): string {
  if (cm === null) return "—";
  if (cm >= 100) {
    return `${(cm / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`;
  }
  return `${Math.round(cm)} cm`;
}

function proporcaoPadrao(tipo: VehicleType): [number, number, number] {
  switch (tipo) {
    case "carro": return [180, 130, 120];
    case "vuc": return [350, 195, 200];
    case "truck": return [700, 240, 250];
    case "carreta": return [1200, 245, 270];
    default: return [400, 200, 210];
  }
}

function proj(x: number, y: number, z: number): [number, number] {
  return [(x - y) * COS30, (x + y) * SIN30 - z];
}

function poly(pts: [number, number][]): string {
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

function caixaFaces(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const topo = poly([
    proj(x0, y0, z1), proj(x1, y0, z1), proj(x1, y1, z1), proj(x0, y1, z1),
  ]);
  const lateral = poly([
    proj(x0, y1, z0), proj(x1, y1, z0), proj(x1, y1, z1), proj(x0, y1, z1),
  ]);
  const frente = poly([
    proj(x1, y0, z0), proj(x1, y1, z0), proj(x1, y1, z1), proj(x1, y0, z1),
  ]);
  return { topo, lateral, frente };
}

export function VeiculoIsoPreview({ vehicleType, comprimentoCm, larguraCm, alturaCm }: Props) {
  const cReal = numeroPositivo(comprimentoCm);
  const lReal = numeroPositivo(larguraCm);
  const aReal = numeroPositivo(alturaCm);
  const temMedidas = cReal !== null && lReal !== null && aReal !== null;
  const volume = volumeVeiculoM3({
    comprimento_interno_cm: cReal,
    largura_interna_cm: lReal,
    altura_interna_cm: aReal,
  });

  const [cBase, lBase, aBase] = temMedidas ? [cReal, lReal, aReal] : proporcaoPadrao(vehicleType);
  // Normaliza dimensões visuais preservando a proporção real do compartimento
  const escala = 96 / Math.max(cBase, lBase * 1.5, aBase * 1.5);
  const L = Math.max(56, Math.min(108, cBase * escala));
  const W = Math.max(26, Math.min(44, lBase * escala * 1.15));
  const H = Math.max(26, Math.min(44, aBase * escala * 1.15));

  const ehCarro = vehicleType === "carro";
  const cabL = ehCarro ? 24 : vehicleType === "carreta" ? 28 : 24;
  const cabGap = vehicleType === "carreta" ? 6 : 2;
  const cabH = ehCarro ? Math.min(H * 0.88, 26) : Math.min(H * 0.86, 34);
  const chassiZ = ehCarro ? 8 : 11;
  const cabX0 = L + cabGap;
  const cabX1 = cabX0 + cabL;

  const bau = caixaFaces(0, L, 0, W, chassiZ, chassiZ + H);
  const cab = caixaFaces(cabX0, cabX1, 2, W - 2, chassiZ - 2, chassiZ + cabH);

  // Para-brisa na face frontal da cabine
  const parabrisa = poly([
    proj(cabX1 + 0.2, 5, chassiZ + cabH * 0.44),
    proj(cabX1 + 0.2, W - 5, chassiZ + cabH * 0.44),
    proj(cabX1 + 0.2, W - 5, chassiZ + cabH * 0.88),
    proj(cabX1 + 0.2, 5, chassiZ + cabH * 0.88),
  ]);
  const janelaLat = poly([
    proj(cabX0 + 4, W - 1.8, chassiZ + cabH * 0.46),
    proj(cabX1 - 3, W - 1.8, chassiZ + cabH * 0.46),
    proj(cabX1 - 3, W - 1.8, chassiZ + cabH * 0.86),
    proj(cabX0 + 4, W - 1.8, chassiZ + cabH * 0.86),
  ]);

  const eixosTraseiros = vehicleType === "carreta"
    ? [L * 0.16, L * 0.28, L * 0.4]
    : vehicleType === "truck"
      ? [L * 0.22, L * 0.36]
      : [L * 0.25];
  const rodasX = [...eixosTraseiros, cabX0 + cabL * 0.56];

  // Cotas posicionadas totalmente fora da silhueta do veículo
  const cotaC1 = proj(0, W + 12, 0);
  const cotaC2 = proj(L, W + 12, 0);
  const cotaCMid: [number, number] = [(cotaC1[0] + cotaC2[0]) / 2, (cotaC1[1] + cotaC2[1]) / 2];

  const cotaL1 = proj(-7, 0, chassiZ + H + 3);
  const cotaL2 = proj(-7, W, chassiZ + H + 3);
  const cotaLMid: [number, number] = [(cotaL1[0] + cotaL2[0]) / 2, (cotaL1[1] + cotaL2[1]) / 2];

  const cotaA1 = proj(0, W + 9, chassiZ);
  const cotaA2 = proj(0, W + 9, chassiZ + H);
  const cotaAMid: [number, number] = [cotaA1[0] - 4, (cotaA1[1] + cotaA2[1]) / 2];

  const sombra = poly([
    proj(-4, -3, 0), proj(cabX1 + 4, -3, 0),
    proj(cabX1 + 4, W + 4, 0), proj(-4, W + 4, 0),
  ]);

  // Auto-enquadramento (bounding box de toda a cena + margem para os textos de cota)
  const extremos: [number, number][] = [
    proj(0, 0, chassiZ + H),
    proj(cabX1, W, 0),
    proj(cabX1, 0, chassiZ + cabH),
    proj(0, W, chassiZ + H),
    cotaC1, cotaC2, cotaL1, cotaL2, cotaA1, cotaA2,
  ];
  const minX = Math.min(...extremos.map(p => p[0])) - 54;
  const maxX = Math.max(...extremos.map(p => p[0])) + 16;
  const minY = Math.min(...extremos.map(p => p[1])) - 18;
  const maxY = Math.max(...extremos.map(p => p[1])) + 20;
  const vb = `${minX.toFixed(1)} ${minY.toFixed(1)} ${(maxX - minX).toFixed(1)} ${(maxY - minY).toFixed(1)}`;

  return (
    <div className="rounded-lg border bg-muted/40 p-2.5 select-none pointer-events-none">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[11px] font-medium text-muted-foreground">Visão isométrica</span>
        <span className="text-xs font-semibold text-primary tabular-nums">
          {volume !== null ? formatarCubagem(volume) : "Sem cubagem"}
        </span>
      </div>

      <svg viewBox={vb} className="w-full h-36 block" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Desenho isométrico do veículo com medidas e cubagem">
        {/* Sombra no piso */}
        <polygon points={sombra} className="fill-foreground/5" />

        {/* Chassi inferior */}
        <polygon
          points={poly([
            proj(2, W, 5), proj(cabX1 - 2, W, 5),
            proj(cabX1 - 2, W, chassiZ), proj(2, W, chassiZ),
          ])}
          className="fill-muted-foreground/30"
        />

        {/* Baú / Compartimento de carga */}
        <polygon
          points={bau.topo}
          className={temMedidas ? "fill-primary/25 stroke-primary" : "fill-muted-foreground/15 stroke-muted-foreground/50"}
          strokeWidth="1.2"
          strokeDasharray={temMedidas ? undefined : "3 2"}
        />
        <polygon
          points={bau.lateral}
          className={temMedidas ? "fill-primary/15 stroke-primary" : "fill-muted-foreground/10 stroke-muted-foreground/50"}
          strokeWidth="1.2"
          strokeDasharray={temMedidas ? undefined : "3 2"}
        />
        <polygon
          points={bau.frente}
          className={temMedidas ? "fill-primary/35 stroke-primary" : "fill-muted-foreground/20 stroke-muted-foreground/50"}
          strokeWidth="1.2"
          strokeDasharray={temMedidas ? undefined : "3 2"}
        />

        {/* Cabine */}
        <polygon points={cab.topo} className="fill-muted-foreground/25 stroke-foreground/45" strokeWidth="1" />
        <polygon points={cab.lateral} className="fill-muted-foreground/20 stroke-foreground/45" strokeWidth="1" />
        <polygon points={cab.frente} className="fill-muted-foreground/35 stroke-foreground/45" strokeWidth="1" />
        <polygon points={parabrisa} className="fill-sky-400/35 stroke-foreground/40" strokeWidth="0.8" />
        <polygon points={janelaLat} className="fill-sky-400/25 stroke-foreground/35" strokeWidth="0.7" />

        {/* Rodas */}
        {rodasX.map((rx, idx) => {
          const [cx, cy] = proj(rx, W, 5);
          return (
            <g key={idx}>
              <ellipse cx={cx} cy={cy} rx={5.2} ry={6.4} transform={`rotate(-18 ${cx} ${cy})`} className="fill-foreground/75" />
              <ellipse cx={cx} cy={cy} rx={2.2} ry={2.7} transform={`rotate(-18 ${cx} ${cy})`} className="fill-background/80" />
            </g>
          );
        })}

        {/* Linhas de cota (C, L, A) */}
        <g className="stroke-muted-foreground/75" strokeWidth="0.9">
          <line x1={cotaC1[0]} y1={cotaC1[1]} x2={cotaC2[0]} y2={cotaC2[1]} />
          <line x1={cotaL1[0]} y1={cotaL1[1]} x2={cotaL2[0]} y2={cotaL2[1]} />
          <line x1={cotaA1[0]} y1={cotaA1[1]} x2={cotaA2[0]} y2={cotaA2[1]} />
        </g>

        {/* Rótulos das cotas no desenho */}
        <text x={cotaCMid[0] - 8} y={cotaCMid[1] + 12} textAnchor="end" className="fill-foreground text-[9.5px] font-medium">
          C: {formatarMedida(cReal)}
        </text>
        <text x={cotaLMid[0] - 5} y={cotaLMid[1] - 4} textAnchor="end" className="fill-foreground text-[9.5px] font-medium">
          L: {formatarMedida(lReal)}
        </text>
        <text x={cotaAMid[0] - 3} y={cotaAMid[1] + 3} textAnchor="end" className="fill-foreground text-[9.5px] font-medium">
          A: {formatarMedida(aReal)}
        </text>
      </svg>

      <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-border/60 text-center text-[11px]">
        <div>
          <span className="text-muted-foreground block text-[10px]">Comp.</span>
          <span className="font-medium tabular-nums">{formatarMedida(cReal)}</span>
        </div>
        <div>
          <span className="text-muted-foreground block text-[10px]">Larg.</span>
          <span className="font-medium tabular-nums">{formatarMedida(lReal)}</span>
        </div>
        <div>
          <span className="text-muted-foreground block text-[10px]">Alt.</span>
          <span className="font-medium tabular-nums">{formatarMedida(aReal)}</span>
        </div>
      </div>
    </div>
  );
}