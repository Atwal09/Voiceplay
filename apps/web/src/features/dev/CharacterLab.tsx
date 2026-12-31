import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CharacterPortrait } from '@/components/three/character/AnimatedCharacter';
import { CHARACTERS } from '@/components/three/character/presets';
import type { GuideKey } from '@/lib/types';
import type { GuideAnimation } from '@/stores/guide';
import { cn } from '@/lib/utils';

const POSES: GuideAnimation[] = ['idle', 'talk', 'wave', 'pointLeft', 'pointRight', 'pointDown', 'celebrate', 'happy', 'sad', 'think', 'surprised', 'confused', 'sleep'];

/**
 * Development-only page for reviewing the guide characters: every guide in a chosen pose at a chosen zoom.
 * Query string: `pose` (animation name), `speak=1` (lip-sync and hand gestures), `units` (world height in view;
 * smaller = closer), `centerY` (what the camera centres on), `keys` (comma-separated guides), `tx`/`ty` (a pointing
 * target as fractions of the card, to try the pointing gestures against a highlighted element).
 */
export default function CharacterLab() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const pose = (POSES.includes(params.get('pose') as GuideAnimation) ? params.get('pose') : 'idle') as GuideAnimation;
  const speak = params.get('speak') === '1';
  const units = Number(params.get('units') || 3.5);
  const centerY = Number(params.get('centerY') || 1.6);
  const keys = (params.get('keys') ?? Object.keys(CHARACTERS).join(',')).split(',').filter((k): k is GuideKey => k in CHARACTERS);
  // The card is 320×560 and the view is 10 units tall, so the half-width is 2.857 units.
  const tx = params.get('tx');
  const ty = params.get('ty');
  const point = tx !== null && ty !== null ? { dx: (Number(tx) - 0.5) * 5.714, dy: 5 - Number(ty) * 10 - 2.3, sx: 0.215 } : undefined;
  const href = (next: Partial<Record<'pose' | 'speak' | 'units' | 'centerY' | 'keys', string>>) => {
    const q = new URLSearchParams({ pose, speak: speak ? '1' : '0', units: String(units), centerY: String(centerY), keys: keys.join(','), ...next });
    return `/dev/characters?${q.toString()}`;
  };
  const btn = (on: boolean) => cn('rounded-full border px-3 py-1.5 text-[12px] font-semibold', on ? 'border-brand bg-brand text-white' : 'border-line bg-card text-muted');

  return (
    <div className="absolute inset-0 overflow-y-auto bg-[#f7f2e8] p-4 no-scrollbar">
      <div className="flex flex-wrap gap-2">
        {POSES.map((p) => (
          <Link key={p} to={href({ pose: p })} className={btn(p === pose)}>
            {p}
          </Link>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Link to={href({ speak: speak ? '0' : '1' })} className={btn(speak)}>
          speaking
        </Link>
        <Link to={href({ units: '3.5', centerY: '1.6' })} className={btn(units > 3)}>
          whole figure
        </Link>
        <Link to={href({ units: '1.5', centerY: '2.7' })} className={btn(units <= 3)}>
          face
        </Link>
        <Link to={href({ units: '2.4', centerY: '2.2' })} className={btn(false)}>
          bust
        </Link>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-4">
        {keys.map((k) => (
          <div key={k} className="relative h-[560px] w-[320px] rounded-3xl border border-line bg-white shadow-card">
            <CharacterPortrait guideKey={k} anim={pose} speaking={speak} point={point} units={units} centerY={centerY} dpr={[1, 1.5]} />
            <span className="absolute bottom-2 left-3 text-[13px] font-bold text-ink">{CHARACTERS[k].name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
