import { motion } from 'motion/react';
import { cn, initials } from '@/lib/utils';
import { imageUrl, presetOf, presetGradient } from '@/lib/avatar';
import { StaticAvatar, staticAvatarId } from './StaticAvatar';

interface AvatarProps {
  src?: string | null;
  name?: string | null;
  size?: number;
  vipLevel?: number;
  online?: boolean;
  className?: string;
  ringColor?: string;
  onClick?: () => void;
  speaking?: boolean;
}

/** Round avatar: uploaded photo, or a cute vector face on the preset's gradient. */
export function Avatar({ src, name, size = 48, vipLevel = 0, online, className, ringColor, onClick, speaking }: AvatarProps) {
  const preset = presetOf(src);
  const staticId = staticAvatarId(src);
  const url = imageUrl(src);
  const gradient = presetGradient(preset ?? 'luna');
  const ring = ringColor ?? (vipLevel > 0 ? ['#C9D1E3', '#F5C45E', '#27D8E8', '#B66AFF'][Math.min(3, vipLevel - 1)] : undefined);

  const face = (
    <svg viewBox="0 0 48 48" width={size * 0.62} height={size * 0.62} aria-hidden>
      <circle cx="24" cy="22" r="14" fill="rgba(255,255,255,0.92)" />
      <path d="M10 22c0-9 6-14 14-14s14 5 14 14c-1-4-5-8-14-8s-13 4-14 8z" fill="rgba(16,13,27,0.55)" />
      <circle cx="19" cy="23" r="1.8" fill="#1b1430" />
      <circle cx="29" cy="23" r="1.8" fill="#1b1430" />
      <circle cx="19.6" cy="22.4" r="0.6" fill="#fff" />
      <circle cx="29.6" cy="22.4" r="0.6" fill="#fff" />
      <path d="M20.5 28q3.5 3 7 0" stroke="#1b1430" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <circle cx="15.5" cy="27" r="1.6" fill="#F06472" opacity="0.35" />
      <circle cx="32.5" cy="27" r="1.6" fill="#F06472" opacity="0.35" />
    </svg>
  );

  return (
    <motion.div
      whileTap={onClick ? { scale: 0.94 } : undefined}
      className={cn('relative shrink-0', className)}
      style={{ width: size, height: size }}
      onClick={onClick}
    >
      {speaking && (
        <>
          <span className="absolute inset-0 rounded-full border-2 border-success animate-pulse-ring" />
          <span className="absolute inset-0 rounded-full border-2 border-success/70 animate-pulse-ring [animation-delay:0.5s]" />
        </>
      )}
      <div
        className="relative h-full w-full overflow-hidden rounded-full"
        style={{
          background: gradient,
          boxShadow: ring ? `0 0 0 2px ${ring}, 0 0 14px -2px ${ring}` : '0 0 0 2px rgba(255,255,255,0.06)',
        }}
      >
        {staticId ? (
          <StaticAvatar id={staticId} size={size} className="h-full w-full" />
        ) : url ? (
          <img src={url} alt={name ?? ''} className="h-full w-full object-cover" draggable={false} />
        ) : (
          <div className="flex h-full w-full items-center justify-center" style={preset ? undefined : { background: 'linear-gradient(135deg,#5269D9,#923BFF)' }}>
            {preset || !name ? face : <span className="font-bold text-white" style={{ fontSize: size * 0.38 }}>{initials(name)}</span>}
          </div>
        )}
      </div>
      {online && (
        <span
          className="absolute bottom-0 end-0 h-[26%] min-h-3 w-[26%] min-w-3 rounded-full border-2 border-midnight bg-success"
          style={{ boxShadow: '0 0 8px rgba(57,201,138,0.8)' }}
        />
      )}
    </motion.div>
  );
}

export const VipBadge = ({ level, size = 14, className }: { level: number; size?: number; className?: string }) => {
  if (!level) return null;
  const color = ['#C9D1E3', '#F5C45E', '#27D8E8', '#B66AFF'][Math.min(3, level - 1)];
  return (
    <span
      className={cn('inline-flex items-center justify-center rounded-md font-black text-[9px] uppercase tracking-wide', className)}
      style={{
        background: `linear-gradient(135deg, ${color}, ${color}99)`,
        color: level >= 2 ? '#1a1408' : '#0d1220',
        padding: `${size * 0.18}px ${size * 0.45}px`,
        fontSize: size * 0.62,
        boxShadow: `0 0 10px -2px ${color}`,
      }}
    >
      VIP{level > 1 ? level : ''}
    </span>
  );
};
