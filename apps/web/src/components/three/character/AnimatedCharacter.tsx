import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { CharacterModel, type CharacterRig } from './CharacterModel';
import { createAnimator, type Animator } from './animator';
import { presetOf } from './presets';
import { GlowSprite } from '../materials';
import { useGuideStore, type GuideAnimation } from '@/stores/guide';

/** Where the index finger should point, relative to the body centre, in world units. */
export interface PointTarget {
  dx: number;
  dy: number;
  /** half the shoulder width in world units */
  sx: number;
}

/** Height of the world seen by the tutorial stage's camera. */
export const VIEW_HEIGHT = 10;

/** Where the tutorial stage has the character this frame. */
export interface WalkState {
  x: number;
  y: number;
  /** 0..1 blend of the walk cycle */
  walking: number;
  /** body yaw in radians */
  facing: number;
}

/**
 * Soft studio lighting for the characters: a once-rendered environment gives skin, hair and eyes their
 * reflections (and the eyes their catchlights); one shadow-casting key light models the form.
 */
export function CharacterLighting({ accent = '#b5854f' }: { accent?: string }) {
  return (
    <>
      <Environment resolution={256} frames={1} environmentIntensity={1.3}>
        <Lightformer form="rect" intensity={2.2} scale={[6, 5, 1]} position={[2.2, 4.5, 5]} rotation={[-0.5, 0.4, 0]} color="#fff3e0" />
        <Lightformer form="rect" intensity={1.1} scale={[5, 5, 1]} position={[-5, 1.5, 3.5]} rotation={[0, -0.9, 0]} color="#dbe7ff" />
        <Lightformer form="rect" intensity={0.9} scale={[8, 4, 1]} position={[0, 1.5, 7]} color="#fff8ee" />
        <Lightformer form="ring" intensity={1.6} scale={[3, 3, 1]} position={[0, 4, -5]} color={accent} />
        <Lightformer form="rect" intensity={0.5} scale={[10, 10, 1]} position={[0, -5, 0]} rotation={[Math.PI / 2, 0, 0]} color="#f3e6cf" />
      </Environment>
      <directionalLight position={[2.4, 6, 5]} intensity={1.15} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0003} shadow-normalBias={0.03} shadow-radius={4}>
        <orthographicCamera attach="shadow-camera" args={[-2.5, 2.5, 4.2, -0.6, 0.5, 20]} />
      </directionalLight>
      <directionalLight position={[-3, 2.5, 5]} intensity={0.4} color="#e4ecff" />
      <ambientLight intensity={0.35} />
    </>
  );
}

export interface AnimatedCharacterProps {
  guideKey: string | null | undefined;
  anim: GuideAnimation;
  animationKey?: number;
  reduced?: boolean;
  position?: [number, number, number];
  scale?: number;
  /** yaw the character toward (0 faces the viewer) */
  faceY?: number;
  /** Mirror lateral gestures (the character stands on the left of the screen). */
  flip?: boolean;
  /** The character is speaking: its mouth follows syllables and its hands gesture. Defaults to the tutorial's speech state. */
  speaking?: boolean;
  /** Where pointing gestures aim. Defaults to the element the tutorial highlights; `null` disables pointing. */
  point?: PointTarget | null;
  /** The stage writes the character's spot and walk here every frame; without it the character stands at `position`. */
  walk?: React.MutableRefObject<WalkState>;
}

/**
 * A character standing in place, driven by the animator. Drop it inside any R3F scene with `CharacterLighting`.
 */
export function AnimatedCharacter({ guideKey, anim, animationKey, reduced, position = [0, 0, 0], scale = 1, faceY = 0, flip = false, speaking, point, walk }: AnimatedCharacterProps) {
  const rigRef = useRef<CharacterRig>(null);
  const animatorRef = useRef<(Animator & { rig: CharacterRig }) | null>(null);
  const lastKey = useRef(animationKey);
  const size = useThree((s) => s.size);
  const preset = presetOf(guideKey);

  useEffect(() => {
    if (animatorRef.current && animationKey !== undefined && animationKey !== lastKey.current) {
      animatorRef.current.resetClock();
      lastKey.current = animationKey;
    }
  }, [animationKey]);

  useFrame((_, dt) => {
    const rig = rigRef.current;
    // The rig is rebuilt when the guide changes; the animator follows it.
    if (!rig) return;
    if (!animatorRef.current || animatorRef.current.rig !== rig) animatorRef.current = Object.assign(createAnimator(rig), { rig });
    const a = animatorRef.current;
    const w = walk?.current;
    if (w) {
      rig.root.position.set(w.x, w.y, 0);
      rig.root.rotation.y = w.facing;
    } else {
      rig.root.position.set(position[0], position[1], position[2]);
      rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, faceY, 6, dt);
    }
    rig.root.scale.setScalar(scale);
    const guide = useGuideStore.getState();
    // Without an explicit target, pointing gestures aim at whatever the tutorial is highlighting.
    let aim = point;
    if (aim === undefined && guide.target) {
      const halfW = ((size.width || 1) / (size.height || 1)) * (VIEW_HEIGHT / 2);
      aim = { dx: (guide.target.x - 0.5) * 2 * halfW - rig.root.position.x, dy: VIEW_HEIGHT / 2 - guide.target.y * VIEW_HEIGHT - (rig.root.position.y + 2.3 * scale), sx: 0.215 * scale };
    }
    a.step({ anim, dt: Math.min(dt, 0.1), walking: w ? w.walking : 0, reduced, flip, speaking: speaking ?? guide.speaking, point: aim ?? null });
  });

  return (
    <>
      <GlowSprite color={preset.accent} size={2.9 * scale} opacity={0.3} position={[position[0], position[1] + 1.7 * scale, position[2] - 0.6]} />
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
  speaking = false,
  point,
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
  speaking?: boolean;
  /** Where pointing gestures aim; unset falls back to the tutorial's highlighted element, then the pose's default. */
  point?: PointTarget | null;
  className?: string;
  dpr?: [number, number];
}) {
  const preset = presetOf(guideKey);
  return (
    <Canvas
      orthographic
      shadows
      dpr={dpr}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, centerY, 10], zoom: 1, near: 0.1, far: 50 }}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      className={className}
    >
      <FitCamera units={units} centerY={centerY} />
      <CharacterLighting accent={preset.accent} />
      <AnimatedCharacter guideKey={guideKey} anim={anim} animationKey={animationKey} reduced={reduced} scale={scale} flip={flip} speaking={speaking} point={point} />
      {glow && <GlowSprite color={preset.accent} size={3} opacity={0.28} position={[0, 0.05, -0.8]} />}
    </Canvas>
  );
}
