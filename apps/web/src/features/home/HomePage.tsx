import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Award, Bell, ChevronRight, Gift, Trophy, Dice5, Sparkles, ShieldCheck, Gamepad2, Mic2, Swords, Zap } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { CurrencyPill, EmptyState, Skeleton } from '@/components/ui/Primitives';
import { OtpInput } from '@/components/ui/Input';
import { Dialog } from '@/components/ui/Overlays';
import { BannerArt } from '@/components/art/Artwork';
import { DailyRewardSheet } from '@/features/rewards/DailyRewardSheet';
import { RoomCard } from '@/features/rooms/RoomCard';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { get, post, ApiError } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { useUserActions } from '@/lib/actions';
import { cn } from '@/lib/utils';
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
    <div className="mx-auto min-h-full w-full max-w-[480px] bg-midnight px-3.5 pb-6 pt-[calc(env(safe-area-inset-top)+10px)] text-[#f2f1ff]">
      {/* header */}
      <header className="flex items-center gap-2">
        <Avatar src={user?.avatarUrl} name={user?.nickname} size={32} vipLevel={user?.vip?.level ?? 0} />
        <div className="min-w-0 flex-1">
          <p className="text-[9px] font-semibold text-muted">{greeting}</p>
          <h1 className="truncate text-[16px] font-extrabold leading-tight">{user?.nickname}</h1>
        </div>
        <CurrencyPill value={user?.coins ?? 0} onClick={() => navigate('/app/wallet')} />
        <motion.button whileTap={{ scale: 0.9 }} onClick={() => navigate('/app/notifications')} className="relative grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-card/80" aria-label="notifications">
          <Bell className="h-4 w-4 text-ink/85" />
          {unread > 0 && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -end-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">
              {unread > 99 ? '99+' : unread}
            </motion.span>
          )}
        </motion.button>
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

      {/* featured banner */}
      {banners.length > 0 && (
        <section className="mt-3">
          <AnimatePresence mode="wait">
            <motion.div key={banner} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              <button onClick={() => openBanner(banners[banner])} className="relative block h-[108px] w-full overflow-hidden rounded-[20px] border border-white/10 text-start shadow-[0_12px_30px_-18px_rgba(120,74,255,0.7)]">
                <BannerArt artKey={banners[banner].artKey} className="absolute inset-0 rtl:-scale-x-100" />
                <span className="absolute inset-0 bg-gradient-to-r from-[#100d24]/90 via-[#17102f]/55 to-transparent rtl:bg-gradient-to-l rtl:from-[#100d24]/90 rtl:via-[#17102f]/55 rtl:to-transparent" />
                <span className="absolute start-4 top-1/2 flex max-w-[68%] -translate-y-1/2 flex-col items-start">
                  <span className="text-[16px] font-extrabold leading-tight">{banners[banner].title}</span>
                  <span className="mt-1 line-clamp-2 text-[10px] leading-tight text-ink/80">{banners[banner].subtitle}</span>
                  <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[9px] font-bold text-[#1b1430]">
                    {t('home.bannerCta')} <ChevronRight className="h-3 w-3 rtl:rotate-180" />
                  </span>
                </span>
                <span className="absolute end-4 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-[14px] border border-white/15 bg-[#17102f]/55 text-gold backdrop-blur-sm">
                  <Award className="h-5 w-5" />
                </span>
              </button>
            </motion.div>
          </AnimatePresence>
          <div className="mt-2 flex justify-center gap-1.5">
            {banners.map((b, i) => (
              <button key={b.id} onClick={() => setBanner(i)} aria-label={`Show featured item ${i + 1}`} className={cn('h-1.5 rounded-full transition-all', i === banner ? 'w-5 bg-violet' : 'w-1.5 bg-white/25')} />
            ))}
          </div>
        </section>
      )}

      {/* live rooms */}
      <section className="mt-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-[15px] font-extrabold">
            <Mic2 className="h-4 w-4 text-aqua" /> {live.length > 0 ? t('home.liveRooms') : t('rooms.title')}
            {live.length > 0 && <span className="rounded-full bg-aqua/15 px-1.5 py-0.5 text-[10px] font-bold text-aqua">{live.length}</span>}
          </h3>
          <button onClick={() => navigate('/app/rooms')} className="flex items-center text-[11px] font-semibold text-aqua">{t('common.seeAll')} <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" /></button>
        </div>
        {!rooms ? (
          <div className="hide-scrollbar-x flex gap-3">
            {[0, 1].map((i) => <Skeleton key={i} className="h-[160px] w-[200px] shrink-0 rounded-[18px]" />)}
          </div>
        ) : rooms.length === 0 ? (
          <EmptyState icon={<Mic2 className="h-8 w-8 text-violet" />} title={t('home.noRooms')} action={<Button size="sm" onClick={() => navigate('/app/rooms')}>{t('home.startRoom')}</Button>} />
        ) : (
          <div className="hide-scrollbar-x flex gap-3 pe-1">
            {homeRooms.map((room, i) => <RoomCard key={room.id} room={room} size="compact" dense index={i} />)}
          </div>
        )}
      </section>

      {/* people */}
      {people && people.length > 0 && (
        <section className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-[15px] font-extrabold"><Sparkles className="h-4 w-4 text-gold" /> {t('home.people')}</h3>
          </div>
          <div className="hide-scrollbar-x flex gap-3">
            {people.slice(0, 10).map((p) => (
              <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex w-[92px] shrink-0 flex-col items-center gap-1 rounded-[16px] border border-line/60 bg-card/80 p-2">
                <button onClick={() => navigate(`/app/u/${p.publicId}`)} className="relative">
                  <Avatar src={p.avatarUrl} name={p.nickname} size={38} online={p.isOnline} vipLevel={p.vipLevel} />
                </button>
                <button onClick={() => navigate(`/app/u/${p.publicId}`)} className="w-full truncate text-center text-[11px] font-bold">{p.nickname}</button>
                <span className="text-[9px] text-muted">Lv.{p.level}</span>
                <button
                  onClick={() => void actions.follow(p.id, true)}
                  className="h-5 w-full rounded-full bg-violet text-[10px] font-bold text-white active:scale-95"
                >
                  {t('home.follow')}
                </button>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* games */}
      <section className="mt-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-[15px] font-extrabold"><Gamepad2 className="h-4 w-4 text-aqua" /> {t('home.games')}</h3>
          <button onClick={() => navigate('/app/games')} className="flex items-center text-[11px] font-semibold text-aqua">{t('common.seeAll')} <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {games.slice(0, 2).map((g) => (
            <motion.button key={g.key} whileTap={{ scale: 0.97 }} onClick={() => navigate(`/app/games/${g.key}`)} className="flex min-h-[88px] min-w-0 flex-col items-start gap-1 rounded-[16px] border border-line/60 bg-card/80 p-2 text-start">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border" style={{ borderColor: `${g.color}70`, backgroundColor: `${g.color}18`, color: g.color }}>
                <Gamepad2 className="h-4 w-4" />
              </span>
              <span className="block w-full truncate text-[10px] font-extrabold">{g.name}</span>
              <span className="line-clamp-1 block w-full text-[9px] text-muted">{g.description}</span>
              <span className="mt-auto flex items-center gap-1 text-[9px] font-bold text-aqua"><Swords className="h-3 w-3" />{t('home.playNow')}</span>
            </motion.button>
          ))}
        </div>
      </section>

      {/* daily activities */}
      <section className="mt-5" data-guide="home-rewards">
        <h3 className="mb-3 flex items-center gap-2 text-[15px] font-extrabold"><Zap className="h-4 w-4 text-gold" /> {t('home.activities')}</h3>
        <div className="grid grid-cols-2 gap-3">
          <ActivityTile icon={<Gift className="h-4 w-4" />} label={t('home.rewards')} accent="#F5C45E" badge={daily && !daily.claimedToday} onClick={() => setDailyOpen(true)} />
          <ActivityTile icon={<Dice5 className="h-4 w-4" />} label={t('home.spin')} accent="#27D8E8" onClick={() => navigate('/app/rewards')} />
          <ActivityTile icon={<Trophy className="h-4 w-4" />} label={t('home.leaderboard')} accent="#B66AFF" onClick={() => navigate('/app/leaderboards')} />
          <ActivityTile icon={<Sparkles className="h-4 w-4" />} label={t('home.events')} accent="#5269D9" onClick={() => navigate('/app/vip')} />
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

function ActivityTile({ icon, label, accent, badge, onClick }: { icon: React.ReactNode; label: string; accent: string; badge?: boolean; onClick: () => void }) {
  return (
    <motion.button
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="relative flex min-h-11 min-w-0 items-center gap-2 rounded-[15px] border border-line/60 bg-card/80 px-3 py-1.5 text-start"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ backgroundColor: accent, color: '#15132a' }}>
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-[11px] font-bold">{label}</span>
      <ChevronRight className="ms-auto h-3.5 w-3.5 shrink-0 text-muted rtl:rotate-180" />
      {badge && <span className="absolute end-2 top-2 h-2 w-2 rounded-full bg-gold shadow-[0_0_8px_#F5C45E]" />}
    </motion.button>
  );
}

export default HomePage;
