import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Users, Lock, Mic } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { CardSurface } from '@/components/art/Artwork';
import { RoomCoverPhoto, roomCoverKey } from '@/components/rooms/RoomVisuals';
import { imageUrl } from '@/lib/avatar';
import { compact, cn } from '@/lib/utils';
import type { Room } from '@/lib/types';
import { useTranslation } from 'react-i18next';

// Layout rules shared by every card, so rows line up across a grid:
// - the cover takes 55% of the space, the information 45%;
// - everything is inset by the same 12px gutter (GUTTER), badges on the photo included;
// - the information always reads: name, category, divider, host with the mic count on the end.
const SPLIT = '55% 45%';
const GUTTER = 'p-3';
const ON_PHOTO = 'absolute inset-x-3 top-3';
const CHIP = 'inline-flex h-[22px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[10px] font-semibold leading-none';
const CHIP_ON_PHOTO = 'bg-white/92 text-ink backdrop-blur-sm';

export function MicOccupancy({ occupied, total, className, showDots = true }: { occupied: number; total: number; className?: string; showDots?: boolean }) {
  const shown = Math.min(total, 20);
  return (
    <div className={cn('flex shrink-0 items-center gap-0.5', className)} title={`${occupied}/${total}`}>
      <Mic className="me-0.5 h-3 w-3 text-aqua" />
      <span className="text-[11px] font-semibold leading-none text-aqua tabular">{occupied}</span>
      <span className="text-[11px] leading-none text-muted tabular">/{total}</span>
      {showDots && (
        <span className="ms-1 flex gap-[2px]">
          {Array.from({ length: Math.min(shown, 10) }).map((_, i) => (
            <span key={i} className={cn('h-1.5 w-1.5 rounded-full', i < Math.round((occupied / total) * 10) ? 'bg-aqua' : 'bg-card-2')} />
          ))}
        </span>
      )}
    </div>
  );
}

/** The room's own uploaded picture, or the photograph for its cover theme. */
function RoomCover({ room }: { room: Room }) {
  const uploaded = imageUrl(room.coverUrl);
  if (uploaded) return <img src={uploaded} alt="" draggable={false} className="h-full w-full object-cover" />;
  return <RoomCoverPhoto presetKey={roomCoverKey(room.coverUrl, room.category?.slug)} />;
}

/** The row along the top of the photo: live state and lock on the start side, listener count on the end side. */
function PhotoBadges({ room }: { room: Room }) {
  const { t } = useTranslation();
  return (
    <div className={cn(ON_PHOTO, 'flex items-center justify-between gap-2')}>
      <div className="flex min-w-0 items-center gap-1.5">
        {room.isLive ? (
          <motion.span
            animate={{ scale: [1, 1.05, 1] }}
            transition={{ duration: 1.4, repeat: Infinity }}
            className={cn(CHIP, 'bg-danger text-white shadow-[0_2px_8px_rgb(120_20_30/0.35)]')}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
            {t('common.live')}
          </motion.span>
        ) : (
          <span className={cn(CHIP, CHIP_ON_PHOTO)}>
            <span className="h-1.5 w-1.5 rounded-full bg-muted" />
            {t('rooms.notLive')}
          </span>
        )}
        {room.isPrivate && (
          <span className={cn(CHIP, CHIP_ON_PHOTO, 'w-[22px] justify-center px-0')} title={t('rooms.privateRoom')}>
            <Lock className="h-3 w-3 text-gold-2" />
          </span>
        )}
      </div>
      <span className={cn(CHIP, CHIP_ON_PHOTO)}>
        <Users className="h-3 w-3 text-aqua" />
        {compact(room.listenerCount)}
      </span>
    </div>
  );
}

/** The information half: name, category, then a crisp divider and the host row pinned to the bottom. */
function RoomInfo({ room, compact: dense, wide }: { room: Room; compact?: boolean; wide?: boolean }) {
  const cat = room.category;
  return (
    <div className={cn(GUTTER, 'flex min-h-0 min-w-0 flex-col justify-between', dense && 'px-3 py-2.5')}>
      <div className="min-w-0">
        <p className={cn('truncate font-extrabold leading-tight text-ink', dense ? 'text-[12px]' : wide ? 'text-[16px]' : 'text-[14px]')}>{room.name}</p>
        {cat && (
          <span className={cn('mt-1.5 inline-flex h-[20px] max-w-full items-center gap-1.5 self-start rounded-full bg-card-2 px-2 text-[10px] font-semibold leading-none text-muted')}>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: cat.color ?? '#b5854f' }} />
            <span className="truncate">{cat.name}</span>
          </span>
        )}
        {wide && <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-muted">{room.description}</p>}
      </div>
      <div className="mt-auto">
        <hr className="mb-2 border-0 border-t border-line" />
        <div className="flex items-center gap-1.5">
          <Avatar src={room.owner?.avatarUrl} name={room.owner?.nickname} gender={room.owner?.gender} size={dense ? 18 : wide ? 24 : 20} vipLevel={room.owner?.vipLevel} />
          <span className="min-w-0 flex-1 truncate text-[11px] font-medium leading-none text-muted">{room.owner?.nickname}</span>
          <MicOccupancy occupied={room.seatsOccupied} total={room.maxMics} showDots={wide} />
        </div>
      </div>
    </div>
  );
}

export function RoomCard({ room, size = 'compact', index = 0, fillWidth = false, dense = false }: { room: Room; size?: 'featured' | 'compact' | 'row'; index?: number; fillWidth?: boolean; dense?: boolean }) {
  const navigate = useNavigate();

  if (size === 'row') {
    // Wide list row: the photo takes 55% of the width on the start side, the information the other 45%.
    return (
      <motion.button
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: index * 0.04 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => navigate(`/app/room/${room.id}`)}
        className="grid h-[108px] w-full overflow-hidden rounded-[20px] border border-line bg-card text-start shadow-card"
        style={{ gridTemplateColumns: SPLIT }}
      >
        <div className="relative min-w-0 overflow-hidden">
          <RoomCover room={room} />
          <PhotoBadges room={room} />
        </div>
        <RoomInfo room={room} compact />
      </motion.button>
    );
  }

  // Stacked card: the photo takes 55% of the height on top, the information the other 45%.
  const width = fillWidth ? 'w-full min-w-0' : 'w-[200px] shrink-0';
  const height = dense ? 'h-[188px]' : size === 'featured' ? 'h-[268px]' : 'h-[224px]';
  return (
    <CardSurface className={width}>
      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={() => navigate(`/app/room/${room.id}`)}
        className={cn('grid w-full overflow-hidden rounded-[22px] border border-line bg-card text-start shadow-card', height)}
        style={{ gridTemplateRows: SPLIT }}
      >
        <div className="relative min-w-0 overflow-hidden">
          <RoomCover room={room} />
          <PhotoBadges room={room} />
        </div>
        <RoomInfo room={room} compact={dense} wide={size === 'featured'} />
      </motion.button>
    </CardSurface>
  );
}
