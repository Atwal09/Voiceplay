import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Outlines } from '@react-three/drei';
import { toonGradient } from '../materials';

const OUTLINE = '#120c1f';

function Toon({ color, emissive, emissiveIntensity = 0, metalness, roughness, children }: { color: string; emissive?: string; emissiveIntensity?: number; metalness?: number; roughness?: number; children?: React.ReactNode }) {
  if (metalness !== undefined) {
    return (
      <>
        <meshStandardMaterial color={color} emissive={emissive ?? '#000'} emissiveIntensity={emissiveIntensity} metalness={metalness} roughness={roughness ?? 0.3} />
        {children}
      </>
    );
  }
  return (
    <>
      <meshToonMaterial color={color} emissive={emissive ?? '#000'} emissiveIntensity={emissiveIntensity} gradientMap={toonGradient()} />
      <Outlines thickness={1.5} color={OUTLINE} />
      {children}
    </>
  );
}

function starShape(outer = 0.5, inner = 0.22) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.45);
  s.bezierCurveTo(-0.55, -0.05, -0.55, 0.4, -0.25, 0.45);
  s.bezierCurveTo(-0.05, 0.48, 0, 0.3, 0, 0.2);
  s.bezierCurveTo(0, 0.3, 0.05, 0.48, 0.25, 0.45);
  s.bezierCurveTo(0.55, 0.4, 0.55, -0.05, 0, -0.45);
  return s;
}

const GOLD = '#F5C45E';
const GOLD_DARK = '#C98E2B';

/** Procedural gift models keyed by gift.modelKey. Each is roughly 1–1.4 units tall, centred at the origin. */
export function GiftModel({ modelKey, color = '#B66AFF', spin = true }: { modelKey: string | null; color?: string | null; spin?: boolean }) {
  const group = useRef<THREE.Group>(null);
  const star = useMemo(() => starShape(), []);
  const heart = useMemo(() => heartShape(), []);

  useFrame(({ clock }) => {
    if (group.current && spin) group.current.rotation.y = clock.elapsedTime * 0.8;
  });

  const c = color ?? '#B66AFF';
  let content: React.ReactNode = null;

  switch (modelKey) {
    case 'gem': {
      content = (
        <>
          <mesh scale={[0.75, 1, 0.75]} castShadow>
            <octahedronGeometry args={[0.62, 0]} />
            <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.45} metalness={0.6} roughness={0.15} flatShading />
          </mesh>
          <mesh scale={[0.45, 0.6, 0.45]} position={[0, -0.02, 0]}>
            <octahedronGeometry args={[0.6, 0]} />
            <meshStandardMaterial color="#FFFFFF" emissive="#FFFFFF" emissiveIntensity={0.8} transparent opacity={0.55} />
          </mesh>
          <mesh position={[0, 0.62, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.3, 0.025, 8, 32]} />
            <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.2} />
          </mesh>
        </>
      );
      break;
    }
    case 'crown': {
      content = (
        <>
          <mesh position-y={-0.15} castShadow>
            <cylinderGeometry args={[0.5, 0.44, 0.34, 24, 1, true]} />
            <meshStandardMaterial color={GOLD} metalness={0.95} roughness={0.18} side={THREE.DoubleSide} />
          </mesh>
          <mesh position-y={-0.33} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.45, 0.045, 10, 32]} />
            <meshStandardMaterial color={GOLD_DARK} metalness={0.9} roughness={0.25} />
          </mesh>
          {Array.from({ length: 8 }).map((_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.47, 0.12, Math.sin(a) * 0.47]}>
                <coneGeometry args={[0.09, 0.3, 6]} />
                <meshStandardMaterial color={GOLD} metalness={0.95} roughness={0.2} />
              </mesh>
            );
          })}
          {['#F06472', '#27D8E8', '#B66AFF', '#39C98A', '#F06472', '#27D8E8', '#B66AFF', '#39C98A'].map((col, i) => {
            const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.49, -0.12, Math.sin(a) * 0.49]}>
                <sphereGeometry args={[0.07, 14, 10]} />
                <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.6} roughness={0.2} />
              </mesh>
            );
          })}
          <mesh position={[0, 0.3, 0]} rotation-x={0.2}>
            <octahedronGeometry args={[0.13, 0]} />
            <meshStandardMaterial color="#FFFFFF" emissive={c} emissiveIntensity={1} />
          </mesh>
        </>
      );
      break;
    }
    case 'rose': {
      content = (
        <>
          <mesh position-y={-0.45}>
            <cylinderGeometry args={[0.03, 0.035, 0.9, 10]} />
            <Toon color="#3E9A5A" />
          </mesh>
          <mesh position={[0.14, -0.5, 0]} rotation-z={-0.9} scale={[1, 0.4, 0.5]}>
            <sphereGeometry args={[0.16, 14, 10]} />
            <Toon color="#4FB56B" />
          </mesh>
          <mesh position={[-0.13, -0.72, 0.02]} rotation-z={0.9} scale={[1, 0.4, 0.5]}>
            <sphereGeometry args={[0.14, 14, 10]} />
            <Toon color="#4FB56B" />
          </mesh>
          <mesh position-y={0.1} scale={[1, 0.95, 1]} castShadow>
            <sphereGeometry args={[0.3, 20, 16]} />
            <Toon color="#E8345A" />
          </mesh>
          {Array.from({ length: 6 }).map((_, i) => {
            const a = (i / 6) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.26, 0.02 + (i % 2) * 0.06, Math.sin(a) * 0.26]} scale={[1, 0.8, 0.6]} rotation-y={-a}>
                <sphereGeometry args={[0.17, 14, 10]} />
                <Toon color={i % 2 ? '#FF5C7A' : '#D42A4E'} />
              </mesh>
            );
          })}
          <mesh position-y={0.3} scale={[0.7, 0.7, 0.7]}>
            <sphereGeometry args={[0.22, 14, 10]} />
            <Toon color="#FF8CA0" />
          </mesh>
        </>
      );
      break;
    }
    case 'star': {
      content = (
        <>
          <mesh castShadow>
            <extrudeGeometry args={[star, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 4 }]} />
            <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.5} metalness={0.7} roughness={0.25} />
          </mesh>
          {Array.from({ length: 5 }).map((_, i) => {
            const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0]}>
                <sphereGeometry args={[0.05, 10, 8]} />
                <meshStandardMaterial color="#FFFFFF" emissive="#FFFFFF" emissiveIntensity={1} />
              </mesh>
            );
          })}
        </>
      );
      break;
    }
    case 'trophy': {
      const points = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.42, 0.0),
        new THREE.Vector2(0.46, 0.08),
        new THREE.Vector2(0.4, 0.18),
        new THREE.Vector2(0.36, 0.4),
        new THREE.Vector2(0.42, 0.6),
        new THREE.Vector2(0.46, 0.66),
        new THREE.Vector2(0.0, 0.66),
      ];
      content = (
        <>
          <mesh position-y={-0.1} rotation-x={Math.PI} castShadow>
            <latheGeometry args={[points, 32]} />
            <meshStandardMaterial color={GOLD} metalness={0.95} roughness={0.15} side={THREE.DoubleSide} />
          </mesh>
          {([-1, 1] as const).map((s) => (
            <mesh key={s} position={[s * 0.5, 0.3, 0]} rotation-y={Math.PI / 2} rotation-z={s * 0.3}>
              <torusGeometry args={[0.22, 0.035, 10, 24, Math.PI * 1.1]} />
              <meshStandardMaterial color={GOLD} metalness={0.95} roughness={0.2} />
            </mesh>
          ))}
          <mesh position-y={-0.16}>
            <cylinderGeometry args={[0.12, 0.14, 0.2, 16]} />
            <meshStandardMaterial color={GOLD_DARK} metalness={0.9} roughness={0.25} />
          </mesh>
          <mesh position-y={-0.33}>
            <cylinderGeometry args={[0.36, 0.4, 0.16, 24]} />
            <Toon color="#2A2240" />
          </mesh>
          <mesh position={[0, 0.25, 0.36]} rotation-x={-0.2}>
            <extrudeGeometry args={[star, { depth: 0.04, bevelEnabled: false }]} />
            <meshStandardMaterial color="#FFF3CF" emissive={GOLD} emissiveIntensity={0.6} />
          </mesh>
        </>
      );
      break;
    }
    case 'heart': {
      content = (
        <>
          <mesh rotation-x={-0.2} castShadow>
            <extrudeGeometry args={[heart, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 6 }]} />
            <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.35} metalness={0.4} roughness={0.25} />
          </mesh>
          <mesh position={[-0.14, 0.22, 0.2]} scale={[0.6, 0.3, 0.3]}>
            <sphereGeometry args={[0.1, 10, 8]} />
            <meshStandardMaterial color="#FFFFFF" emissive="#FFFFFF" emissiveIntensity={0.9} />
          </mesh>
        </>
      );
      break;
    }
    case 'rocket': {
      content = (
        <>
          <group rotation-z={0.35} position-y={0.05}>
            <mesh castShadow>
              <cylinderGeometry args={[0.26, 0.32, 0.8, 24]} />
              <Toon color="#F4F1FF" />
            </mesh>
            <mesh position-y={0.55}>
              <coneGeometry args={[0.26, 0.36, 24]} />
              <Toon color={c} />
            </mesh>
            <mesh position-y={-0.05} rotation-x={0}>
              <torusGeometry args={[0.3, 0.03, 8, 32]} />
              <Toon color={c} emissive={c} emissiveIntensity={0.3} />
            </mesh>
            <mesh position={[0, 0.15, 0.28]}>
              <circleGeometry args={[0.11, 20]} />
              <meshStandardMaterial color="#27D8E8" emissive="#27D8E8" emissiveIntensity={0.8} metalness={0.5} roughness={0.1} />
            </mesh>
            {([-1, 1] as const).map((s) => (
              <mesh key={s} position={[s * 0.32, -0.35, 0]} rotation-z={s * 0.5}>
                <boxGeometry args={[0.08, 0.4, 0.26]} />
                <Toon color={c} />
              </mesh>
            ))}
            <mesh position={[0, 0, -0.32]} rotation-z={Math.PI / 2}>
              <boxGeometry args={[0.08, 0.4, 0.26]} />
              <Toon color={c} />
            </mesh>
            <Flame position={[0, -0.62, 0]} />
          </group>
        </>
      );
      break;
    }
    case 'ring': {
      content = (
        <>
          <group rotation-x={0.5}>
            <mesh castShadow>
              <torusGeometry args={[0.36, 0.085, 20, 48]} />
              <meshStandardMaterial color={GOLD} metalness={0.95} roughness={0.12} />
            </mesh>
            <mesh position={[0, 0.42, 0]} scale={[0.8, 1, 0.8]}>
              <octahedronGeometry args={[0.2, 0]} />
              <meshStandardMaterial color="#E8FBFF" emissive={c} emissiveIntensity={0.7} metalness={0.4} roughness={0.05} flatShading />
            </mesh>
            {Array.from({ length: 6 }).map((_, i) => {
              const a = (i / 6) * Math.PI * 2;
              return (
                <mesh key={i} position={[Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0]}>
                  <sphereGeometry args={[0.03, 8, 6]} />
                  <meshStandardMaterial color="#FFFFFF" emissive="#FFFFFF" emissiveIntensity={1} />
                </mesh>
              );
            })}
          </group>
        </>
      );
      break;
    }
    case 'snowflake': {
      content = (
        <>
          <mesh>
            <sphereGeometry args={[0.14, 16, 12]} />
            <meshStandardMaterial color="#FFFFFF" emissive="#BFEFFF" emissiveIntensity={1} />
          </mesh>
          {Array.from({ length: 6 }).map((_, i) => (
            <group key={i} rotation-z={(i / 6) * Math.PI * 2}>
              <mesh position-y={0.38}>
                <boxGeometry args={[0.07, 0.66, 0.07]} />
                <meshStandardMaterial color="#BFEFFF" emissive="#BFEFFF" emissiveIntensity={0.7} metalness={0.3} roughness={0.2} />
              </mesh>
              {([0.2, 0.42] as const).map((y) => (
                <group key={y} position-y={y}>
                  {([-1, 1] as const).map((s) => (
                    <mesh key={s} position={[s * 0.09, 0.03, 0]} rotation-z={s * -0.9}>
                      <boxGeometry args={[0.05, 0.22, 0.05]} />
                      <meshStandardMaterial color="#BFEFFF" emissive="#BFEFFF" emissiveIntensity={0.7} />
                    </mesh>
                  ))}
                </group>
              ))}
            </group>
          ))}
        </>
      );
      break;
    }
    case 'castle': {
      content = (
        <>
          {[-0.55, 0, 0.55].map((x, i) => (
            <group key={i} position-x={x}>
              <mesh position-y={i === 1 ? 0.0 : -0.1} castShadow>
                <cylinderGeometry args={[0.22, 0.24, i === 1 ? 1.0 : 0.8, 20]} />
                <Toon color="#E9E3F7" />
              </mesh>
              <mesh position-y={i === 1 ? 0.72 : 0.52}>
                <coneGeometry args={[0.3, 0.45, 20]} />
                <Toon color={c} />
              </mesh>
              <mesh position-y={i === 1 ? 0.98 : 0.78}>
                <cylinderGeometry args={[0.012, 0.012, 0.3, 6]} />
                <Toon color="#8B5E34" />
              </mesh>
              <mesh position={[0.08, i === 1 ? 1.08 : 0.88, 0]}>
                <planeGeometry args={[0.16, 0.1]} />
                <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.3} side={THREE.DoubleSide} />
              </mesh>
            </group>
          ))}
          {([-1, 1] as const).map((s) => (
            <mesh key={s} position={[s * 0.28, -0.25, 0]}>
              <boxGeometry args={[0.3, 0.5, 0.3]} />
              <Toon color="#DCD3EE" />
            </mesh>
          ))}
          <mesh position={[0, -0.42, 0.16]}>
            <boxGeometry args={[0.2, 0.26, 0.06]} />
            <Toon color="#5A3A1A" />
          </mesh>
          <mesh position={[0, -0.62, 0]}>
            <cylinderGeometry args={[0.9, 1.0, 0.14, 28]} />
            <Toon color="#3E9A5A" />
          </mesh>
        </>
      );
      break;
    }
    default: {
      content = (
        <mesh castShadow>
          <sphereGeometry args={[0.55, 32, 24]} />
          <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.5} metalness={0.5} roughness={0.2} />
        </mesh>
      );
    }
  }

  return <group ref={group}>{content}</group>;
}

function Flame({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const s = 0.8 + Math.sin(clock.elapsedTime * 20) * 0.2;
    ref.current.scale.set(1, s, 1);
  });
  return (
    <mesh ref={ref} position={position} rotation-x={Math.PI}>
      <coneGeometry args={[0.18, 0.5, 14]} />
      <meshStandardMaterial color="#FFB13D" emissive="#FF6B3D" emissiveIntensity={1.2} transparent opacity={0.9} />
    </mesh>
  );
}

/* ------------------------------ gift box ------------------------------ */
export const GiftBox = ({
  boxRef,
  lidRef,
  color = '#923BFF',
  ribbon = '#F5C45E',
}: {
  boxRef: React.RefObject<THREE.Group | null>;
  lidRef: React.RefObject<THREE.Group | null>;
  color?: string;
  ribbon?: string;
}) => {
  const w = 1.5;
  const h = 1.2;
  return (
    <>
      <group ref={boxRef} position={[0, 0, 0]}>
        {/* base */}
        <group position-y={h / 2}>
          <RoundedBox args={[w, h, w]} radius={0.08} smoothness={4} castShadow>
            <Toon color={color} />
          </RoundedBox>
          {/* ribbons */}
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.26, h + 0.02, w + 0.04]} />
            <Toon color={ribbon} />
          </mesh>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[w + 0.04, h + 0.02, 0.26]} />
            <Toon color={ribbon} />
          </mesh>
          {/* polka dots */}
          {[
            [-0.45, 0.3, 0.76], [0.5, -0.25, 0.76], [-0.2, -0.4, 0.76], [0.76, 0.2, 0.4], [0.76, -0.3, -0.4], [-0.76, 0.1, -0.3],
          ].map((p, i) => (
            <mesh key={i} position={p as [number, number, number]} rotation-y={Math.abs(p[0]) > 0.7 ? (p[0] > 0 ? Math.PI / 2 : -Math.PI / 2) : 0}>
              <circleGeometry args={[0.1, 16]} />
              <meshBasicMaterial color="#FFFFFF" transparent opacity={0.35} />
            </mesh>
          ))}
        </group>
        {/* lid */}
        <group ref={lidRef} position-y={h + 0.1}>
          <RoundedBox args={[w + 0.16, 0.3, w + 0.16]} radius={0.07} smoothness={4} castShadow>
            <Toon color={color} />
          </RoundedBox>
          <mesh>
            <boxGeometry args={[0.26, 0.32, w + 0.2]} />
            <Toon color={ribbon} />
          </mesh>
          <mesh>
            <boxGeometry args={[w + 0.2, 0.32, 0.26]} />
            <Toon color={ribbon} />
          </mesh>
          {/* bow */}
          <group position-y={0.2}>
            {([-1, 1] as const).map((s) => (
              <mesh key={s} position={[s * 0.26, 0.08, 0]} rotation-z={s * -0.6} rotation-x={0.4} scale={[1, 0.7, 0.6]}>
                <torusGeometry args={[0.2, 0.08, 12, 24]} />
                <Toon color={ribbon} />
              </mesh>
            ))}
            <mesh>
              <sphereGeometry args={[0.13, 16, 12]} />
              <Toon color={ribbon} />
            </mesh>
            {([-1, 1] as const).map((s) => (
              <mesh key={s} position={[s * 0.14, -0.22, 0.1]} rotation-z={s * 0.5} rotation-x={0.3}>
                <boxGeometry args={[0.16, 0.3, 0.03]} />
                <Toon color={ribbon} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </>
  );
};
