import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Gift, Heart, Mic2, Users, Crown, Trophy } from 'lucide-react';
import { PageHeader, Pills, Skeleton, ErrorState, EmptyState, Chip } from '@/components/ui/Primitives';
import { Avatar } from '@/components/ui/Avatar';
import { useAuthStore } from '@/stores/auth';
import { get } from '@/lib/api';
import { cn, compact } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { Leaderboard, LeaderboardEntry } from '@/lib/types';

type BoardType = 'senders' | 'receivers' | 'hosts' | 'popular';
type Period = 'weekly' | 'monthly' | 'all';

const VALUE_KEY: Record<BoardType, string> = { senders: 'coins', receivers: 'coinsReceived', hosts: 'gems', popular: 'followers' };
const BOARDS: Array<{ value: BoardType; icon: typeof Gift; color: string }> = [
  { value: 'senders', icon: Gift, color: '#F06472' },
  { value: 'receivers', icon: Heart, color: '#27D8E8' },
  { value: 'hosts', icon: Mic2, color: '#B66AFF' },
  { value: 'popular', icon: Users, color: '#F5C45E' },
];

export default function LeaderboardsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useAuthStore((s) => s.user);
  const [type, setType] = useState<BoardType>('senders');
  const [period, setPeriod] = useState<Period>('weekly');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['leaderboard', type, period],
    queryFn: () => get<Leaderboard>(`/leaderboards?type=${type}&period=${period}`),
    staleTime: 30_000,
  });

  const entries = data?.entries ?? [];
  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);
  const online = new Set((data as { online?: string[] } | undefined)?.online ?? []);

  return (
    <div className="absolute inset-0 overflow-y-auto no-scrollbar">
      <PageHeader title={t('leaderboards.title')} />
      <div className="mx-auto w-full max-w-[480px] px-4 pb-10">
        {/* board types */}
        <div className="grid grid-cols-4 gap-2">
          {BOARDS.map((b) => {
            const active = b.value === type;
            const Icon = b.icon;
            return (
              <motion.button
                key={b.value}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setType(b.value);
                  sfx.toggle();
                }}
                className={cn('relative flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-3 transition-colors', active ? 'border-transparent' : 'border-line/60 bg-card/60')}
              >
                {active && <motion.span layoutId="board-pill" className="absolute inset-0 rounded-2xl bg-gradient-to-b from-brand to-violet shadow-glow-brand" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <span className={cn('relative grid h-9 w-9 place-items-center rounded-xl', active ? 'bg-white/15 text-white' : '')} style={active ? undefined : { background: `${b.color}22`, color: b.color }}>
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className={cn('relative w-full truncate px-1 text-center text-[11px] font-bold', active ? 'text-white' : 'text-muted')}>{t(`leaderboards.${b.value}`)}</span>
              </motion.button>
            );
          })}
        </div>

        {/* period */}
        <div className="sticky top-[calc(env(safe-area-inset-top)+60px)] z-20 -mx-4 bg-midnight/85 px-4 py-3 backdrop-blur-md">
          <Pills<Period>
            value={period}
            onChange={setPeriod}
            items={[
              { value: 'weekly', label: t('leaderboards.weekly') },
              { value: 'monthly', label: t('leaderboards.monthly') },
              { value: 'all', label: t('leaderboards.allTime') },
            ]}
          />
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center gap-3 pt-4">
            <Skeleton className="h-[180px] w-full" />
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[60px] w-full" />)}
          </div>
        ) : isError || !data ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : entries.length === 0 ? (
          <EmptyState icon={<Trophy className="h-8 w-8 text-gold" />} title={t('leaderboards.empty')} />
        ) : (
          <>
            {/* podium */}
            <div className="mt-4 flex items-end justify-center gap-2" style={{ minHeight: 176 }}>
              {[podium[1], podium[0], podium[2]].map((e, i) => e && <PodiumSlot key={e.user.id} entry={e} online={online.has(e.user.id)} delay={i * 0.08} onOpen={() => navigate(`/app/u/${e.user.publicId}`)} />)}
            </div>

            {/* rows */}
            <div className="mt-3 flex flex-col gap-1.5">
              {rest.map((e, i) => (
                <motion.button
                  key={e.user.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => navigate(`/app/u/${e.user.publicId}`)}
                  className={cn('flex items-center gap-3 rounded-2xl border px-3 py-2 text-start', e.user.id === me?.id ? 'border-brand/60 bg-brand/10' : 'border-line/60 bg-card/70')}
                >
                  <span className="w-7 shrink-0 text-center text-[15px] font-black tabular text-muted">{e.rank}</span>
                  <Avatar src={e.user.avatarUrl} name={e.user.nickname} size={42} online={online.has(e.user.id)} vipLevel={e.user.vipLevel} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold">{e.user.nickname}{e.user.id === me?.id && <span className="ms-2 text-[11px] font-bold text-violet">· {t('leaderboards.you')}</span>}</span>
                    <span className="block text-[11px] text-muted">{t('common.level')} {e.user.level}</span>
                  </span>
                  <span className="text-[14px] font-black tabular text-gradient-gold">{compact(e.value)}</span>
                </motion.button>
              ))}
            </div>

            <p className="mt-3 text-center text-[11px] text-muted">{t(`leaderboards.${VALUE_KEY[type]}`)}</p>

            {/* my rank */}
            <div className="mt-3 flex items-center gap-3 rounded-2xl border border-brand/40 bg-gradient-to-r from-brand/15 to-violet/10 px-3 py-2.5">
              <Avatar src={me?.avatarUrl} name={me?.nickname} size={40} vipLevel={me?.vip?.level ?? 0} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold">{me?.nickname}<span className="ms-2 text-[11px] font-bold text-violet">· {t('leaderboards.you')}</span></p>
                <p className="text-[11px] text-muted">{t(`leaderboards.${VALUE_KEY[type]}`)}</p>
              </div>
              {data.myRank ? (
                <div className="text-end">
                  <p className="text-[18px] font-black tabular text-gradient-gold"># {data.myRank.rank}</p>
                  <p className="text-[12px] font-bold tabular text-ink/85">{compact(data.myRank.value)}</p>
                </div>
              ) : (
                <Chip>{t('leaderboards.notRanked')}</Chip>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const MEDALS = ['#F5C45E', '#C9D1E3', '#D9A066'];

function PodiumSlot({ entry, online, delay, onOpen }: { entry: LeaderboardEntry; online: boolean; delay: number; onOpen: () => void }) {
  const { t } = useTranslation();
  const first = entry.rank === 1;
  const height = first ? 92 : entry.rank === 2 ? 70 : 56;
  const color = MEDALS[entry.rank - 1];
  return (
    <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, type: 'spring', stiffness: 220, damping: 20 }} className="flex w-[104px] flex-col items-center">
      <button onClick={onOpen} className="relative flex flex-col items-center">
        {first && (
          <motion.span animate={{ y: [0, -4, 0], rotate: [-6, 6, -6] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }} className="absolute -top-6">
            <Crown className="h-7 w-7 text-gold" fill="#F5C45E" />
          </motion.span>
        )}
        <Avatar src={entry.user.avatarUrl} name={entry.user.nickname} size={first ? 68 : 54} online={online} vipLevel={entry.user.vipLevel} ringColor={color} />
        <span className="mt-1.5 w-full truncate text-center text-[12px] font-bold">{entry.user.nickname}</span>
        <span className="text-[12px] font-black tabular text-gradient-gold">{compact(entry.value)}</span>
      </button>
      <motion.div initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: delay + 0.1, type: 'spring', stiffness: 160, damping: 18 }} style={{ height, background: `linear-gradient(180deg, ${color}, ${color}33)`, transformOrigin: 'bottom' }} className="mt-2 flex w-full items-start justify-center rounded-t-2xl border border-white/10">
        <span className="mt-1 text-[18px] font-black text-[#1a1408]">{entry.rank}</span>
      </motion.div>
    </motion.div>
  );
}
