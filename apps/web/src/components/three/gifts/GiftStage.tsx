import { useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GiftBox, GiftModel } from './GiftModels';
import { glowTexture, softShadowTexture } from '../materials';
import type { Gift } from '@/lib/types';
import { TIER_COLORS } from '@/stores/gifts';

/* ------------------------------ helpers ------------------------------ */
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInQuad = (x: number) => x * x;
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export const POP_AT = 1.0;
export const RISE_END = 2.05;
export const HOLD_Y = 1.65;

interface ConfettiProps {
  trigger: MutableRefObject<boolean>;
  colors: string[];
  count?: number;
}

/** Confetti burst: one InstancedMesh built imperatively (single draw call, per-instance colours). */
function ConfettiBurst({ trigger, colors, count = 150 }: ConfettiProps) {
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, () => {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random();
        return {
          pos: new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.4, (Math.random() - 0.5) * 0.6),
          vel: new THREE.Vector3(Math.cos(a) * r * 3.2, 3.5 + Math.random() * 3.5, Math.sin(a) * r * 3.2),
          rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
          ang: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
          scale: 0.5 + Math.random() * 0.8,
        };
      }),
    [count],
  );
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.16, 0.01), new THREE.MeshBasicMaterial({ toneMapped: false }), count);
    m.frustumCulled = false;
    m.visible = false;
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      m.setColorAt(i, col.set(colors[i % colors.length]));
      dummy.position.set(0, -50, 0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceColor!.needsUpdate = true;
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, pieces]);
  const fired = useRef(false);
  const age = useRef(0);

  useFrame((_, dt) => {
    if (!fired.current) {
      if (!trigger.current) return;
      fired.current = true;
      mesh.visible = true;
    }
    const d = Math.min(dt, 0.05);
    age.current += d;
    if (age.current > 5) return;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      p.vel.y -= 7.5 * d;
      p.vel.multiplyScalar(1 - 0.6 * d);
      p.pos.addScaledVector(p.vel, d);
      p.rot.x += p.ang.x * d;
      p.rot.y += p.ang.y * d;
      p.rot.z += p.ang.z * d;
      dummy.position.copy(p.pos);
      dummy.rotation.copy(p.rot);
      const fade = age.current > 3.8 ? Math.max(0, 1 - (age.current - 3.8) / 1.2) : 1;
      dummy.scale.setScalar(p.scale * fade);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return <primitive object={mesh} dispose={null} />;
}

/** Rising sparkle points along the beam. */
function SparklePoints({ color, trigger }: { color: string; trigger: MutableRefObject<boolean> }) {
  const ref = useRef<THREE.Points>(null);
  const n = 70;
  const data = useMemo(() => {
    const positions = new Float32Array(n * 3);
    const seeds = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 0.9;
      positions[i * 3 + 1] = Math.random() * 4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
      seeds[i * 3] = Math.random();
      seeds[i * 3 + 1] = 0.4 + Math.random() * 0.8;
      seeds[i * 3 + 2] = Math.random() * Math.PI * 2;
    }
    return { positions, seeds };
  }, []);
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    return g;
  }, [data]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!ref.current) return;
    ref.current.visible = trigger.current;
    const pos = geom.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const sp = data.seeds[i * 3 + 1];
      const y = (t * sp + data.seeds[i * 3] * 4) % 4;
      pos.setY(i, y);
      pos.setX(i, Math.sin(t * 1.5 + data.seeds[i * 3 + 2]) * 0.35 * (1 - y / 6));
    }
    pos.needsUpdate = true;
  });

  return (
    <points ref={ref} geometry={geom} visible={false}>
      <pointsMaterial map={glowTexture()} color={color} size={0.22} transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
    </points>
  );
}

/* ------------------------------ stage ------------------------------ */
export function GiftStage({ gift, onProgress }: { gift: Gift; onProgress?: (phase: 'drop' | 'shake' | 'pop' | 'rise' | 'hold') => void }) {
  const boxRef = useRef<THREE.Group>(null);
  const lidRef = useRef<THREE.Group>(null);
  const giftRef = useRef<THREE.Group>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const flashRef = useRef<THREE.Sprite>(null);
  const glowRef = useRef<THREE.Sprite>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const innerRef = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const start = useRef<number | null>(null);
  const popped = useRef(false);
  const shadow = useMemo(() => softShadowTexture(), []);
  const glowTex = useMemo(() => glowTexture(), []);
  const tier = TIER_COLORS[gift.tier] ?? TIER_COLORS.common;
  const confettiColors = useMemo(() => [tier.from, tier.to, '#F5C45E', '#FFFFFF', gift.color ?? '#B66AFF', '#27D8E8'], [tier, gift.color]);
  const lastPhase = useRef<string>('');

  useFrame(({ clock }, dt) => {
    if (start.current === null) start.current = clock.elapsedTime;
    const t = clock.elapsedTime - start.current;
    const phase = t < 0.6 ? 'drop' : t < POP_AT ? 'shake' : t < RISE_END ? 'rise' : 'hold';
    if (phase !== lastPhase.current) {
      lastPhase.current = phase;
      onProgress?.(phase);
    }
    if (phase === 'rise' && !popped.current) popped.current = true;

    const box = boxRef.current;
    const lid = lidRef.current;
    const g = giftRef.current;
    if (!box || !lid || !g) return;

    // ---- box: drop, squash, shake, sink
    let boxY = 0;
    let sx = 1, sy = 1, sz = 1;
    let rotZ = 0;
    let posX = 0;
    if (t < 0.6) {
      boxY = 5.5 * (1 - easeInQuad(t / 0.6));
    } else {
      const since = t - 0.6;
      // impact squash with a springy recovery
      const squash = Math.exp(-since * 5) * Math.cos(since * 18) * 0.28;
      sy = 1 - squash;
      sx = 1 + squash * 0.7;
      sz = 1 + squash * 0.7;
      if (t < POP_AT) {
        const ramp = clamp01((t - 0.65) / (POP_AT - 0.65));
        rotZ = Math.sin(t * 42) * 0.1 * ramp;
        posX = Math.sin(t * 33) * 0.06 * ramp;
      } else {
        const sink = clamp01((t - POP_AT) / 0.6);
        boxY = -0.45 * easeOutCubic(sink);
        sy = 1 - 0.15 * sink;
      }
    }
    box.position.set(posX, boxY, 0);
    box.rotation.z = rotZ;
    box.scale.set(sx, sy, sz);

    // ---- lid: rattle then fly off
    if (t < POP_AT) {
      lid.position.y = 1.3;
      lid.rotation.set(0, 0, Math.sin(t * 55) * 0.035 * clamp01((t - 0.65) / 0.35));
      lid.visible = true;
    } else {
      const k = t - POP_AT;
      lid.position.y = 1.3 + 6.5 * k - 0.5 * 14 * k * k;
      lid.position.x = 1.6 * k;
      lid.rotation.x = k * 4;
      lid.rotation.z = k * 3;
      lid.visible = lid.position.y > -2;
    }

    // ---- inner light & glow build up
    const build = t < POP_AT ? clamp01((t - 0.65) / (POP_AT - 0.65)) : Math.max(0, 1 - (t - POP_AT) / 2.2);
    if (lightRef.current) lightRef.current.intensity = build * (t < POP_AT ? 5 : 9) * (0.8 + Math.sin(t * 30) * 0.2);
    if (glowRef.current) {
      const s = t < POP_AT ? 0.5 + build * 2.5 : 4.5 * (1 - clamp01((t - POP_AT) / 1.2)) + 2.2;
      glowRef.current.scale.set(s, s, 1);
      glowRef.current.material.opacity = 0.5 * build + 0.25;
    }

    // ---- beam
    if (beamRef.current) {
      const on = t >= POP_AT - 0.05;
      const grow = on ? easeOutCubic(clamp01((t - POP_AT) / 0.35)) : 0;
      beamRef.current.visible = on;
      beamRef.current.scale.set(grow, grow, grow);
      beamRef.current.position.y = 1.3 + 3.5 * grow;
      const mat = beamRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = on ? 0.45 * (1 - clamp01((t - POP_AT - 0.8) / 1.6)) * (0.85 + Math.sin(t * 18) * 0.15) : 0;
    }

    // ---- shockwave ring
    if (ringRef.current) {
      const k = t - POP_AT;
      const on = k >= 0 && k < 0.7;
      ringRef.current.visible = on;
      if (on) {
        const s = 0.3 + easeOutCubic(k / 0.7) * 5;
        ringRef.current.scale.set(s, s, s);
        (ringRef.current.material as THREE.MeshBasicMaterial).opacity = 1 - k / 0.7;
      }
    }

    // ---- flash
    if (flashRef.current) {
      const k = t - POP_AT;
      const on = k >= 0 && k < 0.45;
      flashRef.current.visible = on;
      if (on) {
        const s = 3 + k * 20;
        flashRef.current.scale.set(s, s, 1);
        flashRef.current.material.opacity = 1 - k / 0.45;
      }
    }

    // ---- gift: rise out of the box, hover & bob
    if (t >= POP_AT) {
      g.visible = true;
      const rise = easeOutCubic(clamp01((t - POP_AT - 0.1) / (RISE_END - POP_AT - 0.1)));
      const hover = t > RISE_END ? Math.sin((t - RISE_END) * 2.4) * 0.08 : 0;
      g.position.y = 0.3 + (HOLD_Y - 0.3) * rise + hover;
      const pop = easeOutBack(clamp01((t - POP_AT - 0.1) / 0.6));
      g.scale.setScalar(Math.max(0.001, pop));
      g.rotation.y = (t - POP_AT) * 1.2;
      g.rotation.z = Math.sin((t - POP_AT) * 1.6) * 0.08;
      if (innerRef.current) innerRef.current.rotation.y = (t - POP_AT) * 0.6;
    } else {
      g.visible = false;
    }

    // ---- gentle camera drift
    if (camera) {
      const cam = camera as THREE.PerspectiveCamera;
      cam.position.x = Math.sin(t * 0.5) * 0.15;
      cam.position.y = 1.5 + Math.sin(t * 0.8) * 0.08 + (t < 0.6 ? 0.8 * (1 - easeInQuad(t / 0.6)) : 0);
      cam.lookAt(0, 1.1, 0);
    }
    void dt;
  });

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 6, 5]} intensity={1.7} />
      <directionalLight position={[-4, 3, 2]} intensity={0.5} color="#9fb7ff" />
      <pointLight ref={lightRef} position={[0, 1.3, 0]} intensity={0} distance={8} color={tier.glow} />
      <pointLight position={[0, 2.5, -3]} intensity={2.4} distance={9} color={tier.from} />

      {/* floor shadow + floor glow */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.01}>
        <planeGeometry args={[6, 6]} />
        <meshBasicMaterial map={shadow} transparent opacity={0.8} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.015}>
        <ringGeometry args={[1.2, 2.4, 48]} />
        <meshBasicMaterial color={tier.glow} transparent opacity={0.18} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>

      <GiftBox boxRef={boxRef} lidRef={lidRef} color={gift.tier === 'legendary' ? '#2E1C6B' : '#7B3FE4'} ribbon={gift.tier === 'legendary' ? '#F5C45E' : gift.color ?? '#F5C45E'} />

      {/* inner glow that leaks out before the pop */}
      <sprite ref={glowRef} position={[0, 1.45, 0]}>
        <spriteMaterial map={glowTex} color={tier.glow} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>

      {/* light beam */}
      <mesh ref={beamRef} visible={false} position={[0, 4.8, 0]}>
        <cylinderGeometry args={[0.38, 0.62, 7, 32, 1, true]} />
        <meshBasicMaterial color={tier.from} transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>

      {/* shockwave */}
      <mesh ref={ringRef} visible={false} rotation-x={-Math.PI / 2} position={[0, 1.35, 0]}>
        <ringGeometry args={[0.6, 0.75, 48]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>

      {/* flash */}
      <sprite ref={flashRef} visible={false} position={[0, 1.5, 0.5]}>
        <spriteMaterial map={glowTex} color="#FFFFFF" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>

      <group ref={giftRef} visible={false} position={[0, 0.3, 0]}>
        <group ref={innerRef}>
          <GiftModel modelKey={gift.modelKey} color={gift.color} spin={false} />
        </group>
        {/* halo behind the gift */}
        <sprite position={[0, 0.2, -0.4]} scale={[2.8, 2.8, 1]}>
          <spriteMaterial map={glowTex} color={tier.glow} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      </group>

      <SparklePoints color={tier.glow} trigger={popped} />
      <ConfettiBurst trigger={popped} colors={confettiColors} />
    </>
  );
}
