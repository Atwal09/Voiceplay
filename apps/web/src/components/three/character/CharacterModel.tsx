import { forwardRef, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox, Outlines } from '@react-three/drei';
import type { CharacterPreset } from './presets';
import { ContactShadow, toonGradient, useToonGradient } from '../materials';

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  face: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  eyeL: THREE.Group;
  eyeR: THREE.Group;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  mouthSmile: THREE.Group;
  mouthOpen: THREE.Group;
  hat: THREE.Group;
  backSway: THREE.Group;
  flames: THREE.Group;
}

const OUTLINE = '#120c1f';

/** Toon material with an inverted-hull outline. */
function Toon({ color, children, outline = true, emissive, emissiveIntensity = 0, ...rest }: { color: string; children?: React.ReactNode; outline?: boolean; emissive?: string; emissiveIntensity?: number } & Record<string, unknown>) {
  const gradientMap = useToonGradient();
  return (
    <>
      <meshToonMaterial color={color} gradientMap={gradientMap} emissive={emissive ?? '#000000'} emissiveIntensity={emissiveIntensity} {...rest} />
      {outline && <Outlines thickness={1.5} color={OUTLINE} />}
      {children}
    </>
  );
}

/**
 * Procedural stylised 3D character (chibi proportions, cel shading, outlines).
 * Everything is built from primitives so it ships with the app – no external models.
 * Height ≈ 3 units, feet at y = 0, facing +z.
 */
export const CharacterModel = forwardRef<CharacterRig, { preset: CharacterPreset; shadow?: boolean }>(function CharacterModel({ preset, shadow = true }, ref) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const face = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const eyeL = useRef<THREE.Group>(null);
  const eyeR = useRef<THREE.Group>(null);
  const browL = useRef<THREE.Mesh>(null);
  const browR = useRef<THREE.Mesh>(null);
  const mouthSmile = useRef<THREE.Group>(null);
  const mouthOpen = useRef<THREE.Group>(null);
  const hat = useRef<THREE.Group>(null);
  const backSway = useRef<THREE.Group>(null);
  const flames = useRef<THREE.Group>(null);

  useImperativeHandle(ref, () => ({
    root: root.current!,
    body: body.current!,
    head: head.current!,
    face: face.current!,
    armL: armL.current!,
    armR: armR.current!,
    legL: legL.current!,
    legR: legR.current!,
    eyeL: eyeL.current!,
    eyeR: eyeR.current!,
    browL: browL.current!,
    browR: browR.current!,
    mouthSmile: mouthSmile.current!,
    mouthOpen: mouthOpen.current!,
    hat: hat.current!,
    backSway: backSway.current!,
    flames: flames.current!,
  }));

  const p = preset;
  const headY = 1.85; // head pivot (neck)
  const HY = 0.57; // head centre offset from pivot

  return (
    <group ref={root}>
      {shadow && <ContactShadow scale={1.25} opacity={0.55} />}
      <group ref={body}>
        {/* ----------------------------- legs ----------------------------- */}
        {([-1, 1] as const).map((s) => (
          <group key={s} ref={s < 0 ? legL : legR} position={[s * 0.17, 0.78, 0]}>
            <mesh position-y={-0.32} castShadow>
              <capsuleGeometry args={[0.13, 0.36, 6, 14]} />
              <Toon color={p.skin} />
            </mesh>
            <RoundedBox args={[0.24, 0.15, 0.34]} radius={0.06} position={[0, -0.66, 0.06]} castShadow>
              <Toon color={p.shoes} />
            </RoundedBox>
          </group>
        ))}

        {/* ----------------------------- torso ---------------------------- */}
        <mesh position-y={1.2} scale={[0.8, 1.1, 0.7]} castShadow>
          <sphereGeometry args={[0.52, 32, 24]} />
          <Toon color={p.outfit} />
        </mesh>
        {(p.body === 'robe' || p.body === 'dress') && (
          <mesh position-y={0.62} castShadow>
            <cylinderGeometry args={[0.38, 0.58, 0.6, 28]} />
            <Toon color={p.outfit} />
          </mesh>
        )}
        {p.body === 'robe' && (
          <mesh position-y={0.42} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.52, 0.05, 10, 32]} />
            <Toon color={p.outfit2} outline={false} />
          </mesh>
        )}
        {p.body === 'thobe' && (
          <mesh position-y={0.5} castShadow>
            <cylinderGeometry args={[0.4, 0.5, 1.0, 28]} />
            <Toon color={p.outfit} />
          </mesh>
        )}
        {p.body === 'tunic' && (
          <>
            <mesh position-y={0.72}>
              <cylinderGeometry args={[0.4, 0.5, 0.4, 24]} />
              <Toon color={p.outfit} />
            </mesh>
            <mesh position-y={0.95} rotation-x={Math.PI / 2}>
              <torusGeometry args={[0.46, 0.06, 10, 28]} />
              <Toon color={p.outfit2} outline={false} />
            </mesh>
          </>
        )}
        {(p.body === 'robe' || p.body === 'dress' || p.body === 'hoodie') && (
          <mesh position-y={0.95} rotation-x={Math.PI / 2} scale={[1, 1, 0.8]}>
            <torusGeometry args={[0.47, 0.045, 10, 28]} />
            <Toon color={p.outfit2} outline={false} />
          </mesh>
        )}
        {p.body === 'hoodie' && (
          <>
            <mesh position={[0, 1.66, -0.3]} scale={[0.7, 0.45, 0.5]}>
              <sphereGeometry args={[0.5, 24, 16]} />
              <Toon color={p.outfit} />
            </mesh>
            {([-1, 1] as const).map((s) => (
              <mesh key={s} position={[s * 0.1, 1.42, 0.4]} rotation-x={0.25}>
                <cylinderGeometry args={[0.018, 0.018, 0.32, 8]} />
                <Toon color="#FFFFFF" outline={false} />
              </mesh>
            ))}
          </>
        )}
        {p.body === 'thobe' && (
          <mesh position={[0, 1.62, 0.08]} rotation-x={Math.PI / 2.2} scale={[0.5, 0.5, 0.5]}>
            <torusGeometry args={[0.4, 0.05, 8, 24, Math.PI]} />
            <Toon color={p.outfit2} outline={false} />
          </mesh>
        )}

        {/* ------------------------------ neck ----------------------------- */}
        <mesh position-y={1.78}>
          <cylinderGeometry args={[0.15, 0.17, 0.22, 16]} />
          <Toon color={p.skin} outline={false} />
        </mesh>

        {/* ------------------------------ arms ----------------------------- */}
        {([-1, 1] as const).map((s) => (
          <group key={s} ref={s < 0 ? armL : armR} position={[s * 0.56, 1.5, 0]}>
            <mesh position-y={-0.3} castShadow>
              <capsuleGeometry args={[0.115, 0.4, 6, 14]} />
              <Toon color={p.outfit} />
            </mesh>
            <mesh position-y={-0.66} castShadow>
              <sphereGeometry args={[0.145, 18, 14]} />
              <Toon color={p.skin} />
            </mesh>
          </group>
        ))}

        {/* ------------------------- back pieces -------------------------- */}
        <group ref={backSway} position={[0, 1.6, -0.3]}>
          {p.cape && (
            <RoundedBox args={[0.86, 1.2, 0.07]} radius={0.03} position={[0, -0.6, -0.18]} rotation-x={0.12} castShadow>
              <Toon color={p.cape} />
            </RoundedBox>
          )}
          {p.hairStyle === 'long' && (
            <mesh position={[0, 0.55, -0.12]} scale={[1.05, 1.35, 0.55]} castShadow>
              <sphereGeometry args={[0.5, 24, 18]} />
              <Toon color={p.hair} />
            </mesh>
          )}
          {p.hairStyle === 'ghutra' && (
            <RoundedBox args={[0.9, 0.95, 0.12]} radius={0.05} position={[0, 0.45, -0.2]} castShadow>
              <Toon color="#FBF8F1" />
            </RoundedBox>
          )}
          {p.hairStyle === 'hijab' && (
            <mesh position={[0, 0.3, -0.05]} scale={[1, 0.75, 0.9]}>
              <sphereGeometry args={[0.6, 24, 18]} />
              <Toon color="#F5C45E" />
            </mesh>
          )}
        </group>

        {/* ------------------------------ head ----------------------------- */}
        <group ref={head} position={[0, headY, 0]}>
          <mesh position-y={HY} scale={[1.05, 1, 1]} castShadow>
            <sphereGeometry args={[0.6, 40, 32]} />
            <Toon color={p.skin} />
          </mesh>
          {/* ears */}
          {([-1, 1] as const).map((s) => (
            <mesh key={s} position={[s * 0.6, HY - 0.05, 0]} scale={[0.5, 0.8, 0.6]}>
              <sphereGeometry args={[0.14, 14, 10]} />
              <Toon color={p.skin} outline={false} />
            </mesh>
          ))}

          <group ref={face} position={[0, HY, 0]}>
            {/* eyes */}
            {([-1, 1] as const).map((s) => (
              <group key={s} ref={s < 0 ? eyeL : eyeR} position={[s * 0.22, 0.06, 0.53]}>
                <mesh scale={[1, 1.15, 0.55]}>
                  <sphereGeometry args={[0.125, 18, 14]} />
                  <meshToonMaterial color="#FFFFFF" />
                </mesh>
                <mesh position-z={0.06}>
                  <sphereGeometry args={[0.088, 16, 12]} />
                  <Toon color={p.eyes} outline={false} />
                </mesh>
                <mesh position-z={0.1}>
                  <sphereGeometry args={[0.046, 12, 10]} />
                  <Toon color="#1B1430" outline={false} />
                </mesh>
                <mesh position={[0.03, 0.035, 0.135]}>
                  <sphereGeometry args={[0.026, 8, 8]} />
                  <Toon color="#FFFFFF" outline={false} />
                </mesh>
                <mesh position={[-0.03, -0.03, 0.135]}>
                  <sphereGeometry args={[0.014, 8, 8]} />
                  <Toon color="#FFFFFF" outline={false} />
                </mesh>
              </group>
            ))}
            {/* blush */}
            {([-1, 1] as const).map((s) => (
              <mesh key={s} position={[s * 0.4, -0.12, 0.47]} rotation-y={s * 0.6}>
                <circleGeometry args={[0.075, 16]} />
                <meshBasicMaterial color="#F06472" transparent opacity={0.35} />
              </mesh>
            ))}
            {/* brows */}
            {([-1, 1] as const).map((s) => (
              <mesh key={s} ref={s < 0 ? browL : browR} position={[s * 0.22, 0.3, 0.55]} rotation-y={-s * 0.25}>
                <boxGeometry args={[0.17, 0.035, 0.03]} />
                <Toon color={p.hairStyle === 'flame' ? '#8A2A14' : p.hairStyle === 'ghutra' ? '#2A1F10' : p.hair} outline={false} />
              </mesh>
            ))}
            {/* mouth – smile arc & open mouth (animated) */}
            <group ref={mouthSmile} position={[0, -0.2, 0.57]}>
              <mesh rotation-z={Math.PI}>
                <torusGeometry args={[0.07, 0.018, 8, 20, Math.PI]} />
                <Toon color="#7A2A3A" outline={false} />
              </mesh>
            </group>
            <group ref={mouthOpen} position={[0, -0.21, 0.56]}>
              <mesh scale={[1, 0.9, 0.4]}>
                <sphereGeometry args={[0.09, 16, 12]} />
                <Toon color="#5A1A2A" outline={false} />
              </mesh>
              <mesh position={[0, -0.045, 0.02]} scale={[1, 0.5, 0.4]}>
                <sphereGeometry args={[0.055, 12, 8]} />
                <Toon color="#F06472" outline={false} />
              </mesh>
            </group>
          </group>

          {/* ------------------------------ hair --------------------------- */}
          {p.hairStyle !== 'hijab' && p.hairStyle !== 'ghutra' && (
            <mesh position={[0, HY + 0.07, -0.04]} scale={[1.06, 1.03, 1.04]} castShadow>
              <sphereGeometry args={[0.62, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
              <Toon color={p.hair} />
            </mesh>
          )}
          {p.hairStyle === 'long' && (
            <>
              {([-1, 1] as const).map((s) => (
                <mesh key={s} position={[s * 0.6, HY - 0.25, -0.05]} scale={[1, 2.2, 1]} castShadow>
                  <sphereGeometry args={[0.16, 16, 14]} />
                  <Toon color={p.hair} />
                </mesh>
              ))}
              {[-0.34, -0.12, 0.12, 0.34].map((x, i) => (
                <mesh key={i} position={[x, HY + 0.42, 0.42 - Math.abs(x) * 0.25]} scale={[1, 0.8, 0.7]}>
                  <sphereGeometry args={[0.17, 14, 12]} />
                  <Toon color={p.hair} />
                </mesh>
              ))}
            </>
          )}
          {p.hairStyle === 'short' &&
            [-0.3, -0.1, 0.1, 0.3].map((x, i) => (
              <mesh key={i} position={[x, HY + 0.44, 0.4 - Math.abs(x) * 0.3]} scale={[1, 0.7, 0.6]}>
                <sphereGeometry args={[0.16, 14, 12]} />
                <Toon color={p.hair} />
              </mesh>
            ))}
          {p.hairStyle === 'hijab' && (
            <>
              {/* Crown is closed so the scalp never shows through the face opening when the head tilts. */}
              <mesh position={[0, HY + 0.02, 0]} castShadow>
                <sphereGeometry args={[0.7, 36, 10, 0, Math.PI * 2, 0, Math.PI * 0.27]} />
                <Toon color="#F5C45E" />
              </mesh>
              <mesh position={[0, HY + 0.02, 0]} castShadow>
                <sphereGeometry args={[0.7, 36, 20, Math.PI / 2 + 0.7, Math.PI * 2 - 1.4, Math.PI * 0.27, Math.PI * 0.51]} />
                <Toon color="#F5C45E" />
              </mesh>
              <mesh position={[0, HY + 0.22, 0.22]} rotation-x={0.55} scale={[1, 1, 0.8]}>
                <torusGeometry args={[0.58, 0.07, 12, 36, Math.PI * 0.9]} />
                <Toon color="#F5C45E" />
              </mesh>
            </>
          )}
          {p.hairStyle === 'ghutra' && (
            <>
              <mesh position={[0, HY + 0.04, 0]} castShadow>
                <sphereGeometry args={[0.7, 36, 10, 0, Math.PI * 2, 0, Math.PI * 0.27]} />
                <Toon color="#FBF8F1" />
              </mesh>
              <mesh position={[0, HY + 0.04, 0]} castShadow>
                <sphereGeometry args={[0.7, 36, 16, Math.PI / 2 + 0.5, Math.PI * 2 - 1.0, Math.PI * 0.27, Math.PI * 0.35]} />
                <Toon color="#FBF8F1" />
              </mesh>
              <mesh position={[0, HY + 0.44, -0.02]} rotation-x={0.12}>
                <torusGeometry args={[0.5, 0.055, 10, 36]} />
                <Toon color="#1B1430" />
              </mesh>
            </>
          )}
          {p.hairStyle === 'flame' && (
            <>
              <mesh position={[0, HY + 0.1, -0.04]} scale={[1.04, 1.0, 1.02]} castShadow>
                <sphereGeometry args={[0.62, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
                <Toon color={p.hair} emissive={p.hair} emissiveIntensity={0.35} />
              </mesh>
              <group ref={flames} position={[0, HY + 0.5, 0]}>
                {[
                  [-0.3, 0.1, 0.3, 0.55],
                  [0, 0.05, 0.42, 0.8],
                  [0.3, 0.08, 0.28, 0.5],
                  [-0.12, 0.0, 0.25, 0.4],
                  [0.16, -0.02, 0.2, 0.36],
                ].map(([x, z, r, h], i) => (
                  <mesh key={i} position={[x, 0.2, z]} rotation-z={x * -0.6}>
                    <coneGeometry args={[r * 0.35, h, 10]} />
                    <meshToonMaterial color={i % 2 ? '#FFB13D' : '#FF6B3D'} emissive={i % 2 ? '#FFB13D' : '#FF6B3D'} emissiveIntensity={0.6} gradientMap={toonGradient()} />
                  </mesh>
                ))}
              </group>
            </>
          )}

          {/* --------------------------- accessories ----------------------- */}
          <group ref={hat}>
            {p.accessory === 'wizardHat' && (
              <group position={[0, HY + 0.5, 0]} rotation={[-0.12, 0, -0.18]}>
                <mesh position-y={0.02}>
                  <cylinderGeometry args={[0.74, 0.78, 0.07, 32]} />
                  <Toon color={p.outfit} />
                </mesh>
                <mesh position-y={0.45} castShadow>
                  <coneGeometry args={[0.5, 0.95, 28]} />
                  <Toon color={p.outfit} />
                </mesh>
                <mesh position-y={0.08} rotation-x={Math.PI / 2}>
                  <torusGeometry args={[0.5, 0.05, 10, 32]} />
                  <Toon color={p.outfit2} outline={false} />
                </mesh>
                <mesh position={[0.12, 0.88, 0.1]} rotation-z={0.4}>
                  <octahedronGeometry args={[0.09, 0]} />
                  <Toon color={p.outfit2} emissive={p.outfit2} emissiveIntensity={0.5} outline={false} />
                </mesh>
              </group>
            )}
            {p.accessory === 'headphones' && (
              <>
                <mesh position={[0, HY + 0.02, 0]}>
                  <torusGeometry args={[0.68, 0.05, 10, 32, Math.PI]} />
                  <Toon color="#1B1430" />
                </mesh>
                {([-1, 1] as const).map((s) => (
                  <mesh key={s} position={[s * 0.66, HY - 0.05, 0]} rotation-z={Math.PI / 2}>
                    <cylinderGeometry args={[0.18, 0.18, 0.1, 20]} />
                    <Toon color={p.outfit2} />
                  </mesh>
                ))}
              </>
            )}
            {p.accessory === 'flameHorns' &&
              ([-1, 1] as const).map((s) => (
                <mesh key={s} position={[s * 0.45, HY + 0.42, 0.05]} rotation-z={s * -0.5}>
                  <coneGeometry args={[0.1, 0.36, 12]} />
                  <Toon color="#7A1E12" />
                </mesh>
              ))}
          </group>
        </group>
      </group>
    </group>
  );
});
