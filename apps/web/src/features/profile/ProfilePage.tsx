import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import {
  Wallet, Crown, Receipt, Gift, Settings as SettingsIcon, BadgeCheck, UserPlus, MessageCircle, MoreVertical, Pencil, Share2, Copy, Mic2, Ban, Flag, X, Check, Sparkles, ChevronRight, Users, Trophy,
} from 'lucide-react';
import { Avatar, VipBadge } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { PageHeader, LevelRing, ProgressBar, Chip, EmptyState, Skeleton } from '@/components/ui/Primitives';
import { Sheet, Dialog } from '@/components/ui/Overlays';
import { CoverArt } from '@/components/art/Artwork';
import { ProfileCoverArt, profileCoverPresetKey } from '@/components/profile/ProfileCover';
import { RoomCoverPhoto, roomCoverKey } from '@/components/rooms/RoomVisuals';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useUserActions } from '@/lib/actions';
import { get, del, webUrl } from '@/lib/api';
import { imageUrl } from '@/lib/avatar';
import { cn, levelProgressFromXp } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { PublicUser, Relationship, Room, Achievement, Me } from '@/lib/types';

export interface UserProfileData extends PublicUser {
  counts: { followers: number; following: number; friends: number };
  gifts: Array<{ gift_id: string; name: string; icon: string | null; model_key: string | null; color: string | null; kind: string; total: number }>;
  achievements: { unlocked: number; total: number };
  relationship: Relationship;
  lastSeenAt: string | null;
}

export const useProfile = (ref: string) =>
  useQuery({
    queryKey: ['user', ref],
    queryFn: () => get<UserProfileData>(`/users/${ref}`),
    enabled: !!ref,
  });

const FRAME: Record<number, string> = {
  1: 'linear-gradient(135deg,#C9D1E3,#AAB4C8)',
  2: 'linear-gradient(135deg,#FFE29A,#D8AD55)',
  3: 'linear-gradient(135deg,#B6F6FB,#2f8a83,#5269D9)',
  4: 'linear-gradient(135deg,#E3C8FF,#b5854f,#8c6239)',
};

/** Identity card header shared by own and other profiles — banner image only, no 3D character. */
export function ProfileHeader({ user, actions, overlayActions }: { user: PublicUser | Me; actions?: React.ReactNode; overlayActions?: React.ReactNode }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const cover = imageUrl(user.coverUrl);
  const coverPreset = profileCoverPresetKey(user.coverUrl);
  const progress = levelProgressFromXp(user.xp ?? 0);
  // `Me` carries the VIP level nested while public profiles expose it flat.
  const vipLevel = 'vipLevel' in user ? user.vipLevel : (user.vip?.level ?? 0);
  const isOnline = 'isOnline' in user ? user.isOnline : true;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(user.publicId);
      setCopied(true);
      sfx.pop();
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="relative">
      {/* Full-bleed banner photo only */}
      <div className="relative h-[184px] overflow-hidden rounded-b-[28px] shadow-[0_14px_30px_-16px_rgba(68,48,22,0.3)]">
        {cover ? (
          <img src={cover} alt="" className="h-full w-full object-cover" />
        ) : coverPreset ? (
          <ProfileCoverArt presetKey={coverPreset} className="h-full w-full" />
        ) : (
          <CoverArt backgroundKey="nebula" className="h-full w-full" />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/25" />
        {vipLevel > 0 && <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-gold to-transparent" />}
        {overlayActions && (
          <div className="absolute end-4 top-[calc(env(safe-area-inset-top)+12px)] z-10 flex items-center gap-2">
            {overlayActions}
          </div>
        )}
      </div>

      <div className="relative px-4">
        <div className="flex items-end gap-3">
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            className="relative -mt-12 shrink-0"
          >
            <div
              className="rounded-full bg-midnight p-[3px] shadow-[0_12px_26px_-8px_rgba(68,48,22,0.35)]"
              style={{
                background: FRAME[vipLevel] || '#fdfbf6',
                boxShadow: vipLevel > 0 ? '0 0 24px -4px rgba(245,196,94,0.65)' : undefined,
              }}
            >
              <Avatar src={user.avatarUrl} name={user.nickname} size={86} className="m-[2px]" />
            </div>
            {isOnline && <span className="absolute bottom-2 end-2 h-4 w-4 rounded-full border-[3px] border-midnight bg-success shadow-sm" />}
          </motion.div>

          <div className="min-w-0 flex-1 pb-1.5 pt-2">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-[21px] font-black leading-tight text-ink">{user.nickname}</h1>
              <VipBadge level={vipLevel} size={14} />
              {user.isHost && <BadgeCheck className="h-4 w-4 shrink-0 text-gold" />}
            </div>
            <button
              type="button"
              onClick={() => void copy()}
              className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-0.5 text-[11px] font-semibold text-muted shadow-sm transition active:scale-95"
              dir="ltr"
            >
              <span className="font-mono">ID {user.publicId}</span>
              {copied ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
            </button>
          </div>
        </div>

        {user.bio && (
          <p className="mt-3 rounded-2xl border border-line/70 bg-card/80 px-3.5 py-2.5 text-[13px] leading-relaxed text-ink/85 shadow-sm">
            {user.bio}
          </p>
        )}

        {/* Level progress banner card */}
        <div
          className="mt-3 flex items-center gap-3 rounded-[22px] border border-brand/20 p-3 shadow-card"
          style={{ background: 'linear-gradient(135deg, #fffdf8 0%, #f8f0e1 100%)' }}
        >
          <LevelRing level={progress.level} progress={progress.progress} size={52} />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-extrabold text-ink">{t('rewards.level', { n: progress.level })}</p>
            <ProgressBar value={progress.progress} height={7} className="mt-1.5" glow />
            <p className="mt-1 text-[10.5px] font-medium text-muted tabular">
              {t('rewards.nextLevel', { n: progress.needed - progress.intoLevel, n2: progress.level + 1 })}
            </p>
          </div>
          {actions}
        </div>
      </div>
    </div>
  );
}

function StatsRow({ user, onNavigate }: { user: UserProfileData; onNavigate: (path: string) => void }) {
  const { t } = useTranslation();
  const stats = [
    { label: t('profile.followers'), value: String(user.counts.followers), path: `/app/u/${user.publicId}/followers`, icon: Users, color: '#2f8a83' },
    { label: t('profile.following'), value: String(user.counts.following), path: `/app/u/${user.publicId}/following`, icon: UserPlus, color: '#5f74ad' },
    { label: t('profile.friends'), value: String(user.counts.friends), path: `/app/u/${user.publicId}/friends`, icon: Sparkles, color: '#b5854f' },
    { label: t('profile.achievements'), value: `${user.achievements.unlocked}/${user.achievements.total}`, path: '/app/rewards', icon: Trophy, color: '#b98a3c' },
  ];
  return (
    <div className="mt-3 grid grid-cols-4 gap-2 px-4">
      {stats.map((s, i) => {
        const Icon = s.icon;
        return (
          <motion.button
            key={s.label}
            type="button"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onNavigate(s.path)}
            className="flex flex-col items-center gap-1 rounded-[18px] border border-line bg-card py-2.5 shadow-card"
          >
            <span className="grid h-6 w-6 place-items-center rounded-lg" style={{ background: `${s.color}1c`, color: s.color }}>
              <Icon className="h-3.5 w-3.5" />
            </span>
            <span className="text-[16px] font-black leading-none tabular text-ink">{s.value}</span>
            <span className="w-full truncate px-1 text-center text-[9.5px] font-semibold text-muted">{s.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

function GiftsRow({ gifts }: { gifts: UserProfileData['gifts'] }) {
  const { t } = useTranslation();
  if (!gifts.length) return null;
  return (
    <section className="mt-5 px-4">
      <h3 className="mb-2 text-[15px] font-extrabold">{t('profile.gifts')}</h3>
      <div className="hide-scrollbar-x flex gap-2">
        {gifts.map((g, i) => (
          <motion.div key={g.gift_id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="flex w-[76px] shrink-0 flex-col items-center gap-0.5 rounded-2xl border border-line/60 bg-card/70 p-2">
            <span className="text-[28px]">{g.icon ?? '🎁'}</span>
            <span className="w-full truncate text-center text-[11px] font-bold">{g.name}</span>
            <span className="text-[10px] text-gold tabular">×{g.total}</span>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

export function RoomsList({ rooms, emptyAction }: { rooms: Room[] | undefined; emptyAction?: React.ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <section className="mt-5 px-4">
      <h3 className="mb-2 text-[15px] font-extrabold">{t('profile.myRooms')}</h3>
      {rooms && rooms.length > 0 ? (
        <div className="flex flex-col gap-2">
          {rooms.map((r) => (
            <button key={r.id} onClick={() => navigate(`/app/room/${r.id}`)} className="flex items-center gap-3 rounded-2xl border border-line/60 bg-card/70 p-2.5 text-start">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl">
                {imageUrl(r.coverUrl) ? <img src={imageUrl(r.coverUrl)!} alt="" className="h-full w-full object-cover" /> : <RoomCoverPhoto presetKey={roomCoverKey(r.coverUrl, r.category?.slug)} />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold">{r.name}</p>
                <p className="text-[11px] text-muted">{r.isLive ? t('rooms.liveNow') : t('rooms.notLive')} · {r.listenerCount}</p>
              </div>
              {r.isLive && <Chip color="#F06472">{t('common.live')}</Chip>}
            </button>
          ))}
        </div>
      ) : (
        <EmptyState className="py-6" icon={<Mic2 className="h-8 w-8 text-violet" />} title={t('profile.noRooms')} action={emptyAction} />
      )}
    </section>
  );
}

/* ------------------------------- own profile ------------------------------- */
export function ProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useAuthStore((s) => s.user);
  const { data: profile } = useProfile(me?.publicId ?? '');
  const { data: achievements } = useQuery({ queryKey: ['achievements'], queryFn: () => get<Achievement[]>('/rewards/achievements') });
  const { data: rooms } = useQuery({ queryKey: ['rooms', 'mine'], queryFn: () => get<Room[]>('/rooms/mine') });

  const unlocked = (achievements ?? []).filter((a) => a.unlocked_at);
  const centre = [
    { icon: <Receipt className="h-4.5 w-4.5" />, label: t('profile.transactions'), path: '/app/wallet', color: '#2f8a83' },
    { icon: <Gift className="h-4.5 w-4.5" />, label: t('profile.rewards'), path: '/app/rewards', color: '#cf5560' },
    { icon: <Mic2 className="h-4.5 w-4.5" />, label: t('profile.hostCentre'), path: '/app/settings', color: '#3f9b72' },
    { icon: <SettingsIcon className="h-4.5 w-4.5" />, label: t('profile.settings'), path: '/app/settings', color: '#5f74ad' },
  ];

  const shareSettings = (
    <>
      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={() => void navigator.share?.({ title: me?.nickname, url: webUrl(`/app/u/${me?.publicId}`) }).catch(() => {})}
        className="grid h-9 w-9 place-items-center rounded-full border border-white/40 bg-black/30 text-white backdrop-blur-md"
        aria-label="share"
      >
        <Share2 className="h-4 w-4" />
      </motion.button>
      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={() => navigate('/app/settings')}
        className="grid h-9 w-9 place-items-center rounded-full border border-white/40 bg-black/30 text-white backdrop-blur-md"
        aria-label="settings"
      >
        <SettingsIcon className="h-4 w-4" />
      </motion.button>
    </>
  );

  return (
    <div className="mx-auto w-full max-w-[480px] pb-6">
      {me ? (
        <ProfileHeader
          user={me}
          overlayActions={shareSettings}
          actions={
            <Button size="sm" variant="soft" onClick={() => navigate('/app/profile/edit')} icon={<Pencil className="h-3.5 w-3.5" />}>
              {t('profile.edit')}
            </Button>
          }
        />
      ) : (
        <Skeleton className="mx-4 mt-4 h-[280px] rounded-[28px]" />
      )}
      {profile && <StatsRow user={profile} onNavigate={(p) => navigate(p)} />}

      {/* Highlighted Wallet & VIP cards */}
      <div className="mt-4 grid grid-cols-2 gap-3 px-4">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => navigate('/app/wallet')}
          className="flex flex-col justify-between rounded-[22px] border border-gold/30 p-3.5 text-start shadow-card"
          style={{ background: 'linear-gradient(135deg, #fff9e8 0%, #f9e6b8 100%)' }}
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#e2b765] to-[#b98a3c] text-white shadow-sm">
            <Wallet className="h-4.5 w-4.5" />
          </span>
          <div className="mt-3">
            <p className="text-[11px] font-bold text-[#8a6523]">{t('profile.wallet')}</p>
            <p className="mt-0.5 truncate text-[15px] font-black text-ink tabular">
              {(me?.coins ?? 0).toLocaleString('en-US')}
            </p>
            <p className="text-[10px] font-semibold text-muted tabular">
              {(me?.gems ?? 0).toLocaleString('en-US')} {t('common.gems', { defaultValue: 'gems' })}
            </p>
          </div>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => navigate('/app/vip')}
          className="flex flex-col justify-between rounded-[22px] border border-brand/25 p-3.5 text-start shadow-card"
          style={{ background: 'linear-gradient(135deg, #f8f1e7 0%, #ebd6bd 100%)' }}
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-violet text-white shadow-sm">
            <Crown className="h-4.5 w-4.5" />
          </span>
          <div className="mt-3">
            <p className="text-[11px] font-bold text-brand">{t('profile.vip')}</p>
            <p className="mt-0.5 truncate text-[15px] font-black text-ink">
              {me?.vip ? `VIP ${me.vip.level}` : t('vip.notMember')}
            </p>
            <p className="text-[10px] font-semibold text-muted">{t('common.seeAll')} →</p>
          </div>
        </motion.button>
      </div>

      {/* Achievements */}
      <section className="mt-5 px-4">
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-[15px] font-extrabold">
            <Trophy className="h-4 w-4 text-gold" />
            {t('profile.achievements')}
          </h3>
          <button type="button" onClick={() => navigate('/app/rewards')} className="text-[12px] font-bold text-brand">{t('common.seeAll')}</button>
        </div>
        <div className="hide-scrollbar-x -mx-4 flex gap-2.5 px-4">
          {unlocked.slice(0, 10).map((a, i) => (
            <motion.button
              key={a.key}
              type="button"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.04 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => navigate('/app/rewards')}
              className="flex w-[92px] shrink-0 flex-col items-center gap-1.5 rounded-[20px] border border-gold/30 bg-gradient-to-b from-[#fff8e6] to-card p-3 shadow-card"
            >
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold/15 text-[24px]">{a.icon ?? '🏆'}</span>
              <span className="w-full truncate text-center text-[11px] font-bold text-ink">{a.name}</span>
            </motion.button>
          ))}
          <button
            type="button"
            onClick={() => navigate('/app/rewards')}
            className="flex w-[92px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[20px] border border-dashed border-line bg-card/60 p-3 text-muted"
          >
            <Sparkles className="h-6 w-6 text-gold" />
            <span className="text-[10.5px] font-bold">{t('rewards.achievements')}</span>
          </button>
        </div>
      </section>

      <GiftsRow gifts={profile?.gifts ?? []} />
      <RoomsList rooms={rooms} emptyAction={<Button size="sm" onClick={() => navigate('/app/rooms')}>{t('rooms.create')}</Button>} />

      {/* Account Centre */}
      <section className="mt-5 px-4">
        <h3 className="mb-2.5 text-[15px] font-extrabold">{t('profile.account')}</h3>
        <div className="overflow-hidden rounded-[22px] border border-line bg-card shadow-card">
          {centre.map((c, i) => (
            <button
              key={c.label}
              type="button"
              onClick={() => navigate(c.path)}
              className={cn(
                'flex w-full items-center gap-3 px-3.5 py-3 text-start transition-colors hover:bg-night/70 active:bg-night',
                i > 0 && 'border-t border-line/80',
              )}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${c.color}1c`, color: c.color }}>
                {c.icon}
              </span>
              <span className="min-w-0 flex-1 text-[14px] font-bold text-ink">{c.label}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted rtl:rotate-180" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------- other profile ------------------------------- */
export function UserProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { ref = '' } = useParams();
  const me = useAuthStore((s) => s.user);
  const { data: profile, isLoading } = useProfile(ref);
  const actions = useUserActions();
  const [moreOpen, setMoreOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState('harassment');
  const { data: rooms } = useQuery({ queryKey: ['user-rooms', profile?.id], queryFn: () => get<Room[]>(`/users/${profile?.id}/rooms`), enabled: !!profile?.id && profile.id !== me?.id });

  if (isLoading || !profile) {
    return (
      <div>
        <PageHeader title="" onBack={() => navigate(-1)} />
        <Skeleton className="mx-4 mt-2 h-[320px]" />
      </div>
    );
  }
  if (me && profile.id === me.id) return <ProfilePage />;
  const rel = profile.relationship;

  return (
    <div className="mx-auto w-full max-w-[480px] pb-6">
      <PageHeader
        transparent
        title=""
        onBack={() => navigate(-1)}
        rightSlot={
          <button onClick={() => setMoreOpen(true)} className="grid h-10 w-10 place-items-center rounded-full bg-night/70 border border-line backdrop-blur" aria-label="more">
            <MoreVertical className="h-5 w-5" />
          </button>
        }
      />
      <ProfileHeader user={profile} />
      <StatsRow user={profile} onNavigate={(p) => navigate(p)} />

      {profile.lastSeenAt && !profile.isOnline && (
        <p className="mt-3 px-4 text-[11px] text-muted">
          {t('profile.lastSeen', { time: new Date(profile.lastSeenAt).toLocaleString(useAppStore.getState().lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2 px-4">
        {rel.isFollowing ? (
          <Button size="sm" variant="secondary" onClick={() => actions.follow(profile.id, false)} icon={<Check className="h-3.5 w-3.5" />}>{t('profile.unfollow')}</Button>
        ) : (
          <Button size="sm" onClick={() => actions.follow(profile.id, true)} icon={<UserPlus className="h-3.5 w-3.5" />}>{t('profile.follow')}</Button>
        )}
        {!rel.isFriend && rel.friendRequest === 'none' && !rel.isBlocked && <Button size="sm" variant="soft" onClick={() => actions.friendRequest(profile.id, 'send')}>{t('profile.addFriend')}</Button>}
        {rel.friendRequest === 'sent' && <Button size="sm" variant="ghost" onClick={() => actions.friendRequest(profile.id, 'cancel')}>{t('profile.cancelRequest')}</Button>}
        {rel.friendRequest === 'received' && (
          <>
            <Button size="sm" variant="soft" onClick={() => actions.respondRequest(rel.friendRequestId!, true)} icon={<Check className="h-3.5 w-3.5" />}>{t('profile.acceptRequest')}</Button>
            <Button size="sm" variant="ghost" onClick={() => actions.respondRequest(rel.friendRequestId!, false)}>{t('profile.declineRequest')}</Button>
          </>
        )}
        {rel.canMessage && <Button size="sm" variant="secondary" className="ms-auto" onClick={() => void actions.message(profile.id, (to) => navigate(to))} icon={<MessageCircle className="h-3.5 w-3.5" />}>{t('profile.message')}</Button>}
      </div>

      <GiftsRow gifts={profile.gifts} />
      <RoomsList rooms={rooms} />

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={profile.nickname}>
        <div className="flex flex-col gap-2">
          <Button variant="secondary" full onClick={() => { setMoreOpen(false); void actions.message(profile.id, (to) => navigate(to)); }} icon={<MessageCircle className="h-4 w-4" />}>{t('profile.message')}</Button>
          {!rel.blockedByMe ? (
            <Button variant="danger" full onClick={() => { actions.block(profile.id, true); setMoreOpen(false); sfx.error(); }} icon={<Ban className="h-4 w-4" />}>{t('profile.block')}</Button>
          ) : (
            <Button variant="outline" full onClick={() => { actions.block(profile.id, false); setMoreOpen(false); }} icon={<Check className="h-4 w-4" />}>{t('profile.unblock')}</Button>
          )}
          <Button variant="outline" full onClick={() => { setReportOpen(true); setMoreOpen(false); }} icon={<Flag className="h-4 w-4" />}>{t('profile.report')}</Button>
        </div>
      </Sheet>
      <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} name={profile.nickname} reason={reason} setReason={setReason} onSubmit={(details) => { actions.report(profile.id, reason, details); setReportOpen(false); }} />
    </div>
  );
}

const REPORT_REASONS = ['harassment', 'impersonation', 'inappropriate_content', 'spam', 'scam', 'underage', 'other'];

export function ReportDialog({ open, onClose, name, reason, setReason, onSubmit }: { open: boolean; onClose: () => void; name: string; reason: string; setReason: (r: string) => void; onSubmit: (details?: string) => void }) {
  const { t } = useTranslation();
  const [details, setDetails] = useState('');
  return (
    <Dialog open={open} onClose={onClose} title={t('profile.reportTitle', { name })}>
      <p className="mb-2 text-[12px] text-muted">{t('profile.reportHint')}</p>
      <div className="flex flex-col gap-1.5">
        {REPORT_REASONS.map((r) => (
          <button key={r} onClick={() => setReason(r)} className={cn('flex items-center gap-2 rounded-xl border px-3 py-2 text-start text-[13px] font-semibold transition', reason === r ? 'border-brand bg-brand/15 text-ink' : 'border-line text-muted')}>
            <span className={cn('grid h-4 w-4 place-items-center rounded-full border', reason === r ? 'border-brand bg-brand' : 'border-muted')}>{reason === r && <span className="h-1.5 w-1.5 rounded-full bg-white" />}</span>
            {t(`profile.reasons.${r}`)}
          </button>
        ))}
      </div>
      <textarea value={details} onChange={(e) => setDetails(e.target.value)} placeholder={t('profile.details')} maxLength={500} className="mt-3 min-h-16 w-full resize-none rounded-xl border border-line bg-night p-3 text-[13px] outline-none placeholder:text-muted/60 focus:border-brand" />
      <Button full className="mt-3" onClick={() => onSubmit(details.trim() || undefined)}>{t('profile.report')}</Button>
    </Dialog>
  );
}

/* ------------------------------- lists ------------------------------- */
export function UserListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { ref = '', list = 'followers' } = useParams();
  const qc = useQueryClient();
  const actions = useUserActions();
  const { data: profile } = useProfile(ref);
  const { data: requests } = useQuery({ queryKey: ['friend-requests'], queryFn: () => get<Array<PublicUser & { requestId: string }>>('/users/friends/requests'), enabled: list === 'requests' });
  const { data: friends } = useQuery({ queryKey: ['friends'], queryFn: () => get<PublicUser[]>('/users/friends'), enabled: list === 'friends' });
  const { data: blocked } = useQuery({ queryKey: ['blocks'], queryFn: () => get<PublicUser[]>('/users/blocks/list'), enabled: list === 'blocked' });
  const { data: followers } = useQuery({ queryKey: ['user-followers', profile?.id], queryFn: () => get<PublicUser[]>(`/users/${profile?.id}/followers`), enabled: list === 'followers' && !!profile?.id });
  const { data: following } = useQuery({ queryKey: ['user-following', profile?.id], queryFn: () => get<PublicUser[]>(`/users/${profile?.id}/following`), enabled: list === 'following' && !!profile?.id });

  const rows: Array<PublicUser & { requestId?: string }> =
    list === 'followers' ? followers ?? [] : list === 'following' ? following ?? [] : list === 'friends' ? friends ?? [] : list === 'requests' ? requests ?? [] : blocked ?? [];
  const titles: Record<string, string> = { followers: t('profile.followers'), following: t('profile.following'), friends: t('profile.friends'), requests: t('messages.requests'), blocked: t('settings.blocked') };

  return (
    <div className="mx-auto w-full max-w-[480px] pb-6">
      <PageHeader title={titles[list] ?? t('common.all')} subtitle={String(rows.length)} onBack={() => navigate(-1)} />
      <div className="flex flex-col gap-1 px-3">
        {rows.map((u, i) => (
          <motion.div key={u.id + (u.requestId ?? '')} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="flex items-center gap-3 rounded-2xl px-2 py-1.5">
            <button onClick={() => navigate(`/app/u/${u.publicId}`)}><Avatar src={u.avatarUrl} name={u.nickname} size={44} online={u.isOnline} vipLevel={u.vipLevel} /></button>
            <button onClick={() => navigate(`/app/u/${u.publicId}`)} className="min-w-0 flex-1 text-start">
              <p className="truncate text-[14px] font-bold">{u.nickname}</p>
              <p className="truncate text-[11px] text-muted" dir="ltr">@{u.username}</p>
            </button>
            {u.requestId ? (
              <div className="flex gap-1">
                <Button size="sm" onClick={() => actions.respondRequest(u.requestId!, true)} icon={<Check className="h-3.5 w-3.5" />}>{t('common.yes')}</Button>
                <Button size="sm" variant="ghost" onClick={() => actions.respondRequest(u.requestId!, false)} icon={<X className="h-3.5 w-3.5" />}>{t('common.no')}</Button>
              </div>
            ) : list === 'blocked' ? (
              <Button size="sm" variant="outline" onClick={() => { void del(`/users/${u.id}/block`); qc.invalidateQueries({ queryKey: ['blocks'] }); }}>{t('settings.unblock')}</Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => void actions.message(u.id, (to) => navigate(to))}>{t('profile.message')}</Button>
            )}
          </motion.div>
        ))}
        {!rows.length && <EmptyState title={list === 'blocked' ? t('settings.blockedEmpty') : t('common.nothingHere')} />}
      </div>
    </div>
  );
}

export default ProfilePage;
