import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Edges, Text } from "@react-three/drei";
import { Color, Group, InstancedMesh, Object3D } from "three";
import { obterTexturaPbr } from "@/lib/cubagem/texturasPbr";
import { calcularPosicoesEspera, progressoVolumeAnimado, resolverCorModo } from "@/lib/cubagem/coresModos";
import type { PosicaoCarga } from "@/lib/cubagem/planejamentoCarga";
import type { ModoVisualizacao3D, TipoMercadoria3D } from "@/lib/cubagem/simuladorStore";
import { inferirTipoMercadoria } from "@/lib/cubagem/planejamentoCarga";

export interface PecaMercadoriaProps {
  tipo: TipoMercadoria3D;
  w: number;
  h: number;
  d: number;
  corSobrescrita?: string | null;
  selecionado?: boolean;
  modoTecnico?: boolean;
  sequencia?: number;
  mostrarNumero?: boolean;
  eixoCilindro?: "y" | "x" | "z";
}

/**
 * Resolve o eixo real de um cilindro ('x', 'y' ou 'z').
 * Mesmo em planejamentos salvos antigos sem `eixoCilindro`, infere pelas dimensões
 * (as duas dimensões iguais formam a seção circular; a diferente é o comprimento do cilindro).
 */
export function resolverEixoCilindro(
  p: Pick<PosicaoCarga, "eixoCilindro" | "largura" | "altura" | "comprimento">,
): "x" | "y" | "z" {
  if (p.eixoCilindro === "x" || p.eixoCilindro === "y" || p.eixoCilindro === "z") {
    return p.eixoCilindro;
  }
  const diffXY = Math.abs(p.largura - p.altura);
  const diffYZ = Math.abs(p.altura - p.comprimento);
  const diffXZ = Math.abs(p.largura - p.comprimento);
  if (diffYZ <= 0.5 && diffXY > 0.5) return "x";
  if (diffXY <= 0.5 && diffYZ > 0.5) return "z";
  if (diffXZ <= 0.5) return "y";
  return "y";
}

/**
 * Representação 3D detalhada em escala física real para cada uma das 10 famílias de mercadorias.
 * Não deforma dimensões externas: toda geometria respeita exatamente (w, h, d).
 */
export function PecaMercadoria3D({
  tipo,
  w,
  h,
  d,
  corSobrescrita = null,
  selecionado = false,
  modoTecnico = false,
  sequencia,
  mostrarNumero = false,
  eixoCilindro = "y",
}: PecaMercadoriaProps) {
  const papelao = useMemo(() => obterTexturaPbr("papelao"), []);
  const industrial = useMemo(() => obterTexturaPbr("industrial"), []);
  const madeira = useMemo(() => obterTexturaPbr("madeira"), []);
  const sacaria = useMemo(() => obterTexturaPbr("sacaria"), []);

  const corAtiva = selecionado ? "#a3e635" : corSobrescrita;
  const usarTextura = !corAtiva && !modoTecnico;

  const renderizarCorpo = () => {
    if (tipo === "tambor" || tipo === "bobina") {
      const comprimentoCil = eixoCilindro === "x" ? w : eixoCilindro === "z" ? d : h;
      const raio = eixoCilindro === "x"
        ? Math.min(h, d) / 2
        : eixoCilindro === "z"
          ? Math.min(w, h) / 2
          : Math.min(w, d) / 2;
      const rotacaoCil: [number, number, number] = eixoCilindro === "x"
        ? [0, 0, Math.PI / 2]
        : eixoCilindro === "z"
          ? [Math.PI / 2, 0, 0]
          : [0, 0, 0];
      const corPadrao = tipo === "tambor" ? "#1d4ed8" : "#64748b";
      return (
        <group rotation={rotacaoCil}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[raio, raio, comprimentoCil, 28]} />
            <meshStandardMaterial
              color={corAtiva || corPadrao}
              roughness={tipo === "tambor" ? 0.36 : 0.48}
              metalness={tipo === "tambor" ? 0.65 : 0.42}
            />
            {modoTecnico && <Edges color="#94a3b8" />}
          </mesh>
          {tipo === "tambor" ? (
            [-comprimentoCil * 0.3, 0, comprimentoCil * 0.3].map((y) => (
              <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[raio * 1.005, Math.max(raio * 0.035, 0.008), 8, 28]} />
                <meshStandardMaterial color="#0f172a" roughness={0.45} metalness={0.75} />
              </mesh>
            ))
          ) : (
            <>
              {[-comprimentoCil * 0.46, comprimentoCil * 0.46].map((y) => (
                <mesh key={y} position={[0, y, 0]}>
                  <cylinderGeometry args={[raio * 1.01, raio * 1.01, Math.min(comprimentoCil * 0.08, 0.06), 28]} />
                  <meshStandardMaterial color="#b4834b" roughness={0.82} />
                </mesh>
              ))}
              <mesh>
                <cylinderGeometry args={[raio * 0.28, raio * 0.28, comprimentoCil * 1.01, 18]} />
                <meshStandardMaterial color="#1e293b" roughness={0.7} />
              </mesh>
            </>
          )}
        </group>
      );
    }

    if (tipo === "palete" || tipo === "palete_stretch") {
      const baseH = Math.min(h * 0.14, 0.16);
      const cargaH = Math.max(h - baseH, 0.05);
      return (
        <group>
          {/* Base do palete de madeira */}
          <group position={[0, -h / 2 + baseH / 2, 0]}>
            {[-0.38, 0, 0.38].map((fx) => (
              <mesh key={fx} position={[w * fx, -baseH * 0.15, 0]} castShadow receiveShadow>
                <boxGeometry args={[w * 0.14, baseH * 0.65, d]} />
                <meshStandardMaterial map={madeira.map} color="#9c7044" roughness={0.9} />
              </mesh>
            ))}
            <mesh position={[0, baseH * 0.34, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, baseH * 0.28, d]} />
              <meshStandardMaterial map={madeira.map} color="#b08252" roughness={0.88} />
            </mesh>
          </group>
          {/* Carga sobre o palete */}
          <mesh position={[0, baseH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.96, cargaH, d * 0.96]} />
            <meshStandardMaterial
              map={usarTextura ? papelao.map : undefined}
              bumpMap={usarTextura ? papelao.bumpMap : undefined}
              bumpScale={0.01}
              color={corAtiva || (usarTextura ? "#d2b086" : "#475569")}
              roughness={0.8}
            />
            {modoTecnico && <Edges color="#e2e8f0" />}
          </mesh>
          {/* Filme stretch translúcido */}
          {tipo === "palete_stretch" && !modoTecnico && (
            <mesh position={[0, baseH / 2, 0]}>
              <boxGeometry args={[w * 0.99, cargaH * 0.96, d * 0.99]} />
              <meshPhysicalMaterial
                color="#f8fafc"
                roughness={0.14}
                metalness={0.05}
                transparent
                opacity={0.28}
                clearcoat={0.8}
                depthWrite={false}
              />
            </mesh>
          )}
        </group>
      );
    }

    if (tipo === "engradado") {
      return (
        <group>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={corAtiva || "#15803d"} roughness={0.55} metalness={0.08} />
            <Edges color={corAtiva ? "#f8fafc" : "#052e16"} />
          </mesh>
          {/* Nervuras laterais */}
          <mesh position={[0, h * 0.36, 0]}>
            <boxGeometry args={[w * 1.01, Math.min(h * 0.14, 0.06), d * 1.01]} />
            <meshStandardMaterial color={corAtiva || "#166534"} roughness={0.5} />
          </mesh>
        </group>
      );
    }

    if (tipo === "fardo") {
      return (
        <group>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial
              map={usarTextura ? sacaria.map : undefined}
              color={corAtiva || "#a8a29e"}
              roughness={0.92}
            />
            {modoTecnico && <Edges color="#e2e8f0" />}
          </mesh>
          {/* Cintas de amarração */}
          {[-w * 0.26, w * 0.26].map((x) => (
            <mesh key={x} position={[x, 0, 0]}>
              <boxGeometry args={[Math.max(w * 0.04, 0.015), h * 1.01, d * 1.01]} />
              <meshStandardMaterial color="#1e293b" roughness={0.45} metalness={0.4} />
            </mesh>
          ))}
        </group>
      );
    }

    if (tipo === "sacaria") {
      const camadas = Math.max(2, Math.min(4, Math.round(h / 0.25)));
      const altCamada = h / camadas;
      return (
        <group>
          {Array.from({ length: camadas }).map((_, i) => (
            <mesh key={i} position={[0, -h / 2 + altCamada * (i + 0.5), 0]} castShadow receiveShadow>
              <boxGeometry args={[w * (0.98 - (i % 2) * 0.02), altCamada * 0.92, d * 0.98]} />
              <meshStandardMaterial
                map={usarTextura ? sacaria.map : undefined}
                bumpMap={usarTextura ? sacaria.bumpMap : undefined}
                bumpScale={0.012}
                color={corAtiva || "#e2ddd0"}
                roughness={0.9}
              />
              {modoTecnico && <Edges color="#e2e8f0" />}
            </mesh>
          ))}
        </group>
      );
    }

    // caixa_papelao | caixa_madeira | embalagem_industrial
    const tex = tipo === "caixa_madeira" ? madeira : tipo === "embalagem_industrial" ? industrial : papelao;
    return (
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial
          map={usarTextura ? tex.map : undefined}
          bumpMap={usarTextura ? tex.bumpMap : undefined}
          bumpScale={0.012}
          color={corAtiva || "#ffffff"}
          roughness={tipo === "embalagem_industrial" ? 0.52 : 0.82}
          metalness={tipo === "embalagem_industrial" ? 0.12 : 0.02}
        />
        {(modoTecnico || selecionado) && <Edges color={selecionado ? "#ffffff" : "#94a3b8"} />}
      </mesh>
    );
  };

  return (
    <group>
      {renderizarCorpo()}
      {mostrarNumero && sequencia !== undefined && (
        <Text
          position={[0, h / 2 + 0.03, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={Math.max(0.12, Math.min(w, d) * 0.34)}
          color="#f8fafc"
          outlineWidth={0.015}
          outlineColor="#0b0d10"
          anchorX="center"
          anchorY="middle"
        >
          {`#${sequencia}`}
        </Text>
      )}
    </group>
  );
}

interface CargaAnimadaProps {
  posicoes: PosicaoCarga[];
  bauLargura: number;
  bauComprimento: number;
  pisoY: number;
  escala: number;
  modoVisualizacao: ModoVisualizacao3D;
  selecionado?: string;
  progressoRef: React.MutableRefObject<number>;
  onSelecionar?: (linhaId: string) => void;
  offsetX?: number;
  planoCorteAtivo?: boolean;
  planoCorte?: number;
  entregaDestacada?: number | null;
  idsDescarregados?: string[];
}

/**
 * Renderiza todos os volumes de uma carga com suporte a:
 * - Estado inicial organizado fora do veículo no piso do galpão
 * - Animação suave de entrada por etapa (interpolação cúbica)
 * - InstancedMesh automático acima de 80 volumes repetidos para manter 60fps
 */
export function CargaAnimada3D({
  posicoes,
  bauLargura,
  bauComprimento,
  pisoY,
  escala,
  modoVisualizacao,
  selecionado,
  progressoRef,
  onSelecionar,
  offsetX = 0,
  planoCorteAtivo = false,
  planoCorte = 100,
  entregaDestacada = null,
  idsDescarregados = [],
}: CargaAnimadaProps) {
  const usarInstancing = posicoes.length > 80;
  const refsGrupos = useRef<(Group | null)[]>([]);
  const instCaixasRef = useRef<InstancedMesh>(null);
  const instCilindrosRef = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const papelao = useMemo(() => obterTexturaPbr("papelao"), []);
  const descarregadosSet = useMemo(() => new Set(idsDescarregados), [idsDescarregados]);
  const zLimiteCorteCm = planoCorteAtivo ? (bauComprimento / Math.max(escala, 0.0001)) * (planoCorte / 100) : Infinity;

  const [minPeso, maxPeso] = useMemo(() => {
    if (!posicoes.length) return [0, 1];
    let min = Infinity;
    let max = -Infinity;
    for (const p of posicoes) {
      if (p.peso < min) min = p.peso;
      if (p.peso > max) max = p.peso;
    }
    return [min, max];
  }, [posicoes]);

  const posicoesEspera = useMemo(
    () => calcularPosicoesEspera(posicoes, bauLargura, bauComprimento, escala),
    [posicoes, bauLargura, bauComprimento, escala],
  );

  const gruposInst = useMemo(
    () => ({
      caixas: posicoes.map((p, idx) => ({ p, idx })).filter((item) => item.p.formato !== "cilindrico"),
      cilindros: posicoes.map((p, idx) => ({ p, idx })).filter((item) => item.p.formato === "cilindrico"),
    }),
    [posicoes],
  );

  // Atualiza cores das instâncias quando o modo muda
  useEffect(() => {
    if (!usarInstancing) return;
    const aplicarCor = (mesh: InstancedMesh | null, lista: { p: PosicaoCarga; idx: number }[]) => {
      if (!mesh) return;
      lista.forEach(({ p }, i) => {
        const corModo = resolverCorModo(p, modoVisualizacao, minPeso, maxPeso);
        const ordemP = Math.max(1, Math.round(Number(p.ordemEntrega) || 1));
        const esmaecido =
          modoVisualizacao === "sequencia" && entregaDestacada !== null && ordemP !== entregaDestacada;
        const corFinal = p.linhaId === selecionado
          ? "#a3e635"
          : esmaecido
            ? "#1e293b"
            : corModo ?? "#c49a6c";
        mesh.setColorAt(i, new Color(corFinal));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    aplicarCor(instCaixasRef.current, gruposInst.caixas);
    aplicarCor(instCilindrosRef.current, gruposInst.cilindros);
  }, [usarInstancing, gruposInst, modoVisualizacao, minPeso, maxPeso, selecionado, entregaDestacada]);

  useFrame(() => {
    const progGlobal = progressoRef.current;
    const total = posicoes.length;
    if (total === 0) return;

    if (usarInstancing) {
      const atualizarMesh = (mesh: InstancedMesh | null, lista: { p: PosicaoCarga; idx: number }[]) => {
        if (!mesh) return;
        for (let i = 0; i < lista.length; i++) {
          const { p, idx } = lista[i]!;
          const oculto =
            descarregadosSet.has(p.id) || (planoCorteAtivo && p.z + p.comprimento * 0.15 > zLimiteCorteCm);
          if (oculto) {
            dummy.position.set(0, -100, 0);
            dummy.scale.set(0, 0, 0);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
            continue;
          }
          const t = progressoVolumeAnimado(idx, total, progGlobal);
          const espera = posicoesEspera[idx]!;
          const fx = (p.x + p.largura / 2) * escala - bauLargura / 2;
          const fy = pisoY + (p.y + p.altura / 2) * escala + 0.005;
          const fz = (p.z + p.comprimento / 2) * escala - bauComprimento / 2;
          const arcoY = Math.sin(t * Math.PI) * 0.55;
          dummy.position.set(
            offsetX + espera.x + (fx - espera.x) * t,
            espera.y + (fy - espera.y) * t + arcoY,
            espera.z + (fz - espera.z) * t,
          );
          if (p.formato === "cilindrico") {
            const eixo = resolverEixoCilindro(p);
            const giroVoo = Math.sin(t * Math.PI) * 0.08;
            if (eixo === "x") {
              dummy.rotation.set(0, giroVoo, Math.PI / 2);
              const diam = Math.min(p.altura, p.comprimento) * escala * 0.985;
              dummy.scale.set(diam, p.largura * escala * 0.992, diam);
            } else if (eixo === "z") {
              dummy.rotation.set(Math.PI / 2, giroVoo, 0);
              const diam = Math.min(p.largura, p.altura) * escala * 0.985;
              dummy.scale.set(diam, p.comprimento * escala * 0.992, diam);
            } else {
              dummy.rotation.set(0, giroVoo, 0);
              const diam = Math.min(p.largura, p.comprimento) * escala * 0.985;
              dummy.scale.set(diam, p.altura * escala * 0.992, diam);
            }
          } else {
            dummy.rotation.set(0, Math.sin(t * Math.PI) * 0.08, 0);
            dummy.scale.set(p.largura * escala * 0.985, p.altura * escala * 0.992, p.comprimento * escala * 0.985);
          }
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      };
      atualizarMesh(instCaixasRef.current, gruposInst.caixas);
      atualizarMesh(instCilindrosRef.current, gruposInst.cilindros);
      return;
    }

    for (let idx = 0; idx < total; idx++) {
      const grupo = refsGrupos.current[idx];
      if (!grupo) continue;
      const p = posicoes[idx]!;
      const oculto =
        descarregadosSet.has(p.id) || (planoCorteAtivo && p.z + p.comprimento * 0.15 > zLimiteCorteCm);
      grupo.visible = !oculto;
      if (oculto) continue;
      const espera = posicoesEspera[idx]!;
      const t = progressoVolumeAnimado(idx, total, progGlobal);
      const fx = (p.x + p.largura / 2) * escala - bauLargura / 2;
      const fy = pisoY + (p.y + p.altura / 2) * escala + 0.005;
      const fz = (p.z + p.comprimento / 2) * escala - bauComprimento / 2;
      const arcoY = Math.sin(t * Math.PI) * 0.55;
      grupo.position.set(
        offsetX + espera.x + (fx - espera.x) * t,
        espera.y + (fy - espera.y) * t + arcoY,
        espera.z + (fz - espera.z) * t,
      );
      grupo.rotation.y = Math.sin(t * Math.PI) * 0.08;
    }
  });

  if (usarInstancing) {
    return (
      <group>
        {gruposInst.caixas.length > 0 && (
          <instancedMesh
            key={`inst-c-${gruposInst.caixas.length}`}
            ref={instCaixasRef}
            args={[undefined, undefined, gruposInst.caixas.length]}
            castShadow
            receiveShadow
            onClick={(e) => {
              e.stopPropagation();
              const item = e.instanceId !== undefined ? gruposInst.caixas[e.instanceId] : undefined;
              if (item) onSelecionar?.(item.p.linhaId);
            }}
          >
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial
              map={modoVisualizacao === "realista" || modoVisualizacao === "raiox" ? papelao.map : undefined}
              roughness={0.78}
            />
          </instancedMesh>
        )}
        {gruposInst.cilindros.length > 0 && (
          <instancedMesh
            key={`inst-cil-${gruposInst.cilindros.length}`}
            ref={instCilindrosRef}
            args={[undefined, undefined, gruposInst.cilindros.length]}
            castShadow
            receiveShadow
            onClick={(e) => {
              e.stopPropagation();
              const item = e.instanceId !== undefined ? gruposInst.cilindros[e.instanceId] : undefined;
              if (item) onSelecionar?.(item.p.linhaId);
            }}
          >
            <cylinderGeometry args={[0.5, 0.5, 1, 24]} />
            <meshStandardMaterial roughness={0.45} metalness={0.5} />
          </instancedMesh>
        )}
      </group>
    );
  }

  return (
    <group>
      {posicoes.map((p, idx) => {
        const corModo = resolverCorModo(p, modoVisualizacao, minPeso, maxPeso);
        const ordemP = Math.max(1, Math.round(Number(p.ordemEntrega) || 1));
        const esmaecido =
          modoVisualizacao === "sequencia" && entregaDestacada !== null && ordemP !== entregaDestacada;
        const corEfetiva = esmaecido ? "#1e293b" : corModo;
        const tipo = inferirTipoMercadoria(p.formato, p.tipo, p.embalagem);
        const espera = posicoesEspera[idx]!;
        return (
          <group
            key={p.id}
            ref={(el) => {
              refsGrupos.current[idx] = el;
            }}
            position={[offsetX + espera.x, espera.y, espera.z]}
            onClick={(e) => {
              e.stopPropagation();
              onSelecionar?.(p.linhaId);
            }}
          >
            <PecaMercadoria3D
              tipo={tipo}
              w={p.largura * escala * 0.985}
              h={p.altura * escala * 0.992}
              d={p.comprimento * escala * 0.985}
              corSobrescrita={corEfetiva}
              selecionado={p.linhaId === selecionado}
              modoTecnico={modoVisualizacao === "tecnico"}
              sequencia={p.sequencia ?? idx + 1}
              mostrarNumero={modoVisualizacao === "sequencia" && !esmaecido}
              eixoCilindro={p.formato === "cilindrico" ? resolverEixoCilindro(p) : "y"}
            />
          </group>
        );
      })}
    </group>
  );
}