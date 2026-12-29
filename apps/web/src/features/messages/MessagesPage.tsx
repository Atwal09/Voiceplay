import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Send, Gift, UserPlus, MoreVertical, ArrowUp, Mic2 } from 'lucide-react';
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
  const [pickerOpen, setPickerOpen] = useState(false);

  const { data: conversations, isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => get<Conversation[]>('/conversations'),
  });

  useSocketEvent<DirectMessage>('dm:new', () => void qc.invalidateQueries({ queryKey: ['conversations'] }));

  const list = useMemo(() => {
    const all = conversations ?? [];
    if (tab === 'unread') return all.filter((c) => c.unread > 0);
    if (tab === 'requests') return all.filter((c) => c.isRequest);
    if (tab === 'online') return all.filter((c) => c.user.isOnline);
    return all;
  }, [conversations, tab]);

  const requests = (conversations ?? []).filter((c) => c.isRequest).length;
  const unread = (conversations ?? []).reduce((s, c) => s + c.unread, 0);

  return (
    <div className="mx-auto w-full max-w-[480px] px-4 pb-6 pt-[calc(env(safe-area-inset-top)+14px)]">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold text-muted">{t('messages.title')}</p>
          <h1 className="text-[24px] font-black leading-tight">{t('nav.messages')}</h1>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)} icon={<UserPlus className="h-4 w-4" />}>
          {t('profile.message')}
        </Button>
      </header>

      <div className="hide-scrollbar-x mt-4 flex gap-2">
        {(
          [
            { value: 'all', label: t('messages.all') },
            { value: 'unread', label: t('messages.unread'), badge: unread },
            { value: 'requests', label: t('messages.requests'), badge: requests },
            { value: 'online', label: t('messages.friends') },
          ] as const
        ).map((tb) => (
          <button
            key={tb.value}
            onClick={() => setTab(tb.value)}
            className={cn(
              'relative flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition',
              tab === tb.value ? 'border-transparent text-white' : 'border-line bg-night/60 text-muted',
            )}
          >
            {tab === tb.value && <motion.span layoutId="msg-tab" className="absolute inset-0 rounded-full bg-gradient-to-r from-brand to-violet" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="relative">{tb.label}</span>
            {'badge' in tb && tb.badge ? <span className="relative grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-[#2a1d05]">{tb.badge}</span> : null}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-1.5">
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[68px] rounded-2xl" />)
          : list.map((c, i) => (
              <motion.button
                key={c.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  navigate(`/app/messages/${c.id}`);
                }}
                className="flex w-full items-center gap-3 rounded-2xl border border-transparent px-2 py-2 text-start hover:bg-white/4"
              >
                <Avatar src={c.user.avatarUrl} name={c.user.nickname} size={48} online={c.user.isOnline} vipLevel={c.user.vipLevel} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className={cn('truncate text-[15px]', c.unread ? 'font-extrabold text-ink' : 'font-bold text-ink/85')}>{c.user.nickname}</p>
                    {c.isRequest && <Chip color="#27D8E8">{t('messages.requestNote')}</Chip>}
                  </div>
                  <p className={cn('truncate text-[12px]', c.unread ? 'font-semibold text-ink/80' : 'text-muted')}>
                    {preview(c, t)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 self-stretch justify-center">
                  <span className="text-[10px] text-muted">{timeAgo(c.lastMessageAt, useAppStore.getState().lang)}</span>
                  {c.unread > 0 && !c.isRequest && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[10px] font-bold text-white">{c.unread}</span>}
                  {c.isRequest && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        void del(`/conversations/${c.id}`);
                        void qc.invalidateQueries({ queryKey: ['conversations'] });
                      }}
                      className="text-[10px] font-bold text-muted"
                    >
                      {t('messages.decline')}
                    </span>
                  )}
                </div>
              </motion.button>
            ))}
        {!isLoading && list.length === 0 && (
          <EmptyState icon={<Send className="h-8 w-8 text-violet" />} title={t('messages.empty')} hint={t('messages.emptyHint')} action={<Button size="sm" onClick={() => setPickerOpen(true)}>{t('profile.message')}</Button>} />
        )}
      </div>

      <UserPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={(id) => {
        void post<{ id: string }>('/conversations/open', { userId: id }).then((r) => navigate(`/app/messages/${r.id}`));
      }} />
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
  const { data: results } = useQuery({ queryKey: ['user-search', q], queryFn: () => get<PublicUser[]>(`/users/search?q=${encodeURIComponent(q)}`), enabled: open && q.length >= 2 });
  const list = q.length >= 2 ? results ?? [] : friends ?? [];
  return (
    <Sheet open={open} onClose={onClose} title={t('profile.message')}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('messages.searchPlaceholder')} className="mb-3 h-11 w-full rounded-2xl border border-line bg-night px-4 text-[14px] outline-none placeholder:text-muted/60 focus:border-brand" autoFocus />
      <div className="flex flex-col gap-1">
        {list.map((u) => (
          <button key={u.id} onClick={() => { onPick(u.id); onClose(); setQ(''); }} className="flex items-center gap-3 rounded-xl px-1 py-1.5 text-start hover:bg-white/5">
            <Avatar src={u.avatarUrl} name={u.nickname} size={40} online={u.isOnline} vipLevel={u.vipLevel} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold">{u.nickname}</p>
              <p className="truncate text-[11px] text-muted" dir="ltr">@{u.username}</p>
            </div>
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
        className="flex items-center gap-2 border-t border-white/5 bg-night/85 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+12px)]"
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
