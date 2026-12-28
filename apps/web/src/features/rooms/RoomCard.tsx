import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Users, Lock, Mic } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Chip } from '@/components/ui/Primitives';
import { CoverArt, TiltCard } from '@/components/art/Artwork';
import { imageUrl } from '@/lib/avatar';
import { compact, cn } from '@/lib/utils';
import type { Room } from '@/lib/types';
import { useTranslation } from 'react-i18next';

export function MicOccupancy({ occupied, total, className }: { occupied: number; total: number; className?: string }) {
  const shown = Math.min(total, 20);
  return (
    <div className={cn('flex items-center gap-1', className)} title={`${occupied}/${total}`}>
      <Mic className="h-3 w-3 text-aqua" />
      <span className="text-[11px] font-semibold text-aqua tabular">{occupied}</span>
      <span className="text-[11px] text-muted">/ {total}</span>
      <span className="ms-1 flex gap-[2px]">
        {Array.from({ length: Math.min(shown, 10) }).map((_, i) => (
          <span key={i} className={cn('h-1.5 w-1.5 rounded-full', i < Math.round((occupied / total) * 10) ? 'bg-aqua' : 'bg-white/15')} />
        ))}
      </span>
    </div>
  );
}

export function RoomCard({ room, size = 'compact', index = 0 }: { room: Room; size?: 'featured' | 'compact' | 'row'; index?: number }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const cover = imageUrl(room.coverUrl);
  const cat = room.category;

  if (size === 'row') {
    return (
      <motion.button
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: index * 0.04 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => navigate(`/app/room/${room.id}`)}
        className="flex w-full items-center gap-3 rounded-2xl border border-line/60 bg-card/70 p-2.5 text-start"
      >
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl">
          {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <CoverArt backgroundKey={room.backgroundKey} className="h-full w-full" />}
          {room.isLive && <span className="absolute start-1 top-1 rounded-md bg-danger px-1 py-[1px] text-[8px] font-black text-white">{t('common.live')}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold">{room.name}</p>
          <p className="truncate text-[11px] text-muted">
            {room.owner?.nickname}
            {room.description ? ` · ${room.description}` : ''}
          </p>
          <div className="mt-1 flex items-center gap-3">
            <span className="flex items-center gap-1 text-[11px] text-muted"><Users className="h-3 w-3" />{compact(room.listenerCount)}</span>
            <span className="flex items-center gap-1 text-[11px] text-muted"><Mic className="h-3 w-3" />{room.seatsOccupied}/{room.maxMics}</span>
            {room.isPrivate && <Lock className="h-3 w-3 text-gold" />}
          </div>
        </div>
        {cat && <Chip color={cat.color}>{cat.name}</Chip>}
      </motion.button>
    );
  }

  const featured = size === 'featured';
  return (
    <TiltCard className={cn('shrink-0', featured ? 'w-[300px]' : 'w-[200px]')} maxTilt={featured ? 9 : 6}>
      <motion.button whileTap={{ scale: 0.97 }} onClick={() => navigate(`/app/room/${room.id}`)} className="block w-full overflow-hidden rounded-[22px] border border-white/8 bg-card text-start shadow-card">
        <div className={cn('relative overflow-hidden', featured ? 'h-[160px]' : 'h-[110px]')}>
          {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <CoverArt backgroundKey={room.backgroundKey} className="h-full w-full" />}
          <div className="absolute inset-0 bg-gradient-to-t from-card via-card/10 to-transparent" />
          <div className="absolute start-2.5 top-2.5 flex items-center gap-1.5">
            {room.isLive ? (
              <motion.span animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 1.4, repeat: Infinity }} className="flex items-center gap-1 rounded-full bg-danger/90 px-2 py-0.5 text-[10px] font-black text-white backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-white" /> {t('common.live')}
              </motion.span>
            ) : (
              <Chip className="bg-night/80 backdrop-blur">{t('rooms.notLive')}</Chip>
            )}
            {room.isPrivate && <span className="grid h-6 w-6 place-items-center rounded-full bg-night/80 backdrop-blur"><Lock className="h-3 w-3 text-gold" /></span>}
          </div>
          {cat && <span className="absolute end-2.5 top-2.5"><Chip color={cat.color} className="backdrop-blur">{cat.name}</Chip></span>}
          <div className="absolute bottom-2 start-2.5">
            <span className="flex items-center gap-1 rounded-full bg-night/80 px-2 py-0.5 text-[11px] font-semibold backdrop-blur"><Users className="h-3 w-3 text-aqua" />{compact(room.listenerCount)}</span>
          </div>
        </div>
        <div className={cn('p-3', featured && 'p-3.5')}>
          <p className={cn('truncate font-extrabold', featured ? 'text-[16px]' : 'text-[14px]')}>{room.name}</p>
          {featured && <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-muted">{room.description}</p>}
          <div className="mt-2.5 flex items-center gap-2">
            <Avatar src={room.owner?.avatarUrl} name={room.owner?.nickname} size={featured ? 28 : 22} vipLevel={room.owner?.vipLevel} />
            <span className="truncate text-[11px] text-muted">{room.owner?.nickname}</span>
            <MicOccupancy occupied={room.seatsOccupied} total={room.maxMics} className="ms-auto" />
          </div>
        </div>
      </motion.button>
    </TiltCard>
  );
}
