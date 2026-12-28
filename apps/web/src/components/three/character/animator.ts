import * as THREE from 'three';
import type { CharacterRig } from './CharacterModel';
import type { GuideAnimation } from '@/stores/guide';

/** Every channel the animator can drive. Values are deltas from the rest pose. */
export interface Pose {
  bodyBob: number;
  bodyLean: number;
  bodyTilt: number;
  bodySquash: number; // 0 = none, >0 squash
  headNod: number;
  headTurn: number;
  headTilt: number;
  armLX: number;
  armLZ: number;
  armRX: number;
  armRZ: number;
  legLX: number;
  legRX: number;
  eyeOpen: number; // 1 open, 0 closed
  eyeWide: number; // 1 normal
  eyeLookX: number;
  eyeLookY: number;
  browL: number; // rotation z
  browR: number;
  browRaise: number;
  smile: number; // scale x of smile (0..1.3)
  mouthOpen: number; // 0..1
  frown: number; // 0..1 flips the smile
  hatWobble: number;
  sway: number; // back pieces swing
  hopY: number;
}

export const restPose = (): Pose => ({
  bodyBob: 0, bodyLean: 0, bodyTilt: 0, bodySquash: 0,
  headNod: 0, headTurn: 0, headTilt: 0,
  armLX: 0, armLZ: 0.22, armRX: 0, armRZ: -0.22,
  legLX: 0, legRX: 0,
  eyeOpen: 1, eyeWide: 1, eyeLookX: 0, eyeLookY: 0,
  browL: 0, browR: 0, browRaise: 0,
  smile: 1, mouthOpen: 0, frown: 0,
  hatWobble: 0, sway: 0, hopY: 0,
});

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = THREE.MathUtils.lerp;

/**
 * Compute the target pose for an animation at time t (seconds since the animation started).
 * `walk` in [0,1] blends in the walk cycle used while entering/exiting.
 */
// The arm groups hang straight down from pivots at x = -0.56 (left) and +0.56 (right).
// A positive Z rotation swings a hanging arm toward +X, so "away from the body" is
// negative Z for the left arm and positive Z for the right one.
export function targetPose(anim: GuideAnimation, t: number, walk: number, seed = 0, flip = false): Pose {
  const p = restPose();
  const s = Math.sin;
  const c = Math.cos;

  // idle breathing baseline (always on)
  p.bodyBob = s(t * 2.1 + seed) * 0.018;
  p.headNod = s(t * 1.3 + seed) * 0.035;
  p.headTurn = s(t * 0.6 + seed * 2) * 0.06;
  p.armLX = s(t * 2.1 + seed) * 0.04;
  p.armRX = -s(t * 2.1 + seed) * 0.04;
  p.sway = s(t * 1.7 + seed) * 0.03;

  switch (anim) {
    case 'talk': {
      const talking = s(t * 1.7) > -0.35;
      p.mouthOpen = talking ? (0.35 + 0.45 * Math.abs(s(t * 10.5))) : 0.05;
      p.headNod += s(t * 3.1) * 0.05;
      p.headTilt = s(t * 1.1) * 0.08;
      p.armRX = -0.7 + s(t * 2.8) * 0.25;
      p.armRZ = -0.45;
      p.armLX = -0.3 + s(t * 2.3 + 1) * 0.15;
      p.browRaise = 0.3 + Math.max(0, s(t * 1.9)) * 0.5;
      p.smile = 1.05;
      break;
    }
    case 'wave': {
      // Right arm swings out and up beside the head, then rocks side to side.
      p.armRZ = 2.2 + s(t * 7.5) * 0.3;
      p.armRX = 0.25; // slightly toward the viewer
      p.headTilt = -0.14;
      p.bodyLean = -0.05;
      p.smile = 1.25;
      p.mouthOpen = 0.35 + 0.25 * Math.abs(s(t * 4));
      p.eyeOpen = s(t * 6) > 0.85 ? 0.1 : 1;
      p.browRaise = 0.8;
      break;
    }
    case 'pointLeft': {
      // Left arm reaches straight out to the viewer's left; head and eyes follow it.
      p.armLZ = -(1.6 + s(t * 5) * 0.08);
      p.headTurn = -0.42;
      p.headTilt = -0.1;
      p.eyeLookX = -0.6;
      p.smile = 1.1;
      p.mouthOpen = 0.3 + 0.3 * Math.abs(s(t * 7));
      p.bodyLean = 0.08;
      break;
    }
    case 'pointRight': {
      p.armRZ = 1.6 + s(t * 5) * 0.08;
      p.headTurn = 0.42;
      p.headTilt = 0.1;
      p.eyeLookX = 0.6;
      p.smile = 1.1;
      p.mouthOpen = 0.3 + 0.3 * Math.abs(s(t * 7));
      p.bodyLean = -0.08;
      break;
    }
    case 'pointDown': {
      // Left arm angles down toward the bottom of the screen while the head looks after it.
      p.armLZ = -(0.38 + s(t * 5) * 0.06);
      p.armLX = -0.3; // toward the viewer
      p.headNod = 0.42;
      p.headTurn = -0.3;
      p.eyeLookY = -0.8;
      p.eyeLookX = -0.4;
      p.smile = 1.1;
      p.mouthOpen = 0.3 + 0.3 * Math.abs(s(t * 6));
      p.bodyLean = 0.06;
      p.bodyTilt = 0.1;
      break;
    }
    case 'celebrate': {
      // Both arms swing outward and up into a "V" and pump while the body hops.
      const pump = s(t * 8);
      p.armLZ = -2.5 - pump * 0.22;
      p.armRZ = 2.5 + pump * 0.22;
      p.hopY = Math.abs(s(t * 5.5)) * 0.28;
      p.bodySquash = Math.max(0, c(t * 11)) * 0.08;
      p.headTilt = s(t * 5.5) * 0.2;
      p.mouthOpen = 0.85;
      p.smile = 1.3;
      p.eyeOpen = 0.15; // happy closed eyes
      p.browRaise = 1;
      p.hatWobble = s(t * 11) * 0.25;
      break;
    }
    case 'happy': {
      p.smile = 1.3;
      p.eyeOpen = 0.18;
      p.mouthOpen = 0.5 + 0.2 * s(t * 6);
      p.headTilt = 0.1;
      p.hopY = Math.abs(s(t * 4)) * 0.08;
      p.armLZ = 0.55;
      p.armRZ = -0.55;
      break;
    }
    case 'think': {
      p.headTilt = 0.28;
      p.headNod = 0.18;
      p.armRX = -1.45;
      p.armRZ = -0.85;
      p.armLX = -0.9;
      p.armLZ = 0.75;
      p.eyeLookX = 0.5;
      p.eyeLookY = 0.6;
      p.browL = -0.35;
      p.browR = 0.15;
      p.smile = 0.6;
      p.frown = 0.4;
      p.mouthOpen = 0;
      break;
    }
    case 'surprised': {
      const settle = ease(Math.min(1, t / 0.5));
      p.eyeWide = 1 + 0.35 * settle;
      p.browRaise = 1;
      p.mouthOpen = 1;
      p.smile = 0.5;
      p.headNod = -0.2 * settle;
      p.armLZ = 0.9 * settle;
      p.armRZ = -0.9 * settle;
      p.hopY = t < 0.5 ? Math.abs(s(t * 6)) * 0.25 : 0;
      p.hatWobble = s(t * 12) * 0.2 * (1 - settle);
      break;
    }
    case 'sad': {
      p.headNod = 0.35;
      p.headTilt = 0.15;
      p.browL = 0.35;
      p.browR = -0.35;
      p.frown = 1;
      p.smile = 0.7;
      p.mouthOpen = 0.1;
      p.armLZ = 0.08;
      p.armRZ = -0.08;
      p.bodyTilt = 0.12;
      p.eyeLookY = -0.5;
      break;
    }
    case 'confused': {
      p.headTilt = -0.3;
      p.browL = -0.4;
      p.browR = 0.25;
      p.smile = 0.4;
      p.mouthOpen = 0.25;
      p.armLX = -0.4;
      p.armLZ = 0.5;
      p.eyeLookX = -0.3;
      break;
    }
    case 'sleep': {
      p.eyeOpen = 0;
      p.headNod = 0.5;
      p.headTilt = 0.1;
      p.bodyBob = s(t * 1.1) * 0.04;
      p.mouthOpen = 0;
      p.smile = 0.8;
      break;
    }
    default:
      break;
  }

  // Walk cycle overlay
  if (walk > 0) {
    const w = t * 8.5;
    p.legLX = lerp(p.legLX, s(w) * 0.65, walk);
    p.legRX = lerp(p.legRX, -s(w) * 0.65, walk);
    p.armLX = lerp(p.armLX, -s(w) * 0.55, walk);
    p.armRX = lerp(p.armRX, s(w) * 0.55, walk);
    p.armLZ = lerp(p.armLZ, 0.28, walk);
    p.armRZ = lerp(p.armRZ, -0.28, walk);
    p.bodyBob = lerp(p.bodyBob, Math.abs(s(w)) * 0.07, walk);
    p.bodyLean = lerp(p.bodyLean, s(w) * 0.04, walk);
    p.hopY = lerp(p.hopY, 0, walk);
    p.headNod = lerp(p.headNod, s(w * 0.5) * 0.03, walk);
    p.sway = lerp(p.sway, -0.12 + s(w) * 0.08, walk);
  }
  return flip ? mirror(p) : p;
}

/**
 * Mirror a pose left-to-right (for a guide standing on the left of the screen).
 * Z rotations and lateral offsets flip sign, limbs swap sides, X rotations are unchanged.
 */
function mirror(p: Pose): Pose {
  return {
    ...p,
    bodyLean: -p.bodyLean,
    headTurn: -p.headTurn,
    headTilt: -p.headTilt,
    armLX: p.armRX,
    armLZ: -p.armRZ,
    armRX: p.armLX,
    armRZ: -p.armLZ,
    legLX: p.legRX,
    legRX: p.legLX,
    eyeLookX: -p.eyeLookX,
    browL: p.browR,
    browR: p.browL,
    hatWobble: -p.hatWobble,
  };
}

export function createAnimator(rig: CharacterRig) {
  const current = restPose();
  const blink = { next: 1.5 + Math.random() * 2, until: 0 };
  let t = 0;
  const tmp = new THREE.Vector3();

  const apply = () => {
    const c = current;
    rig.body.position.y = c.hopY;
    rig.body.rotation.z = c.bodyLean;
    rig.body.rotation.x = c.bodyTilt;
    const sq = c.bodySquash;
    rig.body.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
    rig.head.rotation.x = c.headNod;
    rig.head.rotation.y = c.headTurn;
    rig.head.rotation.z = c.headTilt;
    rig.armL.rotation.x = c.armLX;
    rig.armL.rotation.z = c.armLZ;
    rig.armR.rotation.x = c.armRX;
    rig.armR.rotation.z = c.armRZ;
    rig.legL.rotation.x = c.legLX;
    rig.legR.rotation.x = c.legRX;
    rig.eyeL.scale.set(c.eyeWide, Math.max(0.08, c.eyeOpen * c.eyeWide), 1);
    rig.eyeR.scale.set(c.eyeWide, Math.max(0.08, c.eyeOpen * c.eyeWide), 1);
    rig.eyeL.position.x = -0.22 + c.eyeLookX * 0.03;
    rig.eyeR.position.x = 0.22 + c.eyeLookX * 0.03;
    rig.eyeL.position.y = 0.06 + c.eyeLookY * 0.02;
    rig.eyeR.position.y = 0.06 + c.eyeLookY * 0.02;
    rig.browL.rotation.z = c.browL;
    rig.browR.rotation.z = -c.browR;
    rig.browL.position.y = 0.3 + c.browRaise * 0.04;
    rig.browR.position.y = 0.3 + c.browRaise * 0.04;
    rig.mouthSmile.scale.set(Math.max(0.01, c.smile), c.smile * (1 - c.frown * 2), 1);
    rig.mouthSmile.visible = c.mouthOpen < 0.35;
    rig.mouthOpen.visible = c.mouthOpen >= 0.05;
    rig.mouthOpen.scale.set(1, Math.max(0.05, c.mouthOpen), 1);
    rig.hat.rotation.z = c.hatWobble;
    rig.backSway.rotation.x = c.sway;
    void tmp;
  };

  return {
    current,
    /**
     * Advance one frame.
     * @param dt seconds since last frame
     * @param anim current animation
     * @param walking 0..1 walk-cycle blend
     * @param reduced simplify micro-motion when reduce-motion is on
     * @param flip mirror lateral gestures (character stands on the left)
     */
    step(dt: number, anim: GuideAnimation, walking: number, reduced: boolean, flip = false) {
      t += dt;
      const target = targetPose(anim, t, walking, 0, flip);
      // Blink: quick close/open every few seconds unless the animation controls the eyes.
      const controlsEyes = anim === 'celebrate' || anim === 'happy' || anim === 'sleep' || anim === 'wave';
      if (!controlsEyes && !reduced) {
        if (t > blink.next) {
          blink.until = t + 0.13;
          blink.next = t + 2 + Math.random() * 3;
        }
        if (t < blink.until) target.eyeOpen = 0.1;
      }
      const lambda = (k: keyof Pose) => {
        switch (k) {
          case 'mouthOpen':
          case 'hopY':
          case 'bodyBob':
          case 'legLX':
          case 'legRX':
            return 16;
          case 'eyeOpen':
          case 'eyeWide':
            return 24;
          default:
            return 10;
        }
      };
      for (const k of Object.keys(current) as (keyof Pose)[]) {
        const l = reduced ? 30 : lambda(k);
        (current[k] as number) = THREE.MathUtils.damp(current[k] as number, target[k] as number, l, dt);
      }
      apply();
    },
    /** Called when switching animation so oscillations restart from zero. */
    resetClock() {
      t = 0;
    },
  };
}

export type Animator = ReturnType<typeof createAnimator>;
