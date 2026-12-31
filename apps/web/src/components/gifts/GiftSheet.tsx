import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Minus, Plus, Lock, X } from 'lucide-react';
import { Sheet } from '@/components/ui/Overlays';
import { Button } from '@/components/ui/Button';
import { Pills, CurrencyPill, Skeleton } from '@/components/ui/Primitives';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { useGiftStore } from '@/stores/gifts';
import { emitAck } from '@/lib/socket';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { Gift, SentGift, GiftCategory } from '@/lib/types';

interface GiftSheetProps {
  open: boolean;
  onClose: () => void;
  /** Target: a user in a room, or a direct conversation. */
  target?: { userId: string; nickname: string | null; avatarUrl: string | null } | null;
  roomId?: string | null;
  conversationId?: string | null;
  onSent?: (gift: SentGift) => void;
}

export function GiftSheet({ open, onClose, target, roomId, conversationId, onSent }: GiftSheetProps) {
  const { t } = useTranslation();
  const { data: config } = useConfig();
  const me = useAuthStore((s) => s.user);
  const patchUser = useAuthStore((s) => s.patchUser);
  const toast = useAppStore((s) => s.toast);
  const qc = useQueryClient();
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState<Gift | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [sending, setSending] = useState(false);

  const cats = useMemo(() => config?.giftCategories ?? [], [config]);
  const gifts = useMemo(() => (category === 'all' ? cats.flatMap((c) => c.gifts) : cats.find((c) => c.id === category)?.gifts ?? []), [cats, category]);
  const total = (selected?.price ?? 0) * quantity;
  const canAfford = (me?.coins ?? 0) >= total;

  useEffect(() => {
    if (!open) {
      setSelected(null);
      setQuantity(1);
    }
  }, [open]);

  const send = async () => {
    if (!selected || !target) return;
    setSending(true);
    try {
      let sent: SentGift | null = null;
      if (roomId) {
        const res = await emitAck<{ ok: boolean; gift: SentGift; message?: string }>('room:gift', { roomId, giftId: selected.id, toUserId: target.userId, quantity });
        if (!res?.ok) throw new Error(res?.message ?? t('gifts.insufficient'));
        sent = res.gift;
      } else if (conversationId) {
        const res = await emitAck<{ ok: boolean; message: { id: string; meta: { gift: Gift; quantity: number } }; code?: string }>('dm:send', { conversationId, type: 'gift', meta: { giftId: selected.id, quantity } });
        if (!res?.ok) throw new Error(res?.code === 'blocked' ? t('errors.validation') : res?.code ?? t('gifts.insufficient'));
        const g = res.message.meta;
        // the sender gets a confirmation banner; the receiver gets the full 3D animation
        useGiftStore.getState().enqueue({ id: `mine-${res.message.id}`, gift: g.gift, quantity: g.quantity, mine: true, receiver: { id: target.userId, nickname: target.nickname, avatarUrl: target.avatarUrl }, sender: { id: me!.id, nickname: me!.nickname, avatarUrl: me!.avatarUrl } });
      }
      patchUser({ coins: Math.max(0, (me?.coins ?? 0) - total) });
      toast({ kind: 'success', title: t('gifts.sent'), icon: selected.icon ?? '🎁' });
      qc.invalidateQueries({ queryKey: ['wallet'] });
      qc.invalidateQueries({ queryKey: ['gifts-history'] });
      onSent?.(sent as SentGift);
      sfx.coin();
      onClose();
    } catch (e) {
      const err = e as ApiError;
      toast({ kind: 'error', title: err.message?.includes('coins') || err.code === 'insufficient_balance' ? t('gifts.insufficient') : err.message });
    } finally {
      setSending(false);
    }
  };

  const tierGlow: Record<string, string> = { common: '', rare: 'shadow-glow-aqua', epic: 'shadow-glow-brand', legendary: 'shadow-glow-gold' };

  return (
    <Sheet open={open} onClose={onClose} title={t('gifts.pickGift')} subtitle={target ? t('gifts.sendTo', { name: target.nickname ?? '' }) : undefined} rightSlot={<CurrencyPill value={me?.coins ?? 0} />}>
      <Pills className="mb-3" items={[{ value: 'all', label: t('common.all') }, ...cats.map((c) => ({ value: c.id, label: c.name }))]} value={category} onChange={setCategory} />

      <div className="grid grid-cols-4 gap-2.5">
        {gifts.map((g, i) => {
          const active = selected?.id === g.id;
          const locked = g.isVipOnly && !me?.vip;
          return (
            <motion.button
              key={g.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.02 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                if (locked) return toast({ kind: 'info', title: t('gifts.vipOnly'), message: t('vip.title') });
                setSelected(g);
                sfx.pop();
              }}
              className={cn('relative flex flex-col items-center gap-1 rounded-2xl border p-2 transition', active ? 'border-violet bg-brand/15 shadow-glow-brand' : 'border-line bg-night/60', g.kind === '3d' && tierGlow[g.tier])}
            >
              <motion.span animate={active ? { scale: [1, 1.15, 1], rotate: [0, -6, 6, 0] } : {}} transition={{ duration: 0.9, repeat: active ? Infinity : 0}} className="text-[34px] leading-none drop-shadow">
                {g.icon ?? '🎁'}
              </motion.span>
              <span className="w-full truncate text-center text-[11px] font-semibold text-ink/85">{g.name}</span>
              <span className={cn('flex items-center gap-0.5 text-[10px] font-bold tabular', g.tier === 'legendary' ? 'text-gold' : 'text-muted')}>
                <CoinIconSmall /> {g.price}
              </span>
              {g.kind === '3d' && <span className="absolute start-1 top-1 rounded-md bg-aqua/20 px-1 text-[8px] font-black text-aqua">3D</span>}
              {g.isVipOnly && <Lock className="absolute end-1.5 top-1.5 h-3 w-3 text-gold" />}
            </motion.button>
          );
        })}
      </div>
      {!gifts.length && !config && <Skeleton className="h-24" />}

      <AnimatePresence>
        {selected && (
          <motion.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }} className="sticky bottom-0 -mx-5 mt-4 border-t border-line bg-night/95 px-5 pt-3 pb-1 backdrop-blur-xl">
            <div className="flex items-center gap-3">
              <span className="text-[36px] leading-none">{selected.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold">{selected.name}</p>
                <p className="text-[11px] uppercase tracking-wider" style={{ color: selected.tier === 'legendary' ? '#F5C45E' : selected.tier === 'epic' ? '#b5854f' : selected.tier === 'rare' ? '#2f8a83' : '#A9A2B8' }}>{selected.tier}</p>
              </div>
              <div className="flex items-center gap-1 rounded-full border border-line bg-card px-1 py-0.5">
                <button onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="grid h-7 w-7 place-items-center rounded-full text-muted hover:text-ink"><Minus className="h-3.5 w-3.5" /></button>
                <span className="w-6 text-center text-[13px] font-bold tabular">{quantity}</span>
                <button onClick={() => setQuantity((q) => Math.min(99, q + 1))} className="grid h-7 w-7 place-items-center rounded-full text-muted hover:text-ink"><Plus className="h-3.5 w-3.5" /></button>
              </div>
            </div>
            <Button size="lg" full className={cn('mt-3', selected.tier === 'legendary' ? 'bg-gradient-to-r from-gold to-gold-2 text-[#2a1d05]' : '')} loading={sending} disabled={!canAfford} onClick={() => void send()} icon={<X className="hidden" />}>
              <span className="inline-flex items-center gap-2">
                <CoinIconSmall /> {total} · {t('common.send')}
              </span>
            </Button>
            {!canAfford && (
              <button onClick={onClose} className="mt-2 w-full text-center text-[12px] font-semibold text-gold">
                {t('gifts.recharge')} →
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

function CoinIconSmall() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden>
      <defs><linearGradient id="cg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFE29A" /><stop offset="1" stopColor="#D8AD55" /></linearGradient></defs>
      <circle cx="12" cy="12" r="11" fill="url(#cg2)" />
      <circle cx="12" cy="12" r="7" fill="none" stroke="#FFF3CF" strokeWidth="1.6" opacity="0.9" />
    </svg>
  );
}

export default GiftSheet;
export type { GiftCategory };
