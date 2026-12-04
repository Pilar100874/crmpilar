import { useMemo } from "react";
import { ExtrudeGeometry, Shape } from "three";

interface CabineFrente3DProps {
  largura: number;
  altura: number;
  comprimento: number;
  alturaBau: number;
  ehCarreta: boolean;
  posicao: [number, number, number];
}

export function CabineFrente3D({
  largura: w,
  altura: h,
  comprimento: c,
  alturaBau,
  ehCarreta,
  posicao,
}: CabineFrente3DProps) {
  const corPintura = ehCarreta ? "#1f242d" : "#e4e8ee";
  const corSecundaria = ehCarreta ? "#14181f" : "#222730";
  const corCromo = "#d8e0ea";
  const corGrade = "#11151b";

  // Ângulo real do para-brisa baseado no perfil lateral da cabine
  const zBaseVidro = -c * 0.49;
  const zTopoVidro = -c * 0.35;
  const yBaseVidro = h * 0.49;
  const yTopoVidro = h * 0.9;
  const angParabrisa = Math.atan2(zTopoVidro - zBaseVidro, yTopoVidro - yBaseVidro);
  const alturaVidro = Math.hypot(zTopoVidro - zBaseVidro, yTopoVidro - yBaseVidro) * 0.86;
  const yCentroVidro = (yBaseVidro + yTopoVidro) / 2;
  const zCentroVidro = (zBaseVidro + zTopoVidro) / 2 - 0.048;

  // Corpo principal esculpido da cabine (perfil lateral extrudado em X com chanfro suave)
  const corpoGeo = useMemo(() => {
    const s = new Shape();
    // u = -z_world (+c/2 = frente, -c/2 = traseira), v = y_world
    s.moveTo(-c * 0.47, 0.08);
    s.lineTo(c * 0.47, 0.08);
    s.lineTo(c * 0.49, h * 0.49);
    s.lineTo(c * 0.35, h * 0.9);
    s.quadraticCurveTo(c * 0.3, h * 0.99, c * 0.16, h * 1.0);
    s.lineTo(-c * 0.42, h * 1.0);
    s.quadraticCurveTo(-c * 0.47, h * 0.99, -c * 0.47, h * 0.92);
    s.closePath();

    const depth = Math.max(0.4, w - 0.1);
    const geo = new ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.045,
      bevelSegments: 4,
    });
    geo.translate(0, 0, -depth / 2);
    geo.rotateY(Math.PI / 2);
    return geo;
  }, [w, h, c]);

  // Defletor aerodinâmico curvo no teto conectando a cabine à altura do baú
  const alturaDefletor = Math.max(0.24, Math.min(0.62, alturaBau - h + 0.18));
  const defletorGeo = useMemo(() => {
    const s = new Shape();
    s.moveTo(-c * 0.44, 0);
    s.lineTo(c * 0.22, 0);
    s.quadraticCurveTo(-c * 0.05, alturaDefletor * 0.72, -c * 0.44, alturaDefletor);
    s.closePath();

    const depth = Math.max(0.3, w * 0.86);
    const geo = new ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
    geo.translate(0, 0, -depth / 2);
    geo.rotateY(Math.PI / 2);
    return geo;
  }, [w, c, alturaDefletor]);

  // Arco de roda dianteiro (para-lama curvado)
  const paralamaGeo = useMemo(() => {
    const s = new Shape();
    const rExt = 0.47;
    const rInt = 0.39;
    s.absarc(0, 0, rExt, 0.08, Math.PI - 0.08, false);
    s.absarc(0, 0, rInt, Math.PI - 0.08, 0.08, true);
    s.closePath();
    const geo = new ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false });
    geo.translate(0, 0, -0.06);
    geo.rotateY(Math.PI / 2);
    return geo;
  }, []);

  const luzesTetoX = [-w * 0.32, -w * 0.14, 0, w * 0.14, w * 0.32];
  const barrasGradeY = [0.22, 0.11, 0, -0.11, -0.22];

  return (
    <group position={posicao}>
      {/* Corpo esculpido da cabine */}
      <mesh geometry={corpoGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={corPintura}
          roughness={0.22}
          metalness={0.28}
          clearcoat={0.85}
          clearcoatRoughness={0.14}
        />
      </mesh>

      {/* Defletor aerodinâmico superior */}
      <mesh geometry={defletorGeo} position={[0, h * 0.99, 0]} castShadow>
        <meshPhysicalMaterial
          color={corPintura}
          roughness={0.25}
          metalness={0.24}
          clearcoat={0.75}
          clearcoatRoughness={0.18}
        />
      </mesh>

      {/* Carenagens laterais traseiras (defletores de vento entre cabine e baú) */}
      {[-1, 1].map((lado) => (
        <mesh key={lado} position={[lado * (w * 0.475), h * 0.51, c * 0.51]} castShadow>
          <boxGeometry args={[0.04, h * 0.82, 0.14]} />
          <meshPhysicalMaterial color={corPintura} roughness={0.25} metalness={0.26} clearcoat={0.7} />
        </mesh>
      ))}

      {/* Para-brisa panorâmico inclinado com moldura preta e limpadores */}
      <group position={[0, yCentroVidro, zCentroVidro]} rotation={[angParabrisa, 0, 0]}>
        {/* Moldura de borracha */}
        <mesh position={[0, 0, 0.008]}>
          <boxGeometry args={[w * 0.89, alturaVidro + 0.055, 0.024]} />
          <meshStandardMaterial color="#0e1218" roughness={0.75} metalness={0.15} />
        </mesh>
        {/* Vidro fumê reflexivo */}
        <mesh position={[0, 0, -0.006]}>
          <boxGeometry args={[w * 0.84, alturaVidro, 0.022]} />
          <meshPhysicalMaterial color="#121c2b" roughness={0.07} metalness={0.45} clearcoat={1} clearcoatRoughness={0.06} />
        </mesh>
        {/* Limpadores articulados na base do vidro */}
        {[-w * 0.19, w * 0.17].map((wx, i) => (
          <group key={i} position={[wx, -alturaVidro * 0.41, -0.022]}>
            <mesh position={[0.06, 0.02, 0]} rotation={[0, 0, 0.16]}>
              <boxGeometry args={[0.38, 0.018, 0.014]} />
              <meshStandardMaterial color="#12151b" roughness={0.55} />
            </mesh>
            <mesh position={[-0.08, -0.02, 0.004]} rotation={[0, 0, 0.52]}>
              <boxGeometry args={[0.14, 0.014, 0.012]} />
              <meshStandardMaterial color="#181c22" roughness={0.5} metalness={0.5} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Quebra-sol externo fumê + 5 luzes delimitadoras âmbar LED */}
      <group position={[0, h * 0.905, zTopoVidro - 0.055]} rotation={[0.22, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[w * 0.88, 0.095, 0.11]} />
          <meshPhysicalMaterial color="#10151e" roughness={0.18} metalness={0.35} clearcoat={0.9} />
        </mesh>
        <mesh position={[0, 0.052, 0.008]}>
          <boxGeometry args={[w * 0.86, 0.014, 0.095]} />
          <meshStandardMaterial color={corCromo} roughness={0.22} metalness={0.88} />
        </mesh>
        {luzesTetoX.map((lx, i) => (
          <mesh key={i} position={[lx, 0.005, -0.058]}>
            <boxGeometry args={[0.055, 0.024, 0.012]} />
            <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.1} roughness={0.15} />
          </mesh>
        ))}
      </group>

      {/* Grade frontal moderna em camadas + aletas + emblema + defletores de canto */}
      <group position={[0, h * 0.34, -c * 0.512]}>
        {/* Painel principal escuro da grade */}
        <mesh>
          <boxGeometry args={[w * 0.74, h * 0.34, 0.04]} />
          <meshStandardMaterial color={corGrade} roughness={0.58} metalness={0.35} />
        </mesh>
        {/* Moldura perimetral chanfrada em alumínio acetinado */}
        <mesh position={[0, h * 0.172, -0.014]}>
          <boxGeometry args={[w * 0.76, 0.026, 0.025]} />
          <meshStandardMaterial color={corCromo} roughness={0.22} metalness={0.9} />
        </mesh>
        <mesh position={[0, -h * 0.172, -0.014]}>
          <boxGeometry args={[w * 0.68, 0.022, 0.022]} />
          <meshStandardMaterial color="#64748b" roughness={0.32} metalness={0.82} />
        </mesh>
        {/* Aletas horizontais com destaque metálico */}
        {barrasGradeY.map((gy, i) => {
          const larguraBarra = w * (0.7 - Math.abs(gy) * 0.25);
          return (
            <group key={i} position={[0, gy * h * 0.65, -0.022]}>
              <mesh>
                <boxGeometry args={[larguraBarra, 0.028, 0.022]} />
                <meshStandardMaterial color="#272e38" roughness={0.38} metalness={0.65} />
              </mesh>
              <mesh position={[0, 0.01, -0.012]}>
                <boxGeometry args={[larguraBarra * 0.96, 0.008, 0.006]} />
                <meshStandardMaterial color={corCromo} roughness={0.2} metalness={0.92} />
              </mesh>
            </group>
          );
        })}
        {/* Emblema metálico central */}
        <group position={[0, h * 0.105, -0.036]}>
          <mesh>
            <boxGeometry args={[0.24, 0.075, 0.018]} />
            <meshStandardMaterial color="#0f131a" roughness={0.3} metalness={0.6} />
          </mesh>
          <mesh position={[0, 0, -0.01]}>
            <boxGeometry args={[0.18, 0.032, 0.008]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.16} metalness={0.95} />
          </mesh>
        </group>
        {/* Defletores aerodinâmicos laterais (fendas nos cantos da frente) */}
        {[-1, 1].map((lado) => (
          <group key={lado} position={[lado * (w * 0.435), 0.01, 0.008]}>
            {[-0.08, 0, 0.08].map((sy, idx) => (
              <mesh key={idx} position={[0, sy, -0.018]}>
                <boxGeometry args={[0.095, 0.03, 0.02]} />
                <meshStandardMaterial color="#0c1016" roughness={0.72} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Para-choque dianteiro esculpido, tomada de ar inferior, placa e faróis LED */}
      <group position={[0, 0.08, -c * 0.505]}>
        {/* Corpo central do para-choque */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[w * 0.96, 0.3, 0.16]} />
          <meshPhysicalMaterial color={corSecundaria} roughness={0.38} metalness={0.32} clearcoat={0.45} />
        </mesh>
        {/* Cantos envolventes arredondados do para-choque */}
        {[-1, 1].map((lado) => (
          <mesh key={lado} position={[lado * (w * 0.485), 0, 0.07]} castShadow>
            <boxGeometry args={[0.1, 0.3, 0.24]} />
            <meshPhysicalMaterial color={corSecundaria} roughness={0.38} metalness={0.32} clearcoat={0.45} />
          </mesh>
        ))}
        {/* Spoiler aerodinâmico inferior */}
        <mesh position={[0, -0.175, -0.01]}>
          <boxGeometry args={[w * 0.98, 0.055, 0.12]} />
          <meshStandardMaterial color="#0d1016" roughness={0.78} metalness={0.18} />
        </mesh>
        {/* Grade inferior de tomada de ar + degrau central */}
        <mesh position={[0, -0.02, -0.082]}>
          <boxGeometry args={[w * 0.44, 0.15, 0.016]} />
          <meshStandardMaterial color="#0b0e13" roughness={0.75} />
        </mesh>
        {[-0.035, 0.035].map((ay, idx) => (
          <mesh key={idx} position={[0, -0.02 + ay, -0.092]}>
            <boxGeometry args={[w * 0.4, 0.016, 0.01]} />
            <meshStandardMaterial color="#334155" roughness={0.42} metalness={0.68} />
          </mesh>
        ))}
        {/* Placa dianteira padrão Mercosul */}
        <group position={[0, 0.075, -0.088]}>
          <mesh>
            <boxGeometry args={[0.38, 0.11, 0.012]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.04, -0.007]}>
            <boxGeometry args={[0.38, 0.026, 0.004]} />
            <meshStandardMaterial color="#1d4ed8" roughness={0.28} />
          </mesh>
        </group>
        {/* Conjunto óptico LED (projetor + DRL em L + seta âmbar + neblina) */}
        {[-1, 1].map((lado) => (
          <group key={lado} position={[lado * (w * 0.375), 0.035, -0.084]}>
            {/* Máscara negra do farol */}
            <mesh>
              <boxGeometry args={[0.31, 0.135, 0.02]} />
              <meshStandardMaterial color="#0b0e14" roughness={0.25} metalness={0.5} />
            </mesh>
            {/* Projetor principal LED */}
            <mesh position={[-lado * 0.045, 0.005, -0.012]}>
              <boxGeometry args={[0.13, 0.075, 0.01]} />
              <meshStandardMaterial color="#ffffff" emissive="#fef9c3" emissiveIntensity={1.15} roughness={0.1} />
            </mesh>
            {/* Assinatura DRL horizontal inferior */}
            <mesh position={[0, -0.048, -0.013]}>
              <boxGeometry args={[0.27, 0.018, 0.01]} />
              <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={1.35} roughness={0.1} />
            </mesh>
            {/* Seta âmbar lateral */}
            <mesh position={[lado * 0.115, 0.01, -0.012]}>
              <boxGeometry args={[0.055, 0.085, 0.012]} />
              <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.65} roughness={0.18} />
            </mesh>
            {/* Farol de neblina inferior */}
            <mesh position={[lado * 0.03, -0.105, -0.006]}>
              <boxGeometry args={[0.11, 0.048, 0.014]} />
              <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={0.6} roughness={0.15} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Laterais da cabine: vidros modernos, portas, maçanetas, degraus, para-lamas e retrovisores */}
      {[-1, 1].map((lado) => (
        <group key={lado}>
          {/* Moldura preta da janela lateral */}
          <mesh position={[lado * (w / 2 - 0.002), h * 0.7, -c * 0.06]}>
            <boxGeometry args={[0.016, h * 0.365, c * 0.585]} />
            <meshStandardMaterial color="#0d1117" roughness={0.72} />
          </mesh>
          {/* Janela lateral principal com recorte frontal mais baixo */}
          <mesh position={[lado * (w / 2 + 0.003), h * 0.7, -c * 0.06]}>
            <boxGeometry args={[0.018, h * 0.34, c * 0.56]} />
            <meshPhysicalMaterial color="#121c2b" roughness={0.07} metalness={0.45} clearcoat={1} />
          </mesh>
          {/* Recorte inferior dianteiro do vidro da porta (melhor visibilidade lateral) */}
          <mesh position={[lado * (w / 2 + 0.003), h * 0.52, -c * 0.19]}>
            <boxGeometry args={[0.018, h * 0.12, c * 0.28]} />
            <meshPhysicalMaterial color="#121c2b" roughness={0.07} metalness={0.45} clearcoat={1} />
          </mesh>
          {/* Linha de divisão da porta */}
          <mesh position={[lado * (w / 2 + 0.004), h * 0.4, c * 0.23]}>
            <boxGeometry args={[0.008, h * 0.72, 0.014]} />
            <meshStandardMaterial color="#0f131a" roughness={0.75} />
          </mesh>
          {/* Maçaneta vertical embutida */}
          <mesh position={[lado * (w / 2 + 0.016), h * 0.41, c * 0.14]}>
            <boxGeometry args={[0.022, 0.15, 0.036]} />
            <meshStandardMaterial color="#151921" roughness={0.42} metalness={0.45} />
          </mesh>
          {/* Nicho de degraus de acesso com 2 pisos metálicos antiderrapantes */}
          <group position={[lado * (w / 2 - 0.01), 0.14, -c * 0.22]}>
            <mesh>
              <boxGeometry args={[0.06, 0.32, 0.34]} />
              <meshStandardMaterial color="#10141a" roughness={0.8} />
            </mesh>
            {[-0.08, 0.06].map((dy, idx) => (
              <mesh key={idx} position={[lado * 0.02, dy, 0]}>
                <boxGeometry args={[0.04, 0.024, 0.3]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.32} metalness={0.82} />
              </mesh>
            ))}
          </group>
          {/* Arco de roda (para-lama) sobre o pneu dianteiro */}
          <mesh geometry={paralamaGeo} position={[lado * (w / 2 - 0.01), -0.02, c * 0.06]}>
            <meshStandardMaterial color={corSecundaria} roughness={0.55} metalness={0.25} />
          </mesh>
          {/* Retrovisores aerodinâmicos duplos com braços tubulares */}
          <group position={[lado * (w / 2 + 0.16), h * 0.72, -c * 0.32]}>
            {/* Espelho principal */}
            <mesh position={[0, 0.07, 0]} castShadow>
              <boxGeometry args={[0.075, 0.3, 0.11]} />
              <meshPhysicalMaterial color="#141820" roughness={0.3} metalness={0.35} clearcoat={0.6} />
            </mesh>
            {/* Lente refletiva do espelho principal */}
            <mesh position={[0, 0.07, 0.056]}>
              <boxGeometry args={[0.06, 0.26, 0.006]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.08} metalness={0.95} />
            </mesh>
            {/* Espelho grande-angular inferior */}
            <mesh position={[0, -0.15, 0]} castShadow>
              <boxGeometry args={[0.068, 0.12, 0.095]} />
              <meshPhysicalMaterial color="#141820" roughness={0.32} metalness={0.35} clearcoat={0.5} />
            </mesh>
            {/* Braços tubulares superior e inferior */}
            {[0.2, -0.14].map((hy, idx) => (
              <mesh key={idx} position={[-lado * 0.085, hy, 0.045]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.012, 0.012, 0.19, 10]} />
                <meshStandardMaterial color="#1a1f28" roughness={0.48} metalness={0.62} />
              </mesh>
            ))}
          </group>
        </group>
      ))}

      {/* Espelho frontal de rampa (ponto cego acima do para-brisa, lado direito) */}
      <group position={[w * 0.34, h * 0.92, zTopoVidro - 0.14]}>
        <mesh rotation={[0.45, 0, -0.22]}>
          <boxGeometry args={[0.13, 0.09, 0.038]} />
          <meshStandardMaterial color="#141820" roughness={0.38} metalness={0.35} />
        </mesh>
        <mesh position={[-0.03, 0.01, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.009, 0.009, 0.12, 8]} />
          <meshStandardMaterial color="#1a1f28" roughness={0.5} metalness={0.6} />
        </mesh>
      </group>
    </group>
  );
}