import * as THREE from 'three';
import { B, type ArmRig, type CharacterRig, type FingerRig } from './build';
import type { GuideAnimation } from '@/stores/guide';

/** Every channel the animator drives. Values are offsets from the rest pose; "forward" is +z. */
export interface Pose {
  hipX: number;
  hipY: number;
  hipRoll: number;
  hipTwist: number;
  torsoLean: number;
  torsoSide: number;
  torsoTwist: number;
  headNod: number;
  headTurn: number;
  headTilt: number;
  gazeX: number;
  gazeY: number;
  /** 0 open .. 1 shut */
  lidClose: number;
  /** 1 normal, above 1 wide open */
  lidWide: number;
  /** lower lid raised (squint, smile) */
  lidLow: number;
  browRaise: number;
  browInnerL: number;
  browInnerR: number;
  browFurrow: number;
  /** 0 shut .. 1 wide open */
  jaw: number;
  smile: number;
  frown: number;
  mouthWide: number;
  mouthRound: number;
  shLx: number;
  shLy: number;
  shLz: number;
  elbL: number;
  wristLx: number;
  wristLz: number;
  gripL: number;
  pointL: number;
  spreadL: number;
  shRx: number;
  shRy: number;
  shRz: number;
  elbR: number;
  wristRx: number;
  wristRz: number;
  gripR: number;
  pointR: number;
  spreadR: number;
  thighL: number;
  kneeL: number;
  footL: number;
  thighR: number;
  kneeR: number;
  footR: number;
  hairSway: number;
}

export const restPose = (): Pose => ({
  hipX: 0, hipY: 0, hipRoll: 0, hipTwist: 0,
  torsoLean: 0, torsoSide: 0, torsoTwist: 0,
  headNod: 0, headTurn: 0, headTilt: 0,
  gazeX: 0, gazeY: 0,
  lidClose: 0, lidWide: 1, lidLow: 0,
  browRaise: 0, browInnerL: 0, browInnerR: 0, browFurrow: 0,
  jaw: 0, smile: 0.2, frown: 0, mouthWide: 0, mouthRound: 0,
  shLx: 0, shLy: 0, shLz: -0.1, elbL: 0.16, wristLx: 0, wristLz: 0, gripL: 0.35, pointL: 0, spreadL: 0,
  shRx: 0, shRy: 0, shRz: 0.1, elbR: 0.16, wristRx: 0, wristRz: 0, gripR: 0.35, pointR: 0, spreadR: 0,
  thighL: 0, kneeL: 0.04, footL: 0, thighR: 0, kneeR: 0.04, footR: 0,
  hairSway: 0,
});

export interface PoseInput {
  anim: GuideAnimation;
  /** seconds since the animation started */
  t: number;
  /** 0..1 blend of the walk cycle */
  walk: number;
  seed?: number;
  /** mirror lateral gestures (the guide stands on the left of the screen) */
  flip?: boolean;
  /** the guide is speaking: its mouth follows syllables */
  speaking?: boolean;
  /** where to point: the offset from the body centre in world units, and half the shoulder width */
  point?: { dx: number; dy: number; sx: number } | null;
}

const s = Math.sin;
const c = Math.cos;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
/** smooth 0..1 pulse that favours 1 (the guide looks at the thing longer than at the viewer) */
const glance = (t: number) => 0.5 + 0.5 * Math.tanh(s(t * 1.3) * 2.6);

/** Mouth shapes for one syllable each. */
const VOWELS = [
  { jaw: 0.55, wide: 0.1, round: 0.1 }, // a
  { jaw: 0.3, wide: 0.7, round: 0 }, // e
  { jaw: 0.45, wide: 0, round: 0.85 }, // o
  { jaw: 0.2, wide: 0, round: 1 }, // u
  { jaw: 0.02, wide: 0.2, round: 0.1 }, // m, b, p
  { jaw: 0.26, wide: 0.35, round: 0.2 }, // l, n
  { jaw: 0.12, wide: 0.3, round: 0.1 }, // f, s, t
];

/** Points with the index finger. The arm nearest the target straightens toward it; head and eyes follow. */
function pointAt(p: Pose, t: number, dx: number, dy: number, sx: number, flip: boolean) {
  const right = flip ? dx <= 0 : dx >= 0;
  // Keep the arm on its own side: it may swing from just past vertical to about 50° below horizontal.
  const raw = Math.atan2(dy, dx - (right ? sx : -sx));
  const th = right ? clamp(raw, -0.9, Math.PI * 0.56) : clamp(raw < 0 ? raw + Math.PI * 2 : raw, Math.PI * 0.44, Math.PI * 1.28);
  const phi = th + Math.PI / 2;
  const tap = s(t * 3.2) * 0.03 + (t < 0.7 ? s(t * 16) * 0.05 * (1 - t / 0.7) : 0);
  if (right) {
    p.shRz = phi + tap;
    p.shRx = 0;
    p.elbR = 0.1;
    p.pointR = 1;
    p.gripR = 1;
    // the free hand rests on the hip
    p.shLz = -0.55;
    p.elbL = 1.2;
    p.gripL = 0.9;
  } else {
    p.shLz = phi + tap;
    p.shLx = 0;
    p.elbL = 0.1;
    p.pointL = 1;
    p.gripL = 1;
    p.shRz = 0.55;
    p.elbR = 1.2;
    p.gripR = 0.9;
  }
  // Glance between the target and the viewer.
  const look = glance(t);
  const turn = clamp(dx * 0.5, -0.85, 0.85);
  const nod = clamp(-dy * 0.3, -0.45, 0.5);
  p.headTurn = turn * look;
  p.headNod = nod * look;
  p.gazeX = clamp(dx * 0.25, -0.6, 0.6) * (0.35 + 0.65 * look);
  p.gazeY = clamp(-dy * 0.15, -0.5, 0.5) * (0.35 + 0.65 * look);
  p.torsoTwist = turn * 0.3;
  p.torsoSide = (right ? -1 : 1) * 0.05;
  p.browRaise = 0.25;
  p.smile = 0.45;
}

/** Compute the target pose for an animation at time t. */
export function targetPose({ anim, t, walk, seed = 0, flip = false, speaking = false, point }: PoseInput): Pose {
  const p = restPose();

  // Idle: breathing, a slow weight shift, wandering eyes.
  p.hipX = s(t * 0.42 + seed) * 0.012;
  p.hipRoll = s(t * 0.42 + seed) * 0.015;
  p.torsoLean = 0.02 + s(t * 1.5 + seed) * 0.012;
  p.torsoSide = -s(t * 0.42 + seed) * 0.02;
  p.headNod = s(t * 0.9 + seed) * 0.03;
  p.headTurn = s(t * 0.31 + seed * 2) * 0.08;
  p.headTilt = s(t * 0.27 + seed) * 0.03;
  p.gazeX = s(t * 0.23 + seed) * 0.1;
  p.gazeY = s(t * 0.17) * 0.05;
  p.gripL = 0.35 + s(t * 0.8) * 0.05;
  p.gripR = 0.35 + s(t * 0.8 + 2) * 0.05;
  p.hairSway = s(t * 1.1 + seed) * 0.02;

  switch (anim) {
    case 'wave': {
      // The arm swings up beside the head and the forearm rocks; the palm turns to the viewer.
      const w = t * 8.5;
      p.shRz = 2.35 + s(w) * 0.1;
      p.shRx = -0.15;
      p.shRy = 1.1;
      p.elbR = 0.55 + s(w + 0.6) * 0.3;
      p.wristRz = s(w + 1.2) * 0.25;
      p.gripR = 0.08;
      p.spreadR = 0.7;
      p.headTilt = -0.12;
      p.torsoSide = -0.05;
      p.smile = 0.8;
      p.browRaise = 0.35;
      break;
    }
    case 'pointLeft':
    case 'pointRight':
    case 'pointDown': {
      const fallback = anim === 'pointLeft' ? { dx: -2.2, dy: 0.3 } : anim === 'pointRight' ? { dx: 2.2, dy: 0.3 } : { dx: (flip ? 1 : -1) * 0.9, dy: -1.4 };
      pointAt(p, t, point?.dx ?? fallback.dx, point?.dy ?? fallback.dy, point?.sx ?? 0.215, flip);
      break;
    }
    case 'celebrate': {
      // Arms up in a "V", pumping; the body hops; a laughing mouth and squinting eyes.
      const pump = s(t * 7.5);
      p.shLz = -(2.35 + Math.abs(pump) * 0.12);
      p.shRz = 2.35 + Math.abs(pump + 1.5) * 0.12;
      p.shLy = 1.2;
      p.shRy = -1.2;
      p.elbL = 0.45 + s(t * 7.5) * 0.2;
      p.elbR = 0.45 + s(t * 7.5 + 1.5) * 0.2;
      p.gripL = p.gripR = 0.1;
      p.spreadL = p.spreadR = 0.8;
      p.hipY = Math.abs(s(t * 5.5)) * 0.16;
      p.kneeL = p.kneeR = Math.max(0, -s(t * 11)) * 0.35 + 0.05;
      p.headTilt = s(t * 5.5) * 0.14;
      p.headNod = -0.1;
      p.smile = 1;
      p.lidLow = 0.6;
      p.lidClose = 0.45;
      p.browRaise = 0.6;
      if (!speaking) p.jaw = 0.25 + 0.25 * Math.abs(s(t * 7));
      p.hairSway += s(t * 11) * 0.05;
      break;
    }
    case 'happy': {
      p.smile = 1;
      p.lidLow = 0.5;
      p.hipY = Math.abs(s(t * 4)) * 0.05;
      p.headTilt = 0.1;
      p.shLz = -0.5;
      p.shRz = 0.5;
      p.elbL = p.elbR = 0.6;
      p.gripL = p.gripR = 0.2;
      p.spreadL = p.spreadR = 0.5;
      p.browRaise = 0.3;
      break;
    }
    case 'think': {
      // Hand to the chin, eyes up and to the side, one brow raised.
      p.headTilt = 0.22;
      p.headTurn = 0.15;
      p.shRx = -1.05;
      p.shRz = 0.28;
      p.elbR = 2.05;
      p.wristRx = 0.5;
      p.gripR = 0.9;
      p.pointR = 0.2;
      p.gazeX = 0.55;
      p.gazeY = -0.5;
      p.browInnerR = 0.45;
      p.smile = 0.2;
      p.mouthWide = 0.3;
      p.jaw = 0.03;
      break;
    }
    case 'surprised': {
      const settle = ease(Math.min(1, t / 0.5));
      p.lidWide = 1 + 0.5 * settle;
      p.browRaise = settle;
      p.jaw = 0.75 * settle;
      p.mouthRound = 0.6 * settle;
      p.smile = 0.1;
      p.headNod = -0.2 * settle;
      p.shLx = -1.2 * settle;
      p.shRx = -1.2 * settle;
      p.shLz = -0.5 * settle;
      p.shRz = 0.5 * settle;
      p.elbL = p.elbR = 1.6 * settle;
      p.gripL = p.gripR = 0.05;
      p.spreadL = p.spreadR = settle;
      p.hipY = t < 0.5 ? Math.abs(s(t * 6)) * 0.2 : 0;
      p.hairSway += s(t * 12) * 0.08 * (1 - settle);
      break;
    }
    case 'sad': {
      p.headNod = 0.32;
      p.headTilt = 0.12;
      p.browInnerL = p.browInnerR = 0.5;
      p.browFurrow = 0.3;
      p.frown = 1;
      p.smile = 0;
      p.jaw = 0.02;
      p.shLz = -0.04;
      p.shRz = 0.04;
      p.elbL = p.elbR = 0.08;
      p.torsoLean = 0.14;
      p.hipY = -0.04;
      p.gazeY = 0.5;
      p.lidClose = 0.15;
      break;
    }
    case 'confused': {
      // Head tilt and a shrug.
      p.headTilt = -0.28;
      p.headTurn = -0.1;
      p.shLz = -0.6;
      p.shRz = 0.6;
      p.shLy = 1.0;
      p.shRy = -1.0;
      p.elbL = p.elbR = 1.25;
      p.spreadL = p.spreadR = 0.6;
      p.gripL = p.gripR = 0.2;
      p.browInnerL = 0.4;
      p.browRaise = 0.2;
      p.smile = 0.1;
      p.frown = 0.4;
      p.mouthWide = 0.2;
      p.jaw = 0.15;
      p.gazeX = -0.4;
      p.gazeY = -0.3;
      p.torsoLean = -0.03;
      break;
    }
    case 'sleep': {
      p.lidClose = 1;
      p.headNod = 0.42;
      p.headTilt = 0.08;
      p.torsoLean = 0.06 + s(t * 1.1) * 0.03;
      p.jaw = 0.08;
      p.gripL = p.gripR = 0.6;
      break;
    }
    default:
      break;
  }

  // Speaking: the head and brows ride the sentences and the hands explain.
  if (speaking && anim !== 'sleep') {
    p.headNod += s(t * 2.3) * 0.04 + Math.max(0, s(t * 1.1)) * 0.03;
    p.headTurn += s(t * 0.8 + 1) * 0.12;
    p.headTilt += s(t * 1.15) * 0.06;
    p.browRaise = Math.max(p.browRaise, 0.15 + Math.pow(Math.max(0, s(t * 3.1)), 3) * 0.45);
    p.smile = Math.max(p.smile, 0.5);
    if (anim === 'talk' || anim === 'idle') {
      const lead = s(t * 2.1) * 0.14;
      p.shRx = -0.62 + lead;
      p.shRz = 0.42;
      p.shRy = -1.25;
      p.elbR = 1.2 + s(t * 2.7 + 0.8) * 0.12;
      p.wristRx = -0.25;
      p.gripR = 0.25;
      p.spreadR = 0.45;
      p.shLx = -0.38 + s(t * 1.7 + 1) * 0.16;
      p.shLz = -0.36;
      p.shLy = 1.25;
      p.elbL = 0.95 + s(t * 2.2 + 2) * 0.14;
      p.wristLx = -0.2;
      p.gripL = 0.3;
      p.spreadL = 0.35;
      p.torsoTwist += s(t * 0.6) * 0.04;
    }
  }

  // Walk cycle overlay: legs swing from the hip with knee flexion on the swing side, arms counter-swing.
  if (walk > 0) {
    const w = t * 13.5;
    const swing = Math.max(0, c(w));
    const swingR = Math.max(0, -c(w));
    p.thighL = lerp(p.thighL, s(w) * 0.62, walk);
    p.thighR = lerp(p.thighR, -s(w) * 0.62, walk);
    p.kneeL = lerp(p.kneeL, 0.08 + 0.85 * Math.pow(swing, 1.2), walk);
    p.kneeR = lerp(p.kneeR, 0.08 + 0.85 * Math.pow(swingR, 1.2), walk);
    p.footL = lerp(p.footL, -p.thighL * 0.55 - p.kneeL * 0.4 + 0.3 * Math.max(0, s(w - 1.2)), walk);
    p.footR = lerp(p.footR, -p.thighR * 0.55 - p.kneeR * 0.4 + 0.3 * Math.max(0, s(w - 1.2 + Math.PI)), walk);
    p.shLx = lerp(p.shLx, s(w) * 0.42, walk);
    p.shRx = lerp(p.shRx, -s(w) * 0.42, walk);
    p.shLz = lerp(p.shLz, -0.1, walk);
    p.shRz = lerp(p.shRz, 0.1, walk);
    p.elbL = lerp(p.elbL, 0.3 + 0.3 * Math.max(0, -s(w)), walk);
    p.elbR = lerp(p.elbR, 0.3 + 0.3 * Math.max(0, s(w)), walk);
    p.gripL = lerp(p.gripL, 0.5, walk);
    p.gripR = lerp(p.gripR, 0.5, walk);
    p.hipY = lerp(p.hipY, Math.abs(s(w)) * 0.035, walk);
    p.hipRoll = lerp(p.hipRoll, s(w) * 0.05, walk);
    p.hipTwist = lerp(p.hipTwist, s(w) * 0.1, walk);
    p.torsoTwist = lerp(p.torsoTwist, -s(w) * 0.12, walk);
    p.torsoLean = lerp(p.torsoLean, 0.07, walk);
    p.headNod = lerp(p.headNod, s(w) * 0.02, walk);
    p.hairSway = lerp(p.hairSway, -0.06 + s(w) * 0.04, walk);
  }
  return flip ? mirror(p) : p;
}

/** Mirror a pose left-to-right (for a guide standing on the left of the screen). */
function mirror(p: Pose): Pose {
  return {
    ...p,
    hipX: -p.hipX,
    hipRoll: -p.hipRoll,
    hipTwist: -p.hipTwist,
    torsoSide: -p.torsoSide,
    torsoTwist: -p.torsoTwist,
    headTurn: -p.headTurn,
    headTilt: -p.headTilt,
    gazeX: -p.gazeX,
    browInnerL: p.browInnerR,
    browInnerR: p.browInnerL,
    shLx: p.shRx, shLy: -p.shRy, shLz: -p.shRz, elbL: p.elbR, wristLx: p.wristRx, wristLz: -p.wristRz, gripL: p.gripR, pointL: p.pointR, spreadL: p.spreadR,
    shRx: p.shLx, shRy: -p.shLy, shRz: -p.shLz, elbR: p.elbL, wristRx: p.wristLx, wristRz: -p.wristLz, gripR: p.gripL, pointR: p.pointL, spreadR: p.spreadL,
  };
}

export interface StepInput {
  anim: GuideAnimation;
  /** seconds since the previous frame */
  dt: number;
  /** 0..1 blend of the walk cycle */
  walking?: number;
  reduced?: boolean;
  /** mirror lateral gestures (the guide stands on the left of the screen) */
  flip?: boolean;
  speaking?: boolean;
  point?: PoseInput['point'];
}

export function createAnimator(rig: CharacterRig) {
  const current = restPose();
  const blink = { next: 1.2 + Math.random() * 1.5, until: 0 };
  const saccade = { next: 0.6, x: 0, y: 0 };
  const lips = { next: 0, jaw: 0.05, wide: 0, round: 0 };
  let t = 0;

  const curl = (f: FingerRig, k: number) => {
    f.base.rotation.z = k;
    f.mid.rotation.z = k * 1.1;
  };
  const arm = (a: ArmRig, x: number, y: number, z: number, elb: number, wx: number, wz: number, grip: number, point: number, spread: number) => {
    // Limbs hang along -y: a negative X rotation swings them forward, a positive one bends the elbow back.
    a.shoulder.rotation.set(-x, y, z);
    a.elbow.rotation.x = -elb;
    a.hand.rotation.set(-wx, 0, wz);
    curl(a.index, grip * 1.6 * (1 - point));
    curl(a.middle, grip * 1.6);
    curl(a.ring, grip * 1.62);
    curl(a.pinky, grip * 1.6);
    a.index.base.rotation.x = spread * 0.16;
    a.middle.base.rotation.x = spread * 0.05;
    a.ring.base.rotation.x = -spread * 0.05;
    a.pinky.base.rotation.x = -spread * 0.2;
    a.thumb.base.rotation.set(-1.0, 0.35, 0.25 + grip * 0.9 - point * 0.5);
    a.thumb.mid.rotation.z = 0.3 + grip * 0.6;
  };

  const apply = () => {
    const k = current;
    rig.hips.position.set(k.hipX, B.hipY + k.hipY, 0);
    rig.hips.rotation.set(0, k.hipTwist, k.hipRoll);
    rig.torso.rotation.set(k.torsoLean, k.torsoTwist, k.torsoSide);
    rig.head.rotation.set(k.headNod, k.headTurn, k.headTilt);
    rig.eyeL.rotation.set(k.gazeY, k.gazeX, 0);
    rig.eyeR.rotation.set(k.gazeY, k.gazeX, 0);
    // Lids are shells that rotate over the eyeball: the upper lid's axis angle above "forward" sets the opening.
    const top = 1.84 - 0.99 * Math.min(1, k.lidClose) + 0.5 * (k.lidWide - 1);
    const low = 1.79 - 0.41 * Math.min(1, k.lidClose + k.lidLow * 0.6);
    rig.lidTopL.rotation.x = rig.lidTopR.rotation.x = Math.PI / 2 - top;
    rig.lidLowL.rotation.x = rig.lidLowR.rotation.x = Math.PI / 2 + low;
    rig.browL.position.y = rig.browR.position.y = rig.browY + k.browRaise * 0.014 - k.browFurrow * 0.006;
    rig.browL.rotation.z = k.browInnerL * 0.35 - k.browFurrow * 0.3;
    rig.browR.rotation.z = -(k.browInnerR * 0.35 - k.browFurrow * 0.3);
    const morphs = rig.face.morphTargetInfluences!;
    morphs[0] = THREE.MathUtils.clamp(k.jaw, 0, 1);
    morphs[1] = k.smile;
    morphs[2] = k.frown;
    rig.jaw.rotation.x = k.jaw * 0.2;
    rig.mouthIn.scale.y = (rig.mouthIn.userData.baseY as number) * (0.3 + 0.7 * THREE.MathUtils.clamp(k.jaw, 0, 1));
    rig.mouth.scale.set(1 + 0.3 * k.mouthWide - 0.32 * k.mouthRound, 1 - 0.08 * k.mouthWide + 0.05 * k.mouthRound, 1 + 0.3 * k.mouthRound);
    rig.mouth.position.z = 0.2 + k.mouthRound * 0.006;
    arm(rig.armL, k.shLx, k.shLy, k.shLz, k.elbL, k.wristLx, k.wristLz, k.gripL, k.pointL, k.spreadL);
    arm(rig.armR, k.shRx, k.shRy, k.shRz, k.elbR, k.wristRx, k.wristRz, k.gripR, k.pointR, k.spreadR);
    rig.thighL.rotation.x = -k.thighL;
    rig.shinL.rotation.x = k.kneeL;
    rig.footL.rotation.x = k.footL;
    rig.thighR.rotation.x = -k.thighR;
    rig.shinR.rotation.x = k.kneeR;
    rig.footR.rotation.x = k.footR;
    rig.hair.rotation.set(k.hairSway, 0, -k.hipRoll * 1.5);
  };

  const lambda = (key: keyof Pose) => {
    switch (key) {
      case 'lidClose':
        return 45;
      case 'jaw':
        return 30;
      case 'mouthWide':
      case 'mouthRound':
        return 22;
      case 'hipY':
      case 'thighL':
      case 'thighR':
      case 'kneeL':
      case 'kneeR':
      case 'footL':
      case 'footR':
        return 18;
      default:
        return 11;
    }
  };

  return {
    current,
    /** Advance one frame. */
    step({ anim, dt, walking = 0, reduced = false, flip = false, speaking = false, point = null }: StepInput) {
      t += dt;
      const target = targetPose({ anim, t, walk: walking, flip, speaking, point });
      // Blink every few seconds, with the occasional double blink, unless the pose already shuts the eyes.
      const controlsEyes = anim === 'sleep' || anim === 'celebrate' || anim === 'sad';
      if (!controlsEyes && !reduced) {
        if (t > blink.next) {
          blink.until = t + 0.11;
          blink.next = t + (Math.random() < 0.15 ? 0.3 : 2.2 + Math.random() * 3);
        }
        if (t < blink.until) target.lidClose = 1;
        // small darting eye movements keep the gaze alive
        if (t > saccade.next) {
          saccade.next = t + 0.5 + Math.random() * 1.3;
          saccade.x = (Math.random() - 0.5) * 0.14;
          saccade.y = (Math.random() - 0.5) * 0.08;
        }
        target.gazeX += saccade.x;
        target.gazeY += saccade.y;
      }
      // Lip sync: a new syllable every 70–150 ms with short pauses, like natural speech.
      if (speaking && !reduced) {
        if (t > lips.next) {
          const pause = Math.random() < 0.12;
          const v = pause ? { jaw: 0.06, wide: 0.05, round: 0.05 } : VOWELS[Math.floor(Math.random() * VOWELS.length)];
          lips.jaw = v.jaw * (0.75 + Math.random() * 0.35);
          lips.wide = v.wide;
          lips.round = v.round;
          lips.next = t + (pause ? 0.22 : 0.07 + Math.random() * 0.08);
        }
        target.jaw = Math.max(target.jaw * 0.3, lips.jaw);
        target.mouthWide = lips.wide;
        target.mouthRound = lips.round;
      }
      for (const key of Object.keys(current) as (keyof Pose)[]) {
        (current[key] as number) = THREE.MathUtils.damp(current[key] as number, target[key] as number, reduced ? 30 : lambda(key), dt);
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
