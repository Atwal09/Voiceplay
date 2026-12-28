import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Bell, ChevronRight, Gift, Trophy, Dice5, Sparkles, Zap, ShieldCheck, Gamepad2, Swords, Mic2 } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { CurrencyPill, Skeleton, EmptyState } from '@/components/ui/Primitives';
import { OtpInput } from '@/components/ui/Input';
import { Dialog } from '@/components/ui/Overlays';
import { BannerArt, GameArt, TiltCard } from '@/components/art/Artwork';
import { Logo } from '@/features/splash/Splash';
import { RoomCard } from '@/features/rooms/RoomCard';
import { DailyRewardSheet } from '@/features/rewards/DailyRewardSheet';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { get, post, ApiError } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { useUserActions } from '@/lib/actions';
import { cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { Room, PublicUser } from '@/lib/types';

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
  const [banner, setBanner] = useState(0);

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
  useEffect(() => {
    if (banners.length < 2) return;
    const t = setInterval(() => setBanner((b) => (b + 1) % banners.length), 4500);
    return () => clearInterval(t);
  }, [banners.length]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('home.goodMorning') : hour < 17 ? t('home.goodAfternoon') : t('home.goodEvening');
  const live = useMemo(() => (rooms ?? []).filter((r) => r.isLive), [rooms]);
  const featured = live[0] ?? rooms?.[0];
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
    <div className="mx-auto w-full max-w-[480px] px-4 pb-6 pt-[calc(env(safe-area-inset-top)+14px)]">
      {/* header */}
      <header className="flex items-center gap-3">
        <Logo size={36} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold text-muted">{greeting}</p>
          <h1 className="truncate text-[19px] font-extrabold leading-tight">{user?.nickname}</h1>
        </div>
        <CurrencyPill value={user?.coins ?? 0} onClick={() => navigate('/app/wallet')} />
        <motion.button whileTap={{ scale: 0.9 }} onClick={() => navigate('/app/notifications')} className="relative grid h-9 w-9 place-items-center rounded-full border border-white/8 bg-night/80" aria-label="notifications">
          <Bell className="h-[18px] w-[18px] text-ink/85" />
          {unread > 0 && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -end-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">
              {unread > 99 ? '99+' : unread}
            </motion.span>
          )}
        </motion.button>
      </header>

      <AnimatePresence>
        {user?.email && !user.emailVerified && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 flex items-center gap-2 rounded-2xl border border-aqua/30 bg-aqua/10 px-3 py-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-aqua" />
            <p className="flex-1 text-[12px] font-medium text-ink/85">{t('auth.verifyEmailBanner')}</p>
            <button onClick={() => setVerifyOpen(true)} className="text-[12px] font-bold text-aqua">{t('auth.verifyNow')}</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* featured banner */}
      {banners.length > 0 && (
        <section className="mt-4">
          <AnimatePresence mode="wait">
            <motion.div key={banner} initial={{ opacity: 0, scale: 0.97, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98, y: -6 }} transition={{ duration: 0.5 }}>
              <TiltCard className="overflow-hidden rounded-[24px] border border-white/10 shadow-card" maxTilt={6}>
                <button onClick={() => openBanner(banners[banner])} className="relative block h-[150px] w-full text-start">
                  {/* Art and its shade mirror in RTL so the decoration never sits under the text. */}
                  <BannerArt artKey={banners[banner].artKey} className="absolute inset-0 rtl:-scale-x-100" />
                  <div className="absolute inset-0 bg-gradient-to-r from-midnight/70 via-transparent to-transparent rtl:bg-gradient-to-l rtl:from-midnight/70 rtl:to-transparent" />
                  <div className="absolute inset-0 flex flex-col justify-center gap-1 px-5">
                    <h2 className="text-[22px] font-black leading-tight drop-shadow">{banners[banner].title}</h2>
                    <p className="max-w-[60%] text-[12px] font-medium text-ink/80">{banners[banner].subtitle}</p>
                    <span className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-midnight">
                      {t('home.bannerCta')} <ChevronRight className="h-3 w-3 rtl:rotate-180" />
                    </span>
                  </div>
                </button>
              </TiltCard>
            </motion.div>
          </AnimatePresence>
          <div className="mt-2 flex justify-center gap-1.5">
            {banners.map((b, i) => (
              <button key={b.id} onClick={() => setBanner(i)} className={cn('h-1.5 rounded-full transition-all', i === banner ? 'w-5 bg-violet' : 'w-1.5 bg-white/25')} />
            ))}
          </div>
        </section>
      )}

      {/* live rooms */}
      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-[16px] font-extrabold">
            <Mic2 className="h-4 w-4 text-danger" /> {t('home.liveRooms')}
            {live.length > 0 && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[10px] font-bold text-danger">{live.length}</span>}
          </h3>
          <button onClick={() => navigate('/app/rooms')} className="flex items-center text-[12px] font-semibold text-violet">{t('common.seeAll')} <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" /></button>
        </div>
        {!rooms ? (
          <div className="flex gap-3 overflow-x-auto no-scrollbar">
            {[0, 1].map((i) => <Skeleton key={i} className="h-[210px] w-[240px] shrink-0 rounded-[22px]" />)}
          </div>
        ) : rooms.length === 0 ? (
          <EmptyState icon={<Mic2 className="h-8 w-8 text-violet" />} title={t('home.noRooms')} action={<Button size="sm" onClick={() => navigate('/app/rooms')}>{t('home.startRoom')}</Button>} />
        ) : (
          <div className="hide-scrollbar-x flex gap-3 pe-1">
            {featured && <RoomCard room={featured} size="featured" />}
            {rooms.filter((r) => r.id !== featured?.id).map((r, i) => <RoomCard key={r.id} room={r} index={i} />)}
          </div>
        )}
      </section>

      {/* people */}
      {people && people.length > 0 && (
        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-[16px] font-extrabold"><Sparkles className="h-4 w-4 text-gold" /> {t('home.people')}</h3>
          </div>
          <div className="hide-scrollbar-x flex gap-3">
            {people.slice(0, 10).map((p, i) => (
              <motion.div key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="flex w-[104px] shrink-0 flex-col items-center gap-1.5 rounded-[20px] border border-line/60 bg-card/70 p-3">
                <button onClick={() => navigate(`/app/u/${p.publicId}`)} className="relative">
                  <Avatar src={p.avatarUrl} name={p.nickname} size={54} online={p.isOnline} vipLevel={p.vipLevel} />
                </button>
                <button onClick={() => navigate(`/app/u/${p.publicId}`)} className="w-full truncate text-center text-[13px] font-bold">{p.nickname}</button>
                <span className="text-[10px] text-muted">Lv.{p.level}</span>
                <button
                  onClick={() => void actions.follow(p.id, true)}
                  className="mt-0.5 h-7 w-full rounded-full bg-brand/20 text-[11px] font-bold text-violet active:scale-95"
                >
                  {t('home.follow')}
                </button>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* games */}
      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-[16px] font-extrabold"><Gamepad2 className="h-4 w-4 text-aqua" /> {t('home.games')}</h3>
          <button onClick={() => navigate('/app/games')} className="flex items-center text-[12px] font-semibold text-violet">{t('common.seeAll')} <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" /></button>
        </div>
        <div className="hide-scrollbar-x flex gap-3">
          {games.slice(0, 4).map((g, i) => (
            <motion.button key={g.key} whileTap={{ scale: 0.96 }} onClick={() => navigate(`/app/games/${g.key}`)} className="flex w-[150px] shrink-0 flex-col items-start gap-2 rounded-[20px] border border-line/60 bg-card/80 p-3 text-start" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <GameArt icon={g.icon} color={g.color} size={64} />
              <div>
                <p className="text-[14px] font-extrabold leading-tight">{g.name}</p>
                <p className="text-[11px] text-muted">{g.description}</p>
              </div>
              <span className="flex items-center gap-1 text-[11px] font-bold text-aqua"><Swords className="h-3 w-3" />{t('home.playNow')}</span>
            </motion.button>
          ))}
        </div>
      </section>

      {/* daily activities */}
      <section className="mt-6" data-guide="home-rewards">
        <h3 className="mb-3 flex items-center gap-2 text-[16px] font-extrabold"><Zap className="h-4 w-4 text-gold" /> {t('home.activities')}</h3>
        <div className="grid grid-cols-2 gap-3">
          <ActivityTile icon={<Gift className="h-5 w-5" />} label={t('home.rewards')} accent="#F5C45E" badge={daily && !daily.claimedToday} onClick={() => setDailyOpen(true)} delay={0} />
          <ActivityTile icon={<Dice5 className="h-5 w-5" />} label={t('home.spin')} accent="#27D8E8" onClick={() => navigate('/app/rewards')} delay={0.05} />
          <ActivityTile icon={<Trophy className="h-5 w-5" />} label={t('home.leaderboard')} accent="#B66AFF" onClick={() => navigate('/app/leaderboards')} delay={0.1} />
          <ActivityTile icon={<Sparkles className="h-5 w-5" />} label={t('home.events')} accent="#F06472" onClick={() => navigate('/app/vip')} delay={0.15} />
        </div>
      </section>

      <DailyRewardSheet open={dailyOpen} onClose={() => setDailyOpen(false)} />

      <Dialog open={verifyOpen} onClose={() => setVerifyOpen(false)} title={t('settings.verifyEmail')}>
        <p className="mb-4 text-[13px] text-muted">{t('auth.enterCode')}</p>
        <OtpInput value={verifyCode} onChange={(v) => setVerifyCode(v)} autoFocus error={verifyError} />
        <Button full className="mt-5" loading={verifyCode.length === 6} onClick={() => void verify()}>{t('common.confirm')}</Button>
      </Dialog>
    </div>
  );
}

function ActivityTile({ icon, label, accent, badge, onClick, delay }: { icon: React.ReactNode; label: string; accent: string; badge?: boolean; onClick: () => void; delay: number }) {
  return (
    <motion.button
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      whileTap={{ scale: 0.96 }}
      onClick={onClick}
      className="relative flex items-center gap-3 rounded-[20px] border border-line/60 bg-card/80 p-3.5 text-start"
    >
      <span className="grid h-11 w-11 place-items-center rounded-2xl text-[#0b0816]" style={{ background: `linear-gradient(135deg, ${accent}, ${accent}bb)`, boxShadow: `0 8px 20px -8px ${accent}` }}>
        {icon}
      </span>
      <span className="text-[14px] font-bold">{label}</span>
      <ChevronRight className="ms-auto h-4 w-4 text-muted rtl:rotate-180" />
      <AnimatePresence>
        {badge && <motion.span initial={{ scale: 0 }} animate={{ scale: [0, 1.3, 1] }} className="absolute end-3 top-3 h-2.5 w-2.5 rounded-full bg-gold shadow-[0_0_10px_#F5C45E]" />}
      </AnimatePresence>
    </motion.button>
  );
}

export default HomePage;
