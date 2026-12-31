import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Send, Gift, SquarePen, Search, X, MoreVertical, ArrowUp, Mic2, CheckCircle2, Sparkles } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { PageHeader, EmptyState, Skeleton, Chip } from '@/components/ui/Primitives';
import { Sheet, Dialog } from '@/components/ui/Overlays';
import { GiftSheet } from '@/components/gifts/GiftSheet';
import { get, post, del } from '@/lib/api';
import { emitAck, getSocket, useSocketEvent } from '@/lib/socket';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useUserActions } from '@/lib/actions';
import { timeAgo, clockTime, cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { Conversation, DirectMessage, Room, PublicUser } from '@/lib/types';

export function MessagesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'all' | 'unread' | 'requests' | 'online'>('all');
  const [search, setSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  const { data: conversations, isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => get<Conversation[]>('/conversations'),
  });
  const { data: friends } = useQuery({
    queryKey: ['friends'],
    queryFn: () => get<PublicUser[]>('/users/friends'),
  });
  const { data: suggested } = useQuery({
    queryKey: ['suggest'],
    queryFn: () => get<PublicUser[]>('/users/suggest'),
  });

  useSocketEvent<DirectMessage>('dm:new', () => void qc.invalidateQueries({ queryKey: ['conversations'] }));

  const openChat = (userId: string) => {
    void post<{ id: string }>('/conversations/open', { userId }).then((r) => {
      void qc.invalidateQueries({ queryKey: ['conversations'] });
      navigate(`/app/messages/${r.id}`);
    });
  };

  const quickPeople = useMemo(() => {
    const seen = new Set<string>();
    const combined: PublicUser[] = [];
    for (const u of [...(friends ?? []), ...(suggested ?? [])]) {
      if (seen.has(u.id)) continue;
      seen.add(u.id);
      combined.push(u);
    }
    return combined.slice(0, 10);
  }, [friends, suggested]);

  const list = useMemo(() => {
    let all = conversations ?? [];
    if (tab === 'unread') all = all.filter((c) => c.unread > 0);
    else if (tab === 'requests') all = all.filter((c) => c.isRequest);
    else if (tab === 'online') all = all.filter((c) => c.user.isOnline);
    const q = search.trim().toLowerCase();
    if (q) {
      all = all.filter((c) =>
        c.user.nickname.toLowerCase().includes(q) ||
        (c.lastMessage?.content ?? '').toLowerCase().includes(q),
      );
    }
    return all;
  }, [conversations, tab, search]);

  const requests = (conversations ?? []).filter((c) => c.isRequest).length;
  const unread = (conversations ?? []).reduce((s, c) => s + c.unread, 0);

  return (
    <div className="mx-auto w-full max-w-[480px] px-4 pb-6 pt-[calc(env(safe-area-inset-top)+14px)]">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold text-muted">
            {unread > 0 ? `${unread} ${t('messages.unread').toLowerCase()}` : 'VoicePlay'}
          </p>
          <h1 className="text-[24px] font-black leading-tight">{t('nav.messages')}</h1>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => setPickerOpen(true)}
          aria-label={t('profile.message')}
          className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-brand to-violet text-white shadow-glow-brand"
        >
          <SquarePen className="h-[18px] w-[18px]" />
        </motion.button>
      </header>

      {/* Search bar */}
      <div className="relative mt-4">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('messages.searchPlaceholder')}
          className="h-11 w-full rounded-2xl border border-line bg-card pe-9 ps-10 text-[13px] text-ink shadow-card outline-none placeholder:text-muted/60 focus:border-brand focus:ring-4 focus:ring-brand/15"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute end-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted hover:bg-card-2 hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Quick chat strip */}
      {quickPeople.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
            <Sparkles className="h-3.5 w-3.5 text-gold" />
            {friends?.length ? t('messages.friends') : t('home.people')}
          </div>
          <div className="hide-scrollbar-x -mx-4 flex gap-3 px-4">
            {quickPeople.map((u) => (
              <motion.button
                key={u.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => openChat(u.id)}
                className="flex w-[62px] shrink-0 flex-col items-center gap-1.5"
              >
                <div className="rounded-full p-[2px] ring-2 ring-brand/20">
                  <Avatar src={u.avatarUrl} name={u.nickname} size={46} online={u.isOnline} vipLevel={u.vipLevel} />
                </div>
                <span className="w-full truncate text-center text-[10px] font-semibold text-ink/85">{u.nickname}</span>
              </motion.button>
            ))}
          </div>
        </div>
      )}

      {/* Filter pills */}
      <div className="hide-scrollbar-x mt-4 flex gap-2">
        {(
          [
            { value: 'all', label: t('messages.all') },
            { value: 'unread', label: t('messages.unread'), badge: unread },
            { value: 'requests', label: t('messages.requests'), badge: requests },
            { value: 'online', label: t('common.online') },
          ] as const
        ).map((tb) => (
          <button
            key={tb.value}
            type="button"
            onClick={() => setTab(tb.value)}
            className={cn(
              'relative flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[12px] font-bold transition',
              tab === tb.value ? 'border-transparent text-white shadow-glow-brand' : 'border-line bg-card text-muted hover:text-ink',
            )}
          >
            {tab === tb.value && <motion.span layoutId="msg-tab" className="absolute inset-0 rounded-full bg-gradient-to-r from-brand to-violet" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="relative">{tb.label}</span>
            {'badge' in tb && tb.badge ? (
              <span className={cn('relative grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold', tab === tb.value ? 'bg-white text-brand' : 'bg-gold text-[#2a1d05]')}>
                {tb.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* Conversation list */}
      <div className="mt-4 flex flex-col gap-2">
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[74px] rounded-2xl" />)
          : list.map((c, i) => (
              <motion.button
                key={c.id}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                whileTap={{ scale: 0.985 }}
                onClick={() => navigate(`/app/messages/${c.id}`)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-2xl border p-3 text-start shadow-card transition-colors',
                  c.unread > 0
                    ? 'border-brand/35 bg-gradient-to-r from-brand/8 via-card to-card'
                    : 'border-line bg-card hover:bg-night/60',
                )}
              >
                <Avatar src={c.user.avatarUrl} name={c.user.nickname} size={48} online={c.user.isOnline} vipLevel={c.user.vipLevel} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className={cn('truncate text-[14px] leading-tight', c.unread ? 'font-extrabold text-ink' : 'font-bold text-ink/90')}>{c.user.nickname}</p>
                    {c.isRequest && <Chip color="#2f8a83">{t('messages.requestNote')}</Chip>}
                  </div>
                  <p className={cn('mt-1 truncate text-[12px] leading-snug', c.unread ? 'font-semibold text-ink/85' : 'text-muted')}>
                    {preview(c, t)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end justify-center gap-1.5 self-stretch">
                  <span className={cn('text-[10px] font-semibold tabular', c.unread > 0 ? 'text-brand' : 'text-muted')}>
                    {timeAgo(c.lastMessageAt, useAppStore.getState().lang)}
                  </span>
                  {c.unread > 0 && !c.isRequest && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gradient-to-r from-brand to-violet px-1.5 text-[10px] font-bold text-white shadow-sm">
                      {c.unread > 99 ? '99+' : c.unread}
                    </span>
                  )}
                  {c.unread === 0 && !c.isRequest && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-line" />
                  )}
                  {c.isRequest && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        void del(`/conversations/${c.id}`);
                        void qc.invalidateQueries({ queryKey: ['conversations'] });
                      }}
                      className="rounded-full bg-card-2 px-2 py-0.5 text-[10px] font-bold text-muted hover:text-danger"
                    >
                      {t('messages.decline')}
                    </span>
                  )}
                </div>
              </motion.button>
            ))}
        {!isLoading && list.length === 0 && (
          <EmptyState
            icon={<Send className="h-8 w-8 text-violet" />}
            title={t('messages.empty')}
            hint={t('messages.emptyHint')}
            action={<Button size="sm" onClick={() => setPickerOpen(true)} icon={<SquarePen className="h-4 w-4" />}>{t('profile.message')}</Button>}
          />
        )}
      </div>

      <UserPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={openChat}
      />
    </div>
  );
}

function preview(c: Conversation, t: (k: string, v?: Record<string, unknown>) => string) {
  const m = c.lastMessage;
  if (!m) return '';
  if (m.type === 'gift') return `🎁 ${t('gifts.title')}`;
  if (m.type === 'room_invite') return `🎙️ ${t('messages.inviteRoom')}`;
  return m.content ?? '';
}

function UserPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (userId: string) => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const { data: friends } = useQuery({ queryKey: ['friends'], queryFn: () => get<PublicUser[]>('/users/friends'), enabled: open });
  const { data: suggested } = useQuery({ queryKey: ['suggest'], queryFn: () => get<PublicUser[]>('/users/suggest'), enabled: open });
  const { data: results } = useQuery({ queryKey: ['user-search', q], queryFn: () => get<PublicUser[]>(`/users/search?q=${encodeURIComponent(q)}`), enabled: open && q.length >= 2 });

  const list = useMemo(() => {
    if (q.length >= 2) return results ?? [];
    const seen = new Set<string>();
    const combined: PublicUser[] = [];
    for (const u of [...(friends ?? []), ...(suggested ?? [])]) {
      if (seen.has(u.id)) continue;
      seen.add(u.id);
      combined.push(u);
    }
    return combined;
  }, [q, results, friends, suggested]);

  return (
    <Sheet open={open} onClose={onClose} title={t('profile.message')}>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('messages.searchPlaceholder')}
          className="h-11 w-full rounded-2xl border border-line bg-night pe-4 ps-10 text-[14px] outline-none placeholder:text-muted/60 focus:border-brand"
          autoFocus
        />
      </div>
      {q.length < 2 && list.length > 0 && (
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
          {friends?.length ? t('messages.friends') : t('home.people')}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        {list.map((u) => (
          <button
            key={u.id}
            type="button"
            onClick={() => { onPick(u.id); onClose(); setQ(''); }}
            className="flex items-center gap-3 rounded-2xl border border-line/60 bg-card px-3 py-2 text-start shadow-sm transition hover:bg-night"
          >
            <Avatar src={u.avatarUrl} name={u.nickname} size={42} online={u.isOnline} vipLevel={u.vipLevel} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold">{u.nickname}</p>
              <p className="truncate text-[11px] text-muted" dir="ltr">@{u.username}</p>
            </div>
            <span className="rounded-full bg-brand/10 px-2.5 py-1 text-[11px] font-bold text-brand">
              {t('profile.message')}
            </span>
          </button>
        ))}
        {!list.length && <p className="py-4 text-center text-[13px] text-muted">{q.length >= 2 ? t('messages.pickEmpty') : t('messages.pickHint')}</p>}
      </div>
    </Sheet>
  );
}

/* ---------------------------- conversation ----------------------------- */
export function ConversationScreen() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user);
  const toast = useAppStore((s) => s.toast);
  const actions = useUserActions();
  const { id } = useParams<{ id: string }>();
  const convId = id ?? '';
  const lastTyping = useRef(0);
  const [text, setText] = useState('');
  const [giftOpen, setGiftOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [typing, setTyping] = useState<string | null>(null);
  const [other, setOther] = useState<Conversation['user'] | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const { data: conversations } = useQuery({ queryKey: ['conversations'], queryFn: () => get<Conversation[]>('/conversations') });
  const conv = conversations?.find((c) => c.id === convId);
  useEffect(() => {
    if (conv && !other) setOther(conv.user);
  }, [conv, other]);
  const { data: myRooms } = useQuery({ queryKey: ['rooms', 'mine'], queryFn: () => get<Room[]>('/rooms/mine'), enabled: inviteOpen });

  const messages = useInfiniteQuery({
    queryKey: ['messages', convId],
    queryFn: ({ pageParam }) => get<DirectMessage[]>(`/conversations/${convId}/messages?limit=40${pageParam ? `&before=${pageParam}` : ''}`),
    getNextPageParam: (last) => (last.length === 40 ? last[0].createdAt : undefined),
    initialPageParam: undefined as string | undefined,
  });
  const all = useMemo(() => messages.data?.pages.flat().reverse() ?? [], [messages.data]);

  useEffect(() => {
    void post(`/conversations/${convId}/read`);
    setTimeout(() => qc.invalidateQueries({ queryKey: ['conversations'] }), 50);
    listRef.current?.scrollTo({ top: 1e6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convId, all.length]);

  useSocketEvent<{ conversationId: string; userId: string }>('dm:typing', (p) => {
    if (p.conversationId !== convId) return;
    setTyping(p.userId);
    setTimeout(() => setTyping(null), 2200);
  });

  let lastDate = '';
  const send = async (content?: string) => {
    const value = (content ?? text).trim();
    if (!value) return;
    setText('');
    const res = await emitAck<{ ok: boolean; message: DirectMessage; code?: string }>('dm:send', { conversationId: convId, content: value });
    if (!res?.ok) toast({ kind: 'error', title: res?.code === 'blocked' ? t('errors.validation') : t('errors.unknown') });
    else sfx.pop();
  };

  const sendInvite = async (roomId: string) => {
    const res = await emitAck<{ ok: boolean }>('dm:send', { conversationId: convId, type: 'room_invite', meta: { roomId } });
    setInviteOpen(false);
    if (res?.ok) toast({ kind: 'success', title: t('room.inviteSent') });
  };

  return (
    <div className="absolute inset-0 flex flex-col bg-midnight">
      <PageHeader
        title={
          <button onClick={() => other && navigate(`/app/u/${other.id}`)} className="flex items-center gap-2 text-start">
            <Avatar src={other?.avatarUrl} name={other?.nickname} size={36} online={other?.isOnline} vipLevel={other?.vipLevel} />
            <span>
              <span className="block truncate text-[15px] font-bold leading-tight">{other?.nickname}</span>
              <span className={cn('block text-[11px]', other?.isOnline ? 'text-success' : 'text-muted')}>{other?.isOnline ? t('common.online') : ''}</span>
            </span>
          </button>
        }
        rightSlot={
          <button onClick={() => setMoreOpen(true)} className="grid h-10 w-10 place-items-center rounded-full bg-white/6" aria-label="more">
            <MoreVertical className="h-5 w-5" />
          </button>
        }
        onBack={() => navigate('/app/messages')}
      />

      <div ref={listRef} className="no-scrollbar relative flex-1 overflow-y-auto px-4 py-3">
        {messages.hasNextPage && (
          <button onClick={() => void messages.fetchNextPage()} className="mx-auto mb-3 block rounded-full bg-white/6 px-3 py-1 text-[11px] font-semibold text-muted">
            {t('common.more')}
          </button>
        )}
        <AnimatePresence initial={false}>
          {all.map((m) => {
            const mine = m.senderId === me?.id;
            const date = new Date(m.createdAt).toDateString();
            const showDate = date !== lastDate;
            lastDate = date;
            return (
              <div key={m.id}>
                {showDate && <p className="my-3 text-center text-[10px] font-semibold uppercase tracking-wider text-muted">{date === new Date().toDateString() ? t('messages.today') : new Date(m.createdAt).toLocaleDateString(useAppStore.getState().lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' })}</p>}
                <motion.div initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={cn('mb-2 flex', mine ? 'justify-end' : 'justify-start')}>
                  {m.type === 'text' ? (
                    <div className={cn('max-w-[78%] rounded-2xl px-3.5 py-2 text-[14px] leading-snug', mine ? 'rounded-br-md bg-gradient-to-br from-brand to-violet text-white shadow-glow-brand' : 'rounded-bl-md border border-line bg-card text-ink')}>
                      {m.content}
                      <span className={cn('ms-2 inline-block text-[9px] align-bottom', mine ? 'text-white/70' : 'text-muted')}>{clockTime(m.createdAt)}</span>
                    </div>
                  ) : (
                    <GiftOrInvite m={m} mine={mine} onJoin={(rid) => navigate(`/app/room/${rid}`)} />
                  )}
                </motion.div>
              </div>
            );
          })}
        </AnimatePresence>
        <AnimatePresence>
          {typing && typing !== me?.id && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-2 flex w-fit gap-1 rounded-2xl rounded-bl-md border border-line bg-card px-3 py-2">
              {[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-muted" animate={{ y: [0, -4, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }} />)}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex items-center gap-2 border-t border-line bg-night/85 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+12px)]"
      >
        <button type="button" onClick={() => setGiftOpen(true)} className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-gold to-gold-2 text-[#2a1d05]"><Gift className="h-5 w-5" /></button>
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const now = Date.now();
            if (now - lastTyping.current > 2500) {
              lastTyping.current = now;
              getSocket()?.emit('dm:typing', { conversationId: convId });
            }
          }}
          placeholder={t('messages.typePlaceholder')}
          maxLength={1000}
          className="h-11 min-w-0 flex-1 rounded-2xl border border-line bg-card px-4 text-[14px] outline-none placeholder:text-muted/60 focus:border-brand"
        />
        <button type="button" onClick={() => setInviteOpen(true)} className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-card-2 text-aqua"><Mic2 className="h-5 w-5" /></button>
        <button type="submit" disabled={!text.trim()} className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-r from-brand to-violet text-white disabled:opacity-40"><ArrowUp className="h-5 w-5" /></button>
      </form>

      <GiftSheet open={giftOpen} onClose={() => setGiftOpen(false)} target={other ? { userId: other.id, nickname: other.nickname, avatarUrl: other.avatarUrl } : null} conversationId={convId} />
      <Sheet open={inviteOpen} onClose={() => setInviteOpen(false)} title={t('messages.pickRoom')}>
        <div className="flex flex-col gap-2">
          {(myRooms ?? []).map((r) => (
            <button key={r.id} onClick={() => void sendInvite(r.id)} className="flex items-center gap-3 rounded-2xl border border-line bg-card/70 p-2.5 text-start">
              <Avatar src={r.owner?.avatarUrl} name={r.name} size={36} />
              <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{r.name}</span>
              {r.isLive && <Chip color="#F06472">{t('common.live')}</Chip>}
            </button>
          ))}
          {!myRooms?.length && <p className="py-4 text-center text-[13px] text-muted">{t('messages.noRoomsToInvite')}</p>}
        </div>
      </Sheet>
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={other?.nickname}>
        <div className="flex flex-col gap-2">
          <Button variant="secondary" full onClick={() => { setMoreOpen(false); navigate(`/app/u/${other!.id}`); }}>{t('profile.title')}</Button>
          <Button variant="danger" full onClick={() => { void actions.block(other!.id, true); setMoreOpen(false); toast({ kind: 'info', title: t('profile.blocked') }); navigate('/app/messages'); }}>{t('profile.block')}</Button>
        </div>
      </Sheet>
    </div>
  );
}

function GiftOrInvite({ m, mine, onJoin }: { m: DirectMessage; mine: boolean; onJoin: (roomId: string) => void }) {
  const { t } = useTranslation();
  const meta = m.meta ?? {};
  if (m.type === 'gift') {
    const gift = meta.gift as { name: string; icon: string | null; tier: string } | undefined;
    return (
      <motion.div initial={{ scale: 0.7 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }} className={cn('flex items-center gap-3 rounded-2xl border px-4 py-2.5', gift?.tier === 'legendary' ? 'border-gold/50 bg-gold/10' : 'border-brand/40 bg-brand/10')}>
        <motion.span className="text-[32px]" animate={{ rotate: [0, -8, 8, 0] }} transition={{ duration: 2.4, repeat: Infinity }}>{gift?.icon ?? '🎁'}</motion.span>
        <div>
          <p className="text-[13px] font-bold">{gift?.name}</p>
          <p className="text-[11px] text-muted">{mine ? t('wallet.sent') : t('wallet.received')}{(meta.quantity as number) > 1 ? ` · ×${meta.quantity}` : ''}</p>
        </div>
      </motion.div>
    );
  }
  const roomId = meta.roomId as string | undefined;
  const roomName = (meta.roomName as string | undefined) ?? '';
  return (
    <button onClick={() => roomId && onJoin(roomId)} className="flex items-center gap-3 rounded-2xl border border-aqua/40 bg-aqua/10 px-4 py-2.5 text-start">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-aqua/25 text-aqua"><Mic2 className="h-5 w-5" /></span>
      <div>
        <p className="text-[13px] font-bold">{roomName || t('messages.inviteRoom')}</p>
        <p className="text-[11px] text-aqua">{t('messages.joinRoom')} →</p>
      </div>
    </button>
  );
}

export default MessagesPage;
