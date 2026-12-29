import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';

/**
 * Dev-only: exposes the latest R3F store on `window.__vpR3F` so camera/scene state
 * can be inspected while testing in the browser. No-op in production builds.
 */
export function DevProbe() {
  const state = useThree();
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __vpR3F?: unknown }).__vpR3F = state;
  }, [state]);
  return null;
}
