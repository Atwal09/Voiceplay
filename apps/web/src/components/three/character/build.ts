import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CharacterPreset } from './presets';

/* Proportions in character units: feet at y = 0, facing +z, about 3.1 tall (head = 1/6 of the height). */
export const B = {
  hipY: 1.5,
  legX: 0.105,
  kneeY: -0.74,
  ankleY: -0.68,
  torsoY: 1.56,
  shoulderY: 2.4,
  upperArm: 0.48,
  forearm: 0.44,
  headPivot: 2.58,
  headY: 0.25,
  headZ: 0.01,
  hx: 0.205,
  hy: 0.255,
  hz: 0.225,
  eyeX: 0.09,
  eyeY: 0.012,
  eyeZ: 0.152,
  eyeR: 0.05,
  iris: 0.033,
  mouthY: -0.11,
};

export interface FingerRig {
  base: THREE.Group;
  mid: THREE.Group;
}

export interface ArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Group;
  index: FingerRig;
  middle: FingerRig;
  ring: FingerRig;
  pinky: FingerRig;
  thumb: FingerRig;
}

/** Every joint the animator drives. Left/right are the viewer's left and right. */
export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  /** head mesh with morph targets: 0 = jaw open, 1 = smile, 2 = frown */
  face: THREE.Mesh;
  eyeL: THREE.Group;
  eyeR: THREE.Group;
  lidTopL: THREE.Group;
  lidTopR: THREE.Group;
  lidLowL: THREE.Group;
  lidLowR: THREE.Group;
  browL: THREE.Group;
  browR: THREE.Group;
  mouth: THREE.Group;
  /** the dark inside of the mouth, shown as the jaw opens */
  mouthIn: THREE.Mesh;
  jaw: THREE.Group;
  armL: ArmRig;
  armR: ArmRig;
  thighL: THREE.Group;
  shinL: THREE.Group;
  footL: THREE.Group;
  thighR: THREE.Group;
  shinR: THREE.Group;
  footR: THREE.Group;
  hair: THREE.Group;
  extras: THREE.Group;
  /** brow rest height, used by the animator to raise the brows */
  browY: number;
}

/* ------------------------------- helpers ------------------------------- */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const gauss = (dx: number, sx: number, dy: number, sy: number) => Math.exp(-(dx * dx) / sx - (dy * dy) / sy);

const group = (parent: THREE.Object3D, pos: [number, number, number] = [0, 0, 0]) => {
  const g = new THREE.Group();
  g.position.set(pos[0], pos[1], pos[2]);
  parent.add(g);
  return g;
};

const UNIT_SPHERE = new THREE.SphereGeometry(1, 28, 20);

function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot?: [number, number, number],
  scale?: [number, number, number],
) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Unit sphere stretched into an ellipsoid. */
const ellipsoid = (parent: THREE.Object3D, mat: THREE.Material, pos: [number, number, number], r: [number, number, number], rot?: [number, number, number]) =>
  part(parent, UNIT_SPHERE, mat, pos, rot, r);

const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 18);

function tube(points: THREE.Vector3[], radius: number, segments = 20, radial = 8, closed = false) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed, 'centripetal'), segments, radius, radial, closed);
}

/** A rounded strand of hair with capped ends. */
function strand(parent: THREE.Object3D, points: THREE.Vector3[], radius: number, mat: THREE.Material) {
  const m = part(parent, tube(points, radius, Math.max(8, points.length * 6), 8), mat);
  part(parent, UNIT_SPHERE, mat, [points[0].x, points[0].y, points[0].z], undefined, [radius, radius, radius]);
  const e = points[points.length - 1];
  part(parent, UNIT_SPHERE, mat, [e.x, e.y, e.z], undefined, [radius * 0.85, radius * 0.85, radius * 0.85]);
  return m;
}

function instanced(list: Array<{ p: [number, number, number]; r: number; s?: [number, number, number] }>, mat: THREE.Material, detail = 10) {
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, detail, Math.max(6, detail - 2)), mat, list.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  list.forEach((c, i) => {
    q.setFromEuler(new THREE.Euler(c.p[0] * 9, c.p[1] * 7, c.p[2] * 5));
    s.set(c.r * (c.s?.[0] ?? 1), c.r * (c.s?.[1] ?? 0.92), c.r * (c.s?.[2] ?? 1));
    m.compose(new THREE.Vector3(c.p[0], c.p[1], c.p[2]), q, s);
    im.setMatrixAt(i, m);
  });
  im.castShadow = true;
  im.receiveShadow = true;
  return im;
}

/* ------------------------------ textures ------------------------------ */

/** Polar iris: the canvas top row is the pupil, the bottom row the outer edge. */
function irisTexture(color: string) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const base = new THREE.Color(color);
  const img = ctx.createImageData(256, 64);
  for (let y = 0; y < 64; y++) {
    const rad = y / 63;
    for (let x = 0; x < 256; x++) {
      const a = x / 256;
      let col: [number, number, number];
      if (rad < 0.36) col = [0.02, 0.015, 0.015];
      else if (rad > 0.93) col = [base.r * 0.45, base.g * 0.45, base.b * 0.45];
      else {
        const fibre = 0.8 + 0.2 * Math.sin(a * Math.PI * 76 + Math.sin(a * 37) * 4);
        const k = (0.78 + 0.32 * fibre) * (1 - 0.16 * rad);
        col = [base.r * k, base.g * k, base.b * k];
        const ring = 1 - Math.abs(rad - 0.42) / 0.08;
        if (ring > 0) col = [col[0] + 0.3 * ring, col[1] + 0.2 * ring, col[2] + 0.02 * ring];
      }
      const i = (y * 256 + x) * 4;
      img.data[i] = col[0] * 255;
      img.data[i + 1] = col[1] * 255;
      img.data[i + 2] = col[2] * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Woven headband: rust ground with a row of gold diamonds. */
function headbandTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9c3f2c';
  ctx.fillRect(0, 0, 128, 32);
  ctx.strokeStyle = '#e3b56a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(128, 4);
  ctx.moveTo(0, 28);
  ctx.lineTo(128, 28);
  ctx.stroke();
  ctx.fillStyle = '#e3b56a';
  for (let i = 0; i < 8; i++) {
    const x = i * 16 + 8;
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x + 5, 16);
    ctx.lineTo(x, 24);
    ctx.lineTo(x - 5, 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#4a2a5a';
  for (let i = 0; i < 8; i++) ctx.fillRect(i * 16 + 7, 15, 2, 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

/** Fine vertical wales for corduroy. */
function waleTexture(color: string, dark: string) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 8;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 32, 8);
  ctx.fillStyle = dark;
  for (let x = 0; x < 32; x += 8) ctx.fillRect(x, 0, 2, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(26, 1);
  return tex;
}

/** Soft noise bump for sherpa fleece. */
function fleeceBump() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(64, 64);
  for (let i = 0; i < 64 * 64; i++) {
    const v = 110 + Math.random() * 90;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  return tex;
}

/* ------------------------------ materials ------------------------------ */

function materials(p: CharacterPreset) {
  const cloth = (color: string, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.92, ...extra });
  const outerExtra: Partial<THREE.MeshPhysicalMaterialParameters> =
    p.fabric === 'denim'
      ? { sheen: 0.6, sheenColor: new THREE.Color('#9fb6d8'), sheenRoughness: 0.8, roughness: 0.95 }
      : p.fabric === 'nylon'
        ? { roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.5 }
        : p.fabric === 'corduroy'
          ? { map: waleTexture(p.outer, p.outerDark), roughness: 0.95 }
          : { roughness: 0.95 };
  return {
    skin: new THREE.MeshPhysicalMaterial({ color: p.skin, roughness: 0.6, sheen: 0.28, sheenRoughness: 0.8, sheenColor: new THREE.Color('#ff9f8a'), specularIntensity: 0.3 }),
    skinDark: new THREE.MeshPhysicalMaterial({ color: new THREE.Color(p.skin).multiplyScalar(0.72), roughness: 0.7 }),
    lid: new THREE.MeshPhysicalMaterial({ color: p.skin, roughness: 0.6, sheen: 0.28, sheenRoughness: 0.8, sheenColor: new THREE.Color('#ff9f8a'), side: THREE.DoubleSide }),
    hair: new THREE.MeshPhysicalMaterial({ color: p.hair, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35, sheen: 0.9, sheenColor: new THREE.Color(p.hairHi), sheenRoughness: 0.5, side: THREE.DoubleSide }),
    hairHi: new THREE.MeshPhysicalMaterial({ color: p.hairHi, roughness: 0.5, clearcoat: 0.25, sheen: 0.5, sheenColor: new THREE.Color(p.hairHi), sheenRoughness: 0.55 }),
    beard: new THREE.MeshPhysicalMaterial({ color: '#5e4638', roughness: 0.9, side: THREE.DoubleSide }),
    eye: new THREE.MeshPhysicalMaterial({ color: '#f8f4f0', roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.2, envMapIntensity: 0.5 }),
    iris: new THREE.MeshPhysicalMaterial({ map: irisTexture(p.eye), roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
    cornea: new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, roughness: 0.02, clearcoat: 1, depthWrite: false }),
    glint: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    lash: new THREE.MeshStandardMaterial({ color: '#1a1210', roughness: 0.6 }),
    brow: new THREE.MeshStandardMaterial({ color: p.brow, roughness: 0.78 }),
    lip: new THREE.MeshPhysicalMaterial({ color: p.lip, roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    mouth: new THREE.MeshStandardMaterial({ color: '#4a1a20', roughness: 0.85 }),
    teeth: new THREE.MeshPhysicalMaterial({ color: '#f4efe6', roughness: 0.25, clearcoat: 0.6 }),
    tongue: new THREE.MeshPhysicalMaterial({ color: '#b9565e', roughness: 0.5 }),
    inner: cloth(p.inner),
    outer: cloth(p.outer, outerExtra),
    outerDark: cloth(p.outerDark),
    trousers: cloth(p.trousers),
    shoes: cloth(p.shoes, { roughness: 0.7 }),
    sole: cloth(p.sole),
    leather: cloth('#4a3327', { roughness: 0.6 }),
    metal: new THREE.MeshStandardMaterial({ color: p.jewellery === 'gold' ? '#d9a84a' : '#d6d6da', metalness: 1, roughness: 0.28 }),
    dark: new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.5 }),
    lens: new THREE.MeshPhysicalMaterial({ color: '#1a2230', roughness: 0.05, clearcoat: 1 }),
    fleece: new THREE.MeshPhysicalMaterial({ color: '#e9ddc7', roughness: 1, bumpMap: fleeceBump(), bumpScale: 0.6 }),
    headband: cloth('#ffffff', { map: headbandTexture(), roughness: 0.85 }),
    pin: [cloth('#e8c45a'), cloth('#6aa7d8'), cloth('#e07a6a')],
  };
}

type Mats = ReturnType<typeof materials>;

/* -------------------------------- head -------------------------------- */

/** Deforms a unit-sphere vertex into a head: tapered jaw, chin, cheekbones, eye sockets. */
function sculpt(v: THREE.Vector3) {
  let { x, y, z } = v;
  const k = Math.max(0, -y);
  const front = smooth(-0.2, 0.6, z);
  x *= 1 - 0.3 * Math.pow(k, 1.25) * (0.55 + 0.45 * front);
  if (z < 0) z *= 1 - 0.3 * Math.pow(k, 1.1);
  z += 0.14 * gauss(y + 0.8, 0.045, x, 0.16) * front;
  if (y > 0.25 && z > 0) z *= 1 + 0.05 * smooth(0.25, 0.8, y);
  const cheek = gauss(Math.abs(x) - 0.6, 0.05, y + 0.12, 0.06) * front;
  x += Math.sign(x) * 0.035 * cheek;
  z += 0.02 * cheek;
  z -= 0.035 * gauss(Math.abs(x) - 0.42, 0.06, y - 0.05, 0.05) * front;
  if (Math.abs(x) > 0.6 && y > 0.2 && y < 0.65 && z < 0.3) x *= 0.97;
  v.set(x, y, z);
}

/** The sculpted head as a unit sphere (before the head's proportions are applied). */
function sculptedSphere() {
  const g = new THREE.SphereGeometry(1, 72, 52);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    sculpt(v);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/**
 * Shapes a shell that wraps the head (hair, beard). `margin` is a signed distance (in unit-sphere radii): positive
 * where the shell stays outside the skin, negative where it must vanish. Across a narrow band around zero the shell
 * slides under the skin continuously, so its visible edge is a smooth curve rather than the triangle grid.
 */
function carve(g: THREE.BufferGeometry, margin: (x: number, y: number, z: number) => number, band = 0.09) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const m = margin(v.x, v.y, v.z);
    if (m >= band) continue;
    const k = m <= -band ? 0.5 : 0.5 + 0.5 * smooth(-band, band, m);
    pos.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

function headGeometry() {
  const g = sculptedSphere();
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * B.hx, pos.getY(i) * B.hy, pos.getZ(i) * B.hz);
  g.computeVertexNormals();

  // Morph targets in head-centre units: jaw rotates about a pivot behind the chin, lips move with the expression.
  const rest = pos.array.slice() as Float32Array;
  const jaw = rest.slice();
  const smile = rest.slice();
  const frown = rest.slice();
  const pivotY = -0.07;
  const pivotZ = -0.06;
  const a = 0.2;
  for (let i = 0; i < pos.count; i++) {
    const x = rest[i * 3];
    const y = rest[i * 3 + 1];
    const z = rest[i * 3 + 2];
    const front = smooth(-0.09, 0.03, z);
    const w = smooth(-0.03, -0.12, y) * front;
    const dy = y - pivotY;
    const dz = z - pivotZ;
    jaw[i * 3 + 1] = y + w * (dy * Math.cos(a) - dz * Math.sin(a) - dy);
    jaw[i * 3 + 2] = z + w * (dy * Math.sin(a) + dz * Math.cos(a) - dz);
    const corner = gauss(Math.abs(x) - 0.052, 0.0022, y + 0.1, 0.003) * front;
    const cheekPuff = gauss(Math.abs(x) - 0.115, 0.004, y + 0.06, 0.004) * front;
    smile[i * 3] = x + Math.sign(x) * 0.006 * corner;
    smile[i * 3 + 1] = y + 0.016 * corner + 0.004 * cheekPuff;
    smile[i * 3 + 2] = z - 0.012 * corner + 0.012 * cheekPuff;
    const down = gauss(Math.abs(x) - 0.052, 0.0022, y + 0.1, 0.003) * front;
    frown[i * 3 + 1] = y - 0.014 * down;
    frown[i * 3 + 2] = z + 0.008 * down + 0.006 * gauss(x, 0.0016, y + 0.19, 0.002) * front;
  }
  g.morphAttributes.position = [
    new THREE.Float32BufferAttribute(jaw, 3),
    new THREE.Float32BufferAttribute(smile, 3),
    new THREE.Float32BufferAttribute(frown, 3),
  ];
  g.morphTargetsRelative = false;
  return g;
}

function buildEyes(rig: Partial<CharacterRig>, headCentre: THREE.Group, M: Mats, p: CharacterPreset) {
  const cap = (r: number, theta: number) => {
    const g = new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, theta);
    g.rotateX(Math.PI / 2);
    return g;
  };
  const R = B.eyeR;
  const lashR = 0.0012 + 0.0014 * p.lashes;
  for (const side of [-1, 1] as const) {
    const pos: [number, number, number] = [side * B.eyeX, B.eyeY, B.eyeZ];
    const eye = group(headCentre, pos);
    part(eye, new THREE.SphereGeometry(R, 36, 26), M.eye);
    part(eye, cap(R * 1.004, 2 * Math.asin(B.iris / R)), M.iris);
    part(eye, cap(R * 1.04, 1.3), M.cornea);
    // A fixed catchlight keeps the eyes alive even where the environment reflection is faint.
    part(eye, new THREE.SphereGeometry(0.0075, 12, 10), M.glint, [-0.016, 0.017, R * 0.955]);

    // Upper lid: a shell that rotates down over the eye to blink. The dark line along its edge is the lash line.
    const lidTop = group(headCentre, pos);
    const shell = new THREE.SphereGeometry(R + 0.0045, 32, 14, 0, Math.PI * 2, 0, 1.25);
    part(lidTop, shell, M.lid);
    const lashGeo = new THREE.TorusGeometry((R + 0.0045) * Math.sin(1.25), lashR, 6, 30, Math.PI * (p.lashes ? 1.05 : 0.9));
    part(lidTop, lashGeo, M.lash, [0, (R + 0.0045) * Math.cos(1.25), 0], [Math.PI / 2, 0, (Math.PI - Math.PI * (p.lashes ? 1.05 : 0.9)) / 2]);

    // Lower lid rises a little for squints and smiles and meets the upper lid on a blink.
    const lidLow = group(headCentre, pos);
    part(lidLow, new THREE.SphereGeometry(R + 0.004, 32, 10, 0, Math.PI * 2, 0, 1.1), M.lid);

    rig[side < 0 ? 'eyeL' : 'eyeR'] = eye;
    if (side < 0) {
      rig.lidTopL = lidTop;
      rig.lidLowL = lidLow;
    } else {
      rig.lidTopR = lidTop;
      rig.lidLowR = lidLow;
    }
  }
}

function buildBrows(rig: Partial<CharacterRig>, headCentre: THREE.Group, M: Mats, p: CharacterPreset) {
  const thick = p.build === 'male' ? 0.0115 : 0.0085;
  for (const s of [-1, 1] as const) {
    // The pivot is the outer end, so a tilt raises or lowers the inner end.
    const outer = new THREE.Vector3(s * 0.148, 0.08, 0.14);
    const pts = [
      new THREE.Vector3(s * 0.032, 0.092, 0.207),
      new THREE.Vector3(s * 0.075, p.build === 'male' ? 0.102 : 0.104, 0.203),
      new THREE.Vector3(s * 0.108, p.build === 'male' ? 0.104 : 0.107, 0.19),
      new THREE.Vector3(s * 0.132, 0.094, 0.165),
      outer,
    ].map((v) => v.clone().sub(outer));
    const g = group(headCentre, [outer.x, outer.y, outer.z]);
    part(g, tube(pts, thick, 14, 8), M.brow);
    part(g, UNIT_SPHERE, M.brow, [pts[0].x, pts[0].y, pts[0].z], undefined, [thick * 0.85, thick * 0.85, thick * 0.85]);
    part(g, UNIT_SPHERE, M.brow, [pts[4].x, pts[4].y, pts[4].z], undefined, [thick * 0.5, thick * 0.5, thick * 0.5]);
    rig[s < 0 ? 'browL' : 'browR'] = g;
  }
  rig.browY = 0.08;
}

function buildMouth(rig: Partial<CharacterRig>, headCentre: THREE.Group, M: Mats) {
  const mouth = group(headCentre, [0, B.mouthY, 0.204]);
  const rel = (x: number, y: number, z: number) => new THREE.Vector3(x, y - B.mouthY, z - 0.204);
  // Upper lip stays put; everything below swings from the jaw pivot. At rest the lips meet in a soft line.
  strand(mouth, [rel(-0.04, 0.004, -0.008), rel(-0.018, 0.012, 0.001), rel(0, 0.009, 0.003), rel(0.018, 0.012, 0.001), rel(0.04, 0.004, -0.008)], 0.008, M.lip);
  strand(mouth, [rel(-0.03, 0.0, 0.006), rel(0, -0.001, 0.012), rel(0.03, 0.0, 0.006)], 0.0022, M.mouth);
  const jaw = group(mouth, [0, 0.05, -0.06]);
  const j = (x: number, y: number, z: number) => rel(x, y, z).sub(new THREE.Vector3(0, 0.05, -0.06));
  strand(jaw, [j(-0.038, 0.003, -0.007), j(0, -0.0085, 0.004), j(0.038, 0.003, -0.007)], 0.011, M.lip);
  ellipsoid(jaw, M.tongue, [0, -0.028, -0.004], [0.02, 0.007, 0.015]);
  // The dark interior only shows once the jaw opens.
  rig.mouthIn = ellipsoid(mouth, M.mouth, [0, 0.0, -0.012], [0.034, 0.02, 0.012]);
  rig.mouthIn.userData.baseY = 0.02;
  part(mouth, new THREE.TorusGeometry(0.03, 0.0045, 6, 18, Math.PI), M.teeth, [0, 0.0, -0.036], [Math.PI / 2, 0, 0], [1, 0.7, 1]);
  rig.mouth = mouth;
  rig.jaw = jaw;
}

function buildHead(rig: Partial<CharacterRig>, torso: THREE.Group, M: Mats, p: CharacterPreset) {
  const head = group(torso, [0, B.headPivot - B.torsoY, 0]);
  const c = group(head, [0, B.headY, B.headZ]);
  const face = part(c, headGeometry(), M.skin);
  rig.face = face;
  for (const s of [-1, 1] as const) {
    ellipsoid(c, M.skin, [s * 0.203, 0.008, -0.02], [0.011, 0.032, 0.022]);
    ellipsoid(c, M.skinDark, [s * 0.205, 0.006, -0.016], [0.0045, 0.018, 0.012]);
  }
  // nose
  part(c, capsule(0.0095, 0.042), M.skin, [0, 0.0, 0.21], [0.43, 0, 0]);
  ellipsoid(c, M.skin, [0, -0.04, 0.236], [0.021, 0.018, 0.019]);
  for (const s of [-1, 1] as const) {
    ellipsoid(c, M.skin, [s * 0.02, -0.046, 0.222], [0.0115, 0.011, 0.012]);
    ellipsoid(c, M.mouth, [s * 0.0115, -0.053, 0.236], [0.0042, 0.0022, 0.0042]);
  }
  buildEyes(rig, c, M, p);
  buildBrows(rig, c, M, p);
  buildMouth(rig, c, M);
  rig.head = head;
  rig.hair = group(c);
  rig.extras = group(c);
  return c;
}

/* -------------------------------- hair -------------------------------- */

/** Scalp shell hugging the head, cut away over the face and below the nape. */
function hairShell(parent: THREE.Object3D, M: Mats, frontLine = 0.5, volume = 1) {
  const g = new THREE.SphereGeometry(1, 96, 64);
  carve(g, (cx, cy, cz) => {
    const line = frontLine - 0.62 * Math.pow(Math.abs(cx), 1.6);
    const face = Math.max(0.05 - cz, cy - line);
    const nape = Math.max(cy + 0.55, cz - 0.3);
    return Math.min(face, nape);
  });
  g.scale(B.hx * 1.075 * volume, B.hy * 1.07 * volume, B.hz * 1.08 * volume);
  g.computeVertexNormals();
  return part(parent, g, M.hair);
}

type Curl = { p: [number, number, number]; r: number; s?: [number, number, number] };

function buildHair(hair: THREE.Group, M: Mats, p: CharacterPreset) {
  const rand = mulberry32(p.key.length * 7919 + p.key.charCodeAt(0) * 31);
  const onDome = (a: number, b: number, c: number, minY: number): [number, number, number] => {
    for (;;) {
      const d = new THREE.Vector3(rand() * 2 - 1, rand(), rand() * 2 - 1).normalize();
      if (d.y < minY) continue;
      const q: [number, number, number] = [d.x * a, d.y * b, d.z * c];
      // keep the face clear
      if (q[2] > 0.08 && q[1] < 0.2 && Math.abs(q[0]) < 0.165) continue;
      return q;
    }
  };
  /** A lock falling from the scalp, swinging gently on the way down. */
  const falling = (side: number, phase: number, back: number, top: number, bottom: number, radius: number, mat: THREE.Material, steps = 9, swing = 1) => {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      pts.push(new THREE.Vector3(side * (0.178 + 0.03 * Math.sin(k * 1.9 + phase) * swing) + side * 0.014 * t, top + (bottom - top) * t, 0.01 + 0.055 * Math.sin(k * 1.4 + 0.5 + phase) * swing - back * t));
    }
    strand(hair, pts, radius, mat);
  };
  const { hx, hy, hz } = B;

  switch (p.hairStyle) {
    case 'curlyLong': {
      hairShell(hair, M, 0.5);
      // A headband crosses the crown from ear to ear; no curls sit on it.
      const onBand = (q: [number, number, number]) => {
        const y = q[1];
        const z = q[2] + 0.03;
        const yl = y * Math.cos(0.45) + z * Math.sin(0.45);
        const zl = -y * Math.sin(0.45) + z * Math.cos(0.45);
        return yl > 0.03 && Math.abs(zl) < 0.05 && Math.abs(Math.hypot(q[0], yl / 1.1) - 0.272) < 0.05;
      };
      const curls: Curl[] = [];
      for (let i = 0; i < 320; i++) {
        const q = onDome(hx * 1.13, hy * 1.14, hz * 1.13, 0.02);
        if (onBand(q)) continue;
        curls.push({ p: q, r: 0.017 + rand() * 0.011 });
      }
      for (let i = 0; i < 90; i++) curls.push({ p: onDome(hx * 1.2, hy * 1.23, hz * 1.2, 0.3), r: 0.018 + rand() * 0.011 });
      for (let k = 0; k < 11; k++) {
        const x = -0.17 + k * 0.034;
        curls.push({ p: [x, 0.212 + 0.02 * Math.cos(k * 1.1), 0.135 + 0.03 * (1 - Math.abs(k - 5) / 5)], r: 0.024 });
      }
      for (const side of [-1, 1])
        for (let c = 0; c < 3; c++)
          for (let k = 0; k < 15; k++) {
            const t = k / 14;
            curls.push({
              p: [side * (0.2 + 0.03 * Math.sin(k * 0.9 + c * 2) + (rand() - 0.5) * 0.02), 0.1 - t * (0.6 - c * 0.08), 0.04 - c * 0.07 + 0.06 * Math.sin(k * 0.7 + c) - t * 0.03 + (rand() - 0.5) * 0.02],
              r: 0.026 - t * 0.006 + rand() * 0.006,
            });
          }
      for (let k = 0; k < 48; k++) {
        const x = (rand() - 0.5) * 0.38;
        const y = -0.02 - rand() * 0.5;
        curls.push({ p: [x, y, -0.215 - 0.02 * Math.sin(y * 20) + Math.abs(x) * 0.14], r: 0.024 + rand() * 0.006 });
      }
      hair.add(instanced(curls, M.hair, 10));
      break;
    }
    case 'wavyLong':
    case 'wavyBob': {
      const bob = p.hairStyle === 'wavyBob';
      hairShell(hair, M, 0.5, bob ? 1.1 : 1.04);
      const crown: Curl[] = [];
      for (let k = 0; k < 13; k++) crown.push({ p: [-0.18 + k * 0.03, 0.25 + 0.028 * Math.cos((k - 6) * 0.32), 0.08 * Math.cos((k - 6) * 0.3)], r: 0.062, s: [1, 0.34, 0.8] });
      for (let k = 0; k < 5; k++) crown.push({ p: [-0.13 + k * 0.065, 0.2 + 0.02 * Math.sin(k), -0.1 - 0.03 * Math.abs(k - 2)], r: 0.07, s: [1, 0.4, 0.8] });
      if (!bob) crown.push({ p: [0, 0.3, -0.1], r: 0.045 }, { p: [0.03, 0.295, -0.12], r: 0.04 }, { p: [-0.03, 0.295, -0.12], r: 0.04 });
      if (bob) for (let k = 0; k < 7; k++) crown.push({ p: [-0.15 + k * 0.05, 0.22 + 0.01 * Math.sin(k * 1.3), 0.13 - 0.03 * Math.abs(k - 3)], r: 0.055, s: [1, 0.7, 0.6] });
      hair.add(instanced(crown, M.hair, 16));
      const bottom = bob ? -0.2 : -0.5;
      for (const side of [-1, 1]) {
        falling(side, 0, 0.02, 0.12, bottom, bob ? 0.03 : 0.024, M.hair, 9, bob ? 1.3 : 1);
        falling(side, 1.7, 0.09, 0.14, bottom + 0.03, 0.02, M.hairHi, 9, bob ? 1.3 : 1);
        falling(side, 3.1, 0.16, 0.1, bottom + 0.06, 0.019, M.hair, 8, 1);
        if (!bob) {
          // a fine lock framing the face
          strand(
            hair,
            [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => {
              const y = 0.13 - k * 0.049;
              const z = Math.sqrt(Math.max(0.02, 0.368 - (y * y) / 0.065)) * 0.225 + 0.008 + 0.012 * Math.sin(k * 1.3);
              return new THREE.Vector3(side * (0.163 + 0.01 * Math.sin(k * 1.5) + 0.02 * (k / 8)), y, z);
            }),
            0.012,
            M.hairHi,
          );
        }
      }
      const backCount = bob ? 5 : 7;
      for (let k = 0; k < backCount; k++) {
        const x = -0.16 + (k / (backCount - 1)) * 0.32;
        strand(hair, [0, 1, 2, 3, 4, 5].map((n) => new THREE.Vector3(x + 0.02 * Math.sin(n * 1.5 + k), 0.08 - n * (bob ? 0.06 : 0.11), -0.2 - 0.012 * n + Math.abs(x) * 0.12)), 0.027, k % 2 ? M.hair : M.hairHi);
      }
      break;
    }
    case 'fringeShort': {
      hairShell(hair, M, 0.62, 1.14);
      // The fringe is one solid piece following the forehead, with a few locks over it.
      part(hair, new THREE.TorusGeometry(0.216, 0.04, 14, 48, 2.4), M.hair, [0, 0.174, 0], [Math.PI / 2, 0, (Math.PI - 2.4) / 2], [1, 0.72, 1]);
      const top: Curl[] = [];
      for (const [x, y, z] of [
        [-0.1, 0.27, 0.1],
        [0.02, 0.282, 0.1],
        [0.13, 0.262, 0.09],
      ])
        top.push({ p: [x, y, z], r: 0.06, s: [1, 0.5, 0.8] });
      for (let k = 0; k < 11; k++) {
        const x = -0.165 + k * 0.033;
        top.push({ p: [x, 0.2 - 0.014 * Math.cos(x * 8), 0.192 - 1.1 * x * x], r: 0.036, s: [1, 1.15, 0.5] });
      }
      for (const side of [-1, 1]) for (let k = 0; k < 4; k++) top.push({ p: [side * 0.204, 0.1 - k * 0.034, 0.05 - k * 0.04], r: 0.04, s: [0.42, 1, 1] });
      hair.add(instanced(top, M.hair, 16));
      break;
    }
    case 'shortCurly': {
      hairShell(hair, M, 0.5, 1.06);
      const curls: Curl[] = [];
      for (let i = 0; i < 210; i++) curls.push({ p: onDome(hx * 1.085, hy * 1.085, hz * 1.085, 0.2), r: 0.015 + rand() * 0.009 });
      for (let k = 0; k < 11; k++) {
        const x = -0.17 + k * 0.034;
        curls.push({ p: [x, 0.198 + 0.02 * Math.cos(k * 1.1), 0.138 + 0.03 * (1 - Math.abs(k - 5) / 5)], r: 0.02 });
      }
      hair.add(instanced(curls, M.hair, 10));
      break;
    }
  }
  // Hair would throw a hard mask over the eyes; let the key light model it instead.
  hair.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = false;
  });
}

/** A trimmed beard: a thin shell over the lower face, plus a moustache. */
function buildBeard(extras: THREE.Group, M: Mats) {
  const g = sculptedSphere();
  carve(g, (x, y, z) => {
    const ax = Math.abs(x);
    const side = smooth(0.6, 0.82, ax);
    const line = -0.05 - (0.15 + 0.12 * smooth(0.3, 0.6, ax)) * (1 - side);
    const lips = (Math.hypot(x / 0.22, (y + 0.43) / 0.1) - 1) * 0.1;
    const underNose = Math.hypot(x / 0.16, (y + 0.3) / 0.12) - 1;
    return Math.max(z - 0.12, 0.95 - ax, line - y, lips, underNose);
  });
  g.scale(B.hx * 1.016, B.hy * 1.016, B.hz * 1.016);
  const shell = part(extras, g, M.beard);
  shell.castShadow = false;
  for (const s of [-1, 1]) {
    strand(extras, [new THREE.Vector3(s * 0.008, -0.06, 0.234), new THREE.Vector3(s * 0.03, -0.078, 0.223), new THREE.Vector3(s * 0.042, -0.1, 0.198)], 0.0068, M.beard);
  }
}

/* -------------------------------- body -------------------------------- */

function buildArm(rig: Partial<CharacterRig>, torso: THREE.Group, side: -1 | 1, sw: number, M: Mats, p: CharacterPreset): ArmRig {
  const male = p.build === 'male';
  const shoulder = group(torso, [side * sw * 0.86, B.shoulderY - B.torsoY, 0]);
  ellipsoid(shoulder, M.outer, [0, -0.015, 0], [male ? 0.068 : 0.06, male ? 0.074 : 0.066, male ? 0.068 : 0.06]);
  part(shoulder, capsule(male ? 0.062 : 0.057, 0.3), M.outer, [0, -0.25, 0]);
  const elbow = group(shoulder, [0, -B.upperArm, 0]);
  ellipsoid(elbow, M.outer, [0, 0, 0], [male ? 0.053 : 0.049, male ? 0.053 : 0.049, male ? 0.053 : 0.049]);
  part(elbow, capsule(male ? 0.05 : 0.046, 0.27), M.outer, [0, -0.215, 0]);
  part(elbow, new THREE.TorusGeometry(male ? 0.054 : 0.05, p.fabric === 'nylon' ? 0.011 : p.fabric === 'knit' ? 0.004 : 0.007, 8, 24), M.outerDark, [0, -0.395, 0], [Math.PI / 2, 0, 0]);
  // the wrist shows between the cuff and the hand
  part(elbow, new THREE.CylinderGeometry(0.03, 0.034, 0.07, 18), M.skin, [0, -0.425, 0]);

  // Canonical hand: fingers point down, the palm faces +x, the thumb sits forward. The right hand is mirrored.
  const hand = group(elbow, [0, -B.forearm, 0]);
  if (side > 0) hand.scale.x = -1;
  part(hand, new RoundedBoxGeometry(0.026, 0.086, 0.062, 3, 0.011), M.skin, [0, -0.045, 0]);
  const finger = (z: number, lenA: number, lenB: number, r: number): FingerRig => {
    const base = group(hand, [0.003, -0.084, z]);
    part(base, capsule(r, lenA), M.skin, [0, -lenA / 2 - r * 0.4, 0]);
    const mid = group(base, [0, -lenA - r * 0.8, 0]);
    part(mid, capsule(r * 0.9, lenB), M.skin, [0, -lenB / 2 - r * 0.3, 0]);
    return { base, mid };
  };
  const thumb = group(hand, [0.006, -0.03, 0.03]);
  thumb.rotation.set(-1.0, 0.35, 0.4);
  part(thumb, capsule(0.0105, 0.026), M.skin, [0, -0.018, 0]);
  const thumbMid = group(thumb, [0, -0.04, 0]);
  part(thumbMid, capsule(0.0095, 0.022), M.skin, [0, -0.015, 0]);
  const arm: ArmRig = {
    shoulder,
    elbow,
    hand,
    index: finger(0.0215, 0.024, 0.018, 0.0092),
    middle: finger(0.0072, 0.027, 0.02, 0.0094),
    ring: finger(-0.0072, 0.025, 0.018, 0.0088),
    pinky: finger(-0.0215, 0.019, 0.014, 0.0078),
    thumb: { base: thumb, mid: thumbMid },
  };
  rig[side < 0 ? 'armL' : 'armR'] = arm;
  return arm;
}

function buildLeg(rig: Partial<CharacterRig>, hips: THREE.Group, side: -1 | 1, M: Mats, p: CharacterPreset) {
  const male = p.build === 'male';
  const r = male ? 0.09 : 0.082;
  const thigh = group(hips, [side * B.legX, 0, 0]);
  part(thigh, capsule(r, 0.5), M.trousers, [0, -0.36, 0]);
  const shin = group(thigh, [0, B.kneeY, 0]);
  ellipsoid(shin, M.trousers, [0, 0, 0], [r * 0.92, r * 0.92, r * 0.92]);
  part(shin, capsule(r * 0.82, 0.5), M.trousers, [0, -0.38, 0]);
  const foot = group(shin, [0, B.ankleY, 0]);
  part(foot, new RoundedBoxGeometry(0.115, 0.085, 0.25, 4, 0.03), M.shoes, [0, -0.035, 0.055]);
  ellipsoid(foot, M.shoes, [0, -0.042, 0.15], [0.056, 0.04, 0.058]);
  part(foot, new RoundedBoxGeometry(0.12, 0.022, 0.265, 3, 0.01), M.sole, [0, -0.075, 0.058]);
  rig[side < 0 ? 'thighL' : 'thighR'] = thigh;
  rig[side < 0 ? 'shinL' : 'shinR'] = shin;
  rig[side < 0 ? 'footL' : 'footR'] = foot;
}

/** The torso follows a lathe profile so it tapers from shoulders to waist; z is flattened to an oval. */
function torsoGeometry(sw: number, female: boolean) {
  const pts = [
    new THREE.Vector2(female ? 0.155 : 0.17, -0.1),
    new THREE.Vector2(female ? 0.158 : 0.178, 0.06),
    new THREE.Vector2(female ? 0.185 : 0.205, 0.22),
    new THREE.Vector2(female ? 0.215 : 0.24, 0.42),
    new THREE.Vector2(sw * 0.97, 0.62),
    new THREE.Vector2(sw, 0.8),
    new THREE.Vector2(sw * 0.74, 0.9),
    new THREE.Vector2(0.095, 0.96),
    new THREE.Vector2(0.07, 0.985),
  ];
  const g = new THREE.LatheGeometry(pts, 48);
  g.scale(1, 1, 0.64);
  return g;
}

/** Front radius of the torso profile at height y, for laying details on the cloth. */
function torsoFront(sw: number, female: boolean, y: number) {
  const r = y < 0.06 ? (female ? 0.155 : 0.17) : y < 0.22 ? (female ? 0.158 : 0.178) : y < 0.42 ? (female ? 0.185 : 0.205) : y < 0.62 ? (female ? 0.215 : 0.24) : y < 0.8 ? sw * 0.97 : sw;
  return r * 0.64;
}

function buildOutfit(rig: Partial<CharacterRig>, torso: THREE.Group, M: Mats, p: CharacterPreset) {
  const female = p.build === 'female';
  const sw = female ? 0.215 : 0.255;
  const has = (x: CharacterPreset['extras'][number]) => p.extras.includes(x);
  const prof = (y: number) => torsoFront(sw, female, y);

  // the inner top shows through the jacket's open front
  const opening = [0.16, 0.32, 0.5, 0.66, 0.8, 0.9].map((y) => new THREE.Vector3(0, y, prof(y) + 0.004));
  strand(torso, opening, 0.009, M.inner);
  for (const s of [-1, 1]) strand(torso, opening.map((v) => new THREE.Vector3(s * 0.017, v.y, v.z + 0.001)), 0.005, M.outerDark);
  if (female) ellipsoid(torso, M.outer, [0, 0.5, 0.085], [0.14, 0.07, 0.064]);

  const collar = (r: number, tubeR: number, y: number, mat: THREE.Material, arc = Math.PI * 2, scale?: [number, number, number]) =>
    part(torso, new THREE.TorusGeometry(r, tubeR, 10, 40, arc), mat, [0, y, -0.01], [Math.PI / 2 + 0.15, 0, arc < Math.PI * 2 ? (Math.PI - arc) / 2 + Math.PI : 0], scale);

  switch (p.fabric) {
    case 'denim': {
      // pointed collar, chest pockets with flaps, small enamel pins
      for (const s of [-1, 1]) {
        part(torso, new RoundedBoxGeometry(0.085, 0.11, 0.016, 3, 0.008), M.outerDark, [s * 0.07, 0.86, 0.1], [0.25, s * -0.55, s * 0.35]);
        part(torso, new RoundedBoxGeometry(0.078, 0.075, 0.014, 3, 0.008), M.outer, [s * 0.12, 0.56, prof(0.56) + 0.002], [0, s * -0.42, 0]);
        part(torso, new RoundedBoxGeometry(0.08, 0.034, 0.014, 3, 0.006), M.outerDark, [s * 0.12, 0.6, prof(0.6) + 0.006], [0, s * -0.42, 0]);
        part(torso, new THREE.CylinderGeometry(0.005, 0.005, 0.004, 10), M.metal, [s * 0.128, 0.615, prof(0.6) + 0.016], [Math.PI / 2, 0, 0]);
      }
      if (has('pins')) M.pin.forEach((mat, i) => part(torso, new THREE.CylinderGeometry(0.0085 - i * 0.001, 0.0085 - i * 0.001, 0.003, 16), mat, [0.09 + (i % 2) * 0.028, 0.5 - i * 0.03, prof(0.5) + 0.014], [Math.PI / 2 - 0.3, 0, 0]));
      collar(0.108, 0.014, 0.9, M.outerDark, Math.PI * 1.1);
      break;
    }
    case 'nylon': {
      // bomber: ribbed collar, hem and pockets; a zip down the front; a turtleneck underneath
      collar(0.1, 0.02, 0.93, M.outerDark);
      part(torso, new THREE.TorusGeometry(0.178, 0.016, 8, 48), M.outerDark, [0, -0.08, 0], [Math.PI / 2, 0, 0], [1, 0.64, 1]);
      part(torso, new RoundedBoxGeometry(0.008, 0.82, 0.008, 2, 0.003), M.metal, [0, 0.47, prof(0.47) + 0.012], [0.06, 0, 0]);
      for (const s of [-1, 1]) part(torso, new RoundedBoxGeometry(0.07, 0.04, 0.012, 3, 0.006), M.outerDark, [s * 0.14, 0.6, prof(0.6) + 0.004], [0, s * -0.5, 0]);
      part(torso, new THREE.CylinderGeometry(0.082, 0.09, 0.11, 24), M.inner, [0, 0.96, 0]);
      break;
    }
    case 'corduroy': {
      // sherpa collar and a short hem
      if (has('sherpa')) collar(0.125, 0.034, 0.9, M.fleece, Math.PI * 1.15);
      collar(0.172, 0.012, -0.06, M.outerDark, Math.PI * 2, [1, 0.66, 1]);
      break;
    }
    case 'knit': {
      // long cardigan with gold trim
      const skirt = new THREE.LatheGeometry([new THREE.Vector2(0.16, -0.08), new THREE.Vector2(0.18, -0.18), new THREE.Vector2(0.19, -0.26)], 48);
      skirt.scale(1, 1, 0.7);
      part(torso, skirt, M.outer);
      part(torso, new THREE.TorusGeometry(0.19, 0.007, 8, 48), M.outerDark, [0, -0.26, 0], [Math.PI / 2, 0, 0], [1, 0.7, 1]);
      collar(0.11, 0.012, 0.9, M.outerDark, Math.PI * 1.2);
      break;
    }
    default:
      collar(0.105, 0.012, 0.9, M.outerDark, Math.PI * 1.1);
  }

  // jewellery and the things hanging from the outfit
  const neck = (r: number, tubeR: number, y: number, mat: THREE.Material) => part(torso, new THREE.TorusGeometry(r, tubeR, 8, 48), mat, [0, y, 0.012], [Math.PI / 2 + 0.5, 0, 0]);
  if (has('pendant')) {
    neck(0.1, 0.0018, 0.84, M.metal);
    ellipsoid(torso, M.metal, [0, 0.755, 0.1], [0.008, 0.01, 0.004]);
  }
  if (has('coins')) {
    neck(0.105, 0.0022, 0.85, M.metal);
    for (let i = 0; i < 7; i++) {
      const a = -0.75 + i * 0.25;
      part(torso, new THREE.CylinderGeometry(0.009 + 0.0016 * (3 - Math.abs(3 - i)), 0.009 + 0.0016 * (3 - Math.abs(3 - i)), 0.003, 18), M.metal, [Math.sin(a) * 0.11, 0.85 - Math.cos(a) * 0.105 * 0.9, 0.1 + Math.cos(a) * 0.02], [Math.PI / 2 + 0.25, 0, 0]);
    }
    part(torso, new THREE.CylinderGeometry(0.022, 0.022, 0.004, 24), M.metal, [0, 0.72, 0.125], [Math.PI / 2 + 0.3, 0, 0]);
    part(torso, new THREE.TorusGeometry(0.014, 0.002, 6, 24), M.leather, [0, 0.72, 0.128], [Math.PI / 2 + 0.3, 0, 0]);
  }
  if (has('chain')) neck(0.118, 0.0042, 0.84, M.metal);
  if (has('camera')) {
    part(torso, new RoundedBoxGeometry(0.03, 0.9, 0.012, 2, 0.005), M.leather, [-0.02, 0.5, prof(0.5) + 0.012], [0.0, 0, 0.62]);
    const cam = group(torso, [0.17, 0.12, 0.12]);
    part(cam, new RoundedBoxGeometry(0.095, 0.062, 0.04, 3, 0.01), M.dark);
    part(cam, new THREE.CylinderGeometry(0.024, 0.026, 0.03, 24), M.dark, [0, 0, 0.03], [Math.PI / 2, 0, 0]);
    part(cam, new THREE.CylinderGeometry(0.018, 0.018, 0.004, 24), M.lens, [0, 0, 0.046], [Math.PI / 2, 0, 0]);
    part(cam, new THREE.CylinderGeometry(0.012, 0.012, 0.012, 16), M.metal, [-0.03, 0.037, 0], [0, 0, 0]);
  }
  void rig;
}

function buildExtras(rig: CharacterRig, headCentre: THREE.Group, M: Mats, p: CharacterPreset) {
  const has = (x: CharacterPreset['extras'][number]) => p.extras.includes(x);
  const e = rig.extras;
  if (has('headband')) part(e, new THREE.TorusGeometry(0.272, 0.016, 10, 60, Math.PI), M.headband, [0, 0, -0.03], [0.45, 0, 0], [1, 1.1, 1]);
  if (has('glasses')) {
    for (const s of [-1, 1]) {
      part(e, new THREE.TorusGeometry(0.0425, 0.0024, 8, 40), M.dark, [s * B.eyeX, B.eyeY, 0.212]);
      const a = new THREE.Vector3(s * 0.127, B.eyeY + 0.012, 0.205);
      const b = new THREE.Vector3(s * 0.2, B.eyeY + 0.02, -0.012);
      strand(e, [a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.006, 0)), b], 0.0018, M.dark);
    }
    strand(e, [new THREE.Vector3(-0.043, B.eyeY + 0.012, 0.214), new THREE.Vector3(0, B.eyeY + 0.018, 0.216), new THREE.Vector3(0.043, B.eyeY + 0.012, 0.214)], 0.0018, M.dark);
  }
  if (has('beard')) buildBeard(e, M);
  for (const s of [-1, 1]) {
    if (has('hoops')) part(e, new THREE.TorusGeometry(0.021, 0.0018, 6, 32), M.metal, [s * 0.204, -0.03, -0.012], [0, Math.PI / 2, 0]);
    if (has('drops')) {
      ellipsoid(e, M.metal, [s * 0.204, -0.028, -0.012], [0.004, 0.004, 0.004]);
      part(e, new THREE.ConeGeometry(0.0055, 0.018, 10), M.metal, [s * 0.204, -0.046, -0.012], [Math.PI, 0, 0]);
    }
    if (has('stud')) ellipsoid(e, M.metal, [s * 0.21, -0.004, -0.014], [0.0035, 0.0035, 0.0035]);
  }
  const wristBand = (arm: ArmRig, mat: THREE.Material, r: number, tubeR: number, y: number) =>
    part(arm.hand, new THREE.TorusGeometry(r, tubeR, 8, 28), mat, [0, y, 0], [Math.PI / 2, 0, 0], [0.84, 1, 1]);
  if (has('bracelets')) {
    wristBand(rig.armL, M.metal, 0.05, 0.0035, 0.012);
    wristBand(rig.armL, M.metal, 0.05, 0.0035, 0.024);
  }
  if (has('bracelet')) wristBand(rig.armR, M.leather, 0.048, 0.005, 0.016);
  if (has('watch')) {
    wristBand(rig.armL, M.leather, 0.051, 0.009, 0.016);
    part(rig.armL.hand, new THREE.CylinderGeometry(0.021, 0.021, 0.007, 24), M.metal, [-0.054, 0.016, 0], [0, 0, Math.PI / 2]);
    part(rig.armL.hand, new THREE.CylinderGeometry(0.017, 0.017, 0.002, 24), M.dark, [-0.058, 0.016, 0], [0, 0, Math.PI / 2]);
  }
  void headCentre;
}

/* ------------------------------- assembly ------------------------------- */

/**
 * Builds a guide character: an articulated figure (shoulders, elbows, wrists, fingers, knees) with a sculpted,
 * expressive face. Everything is procedural, so nothing needs downloading.
 */
export function buildCharacter(p: CharacterPreset): CharacterRig {
  const M = materials(p);
  const rig = {} as CharacterRig;
  const root = new THREE.Group();
  const body = group(root);
  const hips = group(body, [0, B.hipY, 0]);
  const torso = group(hips, [0, B.torsoY - B.hipY, 0]);
  const female = p.build === 'female';
  const sw = female ? 0.215 : 0.255;

  ellipsoid(hips, M.trousers, [0, 0, 0], [0.165, 0.145, 0.118]);
  part(torso, torsoGeometry(sw, female), M.outer);
  part(torso, new THREE.CylinderGeometry(female ? 0.06 : 0.068, female ? 0.072 : 0.08, 0.22, 24), M.skin, [0, B.shoulderY - B.torsoY + 0.1, 0]);
  buildArm(rig, torso, -1, sw, M, p);
  buildArm(rig, torso, 1, sw, M, p);
  buildLeg(rig, hips, -1, M, p);
  buildLeg(rig, hips, 1, M, p);
  buildOutfit(rig, torso, M, p);
  const headCentre = buildHead(rig, torso, M, p);
  buildHair(rig.hair, M, p);
  buildExtras(rig, headCentre, M, p);

  Object.assign(rig, { root, body, hips, torso });
  return rig;
}
