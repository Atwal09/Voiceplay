import { useEffect, forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { CharacterPreset } from './presets';
import { buildCharacter, type CharacterRig } from './build';
import { ContactShadow } from '../materials';

export type { CharacterRig } from './build';

function dispose(rig: CharacterRig) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    geos.add(m.geometry);
    const list = Array.isArray(m.material) ? m.material : [m.material];
    list.forEach((mat) => mats.add(mat));
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

/**
 * A guide character built procedurally (see `build.ts`): an articulated figure with an expressive face.
 * The rig is exposed through the ref so the animator can drive every joint. Feet at y = 0, facing +z.
 */
export const CharacterModel = forwardRef<CharacterRig, { preset: CharacterPreset; shadow?: boolean }>(function CharacterModel({ preset, shadow = true }, ref) {
  const holder = useRef<THREE.Group>(null);
  const rig = useMemo(() => buildCharacter(preset), [preset]);
  useImperativeHandle(ref, () => rig, [rig]);
  const scene = useThree((s) => s.scene);

  useEffect(() => {
    const parent = holder.current;
    if (!parent) return;
    parent.add(rig.root);
    // Development-only handle so the browser harness can read joint values.
    if (import.meta.env.DEV) (window as unknown as { __rig?: CharacterRig }).__rig = rig;
    return () => {
      if (parent) parent.remove(rig.root);
    };
  }, [rig, scene]);

  useEffect(() => () => dispose(rig), [rig]);

  return (
    <group ref={holder}>
      {shadow && <ContactShadow scale={1.25} opacity={0.5} />}
    </group>
  );
});
