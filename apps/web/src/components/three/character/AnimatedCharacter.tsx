import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CharacterModel, type CharacterRig } from './CharacterModel';
import { createAnimator, type Animator } from './animator';
import { presetOf } from './presets';
import { GlowSprite } from '../materials';
import { DevProbe } from '../DevProbe';
import type { GuideAnimation } from '@/stores/guide';

/** A character standing in place, driven by the animator. Drop it inside any R3F scene. */
export function AnimatedCharacter({
  guideKey,
  anim,
  animationKey,
  reduced,
  position = [0, 0, 0],
  scale = 1,
  faceY = 0,
  flip = false,
}: {
  guideKey: string | null | undefined;
  anim: GuideAnimation;
  animationKey?: number;
  reduced?: boolean;
  /** Mirror lateral gestures (the character stands on the left of the screen). */
  flip?: boolean;
  position?: [number, number, number];
  scale?: number;
  faceY?: number;
}) {
  const rigRef = useRef<CharacterRig>(null);
  const animatorRef = useRef<Animator | null>(null);
  const lastKey = useRef(animationKey);
  const preset = presetOf(guideKey);

  useEffect(() => {
    if (rigRef.current && !animatorRef.current) animatorRef.current = createAnimator(rigRef.current);
  }, []);
  useEffect(() => {
    if (animatorRef.current && animationKey !== undefined && animationKey !== lastKey.current) {
      animatorRef.current.resetClock();
      lastKey.current = animationKey;
    }
  }, [animationKey]);

  useFrame((_, dt) => {
    const rig = rigRef.current;
    const a = animatorRef.current;
    if (!rig || !a) return;
    rig.root.position.set(position[0], position[1], position[2]);
    rig.root.scale.setScalar(scale);
    rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, faceY, 6, dt);
    a.step(Math.min(dt, 0.05), anim, 0, !!reduced, flip);
  });

  return (
    <>
      <GlowSprite color={preset.accent} size={2.6 * scale} opacity={0.35} position={[position[0], position[1] + 0.05, position[2] - 0.3]} />
      <CharacterModel ref={rigRef} preset={preset} />
    </>
  );
}

function FitCamera({ units, centerY }: { units: number; centerY: number }) {
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    cam.zoom = size.height / units;
    cam.position.set(0, centerY, 10);
    // R3F aims the camera at the origin on creation; re-aim it at the framing centre.
    cam.lookAt(0, centerY, 0);
    cam.updateProjectionMatrix();
  }, [size, units, centerY, camera]);
  return null;
}

/** Self-contained orthographic canvas framing one character (profile header, level-up, rewards). */
export function CharacterPortrait({
  guideKey,
  anim = 'idle',
  animationKey,
  reduced,
  units = 3.7,
  centerY = 1.55,
  scale = 1,
  glow = true,
  flip = false,
  className,
  dpr = [1, 1.5],
}: {
  guideKey: string | null | undefined;
  anim?: GuideAnimation;
  animationKey?: number;
  reduced?: boolean;
  units?: number;
  centerY?: number;
  scale?: number;
  glow?: boolean;
  /** Mirror lateral gestures (for right-to-left layouts). */
  flip?: boolean;
  className?: string;
  dpr?: [number, number];
}) {
  const preset = presetOf(guideKey);
  return (
    <Canvas
      orthographic
      dpr={dpr}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, centerY, 10], zoom: 1, near: 0.1, far: 50 }}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      className={className}
    >
      <FitCamera units={units} centerY={centerY} />
      <DevProbe />
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 6, 6]} intensity={1.9} />
      <directionalLight position={[-4, 2, 3]} intensity={0.5} color="#8fb8ff" />
      <pointLight position={[0, 1.6, -2.2]} intensity={2.2} distance={7} color={preset.accent} />
      <AnimatedCharacter guideKey={guideKey} anim={anim} animationKey={animationKey} reduced={reduced} scale={scale} flip={flip} />
      {glow && <GlowSprite color={preset.accent} size={3} opacity={0.3} position={[0, 0.05, -0.5]} />}
    </Canvas>
  );
}
