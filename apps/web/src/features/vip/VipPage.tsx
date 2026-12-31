import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Crown, Check, Sparkles, BadgeCheck, Zap, Lock, Wallet, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Overlays';
import { PageHeader, CoinIcon, Skeleton, ErrorState, Chip } from '@/components/ui/Primitives';
import { Avatar, VipBadge } from '@/components/ui/Avatar';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { get, post, ApiError } from '@/lib/api';
import { cn, num } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { VipPlan } from '@/lib/types';

interface VipSubscription {
  id: string;
  level: number;
  starts_at: string;
  expires_at: string;
  plan_name: string;
  badge_color: string;
  frame_color: string;
  perks: string[];
}

interface VipMe {
  active: VipSubscription | null;
  history: Array<{ id: string; level: number; plan_name: string; price: string; starts_at: string; expires_at: string; created_at: string }>;
}

interface TierStyle {
  accent: string;
  bg: string;
  border: string;
  iconBg: string;
  btn: string;
}

const TIER_STYLES: Record<number, TierStyle> = {
  1: {
    accent: '#64748b',
    bg: 'linear-gradient(135deg, #ffffff 0%, #f4f6f9 100%)',
    border: '#d6dde6',
    iconBg: 'linear-gradient(135deg, #94a3b8 0%, #64748b 100%)',
    btn: 'linear-gradient(135deg, #64748b 0%, #475569 100%)',
  },
  2: {
    accent: '#a97926',
    bg: 'linear-gradient(135deg, #fffdf7 0%, #faedd0 100%)',
    border: '#e5cb8f',
    iconBg: 'linear-gradient(135deg, #e7be62 0%, #b98a3c 100%)',
    btn: 'linear-gradient(135deg, #d8a645 0%, #a97926 100%)',
  },
  3: {
    accent: '#24756f',
    bg: 'linear-gradient(135deg, #f8fffe 0%, #dff3f1 100%)',
    border: '#a9d9d4',
    iconBg: 'linear-gradient(135deg, #40aba3 0%, #24756f 100%)',
    btn: 'linear-gradient(135deg, #2f8a83 0%, #1e625e 100%)',
  },
  4: {
    accent: '#7a5230',
    bg: 'linear-gradient(135deg, #fffaf4 0%, #f1dfc8 100%)',
    border: '#d9b995',
    iconBg: 'linear-gradient(135deg, #b5854f 0%, #7a5230 100%)',
    btn: 'linear-gradient(135deg, #9c6f3e 0%, #734c26 100%)',
  },
};

const getTier = (level: number): TierStyle => TIER_STYLES[level] ?? TIER_STYLES[2];
const daysLeft = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));

export default function VipPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const reduce = useAppStore((s) => s.reducedMotion);
  const toast = useAppStore((s) => s.toast);
  const { data: config } = useConfig();

  const [confirm, setConfirm] = useState<VipPlan | null>(null);
  const [buying, setBuying] = useState(false);
  const [success, setSuccess] = useState<{ level: number; name: string } | null>(null);

  const plans = useQuery({ queryKey: ['vip-plans'], queryFn: () => get<VipPlan[]>('/vip/plans') });
  const mine = useQuery({ queryKey: ['vip-me'], queryFn: () => get<VipMe>('/vip/me') });
  const active = mine.data?.active ?? null;
  const list = plans.data ?? config?.vipPlans ?? [];
  const activeTier = getTier(active?.level ?? 2);

  const buy = async () => {
    if (!confirm) return;
    setBuying(true);
    try {
      const res = await post<{ level: number; name: string }>('/vip/purchase', { planId: confirm.id });
      sfx.levelUp();
      setSuccess(res);
      setConfirm(null);
      void refreshMe();
      qc.invalidateQueries({ queryKey: ['vip-me'] });
      qc.invalidateQueries({ queryKey: ['wallet'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['me'] });
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
    } finally {
      setBuying(false);
    }
  };

  const affordable = !!confirm && (me?.coins ?? 0) >= confirm.price_coins;

  return (
    <div className="absolute inset-0 overflow-y-auto bg-midnight no-scrollbar">
      <PageHeader title={t('vip.title')} subtitle={t('vip.subtitle')} />

      <div className="mx-auto w-full max-w-[480px] px-4 pb-10 pt-2">
        {/* Warm royal membership hero card */}
        <div
          className="relative overflow-hidden rounded-[26px] border p-5 shadow-card"
          style={{
            background: 'linear-gradient(135deg, #fffcf4 0%, #f7e9cb 55%, #edd4a6 100%)',
            borderColor: '#e2c588',
          }}
        >
          <Crown className="pointer-events-none absolute -bottom-5 -end-5 h-32 w-32 rotate-[-14deg] text-[#b98a3c]/12" strokeWidth={1.5} />

          <div className="relative flex items-center gap-3.5">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#e7be62] to-[#b98a3c] text-white shadow-[0_10px_24px_-8px_rgba(185,138,60,0.65)] ring-2 ring-white/70">
              <Crown className="h-7 w-7" fill="currentColor" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#8c6724]">{t('vip.current')}</p>
              {active ? (
                <>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="text-[22px] font-black leading-tight text-ink">{active.plan_name}</span>
                    <VipBadge level={active.level} size={16} />
                  </div>
                  <p className="mt-0.5 text-[11.5px] font-medium text-[#6f5732]">
                    {t('vip.expires', {
                      date: new Date(active.expires_at).toLocaleDateString(i18n.language === 'ar' ? 'ar-EG' : 'en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      }),
                    })}
                  </p>
                </>
              ) : (
                <p className="mt-0.5 text-[17px] font-black leading-snug text-ink">{t('vip.notMember')}</p>
              )}
            </div>
          </div>

          <div className="relative mt-4 flex items-center justify-between gap-2 border-t border-[#d8bc82]/55 pt-3">
            <button
              type="button"
              onClick={() => navigate('/app/wallet')}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-[12px] font-extrabold text-ink shadow-sm tabular"
            >
              <CoinIcon size={15} />
              {num(me?.coins ?? 0)}
            </button>
            {active ? (
              <Chip color={activeTier.accent}>{t('extra.daysLeft', { n: daysLeft(active.expires_at) })}</Chip>
            ) : (
              <Button
                size="sm"
                variant="gold"
                onClick={() => setConfirm(list[0] ?? null)}
                disabled={!list.length}
                icon={<Crown className="h-3.5 w-3.5" />}
              >
                {t('extra.choosePlan')}
              </Button>
            )}
          </div>
        </div>

        {/* Privilege preview */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <PreviewTile label={t('vip.frame')}>
            <span
              className="rounded-full p-[3px]"
              style={{
                background: activeTier.iconBg,
                boxShadow: `0 6px 16px -6px ${activeTier.accent}`,
              }}
            >
              <Avatar src={me?.avatarUrl} name={me?.nickname} size={42} />
            </span>
          </PreviewTile>
          <PreviewTile label={t('vip.badge')}>
            <div className="grid h-12 place-items-center">
              <VipBadge level={active?.level ?? 2} size={24} />
            </div>
          </PreviewTile>
          <PreviewTile label={t('vip.entry')}>
            <span
              className="relative grid h-11 w-11 place-items-center rounded-full text-white shadow-sm"
              style={{ background: activeTier.iconBg }}
            >
              <Zap className="h-5 w-5" />
              {!reduce && <span className="absolute inset-0 rounded-full border-2 animate-pulse-ring" style={{ borderColor: activeTier.accent }} />}
            </span>
          </PreviewTile>
        </div>

        {/* Plans */}
        <div className="mb-3 mt-6 flex items-center justify-between">
          <h2 className="text-[15px] font-extrabold text-ink">{t('extra.choosePlan')}</h2>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-success" />
            Instant activation
          </span>
        </div>

        {plans.isLoading && !config ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[168px] rounded-[24px]" />)}
          </div>
        ) : plans.isError && !config ? (
          <ErrorState onRetry={() => void plans.refetch()} />
        ) : (
          <div className="flex flex-col gap-3">
            {list.map((p, i) => {
              const tier = getTier(p.level);
              const isCurrent = !!active && active.level === p.level;
              return (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06 }}
                  className="overflow-hidden rounded-[24px] border p-4 shadow-card"
                  style={{ background: tier.bg, borderColor: tier.border }}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-md"
                      style={{ background: tier.iconBg }}
                    >
                      <Crown className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[17px] font-black leading-tight text-ink">{p.name}</h3>
                        {isCurrent && <Chip color={tier.accent}>{t('vip.current')}</Chip>}
                      </div>
                      <p className="mt-0.5 text-[11.5px] font-semibold text-muted">{t('vip.days', { n: p.duration_days })}</p>
                    </div>
                    <div className="rounded-xl border border-white/80 bg-white/80 px-2.5 py-1.5 text-end shadow-sm">
                      <p className="flex items-center justify-end gap-1 text-[15px] font-black leading-none text-ink tabular">
                        <CoinIcon size={15} />
                        {num(p.price_coins)}
                      </p>
                      <p className="mt-0.5 text-[9.5px] font-semibold text-muted">{t('common.coins')}</p>
                    </div>
                  </div>

                  {p.perks.length > 0 && (
                    <>
                      <hr className="my-3 border-0 border-t border-black/8" />
                      <ul className="grid grid-cols-1 gap-1.5">
                        {p.perks.slice(0, 6).map((perk) => (
                          <li key={perk} className="flex items-center gap-2 text-[12px] font-medium text-ink/85">
                            <span
                              className="grid h-4 w-4 shrink-0 place-items-center rounded-full text-white"
                              style={{ background: tier.accent }}
                            >
                              <Check className="h-2.5 w-2.5" strokeWidth={3.5} />
                            </span>
                            <span className="min-w-0 truncate">{perk}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setConfirm(p)}
                    className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-[13px] font-extrabold text-white shadow-md"
                    style={{ background: tier.btn }}
                  >
                    {isCurrent ? <Sparkles className="h-4 w-4" /> : <Crown className="h-4 w-4" />}
                    {isCurrent ? t('vip.renew') : t('vip.purchase', { plan: p.name })}
                  </motion.button>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* History */}
        {mine.data && mine.data.history.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-2.5 text-[15px] font-extrabold text-ink">{t('wallet.history')}</h2>
            <div className="overflow-hidden rounded-[22px] border border-line bg-card shadow-card">
              {mine.data.history.slice(0, 8).map((h, i) => {
                const tier = getTier(h.level);
                return (
                  <div
                    key={h.id}
                    className={cn('flex items-center gap-3 px-3.5 py-3', i > 0 && 'border-t border-line/80')}
                  >
                    <span
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white"
                      style={{ background: tier.iconBg }}
                    >
                      <BadgeCheck className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-bold text-ink">{h.plan_name}</p>
                      <p className="text-[11px] text-muted" dir="ltr">
                        {new Date(h.starts_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} → {new Date(h.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                    <Chip color={tier.accent}>
                      {t('vip.days', { n: Math.round((new Date(h.expires_at).getTime() - new Date(h.starts_at).getTime()) / 86_400_000) })}
                    </Chip>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Confirm dialog */}
      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title={t('extra.confirmPurchase')}>
        {confirm && (
          <div>
            <div
              className="flex items-center gap-3 rounded-2xl border p-3"
              style={{ background: getTier(confirm.level).bg, borderColor: getTier(confirm.level).border }}
            >
              <span
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"
                style={{ background: getTier(confirm.level).iconBg }}
              >
                <Crown className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-black text-ink">{confirm.name}</p>
                <p className="text-[12px] text-muted">{t('vip.days', { n: confirm.duration_days })}</p>
              </div>
              <p className="flex items-center gap-1 text-[16px] font-black text-ink tabular">
                <CoinIcon size={16} />
                {num(confirm.price_coins)}
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-2xl border border-line bg-night px-4 py-2.5 text-[13px]">
              <span className="font-medium text-muted">{t('extra.yourBalance')}</span>
              <span className="flex items-center gap-1 font-extrabold text-ink tabular">
                <CoinIcon size={14} />
                {num(me?.coins ?? 0)}
              </span>
            </div>
            {affordable ? (
              <Button variant="gold" full className="mt-4" loading={buying} onClick={() => void buy()} icon={<Lock className="h-4 w-4" />}>
                {t('wallet.confirm')}
              </Button>
            ) : (
              <div className="mt-4">
                <p className="text-center text-[13px] font-semibold text-danger">
                  {t('extra.notEnoughCoins', { n: num(confirm.price_coins - (me?.coins ?? 0)) })}
                </p>
                <Button variant="secondary" full className="mt-3" onClick={() => { setConfirm(null); navigate('/app/wallet'); }} icon={<Wallet className="h-4 w-4" />}>
                  {t('extra.goToWallet')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Dialog>

      {/* Success dialog */}
      <Dialog open={!!success} onClose={() => setSuccess(null)}>
        <div className="flex flex-col items-center py-2 text-center">
          <motion.div
            initial={{ scale: 0.5, rotate: -15 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            className="grid h-20 w-20 place-items-center rounded-[24px] bg-gradient-to-br from-[#e7be62] to-[#b98a3c] text-white shadow-[0_14px_30px_-8px_rgba(185,138,60,0.65)] ring-4 ring-[#faedd0]"
          >
            <Crown className="h-10 w-10" fill="currentColor" />
          </motion.div>
          <h3 className="mt-4 text-[22px] font-black text-gradient-gold">{t('vip.success', { level: success?.level ?? '' })}</h3>
          <p className="mt-1 text-[13px] text-muted">{t('vip.successBody', { plan: success?.name ?? '' })}</p>
          <Button variant="gold" full className="mt-5" onClick={() => setSuccess(null)}>{t('common.done')}</Button>
        </div>
      </Dialog>
    </div>
  );
}

function PreviewTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-line bg-card px-2 py-3 shadow-card">
      {children}
      <span className="text-[11px] font-bold text-muted">{label}</span>
    </div>
  );
}
