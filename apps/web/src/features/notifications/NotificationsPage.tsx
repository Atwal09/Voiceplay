import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { UserPlus, Heart, MessageCircle, Gift, Mic2, Crown, ShieldCheck, Bell, CheckCheck, Trash2, BellOff } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader, Pills, Skeleton, ErrorState, EmptyState, Chip } from '@/components/ui/Primitives';
import { useAppStore } from '@/stores/app';
import { useAuthStore } from '@/stores/auth';
import { get, post, del, ApiError } from '@/lib/api';
import { cn, timeAgo } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { AppNotification } from '@/lib/types';

const META: Record<string, { icon: LucideIcon; color: string }> = {
  follow: { icon: UserPlus, color: '#B66AFF' },
  friend: { icon: Heart, color: '#F06472' },
  friend_request: { icon: Heart, color: '#F06472' },
  message: { icon: MessageCircle, color: '#27D8E8' },
  room_invite: { icon: Mic2, color: '#39C98A' },
  gift: { icon: Gift, color: '#F5C45E' },
  vip: { icon: Crown, color: '#F5C45E' },
  security: { icon: ShieldCheck, color: '#39C98A' },
  system: { icon: Bell, color: '#A9A2B8' },
};

type Filter = 'all' | 'unread';

export default function NotificationsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const setUnread = useAppStore((s) => s.setUnread);
  const toast = useAppStore((s) => s.toast);
  const [filter, setFilter] = useState<Filter>('all');
  const lang = i18n.language === 'ar' ? 'ar' : 'en';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => get<{ items: AppNotification[]; unread: number }>('/notifications?limit=100'),
  });

  const items = data?.items ?? [];
  const shown = useMemo(() => (filter === 'unread' ? items.filter((n) => !n.is_read) : items), [filter, items]);

  const syncUnread = (list: AppNotification[]) => {
    const unread = list.filter((n) => !n.is_read).length;
    qc.setQueryData<{ items: AppNotification[]; unread: number }>(['notifications'], (old) => (old ? { ...old, items: list, unread } : old));
    setUnread(unread);
  };

  const open = (n: AppNotification) => {
    sfx.tap();
    if (!n.is_read) {
      syncUnread(items.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      void post('/notifications/read', { ids: [n.id] }).catch(() => {});
    }
    const d = (n.data ?? {}) as Record<string, unknown>;
    if (d.conversationId) navigate(`/app/messages/${d.conversationId}`);
    else if (d.roomId) navigate(`/app/room/${d.roomId}`);
    else if (n.type === 'vip') navigate('/app/vip');
    else if (d.userId) navigate(`/app/u/${d.userId}`);
  };

  const markAll = async () => {
    const next = items.map((x) => ({ ...x, is_read: true }));
    syncUnread(next);
    sfx.success();
    await post('/notifications/read', { all: true }).catch(() => {});
  };

  const remove = async (n: AppNotification) => {
    const next = items.filter((x) => x.id !== n.id);
    syncUnread(next);
    await del(`/notifications/${n.id}`).catch(() => {});
  };

  const groups = useMemo(() => {
    const map = new Map<string, AppNotification[]>();
    for (const n of shown) {
      const day = new Date(n.created_at).toDateString();
      if (!map.has(day)) map.set(day, []);
      map.get(day)!.push(n);
    }
    return [...map.entries()];
  }, [shown]);
  const today = new Date().toDateString();

  return (
    <div className="absolute inset-0 overflow-y-auto no-scrollbar">
      <PageHeader
        title={t('notifications.title')}
        subtitle={data && data.unread > 0 ? `${data.unread} ${t('common.new').toLowerCase()}` : undefined}
        rightSlot={
          <motion.button whileTap={{ scale: 0.9 }} onClick={() => void markAll()} disabled={!data?.unread} className="grid h-10 w-10 place-items-center rounded-full bg-white/6 border border-white/5 disabled:opacity-40" aria-label="mark all read">
            <CheckCheck className="h-5 w-5 text-success" />
          </motion.button>
        }
      />
      <div className="mx-auto w-full max-w-[480px] px-4 pb-10">
        <Pills<Filter>
          value={filter}
          onChange={setFilter}
          className="mb-3"
          items={[
            { value: 'all', label: t('messages.all'), badge: items.length || undefined },
            { value: 'unread', label: t('messages.unread'), badge: data?.unread || undefined },
          ]}
        />

        {isLoading ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[72px]" />)}
          </div>
        ) : isError ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : shown.length === 0 ? (
          <EmptyState icon={<BellOff className="h-8 w-8 text-violet" />} title={t('notifications.empty')} hint={t('notifications.emptyHint')} />
        ) : (
          groups.map(([day, list]) => (
            <section key={day} className="mb-4">
              <h3 className="mb-1.5 px-1 text-[12px] font-bold uppercase tracking-wide text-muted">{day === today ? t('common.today') : new Date(list[0].created_at).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</h3>
              <div className="flex flex-col gap-1.5">
                <AnimatePresence initial={false}>
                  {list.map((n) => {
                    const meta = META[n.type] ?? META.system;
                    const Icon = meta.icon;
                    return (
                      <motion.div key={n.id} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40, height: 0, marginBottom: 0 }} className={cn('flex items-start gap-3 rounded-2xl border p-3 transition-colors', n.is_read ? 'border-line/50 bg-card/50' : 'border-brand/40 bg-card/90')}>
                        <button onClick={() => open(n)} className="flex min-w-0 flex-1 items-start gap-3 text-start">
                          <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${meta.color}22`, color: meta.color }}>
                            <Icon className="h-5 w-5" />
                            {!n.is_read && <span className="absolute -end-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-midnight bg-danger" />}
                          </span>
                          <span className="min-w-0 flex-1 pt-0.5">
                            <span className={cn('block text-[14px] leading-snug', n.is_read ? 'font-semibold text-ink/85' : 'font-bold text-ink')}>{n.title}</span>
                            <span className="mt-0.5 block text-[12px] leading-snug text-muted">{n.body}</span>
                            <span className="mt-1 block text-[10px] text-muted/80">{timeAgo(n.created_at, lang)}</span>
                          </span>
                        </button>
                        <button onClick={() => void remove(n)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted/70 hover:bg-white/6 hover:text-danger" aria-label="delete">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </section>
          ))
        )}
        {shown.length > 0 && (
          <Button variant="ghost" full className="mt-2" onClick={() => void markAll()} icon={<CheckCheck className="h-4 w-4" />}>
            {t('notifications.markAllRead')}
          </Button>
        )}
      </div>
    </div>
  );
}
