import * as THREE from 'three';
import { useMemo } from 'react';

let gradient: THREE.DataTexture | null = null;
let softShadow: THREE.CanvasTexture | null = null;
let glow: THREE.CanvasTexture | null = null;

/** 4-step toon ramp for the cel-shaded look. */
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array([70, 70, 70, 255, 135, 135, 135, 255, 200, 200, 200, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

/** Radial black-to-transparent texture used for contact shadows. */
export function softShadowTexture(): THREE.CanvasTexture {
  if (softShadow) return softShadow;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  softShadow = new THREE.CanvasTexture(c);
  return softShadow;
}

/** Soft white radial dot for sprites (glow, sparkles). */
export function glowTexture(): THREE.CanvasTexture {
  if (glow) return glow;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glow = new THREE.CanvasTexture(c);
  return glow;
}

export function useToonGradient() {
  return useMemo(() => toonGradient(), []);
}

/** Contact shadow plane that follows a character's feet. */
export function ContactShadow({ scale = 1.2, opacity = 0.6 }: { scale?: number; opacity?: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.005} scale={[scale, scale, 1]}>
      <planeGeometry args={[1.6, 1.6]} />
      <meshBasicMaterial map={softShadowTexture()} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

/** Cheap glow sprite (no post-processing). */
export function GlowSprite({ color = '#ffffff', size = 2, opacity = 0.6, position = [0, 0, 0] }: { color?: string; size?: number; opacity?: number; position?: [number, number, number] }) {
  return (
    <sprite position={position} scale={[size, size, 1]}>
      <spriteMaterial map={glowTexture()} color={color} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}
