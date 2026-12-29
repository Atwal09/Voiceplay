import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CharacterModel, type CharacterRig } from './CharacterModel';
import { createAnimator, type Animator } from './animator';
import { GlowSprite, glowTexture } from '../materials';
import { presetOf, type CharacterPreset } from './presets';
import type { GuideAnimation } from '@/stores/guide';

export const VIEW_HEIGHT = 10;

export type Placement = 'left' | 'right' | 'bottom' | 'center';
export type StagePhase = 'entering' | 'talking' | 'exiting' | 'static';

export interface StageProps {
  preset: CharacterPreset;
  placement: Placement;
  phase: StagePhase;
  anim: GuideAnimation;
  animationKey: number;
  scale?: number;
  reduced?: boolean;
  onArrived?: () => void;
  onExited?: () => void;
  sparkles?: boolean;
  pedestal?: boolean;
  /** Mirror lateral gestures (the character stands on the left). */
  flip?: boolean;
}

function CameraRig() {
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    (camera as THREE.OrthographicCamera).zoom = size.height / VIEW_HEIGHT;
    camera.updateProjectionMatrix();
  }, [size, camera]);
  return null;
}

/** Little floating sparkles around the character – cheap additive sprites. */
function Sparkles({ color, radius = 1.6, count = 14, y = 1.6, reduced }: { color: string; radius?: number; count?: number; y?: number; reduced?: boolean }) {
  const group = useRef<THREE.Group>(null);
  const texture = glowTexture();
  const items = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        a: (i / count) * Math.PI * 2 + Math.random(),
        r: radius * (0.6 + Math.random() * 0.6),
        y: y + (Math.random() - 0.5) * 3,
        s: 0.08 + Math.random() * 0.14,
        sp: 0.4 + Math.random() * 0.8,
        ph: Math.random() * Math.PI * 2,
      })),
    [count, radius, y],
  );
  useFrame(({ clock }) => {
    if (!group.current || reduced) return;
    const t = clock.elapsedTime;
    group.current.children.forEach((m, i) => {
      const it = items[i];
      m.position.x = Math.cos(it.a + t * it.sp * 0.3) * it.r;
      m.position.z = Math.sin(it.a + t * it.sp * 0.3) * it.r * 0.5 - 0.2;
      m.position.y = it.y + Math.sin(t * it.sp + it.ph) * 0.25;
      const s = it.s * (0.6 + 0.4 * Math.sin(t * 2 + it.ph));
      m.scale.set(s, s, 1);
      (m as THREE.Sprite).material.opacity = 0.35 + 0.5 * Math.max(0, Math.sin(t * 1.5 + it.ph));
    });
  });
  return (
    <group ref={group}>
      {items.map((_, i) => (
        <sprite key={i}>
          <spriteMaterial map={texture} color={i % 3 === 0 ? '#FFFFFF' : color} transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
    </group>
  );
}

function Stage(props: StageProps) {
  const { preset, placement, phase, anim, animationKey, scale = 1.35, reduced, onArrived, onExited, sparkles = true, pedestal = true, flip = false } = props;
  const rigRef = useRef<CharacterRig>(null);
  const animatorRef = useRef<Animator | null>(null);
  const size = useThree((s) => s.size);
  const halfW = ((size.width || 1) / (size.height || 1)) * (VIEW_HEIGHT / 2);
  const feetY = -VIEW_HEIGHT / 2 + (placement === 'center' || placement === 'bottom' ? 0.9 : 0.55);
  const targetX = placement === 'right' ? halfW - 1.35 * scale : placement === 'left' ? -(halfW - 1.35 * scale) : 0;
  const entrySign = placement === 'left' ? -1 : 1; // which edge the character walks in from
  const startX = entrySign * (halfW + 1.6 * scale);
  const endX = entrySign * (halfW + 1.6 * scale);

  const state = useRef({ x: startX, facing: entrySign * (Math.PI / 2 - 0.55), arrivedCalled: false, exitedCalled: false, lastAnimKey: animationKey });
  const placed = useRef(false);

  // On first mount start off-screen when entering (otherwise in place). Later placement
  // changes keep the current position: the character walks to the new spot in useFrame.
  useEffect(() => {
    const s = state.current;
    if (!placed.current) {
      placed.current = true;
      s.x = phase === 'entering' ? startX : targetX;
      s.facing = entrySign * (Math.PI / 2 - 0.55);
    }
    s.arrivedCalled = false;
    s.exitedCalled = false;
  }, [placement, startX, targetX, entrySign, phase === 'entering']);

  useEffect(() => {
    if (!rigRef.current) return;
    animatorRef.current = createAnimator(rigRef.current);
  }, []);

  useEffect(() => {
    if (animatorRef.current && animationKey !== state.current.lastAnimKey) {
      animatorRef.current.resetClock();
      state.current.lastAnimKey = animationKey;
    }
  }, [animationKey]);

  useFrame((_, dt) => {
    const rig = rigRef.current;
    const animator = animatorRef.current;
    if (!rig || !animator) return;
    const s = state.current;
    const delta = Math.min(dt, 0.05);
    let walking = 0;
    let faceTarget = 0;

    if (phase === 'entering') {
      const dir = Math.sign(targetX - s.x) || -1;
      const speed = 3.4 * scale;
      const dist = Math.abs(targetX - s.x);
      const step = Math.min(dist, speed * delta * (0.35 + 0.65 * Math.min(1, dist / 1.2)));
      s.x += dir * step;
      walking = 1;
      faceTarget = dir < 0 ? -(Math.PI / 2 - 0.55) : Math.PI / 2 - 0.55;
      if (dist < 0.02) {
        s.x = targetX;
        if (!s.arrivedCalled) {
          s.arrivedCalled = true;
          onArrived?.();
        }
      }
    } else if (phase === 'exiting') {
      const dir = entrySign;
      s.x += dir * 3.6 * scale * delta;
      walking = 1;
      faceTarget = dir < 0 ? -(Math.PI / 2 - 0.55) : Math.PI / 2 - 0.55;
      if (Math.abs(s.x) > Math.abs(endX) - 0.1 && !s.exitedCalled) {
        s.exitedCalled = true;
        onExited?.();
      }
    } else {
      const dist = targetX - s.x;
      if (Math.abs(dist) > 0.03) {
        // A step that changes placement sends the character walking to its new spot.
        const near = Math.min(1, Math.abs(dist) / 0.9);
        s.x += Math.sign(dist) * Math.min(Math.abs(dist), 3.4 * scale * delta * (0.35 + 0.65 * near));
        walking = near;
        faceTarget = dist < 0 ? -(Math.PI / 2 - 0.55) : Math.PI / 2 - 0.55;
      } else {
        s.x = targetX;
        faceTarget = placement === 'right' ? -0.28 : placement === 'left' ? 0.28 : 0;
      }
    }

    s.facing = THREE.MathUtils.damp(s.facing, faceTarget, 6, delta);
    rig.root.position.set(s.x, feetY, 0);
    rig.root.rotation.y = s.facing;
    rig.root.scale.setScalar(scale);
    animator.step(delta, anim, walking, !!reduced, flip);
  });

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[3, 6, 6]} intensity={1.9} />
      <directionalLight position={[-4, 2, 3]} intensity={0.5} color="#8fb8ff" />
      <pointLight position={[0, 1.6, -2.2]} intensity={2.2} distance={7} color={preset.accent} />
      {pedestal && <GlowSprite color={preset.accent} size={3.2 * scale} opacity={0.45} position={[targetX, feetY + 0.05, -0.3]} />}
      {sparkles && <Sparkles color={preset.accent} reduced={reduced} />}
      <CharacterModel ref={rigRef} preset={preset} />
    </>
  );
}

export interface CharacterCanvasProps extends Omit<StageProps, 'preset'> {
  guideKey: string | null | undefined;
  className?: string;
  dpr?: [number, number];
}

/** Transparent full-frame WebGL canvas hosting a character. Pointer events pass through. */
export function CharacterCanvas({ guideKey, className, dpr = [1, 1.6], ...stage }: CharacterCanvasProps) {
  const preset = useMemo(() => presetOf(guideKey), [guideKey]);
  return (
    <Canvas
      orthographic
      dpr={dpr}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', premultipliedAlpha: false }}
      camera={{ position: [0, 0, 20], zoom: 1, near: 0.1, far: 100 }}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      className={className}
      frameloop="always"
    >
      <CameraRig />
      <Stage preset={preset} {...stage} />
    </Canvas>
  );
}

