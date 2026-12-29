import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, Minus, ArrowDownToLine, ArrowUpFromLine, Gift, Crown, ShoppingCart, Sparkles, Ticket, Wallet as WalletIcon, Check, Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Field } from '@/components/ui/Input';
import { Sheet, Dialog } from '@/components/ui/Overlays';
import { PageHeader, Segmented, Pills, Chip, Skeleton, EmptyState, ErrorState, CoinIcon, GemIcon } from '@/components/ui/Primitives';
import { TiltCard } from '@/components/art/Artwork';
import { CharacterPortrait } from '@/components/three/character/AnimatedCharacter';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { get, post, ApiError } from '@/lib/api';
import { cn, num, randomId, timeAgo, countdown } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { CoinPackage, Transaction } from '@/lib/types';

interface Purchase {
  id: string;
  kind: string;
  amountUsd: number | null;
  coins: number;
  status: string;
  provider: string;
  created_at: string;
  completed_at: string | null;
}

interface Withdrawal {
  id: string;
  amount_gems: number;
  method: string;
  status: string;
  note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

type Method = 'bank' | 'paypal' | 'crypto' | 'mobile';

const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n);

const TX_META: Record<string, { icon: typeof Gift; color: string }> = {
  purchase: { icon: ShoppingCart, color: '#F5C45E' },
  gift_sent: { icon: Gift, color: '#F06472' },
  gift_received: { icon: Gift, color: '#27D8E8' },
  vip_purchase: { icon: Crown, color: '#B66AFF' },
  daily_reward: { icon: Ticket, color: '#39C98A' },
  spin: { icon: Sparkles, color: '#F5C45E' },
  mission: { icon: Check, color: '#27D8E8' },
};

/** Balance figure that pops whenever the value changes. */
function BalanceTile({ kind, value, label }: { kind: 'coins' | 'gems'; value: number; label: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl border border-white/8 bg-[#0d0a18]/55 px-3 py-3 backdrop-blur-sm">
      <span className="flex items-center gap-2">
        {kind === 'coins' ? <CoinIcon size={22} /> : <GemIcon size={22} />}
        <motion.span key={value} initial={{ scale: 1.25 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }} className="text-[22px] font-black tabular leading-none">
          {num(value)}
        </motion.span>
      </span>
      <span className="text-[11px] font-semibold text-muted">{label}</span>
    </div>
  );
}

export default function WalletPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const reduce = useAppStore((s) => s.reducedMotion);
  const toast = useAppStore((s) => s.toast);
  const { data: config } = useConfig();

  const [tab, setTab] = useState<'history' | 'purchases'>('history');
  const [currency, setCurrency] = useState<'all' | 'coins' | 'gems'>('all');
  const [rechargeOpen, setRechargeOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);
  const [bought, setBought] = useState<CoinPackage | null>(null);
  const [successOpen, setSuccessOpen] = useState(false);

  const balance = useQuery({ queryKey: ['wallet'], queryFn: () => get<{ coins: number; gems: number }>('/wallet') });
  const txs = useQuery({
    queryKey: ['transactions', currency],
    queryFn: () => get<Transaction[]>(`/wallet/transactions?limit=100${currency === 'all' ? '' : `&currency=${currency}`}`),
  });
  const purchases = useQuery({ queryKey: ['purchases'], queryFn: () => get<Purchase[]>('/wallet/purchases') });
  const withdrawals = useQuery({ queryKey: ['withdrawals'], queryFn: () => get<Withdrawal[]>('/wallet/withdrawals') });

  const coins = balance.data?.coins ?? me?.coins ?? 0;
  const gems = balance.data?.gems ?? me?.gems ?? 0;
  const packages = config?.packages ?? [];

  // Pre-select the best-value package once packages are known (config may land after the sheet opens).
  useEffect(() => {
    if (rechargeOpen && !selected && packages.length) setSelected(packages.find((p) => p.isPromo)?.id ?? packages[0].id);
  }, [rechargeOpen, selected, packages]);

  const buy = async () => {
    const pkg = packages.find((p) => p.id === selected);
    if (!pkg) return;
    setBuying(true);
    try {
      const res = await post<{ status: string; coins: number }>('/wallet/purchase', { packageId: pkg.id, provider: 'mock', idempotencyKey: randomId() + randomId() });
      if (res.status === 'completed') {
        sfx.levelUp();
        setBought(pkg);
        setSuccessOpen(true);
        setRechargeOpen(false);
        void refreshMe();
        qc.invalidateQueries({ queryKey: ['wallet'] });
        qc.invalidateQueries({ queryKey: ['transactions'] });
        qc.invalidateQueries({ queryKey: ['purchases'] });
      }
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
    } finally {
      setBuying(false);
    }
  };

  /* group transactions by calendar day */
  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of txs.data ?? []) {
      const day = new Date(tx.created_at).toDateString();
      if (!map.has(day)) map.set(day, []);
      map.get(day)!.push(tx);
    }
    return [...map.entries()];
  }, [txs.data]);
  const today = new Date().toDateString();

  return (
    <div className="absolute inset-0 overflow-y-auto no-scrollbar">
      <PageHeader title={t('wallet.title')} rightSlot={<CurrencyRefreshButton onClick={() => void qc.invalidateQueries({ queryKey: ['wallet'] })} />} />

      <div className="mx-auto w-full max-w-[480px] px-4 pb-10 pt-3">
        {/* balance card */}
        <TiltCard className="overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-br from-[#3a2a6e] via-[#241a45] to-[#151027] p-4 sm:p-5 shadow-card" maxTilt={5}>
          <div className="pointer-events-none absolute -top-16 end-[-40px] h-44 w-44 rounded-full bg-gold/20 blur-3xl" />
          <div className="relative">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">{t('wallet.balance')}</p>
            <div className="mt-3 flex gap-2">
              <BalanceTile kind="coins" value={coins} label={t('common.coins')} />
              <BalanceTile kind="gems" value={gems} label={t('common.gems')} />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
              <Button variant="gold" full className="min-w-0" onClick={() => { setSelected(packages.find((p) => p.isPromo)?.id ?? packages[0]?.id ?? null); setRechargeOpen(true); }} icon={<Plus className="h-4 w-4" />}>
                {t('wallet.recharge')}
              </Button>
              <Button variant="aqua" full className="min-w-0" onClick={() => setWithdrawOpen(true)} icon={<ArrowUpFromLine className="h-4 w-4" />}>
                {t('wallet.withdraw')}
              </Button>
            </div>
            <div className="mt-4 flex flex-col gap-1.5 text-[11px] leading-relaxed text-muted">
              <p>{t('wallet.coinsHint')}</p>
              <p>{t('wallet.gemsHint')}</p>
            </div>
          </div>
        </TiltCard>

        {/* tabs */}
        <div className="sticky top-[calc(env(safe-area-inset-top)+60px)] z-20 -mx-4 bg-midnight px-4 py-3">
          <Segmented
            value={tab}
            onChange={setTab}
            items={[
              { value: 'history', label: t('wallet.history') },
              { value: 'purchases', label: t('wallet.purchases') },
            ]}
          />
          <AnimatePresence initial={false}>
            {tab === 'history' && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden pt-3">
                <Pills
                  value={currency}
                  onChange={setCurrency}
                  items={[
                    { value: 'all', label: t('extra.all') },
                    { value: 'coins', label: t('common.coins'), icon: <CoinIcon size={14} /> },
                    { value: 'gems', label: t('common.gems'), icon: <GemIcon size={14} /> },
                  ]}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {tab === 'history' &&
          (txs.isLoading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[68px]" />)}
            </div>
          ) : txs.isError ? (
            <ErrorState onRetry={() => void txs.refetch()} />
          ) : groups.length === 0 ? (
            <EmptyState icon={<WalletIcon className="h-8 w-8 text-violet" />} title={t('wallet.empty')} action={<Button size="sm" variant="soft" onClick={() => setRechargeOpen(true)}>{t('wallet.recharge')}</Button>} />
          ) : (
            groups.map(([day, list]) => (
              <section key={day} className="mb-5">
                <h3 className="mb-2 px-1 text-[12px] font-bold uppercase tracking-wide text-muted">{day === today ? t('common.today') : new Date(list[0].created_at).toLocaleDateString(i18n.language === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</h3>
                <div className="flex flex-col gap-2">
                  {list.map((tx, i) => {
                    const meta = TX_META[tx.type] ?? { icon: Sparkles, color: '#A9A2B8' };
                    const Icon = meta.icon;
                    const positive = tx.amount > 0;
                    return (
                      <motion.div key={tx.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }} className="flex items-center gap-3 rounded-2xl border border-line/60 bg-card/70 px-3 py-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${meta.color}22`, color: meta.color }}>
                          <Icon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-bold">{t(`extra.tx.${tx.type}`, { defaultValue: t('extra.tx.other') })}</p>
                          <p className="truncate text-[11px] text-muted">{tx.description || tx.reference_type} · {timeAgo(tx.created_at, i18n.language as 'en' | 'ar')}</p>
                        </div>
                        <div className="text-end">
                          <p className={cn('text-[15px] font-black tabular', positive ? 'text-success' : 'text-ink')}>{positive ? '+' : '−'}{num(Math.abs(tx.amount))}</p>
                          <p className="flex items-center justify-end gap-1 text-[10px] text-muted">
                            {tx.currency === 'coins' ? <CoinIcon size={10} /> : <GemIcon size={10} />}
                            {num(tx.balance_after)}
                          </p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </section>
            ))
          ))}

        {tab === 'purchases' &&
          (purchases.isLoading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[64px]" />)}
            </div>
          ) : (purchases.data ?? []).length === 0 ? (
            <EmptyState icon={<ShoppingCart className="h-8 w-8 text-violet" />} title={t('wallet.empty')} hint={t('wallet.purchaseNote')} />
          ) : (
            <div className="flex flex-col gap-2">
              {purchases.data!.map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-line/60 bg-card/70 px-3 py-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold">{p.kind === 'vip' ? <Crown className="h-5 w-5" /> : <CoinIcon size={20} />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold">{p.kind === 'vip' ? t('profile.vip') : t('wallet.recharge')}</p>
                    <p className="text-[11px] text-muted">{timeAgo(p.created_at, i18n.language as 'en' | 'ar')} · {p.provider}</p>
                  </div>
                  <div className="text-end">
                    <p className="text-[14px] font-black tabular">{p.amountUsd !== null ? usd(p.amountUsd) : '—'}</p>
                    <Chip color={p.status === 'completed' ? '#39C98A' : '#F5C45E'}>{p.status === 'completed' ? t('common.done') : t('wallet.pending')}</Chip>
                  </div>
                </div>
              ))}
            </div>
          ))}
        {tab === 'purchases' && purchases.data && <p className="mt-3 text-center text-[11px] text-muted">{t('wallet.purchaseNote')}</p>}
      </div>

      {/* ----------------------------- recharge ----------------------------- */}
      <Sheet open={rechargeOpen} onClose={() => setRechargeOpen(false)} title={t('wallet.packages')} subtitle={t('wallet.payment')}>
        <div className="grid grid-cols-2 gap-3">
          {packages.map((p, i) => {
            const active = selected === p.id;
            return (
              <motion.button
                key={p.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  setSelected(p.id);
                  sfx.toggle();
                }}
                className={cn('relative flex flex-col items-center gap-1 rounded-3xl border p-3 pt-4 text-center transition', active ? 'border-gold bg-gradient-to-b from-gold/20 to-transparent shadow-glow-gold' : 'border-line bg-night/60')}
              >
                {p.isPromo && <span className="absolute -top-2.5 rounded-full bg-gradient-to-r from-gold to-gold-2 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#2a1d05]">{t('wallet.bestValue')}</span>}
                <CoinIcon size={34} />
                <span className="text-[18px] font-black tabular leading-tight">{num(p.coins)}</span>
                {p.bonusCoins > 0 && <span className="text-[11px] font-bold text-success">{t('wallet.bonus', { n: num(p.bonusCoins) })}</span>}
                <span className="mt-1 w-full rounded-xl bg-white/6 py-1.5 text-[14px] font-bold tabular">{usd(p.priceUsd)}</span>
              </motion.button>
            );
          })}
        </div>

        <p className="mb-2 mt-5 text-[12px] font-semibold text-muted">{t('wallet.payment')}</p>
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3 rounded-2xl border border-success/40 bg-success/10 px-3 py-2.5 text-[13px] font-semibold">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-success text-[#06281a]"><Check className="h-3.5 w-3.5" /></span>
            {t('wallet.payMock')}
          </div>
          {['payApple', 'payGoogle'].map((k) => (
            <div key={k} className="flex items-center gap-3 rounded-2xl border border-line bg-night/50 px-3 py-2.5 text-[13px] font-semibold text-muted">
              <Lock className="h-4 w-4" />
              {t(`wallet.${k}`)}
              <Chip className="ms-auto">{t('common.comingSoon')}</Chip>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted/80">{t('extra.storeSoon')}</p>

        <Button variant="gold" size="lg" full className="mt-4" loading={buying} disabled={!selected} onClick={() => void buy()} icon={<Lock className="h-4 w-4" />}>
          {t('wallet.confirm')}
        </Button>
      </Sheet>

      <Dialog open={successOpen} onClose={() => setSuccessOpen(false)}>
        <div className="flex flex-col items-center pb-1 text-center">
          <div className="relative h-[210px] w-[240px]">
            <CharacterPortrait guideKey={me?.guideKey} anim="celebrate" reduced={reduce} units={4} centerY={1.65} />
            <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.25 }} className="absolute end-6 top-6">
              <CoinIcon size={44} />
            </motion.span>
          </div>
          <h3 className="text-[20px] font-black text-gradient-gold">{t('wallet.success')}</h3>
          <p className="mt-1 text-[13px] text-muted">{t('wallet.successBody', { coins: num(bought?.totalCoins ?? 0) })}</p>
          <Button full className="mt-5" onClick={() => setSuccessOpen(false)}>{t('common.done')}</Button>
        </div>
      </Dialog>

      {/* ----------------------------- withdraw ----------------------------- */}
      <WithdrawSheet open={withdrawOpen} onClose={() => setWithdrawOpen(false)} gems={gems} minGems={config?.platform.minWithdrawGems ?? 0} history={withdrawals.data ?? []} />
    </div>
  );
}

function CurrencyRefreshButton({ onClick }: { onClick: () => void }) {
  return (
    <motion.button whileTap={{ rotate: 180, scale: 0.9 }} onClick={onClick} className="grid h-10 w-10 place-items-center rounded-full bg-white/6 border border-white/5" aria-label="refresh">
      <Sparkles className="h-4 w-4 text-gold" />
    </motion.button>
  );
}

function WithdrawSheet({ open, onClose, gems, minGems, history }: { open: boolean; onClose: () => void; gems: number; minGems: number; history: Withdrawal[] }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const toast = useAppStore((s) => s.toast);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Method>('bank');
  const [account, setAccount] = useState('');
  const [sending, setSending] = useState(false);
  const pending = history.filter((h) => h.status === 'pending').reduce((s, h) => s + h.amount_gems, 0);
  const available = Math.max(0, gems - pending);
  const value = Number(amount) || 0;

  const submit = async () => {
    setSending(true);
    try {
      await post('/wallet/withdraw', { amountGems: value, method, account: account.trim() });
      toast({ kind: 'success', title: t('wallet.submitted') });
      sfx.success();
      setAmount('');
      setAccount('');
      void refreshMe();
      qc.invalidateQueries({ queryKey: ['withdrawals'] });
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('wallet.withdraw')} subtitle={t('wallet.withdrawHint', { n: minGems })}>
      <div className="mb-4 flex items-center justify-between rounded-2xl border border-line bg-night/70 px-4 py-3">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-muted"><GemIcon size={16} />{t('wallet.balance')} · {num(gems)}</span>
        <span className="text-[13px] font-bold text-success">{t('extra.available')} · {num(available)}</span>
      </div>
      <Field label={t('wallet.withdraw')}>
        <Input type="number" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} leftIcon={<GemIcon size={16} />} placeholder={String(Math.max(minGems, 0))} />
        <div className="mt-2 flex gap-2">
          {[{ label: 'MIN', v: minGems }, { label: '½', v: Math.floor(available / 2) }, { label: 'MAX', v: available }].map((o) => (
            <button key={o.label} onClick={() => setAmount(String(Math.max(0, o.v)))} className="h-8 rounded-full border border-line bg-night/70 px-3 text-[12px] font-semibold text-ink/85 hover:border-brand/60">
              {o.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t('wallet.method')} className="mt-4">
        <div className="grid grid-cols-2 gap-2">
          {(['bank', 'paypal', 'crypto', 'mobile'] as Method[]).map((m) => (
            <button key={m} onClick={() => setMethod(m)} className={cn('rounded-2xl border px-3 py-2.5 text-start text-[13px] font-semibold transition', method === m ? 'border-brand bg-brand/15 text-ink' : 'border-line text-muted')}>
              <ArrowDownToLine className={cn('mb-1 h-4 w-4', method === m ? 'text-violet' : 'text-muted')} />
              {t(`extra.methods.${m}`)}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t('wallet.account')} className="mt-4">
        <Input value={account} onChange={(e) => setAccount(e.target.value)} placeholder="IBAN / email / wallet address" maxLength={120} />
      </Field>
      <Button variant="aqua" size="lg" full className="mt-4" loading={sending} disabled={value < minGems || value > available || account.trim().length < 3} onClick={() => void submit()} icon={<ArrowUpFromLine className="h-4 w-4" />}>
        {t('wallet.submit')}
      </Button>

      {history.length > 0 && (
        <div className="mt-5">
          <h4 className="mb-2 text-[13px] font-bold">{t('extra.withdrawals')}</h4>
          <div className="flex flex-col gap-1.5">
            {history.map((h) => (
              <div key={h.id} className="flex items-center gap-3 rounded-2xl border border-line/60 bg-card/70 px-3 py-2">
                <GemIcon size={20} />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-bold tabular">{num(h.amount_gems)}</p>
                  <p className="truncate text-[11px] text-muted">{t(`extra.methods.${h.method as Method}`, { defaultValue: h.method })} · {timeAgo(h.created_at, i18n.language as 'en' | 'ar')}</p>
                </div>
                <Chip color={h.status === 'approved' ? '#39C98A' : h.status === 'rejected' ? '#F06472' : '#F5C45E'}>
                  {h.status === 'approved' ? t('extra.approved') : h.status === 'rejected' ? t('extra.rejected') : t('wallet.pending')}
                </Chip>
              </div>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}
