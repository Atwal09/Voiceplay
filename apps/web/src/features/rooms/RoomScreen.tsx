import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import {
  Mic, MicOff, X, Users, Gift, ChevronUp, Volume2, Crown, Lock, Unlock, LogOut, ShieldBan, UserMinus, Send, Settings, Share2, Radio, Headphones, Hand,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Sheet, Dialog } from '@/components/ui/Overlays';
import { Input, Field } from '@/components/ui/Input';
import { Chip, CenterSpinner, EmptyState, Segmented, Skeleton } from '@/components/ui/Primitives';
import { CoverArt } from '@/components/art/Artwork';
import { RoomCoverPhoto, roomCoverKey } from '@/components/rooms/RoomVisuals';
import { GiftSheet } from '@/components/gifts/GiftSheet';
import { CreateRoomSheet } from './CreateRoomSheet';
import { PageHeader } from '@/components/ui/Primitives';
import { useRoomStore } from '@/stores/room';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { get, post, webUrl } from '@/lib/api';
import { emitAck, useSocketEvent } from '@/lib/socket';
import { useKeepAwake } from '@/lib/native';
import { imageUrl } from '@/lib/avatar';
import { cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import { voice } from '@/features/voice/useVoice';
import { useUserActions } from '@/lib/actions';
import type { PublicUser, Room, RoomMessage as RoomMessageT, Seat as SeatT } from '@/lib/types';

/* ------------------------------ background ------------------------------ */
const BG: Record<string, { base: string; a: string; b: string }> = {
  aurora: { base: '#0F1A2E', a: '#2f8a83', b: '#8c6239' },
  nebula: { base: '#0F0A22', a: '#8c6239', b: '#5269D9' },
  sunset: { base: '#2A1240', a: '#F06472', b: '#F5C45E' },
  forest: { base: '#0B2216', a: '#39C98A', b: '#2f8a83' },
  ocean: { base: '#0E1A3A', a: '#2f8a83', b: '#5269D9' },
  gold: { base: '#2A1A0A', a: '#F5C45E', b: '#D8AD55' },
};

function RoomBackground({ backgroundKey, coverUrl, categorySlug }: { backgroundKey: string | null; coverUrl: string | null; categorySlug?: string | null }) {
  const bg = BG[backgroundKey ?? 'nebula'] ?? BG.nebula;
  const cover = imageUrl(coverUrl);
  const coverKey = roomCoverKey(coverUrl, categorySlug);
  return (
    // -z-10 keeps the backdrop behind non-positioned content once entrance animations settle.
    <div className="absolute inset-0 -z-10 overflow-hidden" style={{ background: bg.base }}>
      <div className="absolute inset-0" style={{ background: `radial-gradient(60% 40% at 20% 10%, ${bg.a}55, transparent 60%), radial-gradient(50% 40% at 85% 30%, ${bg.b}55, transparent 60%)` }} />
      <div className="aurora-layer opacity-40" />
      <div className="absolute inset-x-0 top-0 h-[38%] opacity-45" style={{ maskImage: 'linear-gradient(to bottom, #000, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, #000, transparent)' }}>
        {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <RoomCoverPhoto presetKey={coverKey} />}
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-midnight/50 via-midnight/70 to-midnight/95" />
      <div className="absolute inset-0 bg-grid opacity-50 [mask-image:linear-gradient(to_bottom,#000,transparent_70%)]" />
    </div>
  );
}

/* --------------------------------- seat --------------------------------- */
function SeatView({ seat, isMod, isMe, speaking, onClick }: { seat: SeatT; isMod: boolean; isMe: boolean; speaking: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  const u = seat.user;
  if (!u) {
    return (
      <motion.button whileTap={{ scale: 0.94 }} onClick={onClick} className={cn('flex h-[92px] flex-col items-center justify-center gap-1 rounded-2xl border border-dashed transition', seat.locked ? 'border-gold/40 bg-gold/5' : 'border-line bg-white/3 hover:bg-white/6')}>
        {seat.locked ? <Lock className="h-5 w-5 text-gold" /> : <div className="relative grid h-11 w-11 place-items-center rounded-full border border-line bg-night/80 text-muted"><Mic className="h-5 w-5" /><span className="absolute -bottom-1 -end-1 grid h-4 w-4 place-items-center rounded-full bg-aqua text-[10px] font-black text-midnight">+</span></div>}
        <span className="text-[10px] font-semibold text-muted">{seat.locked ? t('room.lockedSeat') : isMod ? t('room.emptySeat') : t('room.tapToRequest')}</span>
      </motion.button>
    );
  }
  return (
    <motion.button whileTap={{ scale: 0.95 }} onClick={onClick} className="relative flex h-[92px] flex-col items-center justify-center gap-1 rounded-2xl border border-white/6 bg-night/60 backdrop-blur-sm">
      {u.vipLevel > 0 && <span className="absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-gold to-transparent" />}
      <Avatar src={u.avatarUrl} name={u.nickname} size={46} vipLevel={u.vipLevel} speaking={speaking} className={cn(speaking && 'drop-shadow-[0_0_10px_rgba(57,201,138,0.7)]')} />
      <span className="flex w-full items-center justify-center gap-1 px-1">
        {seat.index === 0 && <Crown className="h-3 w-3 shrink-0 text-gold" />}
        <span className={cn('min-w-0 truncate text-[11px] font-semibold', isMe ? 'text-aqua' : 'text-ink/90')}>{u.nickname}</span>
      </span>
      {seat.muted ? <MicOff className="h-3 w-3 text-danger" /> : speaking ? <span className="flex items-end gap-[2px] h-3"><span className="w-[3px] h-2 rounded bg-success animate-pulse" /><span className="w-[3px] h-3 rounded bg-success animate-pulse [animation-delay:0.2s]" /><span className="w-[3px] h-1.5 rounded bg-success animate-pulse [animation-delay:0.4s]" /></span> : <Volume2 className="h-3 w-3 text-muted/60" />}
    </motion.button>
  );
}

/** Seat 0 gets a wider card so the host's name and state stay readable. */
function HostSeat({ seat, isMe, speaking, onClick }: { seat: SeatT; isMe: boolean; speaking: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  const u = seat.user;
  if (!u) return <div className="mx-auto mt-1 w-[210px]"><SeatView seat={seat} isMod isMe={false} speaking={false} onClick={onClick} /></div>;
  return (
    <motion.button whileTap={{ scale: 0.97 }} onClick={onClick} className="relative mx-auto mt-1 flex w-[210px] items-center gap-3 rounded-2xl border border-gold/40 bg-night/60 px-3 py-2 backdrop-blur-sm">
      <span className="absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-gold to-transparent" />
      <Avatar src={u.avatarUrl} name={u.nickname} size={44} vipLevel={u.vipLevel} speaking={speaking} />
      <span className="min-w-0 flex-1 text-start">
        <span className="flex items-center gap-1">
          <Crown className="h-3 w-3 shrink-0 text-gold" />
          <span className={cn('truncate text-[13px] font-bold', isMe ? 'text-aqua' : 'text-ink')}>{u.nickname}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold text-muted">
          {seat.muted ? <MicOff className="h-3 w-3 text-danger" /> : <Volume2 className="h-3 w-3" />}
          {seat.muted ? t('room.muted') : t('common.host')}
        </span>
      </span>
      {speaking && !seat.muted && (
        <span className="flex h-3 items-end gap-[2px]">
          <span className="w-[3px] h-2 rounded bg-success animate-pulse" />
          <span className="w-[3px] h-3 rounded bg-success animate-pulse [animation-delay:0.2s]" />
          <span className="w-[3px] h-1.5 rounded bg-success animate-pulse [animation-delay:0.4s]" />
        </span>
      )}
    </motion.button>
  );
}

/* ------------------------------ entry banner ---------------------------- */
function EntryBanner() {
  const entry = useRoomStore((s) => s.entry);
  const clear = useRoomStore((s) => s.clearEntry);
  const { t } = useTranslation();
  useEffect(() => {
    if (!entry) return;
    const t = setTimeout(clear, 3600);
    return () => clearTimeout(t);
  }, [entry, clear]);
  if (!entry || entry.kind === 'normal') return null;
  const vip = entry.kind === 'vip';
  return (
    <motion.div initial={{ y: -60, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -40, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }} className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+64px)] z-40 flex justify-center px-6">
      <div className={cn('relative flex items-center gap-3 overflow-hidden rounded-2xl border px-4 py-2 backdrop-blur-xl', vip ? 'border-gold/60 bg-white/90 shadow-glow-gold' : 'border-aqua/50 bg-[#14202e]/90')} >
        <div className={cn('absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-current to-transparent', vip ? 'text-gold' : 'text-aqua')} />
        <AnimatePresence>
          {vip && [0, 1, 2, 3, 4].map((i) => (
            <motion.span key={i} className="absolute h-1.5 w-1.5 rounded-full bg-gold" style={{ left: `${10 + i * 20}%`, top: '50%' }} initial={{ opacity: 0, scale: 0 }} animate={{ opacity: [0, 1, 0], y: [0, -26 - i * 4, -40], scale: [0.4, 1.3, 0.3] }} transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.2 }} />
          ))}
        </AnimatePresence>
        <Avatar src={entry.user.avatarUrl} name={entry.user.nickname} size={34} vipLevel={entry.user.vipLevel} />
        <div>
          <p className={cn('text-[13px] font-extrabold', vip ? 'text-gradient-gold' : 'text-aqua')}>{vip ? t('room.vipEntry', { name: entry.user.nickname }) : t('room.hostEntry', { name: entry.user.nickname })}</p>
          {vip && <p className="text-[10px] font-bold uppercase tracking-widest text-gold/80">VIP {entry.user.vipLevel}</p>}
        </div>
      </div>
    </motion.div>
  );
}

/* -------------------------------- screen -------------------------------- */
/** Gift entries in the room feed keep their details as JSON in `content`. */
function giftLine(m: RoomMessageT, fallback: string) {
  try {
    const d = JSON.parse(m.content) as { gift?: { icon?: string | null; name?: string }; quantity?: number; receiver?: { nickname?: string | null } };
    if (!d?.gift?.name) return fallback;
    return `${d.gift.icon ?? '🎁'} ${d.gift.name}${d.quantity && d.quantity > 1 ? ` ×${d.quantity}` : ''}${d.receiver?.nickname ? ` → ${d.receiver.nickname}` : ''}`;
  } catch {
    return fallback;
  }
}

export function RoomScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { data: config } = useConfig();
  const me = useAuthStore((s) => s.user);
  const toast = useAppStore((s) => s.toast);
  const reduce = useAppStore((s) => s.reducedMotion);
  const room = useRoomStore();
  const actions = useUserActions();

  const [stage, setStage] = useState<'preview' | 'joining' | 'live'>('preview');
  useKeepAwake(stage === 'live');
  const [password, setPassword] = useState('');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [roomFullOpen, setRoomFullOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [showChat, setShowChat] = useState(false);
  const [sheet, setSheet] = useState<'members' | 'requests' | 'more' | 'gift' | 'edit' | null>(null);
  const [seatTarget, setSeatTarget] = useState<SeatT | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeSubmitting, setCloseSubmitting] = useState(false);
  const [closingAt, setClosingAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [invite, setInvite] = useState<PublicUser | null>(null);
  const [giftTarget, setGiftTarget] = useState<{ userId: string; nickname: string | null; avatarUrl: string | null } | null>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const autoJoinAttempted = useRef<string | null>(null);

  useSocketEvent<{ roomId: string; endsAt: number }>('room:closing', (event) => {
    if (event.roomId === id) setClosingAt(event.endsAt);
  });
  useSocketEvent<{ roomId: string }>('room:closed', (event) => {
    if (event.roomId !== id || room.roomId !== id) return;
    void room.leave().then(() => navigate('/app/rooms', { replace: true }));
  });

  useEffect(() => {
    if (closingAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [closingAt]);

  const { data: preview } = useQuery({ queryKey: ['room', id], queryFn: () => get<Room & { canJoin: boolean; seats: SeatT[]; isModerator: boolean }>(`/rooms/${id}`), enabled: stage === 'preview' });
  const { data: friends } = useQuery({ queryKey: ['friends'], queryFn: () => get<PublicUser[]>('/users/friends'), enabled: sheet === 'members' });

  const info = room.info;
  const seats = room.seats;
  const mySeatIndex = room.mySeat;
  const isMod = room.role === 'owner' || room.role === 'mod';
  const speaking = room.speaking;

  // leave the room when the component unmounts for good (not on tab switch inside the room)
  const doJoin = async (pw?: string) => {
    if (!id) return;
    setStage('joining');
    const res = await room.join(id, pw);
    if (res.ok) {
      setStage('live');
      sfx.join();
    } else if (res.error === 'wrong_password' || res.error === 'not_invited') {
      setStage('preview');
      setPasswordOpen(true);
      toast({ kind: 'error', title: t('rooms.wrongPassword') });
    } else if (res.error === 'room_full') {
      setStage('preview');
      setRoomFullOpen(true);
    } else {
      setStage('preview');
      toast({ kind: 'error', title: t('errors.unknown') });
    }
  };

  const leave = async () => {
    await room.leave();
    navigate('/app/rooms', { replace: true });
  };

  const closeRoom = async () => {
    if (!id || closeSubmitting) return;
    setCloseSubmitting(true);
    try {
      const result = await emitAck<{ ok: boolean; error?: string }>('room:close', { roomId: id });
      if (!result.ok) {
        toast({ kind: 'error', title: t('room.closeFailed') });
        return;
      }
      setCloseOpen(false);
      setSheet(null);
    } catch {
      toast({ kind: 'error', title: t('room.closeFailed') });
    } finally {
      setCloseSubmitting(false);
    }
  };

  useEffect(() => {
    // if we were already in this room (e.g. returned via the mini player), go straight to live
    if (room.roomId === id) setStage('live');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!id || stage !== 'preview' || !preview?.isOwner || room.roomId === id || autoJoinAttempted.current === id) return;
    autoJoinAttempted.current = id;
    void doJoin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, preview?.isOwner, room.roomId, stage]);

  useEffect(() => {
    if (showChat) chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight });
  }, [room.messages.length, showChat]);

  const hostSeat = seats[0];
  const micSeats = seats.slice(1);
  const meSeat = mySeatIndex !== null ? seats[mySeatIndex] : null;
  const meMuted = room.mySeatMuted;
  const queued = room.micQueuePosition !== null;
  const micButton = () => {
    if (mySeatIndex !== null) void room.setMuted(!meMuted);
    else if (queued) void room.cancelRequest();
    else void room.requestMic();
  };

  const seatClick = (seat: SeatT) => {
    if (!seat.user) {
      if (isMod) void room.lockSeat(seat.index, !seat.locked);
      else if (mySeatIndex === null && !queued) void room.requestMic();
      return;
    }
    if (seat.user.id === me?.id) {
      if (seat.muted) void room.setMuted(false);
      else setSeatTarget(seat);
      return;
    }
    setSeatTarget(seat);
  };

  const sendChat = async () => {
    const ok = await room.sendChat(chatText);
    if (ok) setChatText('');
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(webUrl(`/app/room/${id}`));
      toast({ kind: 'success', title: t('room.copyLink') });
    } catch {
      /* ignore */
    }
  };

  const micStatusText = room.voiceStatus === 'requesting' ? t('room.voiceConnecting') : room.voiceStatus === 'live' ? t('room.voiceLive') : room.voiceStatus === 'listen-only' ? t('room.voiceListenOnly') : null;
  const closingSeconds = closingAt === null ? 0 : Math.max(0, Math.ceil((closingAt - now) / 1000));

  /* ------------------------------ preview ----------------------------- */
  if (stage !== 'live') {
    const p = preview;
    const onMic = (p?.seats ?? []).map((s) => s.user).filter((u): u is PublicUser => !!u);
    return (
      <div className="absolute inset-0">
        <RoomBackground backgroundKey={p?.backgroundKey ?? 'nebula'} coverUrl={p?.coverUrl ?? null} categorySlug={p?.category?.slug} />
        <PageHeader transparent title="" onBack={() => navigate(-1)} />
        {!p ? (
          <CenterSpinner className="h-[70%]" />
        ) : (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 24 }} className="relative z-10 flex h-[calc(100%-70px)] flex-col items-center justify-center px-6 text-center">
            <div className="relative h-[150px] w-full max-w-[300px] overflow-hidden rounded-[24px] border border-line shadow-card">
              {imageUrl(p.coverUrl) ? <img src={imageUrl(p.coverUrl)!} alt="" className="h-full w-full object-cover" /> : <RoomCoverPhoto presetKey={roomCoverKey(p.coverUrl, p.category?.slug)} />}
              <div className="absolute inset-0 bg-gradient-to-t from-midnight/70 to-transparent" />
              {p.isLive && <span className="absolute start-3 top-3 rounded-md bg-danger px-1.5 py-0.5 text-[10px] font-black text-white">{t('common.live')}</span>}
              {p.isPrivate && <span className="absolute end-3 top-3 grid h-7 w-7 place-items-center rounded-full bg-night/80"><Lock className="h-3.5 w-3.5 text-gold" /></span>}
            </div>
            <h1 className="mt-5 text-[24px] font-black leading-tight">{p.name}</h1>
            <p className="mt-1 line-clamp-2 max-w-[300px] text-[13px] text-muted">{p.description}</p>
            <div className="mt-4 flex items-center gap-2">
              <Avatar src={p.owner?.avatarUrl} name={p.owner?.nickname} size={36} vipLevel={p.owner?.vipLevel} />
              <div className="text-start">
                <p className="text-[13px] font-bold">{p.owner?.nickname}</p>
                <p className="text-[11px] text-muted">{p.category?.name ?? t('rooms.title')}</p>
              </div>
              <Chip className="ms-2">{t('common.listeners', { count: p.listenerCount })}</Chip>
              <Chip color="#2f8a83">{p.seatsOccupied}/{p.maxMics} 🎙</Chip>
            </div>
            {onMic.length > 0 && (
              <div className="mt-4 flex items-center gap-3 rounded-full border border-line/60 bg-night/60 py-1.5 ps-2 pe-4">
                <span className="flex -space-x-2.5">
                  {onMic.slice(0, 5).map((u) => (
                    <Avatar key={u.id} src={u.avatarUrl} name={u.nickname} size={28} vipLevel={u.vipLevel} />
                  ))}
                </span>
                <span className="text-[12px] font-semibold text-ink/85">{t('room.onMic')} · {onMic.length}</span>
              </div>
            )}
            <div className="mt-6 flex w-full max-w-[300px] flex-col gap-2">
              <Button size="lg" full variant={stage === 'joining' ? 'secondary' : 'primary'} loading={stage === 'joining'} onClick={() => (p.hasPassword && !p.isOwner ? setPasswordOpen(true) : void doJoin())} icon={<Headphones className="h-5 w-5" />}>
                {t('common.join')}
              </Button>
              <p className="text-[11px] text-muted/80">{p.hasPassword && !p.isOwner ? t('rooms.passwordHint') : t('rooms.listening')}</p>
            </div>
          </motion.div>
        )}
        <Dialog open={passwordOpen} onClose={() => setPasswordOpen(false)} title={t('rooms.passwordTitle')}>
          <p className="mb-3 text-[13px] text-muted">{t('rooms.passwordHint')}</p>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus onKeyDown={(e) => e.key === 'Enter' && (setPasswordOpen(false), void doJoin(password))} />
          <div className="mt-4 flex gap-2">
            <Button variant="ghost" full onClick={() => setPasswordOpen(false)}>{t('common.cancel')}</Button>
            <Button full onClick={() => { setPasswordOpen(false); void doJoin(password); }}>{t('common.join')}</Button>
          </div>
        </Dialog>
        <Dialog open={roomFullOpen} onClose={() => setRoomFullOpen(false)} title={t('rooms.roomFullTitle')}>
          <p className="text-[14px] text-muted">{t('rooms.roomFullMessage')}</p>
          <div className="mt-4">
            <Button full onClick={() => setRoomFullOpen(false)}>{t('common.ok', { defaultValue: 'OK' })}</Button>
          </div>
        </Dialog>
      </div>
    );
  }

  /* -------------------------------- live ------------------------------- */
  return (
    <div className="absolute inset-0 flex flex-col" data-no-swipe>
      <RoomBackground backgroundKey={info?.backgroundKey ?? null} coverUrl={info?.coverUrl ?? null} />
      <EntryBanner />

      {/* header */}
      <header className="relative z-20 flex items-center gap-2 px-3 pt-[calc(env(safe-area-inset-top)+10px)] pb-2">
        <motion.button whileTap={{ scale: 0.9 }} onClick={() => navigate('/app/rooms')} className="grid h-10 w-10 place-items-center rounded-full bg-night/70 border border-line text-ink backdrop-blur" aria-label="back">
          <ChevronUp className="h-5 w-5 rotate-90 rtl:-rotate-90" />
        </motion.button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-[16px] font-extrabold">{info?.name}</h1>
            {info?.category && <Chip>{info.category}</Chip>}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-muted">
            <span className="flex items-center gap-1"><Users className="h-3 w-3" />{info?.listenerCount ?? 0}</span>
            <span className="flex items-center gap-1 text-aqua"><Mic className="h-3 w-3" />{seats.filter((s) => s.user).length}/{seats.length}</span>
            {isMod && <Chip color={room.role === 'owner' ? '#F5C45E' : '#2f8a83'}>{room.role === 'owner' ? t('common.owner') : t('common.moderator')}</Chip>}
          </div>
        </div>
        <motion.button whileTap={{ scale: 0.9 }} onClick={() => void copyInvite()} className="grid h-10 w-10 place-items-center rounded-full bg-night/70 border border-line backdrop-blur"><Share2 className="h-4 w-4" /></motion.button>
        <motion.button whileTap={{ scale: 0.9 }} onClick={() => setSheet('more')} className="grid h-10 w-10 place-items-center rounded-full bg-night/70 border border-line backdrop-blur"><Settings className="h-4 w-4" /></motion.button>
      </header>

      {/* announcement */}
      <AnimatePresence>
        {info?.announcement && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="relative z-20 mx-3 mb-1 flex items-center gap-2 overflow-hidden rounded-xl border border-gold/30 bg-gold/10 px-3 py-1.5">
            <Radio className="h-3.5 w-3.5 shrink-0 text-gold" />
            <div className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">
              <div className="marquee-track text-[12px] font-semibold text-gold">
                <span className="pe-8">{info.announcement}</span><span>{info.announcement}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* seats */}
      <div className="relative z-10 flex-1 overflow-y-auto no-scrollbar px-3 pb-2">
        {/* host seat */}
        {hostSeat && <HostSeat seat={hostSeat} isMe={hostSeat.user?.id === me?.id} speaking={!!hostSeat.user && !!speaking[hostSeat.user.id]} onClick={() => seatClick(hostSeat)} />}
        <div className="mx-auto mt-3 grid w-full max-w-[400px] grid-cols-4 gap-2">
          {micSeats.map((s) => <SeatView key={s.index} seat={s} isMod={isMod} isMe={s.user?.id === me?.id} speaking={!!s.user && !!speaking[s.user.id]} onClick={() => seatClick(s)} />)}
        </div>
      </div>

      {/* chat */}
      <div ref={chatRef} className={cn('relative z-10 no-scrollbar overflow-y-auto px-3 transition-all duration-300', showChat ? 'max-h-[42%] pb-2' : 'max-h-[150px] pb-1 edge-fade-b')} onClick={() => setShowChat(true)}>
        <AnimatePresence initial={false}>
          {room.messages.slice(showChat ? -40 : -6).map((m) => (
            <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn('mb-1.5 flex items-end gap-2', m.type === 'gift' && 'rounded-xl bg-gold/10 p-1.5')}>
              {m.user ? <Avatar src={m.user.avatarUrl} name={m.user.nickname} size={22} /> : <span className="text-[11px]">ℹ️</span>}
              <p className="max-w-[80%] rounded-2xl rounded-bl-md bg-night/80 px-3 py-1.5 text-[13px] leading-snug backdrop-blur">
                {m.user && <span className={cn('me-1 font-bold', (m.user.vipLevel ?? 0) > 0 ? 'text-gold' : 'text-violet')}>{m.user.nickname}</span>}
                {m.type === 'gift' ? <span className="font-semibold text-gold">{giftLine(m, t('gifts.sent'))}</span> : m.content}
              </p>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* voice status */}
      <AnimatePresence>
        {room.voiceError === 'audio_playback' && (
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => void voice.enableAudioPlayback().catch((error) => console.warn('[voice] audio unlock failed', error))}
            className="relative z-10 mx-auto mb-1 rounded-full bg-gold/20 px-3 py-1 text-[11px] font-semibold text-gold"
          >
            {t('room.enableAudio')}
          </motion.button>
        )}
        {mySeatIndex !== null && micStatusText && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative z-10 mx-auto mb-1 flex items-center gap-1.5 rounded-full bg-night/70 px-3 py-1 text-[11px] font-semibold text-muted backdrop-blur">
            <span className={cn('h-1.5 w-1.5 rounded-full', room.voiceStatus === 'live' ? 'bg-success' : 'bg-gold animate-pulse')} />
            {micStatusText}
          </motion.div>
        )}
      </AnimatePresence>

      {/* bottom bar */}
      <div className="relative z-20 border-t border-line bg-night/85 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+12px)] backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <button onClick={() => setSheet('members')} className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-card-2 text-ink">
            <Users className="h-5 w-5" />
            <span className="absolute -top-1.5 -end-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-aqua px-1 text-[9px] font-bold text-midnight">{room.listeners.length}</span>
          </button>
          <form onSubmit={(e) => { e.preventDefault(); void sendChat(); }} className="flex h-11 min-w-0 flex-1 items-center rounded-2xl border border-line bg-card/80 ps-3 pe-1">
            <input value={chatText} onChange={(e) => setChatText(e.target.value)} onFocus={() => setShowChat(true)} placeholder={t('room.chatPlaceholder')} maxLength={300} className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted/60" />
            <button type="submit" className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand/25 text-violet"><Send className="h-3.5 w-3.5 rtl:-scale-x-100" /></button>
          </form>
          <button onClick={() => setSheet('gift')} className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-gold to-gold-2 text-[#2a1d05] shadow-glow-gold"><Gift className="h-5 w-5" /></button>
        </div>
        <div className="mt-2 flex items-center justify-center gap-3">
          <RoomAction label={t('room.invite')} onClick={() => setSheet('members')}><Users className="h-4 w-4" /></RoomAction>
          <MicButton state={mySeatIndex !== null ? (meMuted ? 'muted' : 'on') : queued ? 'queued' : 'off'} onClick={micButton} position={room.micQueuePosition ?? 0} />
          <RoomAction label={isMod ? t('room.requests') : t('room.more')} onClick={() => setSheet(isMod ? 'requests' : 'more')} badge={isMod ? room.micQueue.length : 0}>
            {isMod ? <Hand className="h-4 w-4" /> : <Settings className="h-4 w-4" />}
          </RoomAction>
        </div>
      </div>

      {/* sheets */}
      <SeatActions seat={seatTarget} onClose={() => setSeatTarget(null)} isMod={isMod} isOwner={room.role === 'owner'} onGift={(u) => { setSeatTarget(null); setGiftTarget({ userId: u.id, nickname: u.nickname, avatarUrl: u.avatarUrl }); setSheet('gift'); }} />
      <MembersSheet open={sheet === 'members'} onClose={() => setSheet(null)} friends={friends ?? []} onInvite={(u) => setInvite(u)} onGift={(u) => { setSheet(null); setGiftTarget({ userId: u.id, nickname: u.nickname, avatarUrl: u.avatarUrl }); setSheet('gift'); }} />
      <MicRequestsSheet open={sheet === 'requests'} onClose={() => setSheet(null)} />
      <RoomMoreSheet open={sheet === 'more'} onClose={() => setSheet(null)} isMod={isMod} isOwner={room.role === 'owner'} onLeave={() => setLeaveOpen(true)} onCloseRoom={() => { setSheet(null); setCloseOpen(true); }} onEdit={() => { setSheet('edit'); }} />
      <CreateRoomSheet open={sheet === 'edit'} onClose={() => setSheet(null)} edit={info ? ({ ...info, ...preview, isPrivate: info.isPrivate, hasPassword: false, tags: preview?.tags ?? [], categoryId: preview?.categoryId ?? null } as unknown as Room) : null} onCreated={() => {}} />
      <GiftSheet open={sheet === 'gift'} onClose={() => setSheet(null)} target={giftTarget} roomId={id} />
      <InviteDialog user={invite} onClose={() => setInvite(null)} roomId={id!} />
      <Dialog open={leaveOpen} onClose={() => setLeaveOpen(false)} title={t('room.leaveRoom')}>
        <p className="text-[13px] text-muted">{t('room.leaveConfirm')}</p>
        <div className="mt-4 flex gap-2">
          <Button variant="ghost" full onClick={() => setLeaveOpen(false)}>{t('common.cancel')}</Button>
          <Button variant="danger" full onClick={() => void leave()} icon={<LogOut className="h-4 w-4" />}>{t('room.leaveRoom')}</Button>
        </div>
      </Dialog>
      <Dialog open={closeOpen} onClose={() => setCloseOpen(false)} title={t('rooms.closeRoom')}>
        <p className="text-[13px] text-muted">{t('rooms.closeConfirm')}</p>
        <div className="mt-4 flex gap-2">
          <Button variant="ghost" full onClick={() => setCloseOpen(false)}>{t('common.cancel')}</Button>
          <Button variant="danger" full onClick={() => void closeRoom()} disabled={closeSubmitting} icon={<X className="h-4 w-4" />}>{t('rooms.closeRoom')}</Button>
        </div>
      </Dialog>
      <Dialog open={closingAt !== null} onClose={() => {}} title={t('room.roomEnding')}>
        <p className="text-[13px] text-muted">{t('room.roomEndingCountdown', { name: info?.owner?.nickname ?? t('rooms.host'), seconds: closingSeconds })}</p>
        <div className="mt-5 grid h-14 w-14 place-items-center rounded-full bg-danger/15 text-2xl font-black tabular text-danger mx-auto">{closingSeconds}</div>
      </Dialog>
    </div>
  );
}

function RoomAction({ label, onClick, children, badge }: { label: string; onClick: () => void; children: React.ReactNode; badge?: number }) {
    return (
      <motion.button whileTap={{ scale: 0.92 }} onClick={onClick} className="relative flex flex-col items-center gap-0.5 rounded-2xl px-3 py-1.5 text-muted hover:text-ink">
        {children}
        <span className="text-[10px] font-semibold">{label}</span>
        {badge ? <span className="absolute -top-1 end-0 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">{badge}</span> : null}
      </motion.button>
    );
}

function MicButton({ state, onClick, position }: { state: 'off' | 'queued' | 'on' | 'muted'; onClick: () => void; position: number }) {
  const { t } = useTranslation();
  const label = state === 'on' ? t('room.micOn') : state === 'muted' ? t('room.muted') : state === 'queued' ? t('room.queued', { n: position }) : t('room.requestMic');
  const bg = state === 'on' ? 'from-success to-[#1FA36B] text-white shadow-[0_10px_30px_-8px_rgba(57,201,138,0.7)]' : state === 'muted' ? 'from-[#7A2A3A] to-[#B23A4A] text-white' : 'from-brand to-violet text-white shadow-glow-brand';
  return (
    <motion.button whileTap={{ scale: 0.92 }} onClick={onClick} className="flex flex-col items-center gap-1">
      <motion.div animate={state === 'on' ? { scale: [1, 1.05, 1] } : state === 'queued' ? { scale: [1, 0.95, 1] } : {}} transition={{ duration: 1.4, repeat: Infinity }} className={cn('relative grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br', bg)}>
        {state === 'on' && <span className="absolute inset-0 rounded-full border-2 border-success/70 animate-pulse-ring" />}
        {state === 'muted' || state === 'off' ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
      </motion.div>
      <span className="max-w-[110px] truncate text-[10px] font-semibold text-ink/80">{label}</span>
    </motion.button>
  );
}

/* ------------------------------ seat actions ---------------------------- */
function SeatActions({ seat, onClose, isMod, isOwner, onGift }: { seat: SeatT | null; onClose: () => void; isMod: boolean; isOwner: boolean; onGift: (u: PublicUser) => void }) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user);
  const room = useRoomStore();
  const actions = useUserActions();
  const navigate = useNavigate();
  const u = seat?.user ?? null;
  const isMe = u?.id === me?.id;
  const targetIsMod = u ? room.moderators.some((m) => m.id === u.id) || room.info?.owner?.id === u.id : false;
  const canModerate = !!u && isMod && !isMe && u.id !== room.info?.owner?.id && (isOwner || !targetIsMod);

  return (
    <Sheet open={!!seat} onClose={onClose}>
      {u && (
        <div className="flex flex-col items-center pb-2">
          <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
            <Avatar src={u.avatarUrl} name={u.nickname} size={84} vipLevel={u.vipLevel} online={u.isOnline} speaking={!!room.speaking[u.id]} />
          </motion.div>
          <p className="mt-3 text-[18px] font-extrabold">{u.nickname}</p>
          <p className="text-[12px] text-muted" dir="ltr">@{u.username} · {u.publicId}</p>
          <div className="mt-1 flex items-center gap-2">
            <Chip>Lv.{u.level}</Chip>
            {u.country && <Chip>{t(`countries.${u.country}`)}</Chip>}
            {seat?.index === 0 && <Chip color="#F5C45E">{t('common.host')}</Chip>}
          </div>
          {!isMe && (
            <div className="mt-4 grid w-full grid-cols-2 gap-2">
              <Button variant="soft" onClick={() => onGift(u)} icon={<Gift className="h-4 w-4" />}>{t('gifts.title')}</Button>
              <Button variant="secondary" onClick={() => { void actions.message(u.id, (to) => navigate(to)); onClose(); }}>{t('profile.message')}</Button>
              <Button variant="outline" onClick={() => { void actions.follow(u.id, true); }} className="col-span-2">{t('profile.follow')}</Button>
            </div>
          )}
          {isMe && (
            <div className="mt-4 grid w-full grid-cols-2 gap-2">
              <Button variant={seat?.muted ? 'primary' : 'secondary'} onClick={() => { void room.setMuted(!seat!.muted); }} icon={seat?.muted ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}>{seat?.muted ? t('room.unmute') : t('room.mute')}</Button>
              <Button variant="danger" onClick={() => { void room.leaveSeat(); onClose(); }}>{t('room.leaveMic')}</Button>
            </div>
          )}
          {canModerate && (
            <div className="mt-3 w-full rounded-2xl border border-line bg-night/60 p-2">
              <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-aqua">{t('room.more')}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" variant="secondary" onClick={() => void room.muteSeat(seat!.index, !seat!.muted)} icon={seat?.muted ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}>{seat?.muted ? t('room.unmute') : t('room.mute')}</Button>
                <Button size="sm" variant="secondary" onClick={() => { void room.removeSeat(seat!.index); onClose(); }} icon={<UserMinus className="h-3.5 w-3.5" />}>{t('room.removeFromMic')}</Button>
                <Button size="sm" variant="secondary" onClick={() => { void room.kick(u.id); onClose(); }}>{t('room.kick')}</Button>
                <Button size="sm" variant="danger" onClick={() => { void room.ban(u.id); onClose(); }} icon={<ShieldBan className="h-3.5 w-3.5" />}>{t('room.ban')}</Button>
                {isOwner && <Button size="sm" variant="outline" className="col-span-2" onClick={() => { void room.setMod(u.id, !targetIsMod); }}>{targetIsMod ? t('room.removeMod') : t('room.makeMod')}</Button>}
              </div>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

/* ------------------------------ members sheet --------------------------- */
function MembersSheet({ open, onClose, friends, onInvite, onGift }: { open: boolean; onClose: () => void; friends: PublicUser[]; onInvite: (u: PublicUser) => void; onGift: (u: PublicUser) => void }) {
  const { t } = useTranslation();
  const room = useRoomStore();
  const [tab, setTab] = useState<'mic' | 'listeners'>('mic');
  const onMic = room.seats.filter((s) => s.user).map((s) => s.user!);
  const list = tab === 'mic' ? onMic : room.listeners.filter((l) => !onMic.some((u) => u.id === l.id));
  return (
    <Sheet open={open} onClose={onClose} title={t('room.members')} subtitle={`${room.listeners.length} ${t('common.listeners', { count: room.listeners.length })}`}>
      <Segmented className="mb-3" value={tab} onChange={setTab} items={[{ value: 'mic', label: `${t('room.onMic')} · ${onMic.length}` }, { value: 'listeners', label: t('room.listeners') }]} />
      <div className="flex flex-col gap-1">
        {list.map((u, i) => (
          <motion.div key={u.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
            <Avatar src={u.avatarUrl} name={u.nickname} size={38} vipLevel={u.vipLevel} speaking={!!room.speaking[u.id]} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold">{u.nickname}{u.id === room.info?.owner?.id && <Crown className="ms-1 inline h-3 w-3 text-gold" />}</p>
              <p className="text-[11px] text-muted">Lv.{u.level}</p>
            </div>
            <button onClick={() => onGift(u)} className="grid h-8 w-8 place-items-center rounded-full bg-gold/15 text-gold"><Gift className="h-4 w-4" /></button>
          </motion.div>
        ))}
        {!list.length && <p className="py-6 text-center text-[13px] text-muted">{t('common.nothingHere')}</p>}
      </div>
      <div className="mt-3 border-t border-line pt-3">
        <p className="mb-2 text-[13px] font-bold">{t('room.inviteFriend')}</p>
        <div className="flex flex-col gap-1">
          {friends.slice(0, 8).map((f) => (
            <div key={f.id} className="flex items-center gap-3 py-1">
              <Avatar src={f.avatarUrl} name={f.nickname} size={34} online={f.isOnline} />
              <p className="flex-1 truncate text-[13px] font-semibold">{f.nickname}</p>
              <Button size="sm" variant="soft" onClick={() => onInvite(f)}>{t('room.invite')}</Button>
            </div>
          ))}
          {!friends.length && <p className="text-[12px] text-muted">{t('common.nothingHere')}</p>}
        </div>
      </div>
    </Sheet>
  );
}

function InviteDialog({ user, onClose, roomId }: { user: PublicUser | null; onClose: () => void; roomId: string }) {
  const { t } = useTranslation();
  const [sending, setSending] = useState(false);
  const toast = useAppStore((s) => s.toast);
  return (
    <Dialog open={!!user} onClose={onClose} title={t('room.invite')}>
      {user && (
        <div className="flex flex-col items-center gap-3">
          <Avatar src={user.avatarUrl} name={user.nickname} size={64} />
          <p className="text-[15px] font-bold">{user.nickname}</p>
          <Button full loading={sending} onClick={async () => { setSending(true); try { await post(`/rooms/${roomId}/invite`, { userId: user.id }); toast({ kind: 'success', title: t('room.inviteSent') }); onClose(); } finally { setSending(false); } }}>
            {t('room.invite')}
          </Button>
        </div>
      )}
    </Dialog>
  );
}

/* ------------------------------ mic requests ---------------------------- */
function MicRequestsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const room = useRoomStore();
  return (
    <Sheet open={open} onClose={onClose} title={t('room.requests')}>
      <div className="flex flex-col gap-2">
        {room.micQueue.map((u, i) => (
          <motion.div key={u.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-2xl border border-line bg-card/70 p-2">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-aqua/20 text-[11px] font-bold text-aqua">#{i + 1}</span>
            <Avatar src={u.avatarUrl} name={u.nickname} size={38} vipLevel={u.vipLevel} />
            <p className="min-w-0 flex-1 truncate text-[14px] font-bold">{u.nickname}</p>
            <Button size="sm" variant="ghost" onClick={() => void room.reject(u.id)}>{t('room.reject')}</Button>
            <Button size="sm" onClick={() => void room.approve(u.id)} icon={<Mic className="h-3.5 w-3.5" />}>{t('room.approve')}</Button>
          </motion.div>
        ))}
        {!room.micQueue.length && <EmptyState icon={<Hand className="h-8 w-8 text-aqua" />} title={t('room.noRequests')} className="py-6" />}
      </div>
    </Sheet>
  );
}

/* ------------------------------ more / settings ------------------------- */
function RoomMoreSheet({ open, onClose, isMod, isOwner, onLeave, onCloseRoom, onEdit }: { open: boolean; onClose: () => void; isMod: boolean; isOwner: boolean; onLeave: () => void; onCloseRoom: () => void; onEdit: () => void }) {
  const { t } = useTranslation();
  const room = useRoomStore();
  const [announce, setAnnounce] = useState(room.info?.announcement ?? '');
  return (
    <Sheet open={open} onClose={onClose} title={t('room.more')}>
      <div className="flex flex-col gap-3">
        {isMod && (
          <Field label={t('room.announcement')}>
            <div className="flex gap-2">
              <Input value={announce} onChange={(e) => setAnnounce(e.target.value)} maxLength={160} placeholder={t('room.announcePlaceholder')} className="flex-1" />
              <Button onClick={() => void room.announce(announce)}>{t('common.save')}</Button>
            </div>
          </Field>
        )}
        {isOwner && <Button variant="secondary" full onClick={onEdit} icon={<Settings className="h-4 w-4" />}>{t('rooms.editTitle')}</Button>}
        {isOwner
          ? <Button variant="danger" full onClick={onCloseRoom} icon={<X className="h-4 w-4" />}>{t('rooms.closeRoom')}</Button>
          : <Button variant="danger" full onClick={onLeave} icon={<LogOut className="h-4 w-4" />}>{t('room.leaveRoom')}</Button>}
      </div>
    </Sheet>
  );
}

export default RoomScreen;
