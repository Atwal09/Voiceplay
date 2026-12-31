import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { glowTexture, softShadowTexture } from '@/components/three/materials';
import { cn } from '@/lib/utils';

/** CSS aurora blobs behind every screen (very cheap – two animated radial gradients). */
export function AmbientBackground({ dim = false }: { dim?: boolean }) {
  return (
    <div className={cn('pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-midnight', dim && 'opacity-60')} aria-hidden>
      <div className="aurora-layer" />
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(60%_50%_at_50%_30%,#000,transparent)]" />
    </div>
  );
}

/* ------------------------------ splash 3D ------------------------------ */
function Coin({ position, speed, phase }: { position: [number, number, number]; speed: number; phase: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime * speed + phase;
    ref.current.position.y = position[1] + Math.sin(t * 1.6) * 0.25;
    ref.current.rotation.y = t * 1.4;
    ref.current.rotation.x = 0.4 + Math.sin(t) * 0.2;
  });
  return (
    <group ref={ref} position={position}>
      <mesh castShadow>
        <cylinderGeometry args={[0.32, 0.32, 0.07, 32]} />
        <meshStandardMaterial color="#F5C45E" metalness={0.9} roughness={0.2} emissive="#D8AD55" emissiveIntensity={0.25} />
      </mesh>
      <mesh rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.26, 0.03, 8, 32]} />
        <meshStandardMaterial color="#FFF3CF" metalness={0.9} roughness={0.15} emissive="#FFF3CF" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}

function Gem({ position, speed, phase, color = '#2f8a83' }: { position: [number, number, number]; speed: number; phase: number; color?: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime * speed + phase;
    ref.current.position.y = position[1] + Math.cos(t * 1.3) * 0.3;
    ref.current.rotation.y = t * 1.1;
  });
  return (
    <mesh ref={ref} position={position} scale={[0.7, 1, 0.7]}>
      <octahedronGeometry args={[0.3, 0]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} metalness={0.5} roughness={0.1} flatShading />
    </mesh>
  );
}

function Orbiters({ count = 9 }: { count?: number }) {
  const items = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        const r = 2.4 + (i % 3) * 0.6;
        return { pos: [Math.cos(a) * r, 2.2 + Math.sin(i * 1.7) * 1.2, Math.sin(a) * r * 0.6 - 0.5] as [number, number, number], speed: 0.5 + (i % 4) * 0.18, phase: i * 1.3, gem: i % 3 === 0 };
      }),
    [count],
  );
  return (
    <>
      {items.map((it, i) => (it.gem ? <Gem key={i} position={it.pos} speed={it.speed} phase={it.phase} /> : <Coin key={i} position={it.pos} speed={it.speed} phase={it.phase} />))}
    </>
  );
}

function Dust({ count = 40 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null);
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 12;
      arr[i * 3 + 1] = Math.random() * 10;
      arr[i * 3 + 2] = -1 - Math.random() * 3;
    }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, [count]);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const p = geom.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      let y = p.getY(i) + 0.004;
      if (y > 10) y = 0;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(clock.elapsedTime + i) * 0.0015);
    }
    p.needsUpdate = true;
  });
  return (
    <points ref={ref} geometry={geom}>
      <pointsMaterial map={glowTexture()} color="#C9A0FF" size={0.16} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/** Frames the whole character between the title block and the footer (R3F only ever aims at the origin). */
function SplashCamera() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.set(0, 3.6, 11.6);
    cam.lookAt(0, 2.75, 0);
    cam.updateProjectionMatrix();
  }, [camera]);
  return null;
}

export function SplashScene({ children }: { children?: React.ReactNode }) {
  const shadow = useMemo(() => softShadowTexture(), []);
  return (
    <Canvas dpr={[1, 1.75]} gl={{ alpha: true, antialias: true }} camera={{ position: [0, 2.2, 8.5], fov: 34 }} style={{ position: 'absolute', inset: 0 }}>
      <SplashCamera />
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 6, 6]} intensity={1.9} />
      <pointLight position={[-3, 3, 2]} intensity={1.6} color="#8c6239" />
      <pointLight position={[3, 1, 3]} intensity={1.1} color="#2f8a83" />
      <mesh rotation-x={-Math.PI / 2} position-y={0.01}>
        <planeGeometry args={[6, 6]} />
        <meshBasicMaterial map={shadow} transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
        <ringGeometry args={[1.4, 2.6, 64]} />
        <meshBasicMaterial color="#8c6239" transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <Orbiters />
      <Dust />
      {children}
    </Canvas>
  );
}
