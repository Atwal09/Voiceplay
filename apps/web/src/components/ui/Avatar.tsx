import { useState } from 'react';
import { motion } from 'motion/react';
import { cn, initials } from '@/lib/utils';
import { avatarImageSrc } from '@/lib/avatar';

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
  /** Used only to pick a fitting default portrait for an account that has no picture. */
  gender?: string | null;
}

/** Round avatar: the account's own photo, or a portrait from the built-in catalogue (a monogram only if the image fails to load). */
export function Avatar({ src, name, size = 48, vipLevel = 0, online, className, ringColor, onClick, speaking, gender }: AvatarProps) {
  const url = avatarImageSrc(src, name, gender);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const failed = failedFor === url;
  const ring = ringColor ?? (vipLevel > 0 ? ['#C9D1E3', '#F5C45E', '#2f8a83', '#b5854f'][Math.min(3, vipLevel - 1)] : undefined);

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
        className="relative h-full w-full overflow-hidden rounded-full bg-card-2"
        style={{ boxShadow: ring ? `0 0 0 2px ${ring}, 0 0 14px -2px ${ring}` : '0 0 0 1px rgb(84 62 30 / 0.16)' }}
      >
        {failed ? (
          <div className="flex h-full w-full items-center justify-center bg-[linear-gradient(135deg,#f3e6cf,#e2c79b)]">
            <span className="font-extrabold text-[#6b4a24]" style={{ fontSize: size * 0.4 }}>{initials(name ?? '')}</span>
          </div>
        ) : (
          <img src={url} alt={name ?? ''} className="h-full w-full object-cover" draggable={false} loading="lazy" decoding="async" onError={() => setFailedFor(url)} />
        )}
      </div>
      {online && (
        <span
          className="absolute bottom-0 end-0 h-[26%] min-h-3 w-[26%] min-w-3 rounded-full border-2 border-midnight bg-success"
          style={{ boxShadow: '0 0 8px rgba(63,155,114,0.6)' }}
        />
      )}
    </motion.div>
  );
}

export const VipBadge = ({ level, size = 14, className }: { level: number; size?: number; className?: string }) => {
  if (!level) return null;
  const color = ['#C9D1E3', '#F5C45E', '#2f8a83', '#b5854f'][Math.min(3, level - 1)];
  return (
    <span
      className={cn('inline-flex items-center justify-center rounded-md font-black text-[9px] uppercase tracking-wide', className)}
      style={{
        background: `linear-gradient(135deg, ${color}, ${color}99)`,
        color: level >= 2 ? '#2a1d05' : '#3e3220',
        padding: `${size * 0.18}px ${size * 0.45}px`,
        fontSize: size * 0.62,
        boxShadow: `0 0 10px -2px ${color}`,
      }}
    >
      VIP{level > 1 ? level : ''}
    </span>
  );
};
