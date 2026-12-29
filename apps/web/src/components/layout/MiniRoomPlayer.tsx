import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { X, ChevronUp } from 'lucide-react';
import { useRoomStore } from '@/stores/room';
import { Avatar } from '@/components/ui/Avatar';

/** Floating pill shown when the user is in a room but browsing other tabs. */
export function MiniRoomPlayer() {
  const roomId = useRoomStore((s) => s.roomId);
  const info = useRoomStore((s) => s.info);
  const seats = useRoomStore((s) => s.seats);
  const speaking = useRoomStore((s) => s.speaking);
  const listeners = useRoomStore((s) => s.listeners);
  const leave = useRoomStore((s) => s.leave);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [pulse, setPulse] = useState(0);
  const someoneSpeaking = Object.values(speaking).some(Boolean);

  useEffect(() => {
    if (!someoneSpeaking) return;
    const t = setInterval(() => setPulse((p) => p + 1), 900);
    return () => clearInterval(t);
  }, [someoneSpeaking]);

  if (!roomId || !info) return null;
  const speaker = seats.find((s) => s.user && speaking[s.user.id])?.user;

  return (
    <AnimatePresence>
      <motion.div
        key={roomId}
        initial={{ y: 90, opacity: 0, scale: 0.9 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 90, opacity: 0, scale: 0.9 }}
        transition={{ type: 'spring', stiffness: 380, damping: 28 }}
        className="absolute inset-x-0 bottom-[92px] z-40 flex justify-center px-4"
      >
        <motion.div className="flex w-[min(92%,400px)] items-center gap-1 rounded-full border border-brand/40 bg-[#1d1633]/92 py-1.5 ps-1.5 pe-1.5 shadow-[0_16px_40px_-14px_rgba(146,59,255,0.7)] backdrop-blur-xl">
          <motion.button
            onClick={() => navigate(`/app/room/${roomId}`)}
            whileTap={{ scale: 0.97 }}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-full text-start"
          >
            <div className="relative shrink-0">
              <Avatar src={info.owner?.avatarUrl} name={info.owner?.nickname} size={40} vipLevel={info.owner?.vipLevel} />
              {someoneSpeaking && (
                <>
                  <span key={pulse} className="absolute inset-0 rounded-full border-2 border-success animate-pulse-ring" />
                  <span key={pulse + 'b'} className="absolute inset-0 rounded-full border-2 border-success/60 animate-pulse-ring [animation-delay:0.45s]" />
                </>
              )}
              <span className="absolute bottom-0 end-0 h-3.5 w-3.5 rounded-full border-2 border-night bg-danger">
                <motion.span className="absolute inset-0 rounded-full bg-danger" animate={{ scale: [1, 1.6, 1], opacity: [0.8, 0, 0.8] }} transition={{ duration: 1.6, repeat: Infinity }} />
              </span>
            </div>
            <div className="min-w-0 flex-1 text-start">
              <p className="truncate text-[13px] font-bold text-ink">{info.name}</p>
              <p className="truncate text-[11px] text-muted">
                {speaker ? `${speaker.nickname} · ${t('room.speaking')}` : `${listeners.length} ${t('common.listeners', { count: listeners.length })}`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <div className="flex -space-x-2 rtl:space-x-reverse">
                {seats.filter((s) => s.user && s.index !== 0).slice(0, 3).map((s) => (
                  <Avatar key={s.index} src={s.user!.avatarUrl} name={s.user!.nickname} size={22} speaking={!!speaking[s.user!.id]} className="ring-2 ring-night" />
                ))}
              </div>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-white/8 text-ink">
                <ChevronUp className="h-4 w-4" />
              </span>
            </div>
          </motion.button>
          <motion.button
            onClick={() => void leave()}
            whileTap={{ scale: 0.9 }}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted active:bg-white/10"
            aria-label={t('room.leaveRoom')}
          >
            <X className="h-3.5 w-3.5" />
          </motion.button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
