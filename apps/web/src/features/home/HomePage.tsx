import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Bell, ChevronRight, Gift, Trophy, Dice5, Sparkles, ShieldCheck, Gamepad2, Mic2, Swords, Zap, MessageCircle, UserPlus } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { CurrencyPill, EmptyState, Skeleton } from '@/components/ui/Primitives';
import { OtpInput } from '@/components/ui/Input';
import { Dialog } from '@/components/ui/Overlays';
import { DailyRewardSheet } from '@/features/rewards/DailyRewardSheet';
import { RoomCard } from '@/features/rooms/RoomCard';
import { getGameTheme } from '@/components/games/GameVisuals';
import { useAuthStore } from '@/stores/auth';
import { useAppStore, useReducedMotion } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { imageUrl } from '@/lib/avatar';
import { get, post, ApiError } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { useUserActions } from '@/lib/actions';
import { cn } from '@/lib/utils';
import type { Banner, Room, PublicUser } from '@/lib/types';

const RISE = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } };
const BANNER_INTERVAL = 5000;
const BANNER_SWIPE = 48;

const PEOPLE_THEMES = [
  { banner: 'linear-gradient(135deg, #f6dcc4 0%, #eac09b 100%)', accent: '#8c6239', btn: 'linear-gradient(135deg, #8c6239 0%, #b5854f 100%)' },
  { banner: 'linear-gradient(135deg, #d3f1ee 0%, #9fd8d2 100%)', accent: '#24736d', btn: 'linear-gradient(135deg, #2f8a83 0%, #43aba3 100%)' },
  { banner: 'linear-gradient(135deg, #e5e0fa 0%, #c8bef2 100%)', accent: '#5a4ba8', btn: 'linear-gradient(135deg, #6657b8 0%, #8b7bd6 100%)' },
  { banner: 'linear-gradient(135deg, #fce2e6 0%, #f5bac4 100%)', accent: '#b84b5d', btn: 'linear-gradient(135deg, #cf5560 0%, #e07a84 100%)' },
  { banner: 'linear-gradient(135deg, #faecc8 0%, #edd08c 100%)', accent: '#8f6620', btn: 'linear-gradient(135deg, #b98a3c 0%, #d4a654 100%)' },
] as const;

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const unread = useAppStore((s) => s.unreadNotifications);
  const setUnread = useAppStore((s) => s.setUnread);
  const { data: config } = useConfig();
  const [dailyOpen, setDailyOpen] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyError, setVerifyError] = useState('');

  const { data: rooms } = useQuery({ queryKey: ['rooms', 'home'], queryFn: () => get<Room[]>('/rooms?sort=recommended&limit=12') });
  const { data: people } = useQuery({ queryKey: ['suggest'], queryFn: () => get<PublicUser[]>('/users/suggest') });
  const { data: daily } = useQuery({ queryKey: ['daily-reward'], queryFn: () => get<{ claimedToday: boolean }>('/rewards/daily'), staleTime: 0 });
  const { data: notifications } = useQuery({ queryKey: ['notifications'], queryFn: () => get<{ unread: number }>('/notifications?limit=1'), refetchInterval: 60_000 });
  const actions = useUserActions();

  useSocketEvent<PublicUser[]>('presence', () => {});
  useEffect(() => {
    if (notifications) setUnread(notifications.unread);
  }, [notifications, setUnread]);

  const banners = config?.banners ?? [];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('home.goodMorning') : hour < 17 ? t('home.goodAfternoon') : t('home.goodEvening');
  const live = useMemo(() => (rooms ?? []).filter((r) => r.isLive), [rooms]);
  const homeRooms = live.length >= 2 ? live.slice(0, 6) : (rooms ?? []).slice(0, 6);
  const games = (config?.games ?? []).filter((g) => g.active);

  const verify = async () => {
    setVerifyError('');
    try {
      await post('/auth/verify-email', { code: verifyCode });
      await useAuthStore.getState().refreshMe();
      setVerifyOpen(false);
      useAppStore.getState().toast({ kind: 'success', title: 'Email verified ✓' });
    } catch (e) {
      setVerifyError((e as ApiError).message);
      setVerifyCode('');
    }
  };

  const openBanner = (b: { actionType: string | null; actionValue: string | null }) => {
    if (b.actionType === 'tab' && b.actionValue) navigate(`/app/${b.actionValue}`);
  };

  return (
    <div className="mx-auto min-h-full w-full max-w-[480px] bg-midnight px-4 pb-[calc(92px+env(safe-area-inset-bottom))] pt-[calc(env(safe-area-inset-top)+10px)] text-ink">
      {/* header */}
      <header className="flex items-center gap-2.5" data-guide="home-header">
        <Avatar src={user?.avatarUrl} name={user?.nickname} size={36} vipLevel={user?.vip?.level ?? 0} />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">{greeting}</p>
          <h1 className="truncate text-[18px] font-extrabold leading-tight">{user?.nickname}</h1>
        </div>
        <div className="flex items-center gap-2.5" data-guide="home-wallet">
          <CurrencyPill value={user?.coins ?? 0} onClick={() => navigate('/app/wallet')} />
          <motion.button whileTap={{ scale: 0.9 }} onClick={() => navigate('/app/notifications')} className="relative grid h-9 w-9 place-items-center rounded-full border border-line bg-card text-ink shadow-card" aria-label="notifications">
            <Bell className="h-4 w-4" />
            {unread > 0 && (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -end-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">
                {unread > 99 ? '99+' : unread}
              </motion.span>
            )}
          </motion.button>
        </div>
      </header>

      <AnimatePresence>
        {user?.email && !user.emailVerified && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 flex items-center gap-2 rounded-2xl border border-aqua/30 bg-aqua/10 px-3 py-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-aqua" />
            <p className="flex-1 text-[12px] font-medium text-ink/85">{t('auth.verifyEmailBanner')}</p>
            <button onClick={() => setVerifyOpen(true)} className="text-[12px] font-bold text-aqua">{t('auth.verifyNow')}</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* featured banners: rotating ads, each a static image the admin uploads */}
      {banners.length > 0 && (
        <Section delay={0.02} className="mt-4" dataGuide="home-banner">
          <BannerCarousel banners={banners} onOpen={openBanner} />
        </Section>
      )}

      {/* live rooms */}
      <Section delay={0.06} className="mt-5" dataGuide="home-rooms">
        <SectionTitle icon={<Mic2 className="h-4 w-4 text-aqua" />} title={live.length > 0 ? t('home.liveRooms') : t('rooms.title')} badge={live.length > 0 ? live.length : undefined} action={t('common.seeAll')} onAction={() => navigate('/app/rooms')} />
        {!rooms ? (
          <div className="hide-scrollbar-x -mx-4 flex gap-3 px-4">
            {[0, 1].map((i) => <Skeleton key={i} className="h-[188px] w-[200px] shrink-0 rounded-[22px]" />)}
          </div>
        ) : rooms.length === 0 ? (
          <EmptyState icon={<Mic2 className="h-8 w-8 text-brand" />} title={t('home.noRooms')} action={<Button size="sm" onClick={() => navigate('/app/rooms')}>{t('home.startRoom')}</Button>} />
        ) : (
          <div className="hide-scrollbar-x -mx-4 flex gap-3 px-4">
            {homeRooms.map((room, i) => <RoomCard key={room.id} room={room} size="compact" dense index={i} />)}
          </div>
        )}
      </Section>

      {/* people */}
      {people && people.length > 0 && (
        <Section delay={0.1} className="mt-6" dataGuide="home-people">
          <SectionTitle icon={<Sparkles className="h-4 w-4 text-gold" />} title={t('home.people')} />
          <div className="hide-scrollbar-x -mx-4 flex gap-3 px-4 pb-1">
            {people.slice(0, 10).map((p, i) => {
              const theme = PEOPLE_THEMES[i % PEOPLE_THEMES.length];
              return (
                <motion.div
                  key={p.id}
                  whileTap={{ scale: 0.98 }}
                  className="flex w-[142px] shrink-0 flex-col overflow-hidden rounded-[22px] border border-line bg-card shadow-card"
                >
                  {/* Soft themed banner */}
                  <button
                    type="button"
                    onClick={() => navigate(`/app/u/${p.publicId}`)}
                    className="relative h-12 w-full"
                    style={{ background: theme.banner }}
                  >
                    <span
                      className="absolute end-2 top-2 rounded-full bg-white/85 px-2 py-0.5 text-[9.5px] font-extrabold shadow-sm backdrop-blur-sm tabular"
                      style={{ color: theme.accent }}
                    >
                      Lv.{p.level}
                    </span>
                  </button>

                  {/* Overlapping avatar + details */}
                  <div className="flex flex-1 flex-col items-center px-2.5 pb-3 text-center">
                    <button
                      type="button"
                      onClick={() => navigate(`/app/u/${p.publicId}`)}
                      className="relative -mt-7 rounded-full ring-[3px] ring-card shadow-md"
                    >
                      <Avatar src={p.avatarUrl} name={p.nickname} gender={p.gender} size={52} online={p.isOnline} vipLevel={p.vipLevel} />
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate(`/app/u/${p.publicId}`)}
                      className="mt-2 w-full truncate text-[13px] font-extrabold leading-tight text-ink"
                    >
                      {p.nickname}
                    </button>
                    <p className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-muted">
                      <span className={cn('h-1.5 w-1.5 rounded-full', p.isOnline ? 'bg-success' : 'bg-muted/40')} />
                      <span className="truncate">{p.isOnline ? t('common.online') : `@${p.username}`}</span>
                    </p>

                    {/* Actions */}
                    <div className="mt-2.5 flex w-full items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void actions.follow(p.id, true)}
                        className="flex h-7 flex-1 items-center justify-center gap-1 rounded-full px-2 text-[10.5px] font-bold text-white shadow-sm transition-transform active:scale-95"
                        style={{ background: theme.btn }}
                      >
                        <UserPlus className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t('home.follow')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void post<{ id: string }>('/conversations/open', { userId: p.id }).then((r) => navigate(`/app/messages/${r.id}`));
                        }}
                        aria-label={t('profile.message')}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line bg-night text-muted transition-colors hover:text-ink active:scale-95"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </Section>
      )}

      {/* games */}
      <Section delay={0.14} className="mt-6" dataGuide="home-games">
        <SectionTitle icon={<Gamepad2 className="h-4 w-4 text-aqua" />} title={t('home.games')} action={t('common.seeAll')} onAction={() => navigate('/app/games')} />
        <div className="grid grid-cols-2 gap-3">
          {games.slice(0, 2).map((g) => {
            const theme = getGameTheme(g.key);
            const Icon = theme.icon;
            return (
              <motion.button
                key={g.key}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => navigate(`/app/games/${g.key}`)}
                className="group flex min-w-0 flex-col overflow-hidden rounded-[20px] border border-white/70 text-start shadow-[0_12px_26px_-14px_rgba(60,42,24,0.28)]"
                style={{ background: theme.cardGradient }}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden">
                  <img
                    src={theme.image}
                    alt={g.name}
                    draggable={false}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
                  />
                  <div className="pointer-events-none absolute inset-0" style={{ background: theme.scrim }} />
                  <span
                    className="absolute bottom-2 start-2 grid h-7 w-7 place-items-center rounded-lg text-white shadow-md ring-1 ring-white/40"
                    style={{ background: theme.ctaGradient }}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={2.4} />
                  </span>
                  <span
                    className="absolute end-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-bold shadow-sm"
                    style={{ color: theme.accent }}
                  >
                    {g.group === 'group' ? t('games.group') : '1v1'}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-1 p-2.5">
                  <span className="block w-full truncate text-[13px] font-extrabold leading-tight text-ink">{g.name}</span>
                  <span className="line-clamp-1 block w-full text-[10px] leading-snug text-ink/65">{g.description}</span>
                  <span
                    className="mt-1.5 inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold text-white shadow-sm"
                    style={{ background: theme.ctaGradient }}
                  >
                    <Swords className="h-3 w-3" /> {t('home.playNow')}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </Section>

      {/* daily activities */}
      <Section delay={0.18} className="mt-6" dataGuide="home-rewards">
        <SectionTitle icon={<Zap className="h-4 w-4 text-gold" />} title={t('home.activities')} />
        <div className="grid grid-cols-2 gap-3">
          <ActivityTile icon={<Gift className="h-4 w-4" />} label={t('home.rewards')} accent="#b98a3c" badge={daily && !daily.claimedToday} onClick={() => setDailyOpen(true)} />
          <ActivityTile icon={<Dice5 className="h-4 w-4" />} label={t('home.spin')} accent="#2f8a83" onClick={() => navigate('/app/rewards')} />
          <ActivityTile icon={<Trophy className="h-4 w-4" />} label={t('home.leaderboard')} accent="#8c6239" onClick={() => navigate('/app/leaderboards')} />
          <ActivityTile icon={<Sparkles className="h-4 w-4" />} label={t('home.events')} accent="#5f74ad" onClick={() => navigate('/app/vip')} />
        </div>
      </Section>

      <DailyRewardSheet open={dailyOpen} onClose={() => setDailyOpen(false)} />

      <Dialog open={verifyOpen} onClose={() => setVerifyOpen(false)} title={t('settings.verifyEmail')}>
        <p className="mb-4 text-[13px] text-muted">{t('auth.enterCode')}</p>
        <OtpInput value={verifyCode} onChange={(v) => setVerifyCode(v)} autoFocus error={verifyError} />
        <Button full className="mt-5" loading={verifyCode.length === 6} onClick={() => void verify()}>{t('common.confirm')}</Button>
      </Dialog>
    </div>
  );
}

/** Rotating announcement banners: one admin-uploaded image at a time, advancing on its own and by swipe. */
function BannerCarousel({ banners, onOpen }: { banners: Banner[]; onOpen: (b: Banner) => void }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  const startX = useRef<number | null>(null);
  const swiped = useRef(false);
  const reduced = useReducedMotion();
  const count = banners.length;

  const step = useCallback((dir: 1 | -1) => setIndex((i) => (i + dir + count) % count), [count]);

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // The timer restarts on every change, so each banner gets the full interval whether it was reached by
  // the timer, a dot or a swipe. No automatic rotation for reduced motion, while pressed, or in a hidden tab.
  useEffect(() => {
    if (count < 2 || paused || hidden || reduced) return;
    const id = window.setInterval(() => step(1), BANNER_INTERVAL);
    return () => window.clearInterval(id);
  }, [count, paused, hidden, reduced, step, index]);

  useEffect(() => {
    setIndex((i) => Math.min(i, Math.max(0, count - 1)));
  }, [count]);

  if (count === 0) return null;
  const current = banners[index] ?? banners[0];
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';

  const onPointerDown = (e: ReactPointerEvent) => {
    startX.current = e.clientX;
    swiped.current = false;
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    const from = startX.current;
    startX.current = null;
    if (from === null) return;
    const dx = e.clientX - from;
    if (Math.abs(dx) < BANNER_SWIPE) return;
    swiped.current = true;
    // Swiping towards the end of the reading direction brings up the next banner.
    step(dx < 0 !== rtl ? 1 : -1);
  };

  return (
    <div onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { startX.current = null; }} onPointerDownCapture={() => setPaused(true)} onPointerUpCapture={() => setPaused(false)}>
      {/* popLayout keeps the outgoing slide in place while the next one dissolves in, so the slot is never empty. */}
      <div className="relative">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={current.id} initial={reduced ? false : { opacity: 0, scale: 0.985 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="[&[style*='absolute']]:pointer-events-none">
          {/* About 2.7:1 (a 1440 × 540 image fits exactly); nothing is drawn over the image. */}
          <button
            type="button"
            onClick={() => {
              if (swiped.current) {
                swiped.current = false; // the swipe ended as a click; don't also open the banner
                return;
              }
              onOpen(current);
            }}
            className="relative block aspect-[8/3] w-full touch-pan-y overflow-hidden rounded-[22px] border border-line bg-card shadow-card"
          >
            <img src={imageUrl(current.imageUrl) ?? undefined} alt={current.title} draggable={false} className="absolute inset-0 h-full w-full object-cover" />
          </button>
        </motion.div>
      </AnimatePresence>
      </div>
      {count > 1 && (
        <div className="mt-2.5 flex justify-center gap-1.5">
          {banners.map((b, i) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Show banner ${i + 1} of ${count}`}
              aria-current={i === index}
              className={cn('h-1.5 rounded-full transition-all duration-300', i === index ? 'w-5 bg-brand' : 'w-1.5 bg-line hover:bg-muted/50')}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** A block that settles into place with a small upward drift; instant when the user prefers reduced motion. */
function Section({ children, delay, className, dataGuide }: { children: ReactNode; delay: number; className?: string; dataGuide?: string }) {
  const reduced = useReducedMotion();
  if (reduced) return <section className={className} data-guide={dataGuide}>{children}</section>;
  return (
    <motion.section data-guide={dataGuide} className={className} initial={RISE.hidden} animate={RISE.show} transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.section>
  );
}

function SectionTitle({ icon, title, badge, action, onAction }: { icon: ReactNode; title: string; badge?: number; action?: string; onAction?: () => void }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h3 className="flex min-w-0 items-center gap-2 text-[15px] font-extrabold leading-none">
        {icon}
        <span className="truncate">{title}</span>
        {badge !== undefined && <span className="rounded-full bg-aqua/12 px-1.5 py-0.5 text-[10px] font-bold text-aqua">{badge}</span>}
      </h3>
      {action && (
        <button onClick={onAction} className="flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-brand">
          {action} <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </button>
      )}
    </div>
  );
}

function ActivityTile({ icon, label, accent, badge, onClick }: { icon: ReactNode; label: string; accent: string; badge?: boolean; onClick: () => void }) {
  return (
    <motion.button
      initial={RISE.hidden}
      animate={RISE.show}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="relative flex min-h-12 min-w-0 items-center gap-2.5 rounded-2xl border border-line bg-card px-3 py-2 text-start shadow-card"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ backgroundColor: accent, color: '#fffdf8' }}>
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-[12px] font-bold leading-tight">{label}</span>
      <ChevronRight className="ms-auto h-3.5 w-3.5 shrink-0 text-muted rtl:rotate-180" />
      {badge && <span className="absolute end-2 top-2 h-2 w-2 rounded-full bg-gold shadow-[0_0_0_2px_#fff]" />}
    </motion.button>
  );
}

export default HomePage;
