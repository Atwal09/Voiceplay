import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Crown, Check, Sparkles, BadgeCheck, Zap, Lock, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Overlays';
import { PageHeader, CoinIcon, Skeleton, ErrorState, Chip } from '@/components/ui/Primitives';
import { TiltCard } from '@/components/art/Artwork';
import { Avatar, VipBadge } from '@/components/ui/Avatar';
import { CharacterPortrait } from '@/components/three/character/AnimatedCharacter';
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

const LEVEL_COLORS: Record<number, string> = { 1: '#C9D1E3', 2: '#F5C45E', 3: '#27D8E8', 4: '#B66AFF' };

const colorOf = (plan: { level: number; badge_color: string }) => plan.badge_color || LEVEL_COLORS[plan.level] || '#B66AFF';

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
  const activeColor = active ? colorOf(active) : '#923BFF';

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
    <div className="absolute inset-0 overflow-y-auto no-scrollbar">
      <PageHeader title={t('vip.title')} subtitle={t('vip.subtitle')} />

      <div className="mx-auto w-full max-w-[480px] px-4 pb-10">
        {/* membership card */}
        <TiltCard className="overflow-hidden rounded-[28px] border border-white/10 p-5 shadow-card" maxTilt={6}>
          <div className="absolute inset-0 bg-gradient-to-br from-[#3a2a6e] via-[#241a45] to-[#151027]" />
          <div className="pointer-events-none absolute -top-10 end-[-30px] h-40 w-40 rounded-full blur-3xl" style={{ background: `${activeColor}55` }} />
          <div className="relative flex items-center gap-4">
            <div className="relative h-[96px] w-[150px] shrink-0">
              <CharacterPortrait guideKey={me?.guideKey} anim={active ? 'celebrate' : 'idle'} reduced={reduce} units={3.4} centerY={1.5} scale={0.95} dpr={[1, 1.25]} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t('vip.current')}</p>
              {active ? (
                <>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="text-[22px] font-black leading-tight" style={{ color: activeColor }}>{active.plan_name}</span>
                    <VipBadge level={active.level} size={18} />
                  </div>
                  <p className="mt-1 text-[12px] text-muted">{t('vip.expires', { date: new Date(active.expires_at).toLocaleDateString(i18n.language === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) })}</p>
                  <Chip color={activeColor} className="mt-2">{t('extra.daysLeft', { n: daysLeft(active.expires_at) })}</Chip>
                </>
              ) : (
                <p className="mt-1 text-[16px] font-bold leading-snug">{t('vip.notMember')}</p>
              )}
            </div>
          </div>
          {!active && (
            <Button variant="gold" full className="relative mt-4" onClick={() => setConfirm(list[0] ?? null)} disabled={!list.length} icon={<Crown className="h-4 w-4" />}>
              {t('extra.choosePlan')}
            </Button>
          )}
        </TiltCard>

        {/* privilege preview */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <PreviewTile label={t('vip.frame')}>
            <span className="rounded-full p-[3px]" style={{ background: `linear-gradient(135deg, ${activeColor}, ${activeColor}66)`, boxShadow: `0 0 16px -2px ${activeColor}` }}>
              <Avatar src={me?.avatarUrl} name={me?.nickname} size={46} />
            </span>
          </PreviewTile>
          <PreviewTile label={t('vip.badge')}>
            <VipBadge level={active?.level ?? 2} size={26} />
          </PreviewTile>
          <PreviewTile label={t('vip.entry')}>
            <span className="relative grid h-11 w-11 place-items-center rounded-full" style={{ background: `${activeColor}26` }}>
              <Zap className="h-5 w-5" style={{ color: activeColor }} />
              {!reduce && <span className="absolute inset-0 rounded-full border-2 animate-pulse-ring" style={{ borderColor: activeColor }} />}
            </span>
          </PreviewTile>
        </div>

        {/* plans */}
        <h2 className="mb-2 mt-6 text-[15px] font-extrabold">{t('extra.choosePlan')}</h2>
        {plans.isLoading && !config ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[150px]" />)}
          </div>
        ) : plans.isError && !config ? (
          <ErrorState onRetry={() => void plans.refetch()} />
        ) : (
          <div className="flex flex-col gap-3">
            {list.map((p, i) => {
              const color = colorOf(p);
              const isCurrent = !!active && active.level === p.level;
              return (
                <motion.div key={p.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}>
                  <TiltCard className={cn('rounded-[26px] border bg-card/80 p-4', isCurrent ? 'bg-gradient-to-b from-white/6 to-transparent' : 'border-line/60')} maxTilt={4} glare={false}>
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-1 rounded-t-[26px]" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
                    <div className="flex items-start gap-3">
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ background: `${color}22`, color, boxShadow: `0 0 20px -6px ${color}` }}>
                        <Crown className="h-6 w-6" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-[18px] font-black" style={{ color }}>{p.name}</h3>
                          {isCurrent && <Chip color={color}>{t('vip.current')}</Chip>}
                        </div>
                        <p className="mt-0.5 text-[12px] text-muted">{t('vip.days', { n: p.duration_days })}</p>
                      </div>
                      <div className="text-end">
                        <p className="flex items-center justify-end gap-1 text-[16px] font-black tabular"><CoinIcon size={16} />{num(p.price_coins)}</p>
                        <p className="text-[10px] text-muted">{t('common.coins')}</p>
                      </div>
                    </div>
                    {p.perks.length > 0 && (
                      <ul className="mt-3 grid grid-cols-1 gap-1.5">
                        {p.perks.slice(0, 6).map((perk) => (
                          <li key={perk} className="flex items-center gap-2 text-[12px] text-ink/85">
                            <Check className="h-3.5 w-3.5 shrink-0" style={{ color }} />
                            <span className="min-w-0 truncate">{perk}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <Button
                      full
                      className="mt-4"
                      variant={isCurrent ? 'secondary' : 'primary'}
                      onClick={() => setConfirm(p)}
                      icon={isCurrent ? <Sparkles className="h-4 w-4" /> : <Crown className="h-4 w-4" />}
                    >
                      {isCurrent ? t('vip.renew') : t('vip.purchase', { plan: p.name })}
                    </Button>
                  </TiltCard>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* history */}
        {mine.data && mine.data.history.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-2 text-[15px] font-extrabold">{t('wallet.history')}</h2>
            <div className="flex flex-col gap-1.5">
              {mine.data.history.slice(0, 8).map((h) => (
                <div key={h.id} className="flex items-center gap-3 rounded-2xl border border-line/60 bg-card/70 px-3 py-2.5">
                  <BadgeCheck className="h-5 w-5 shrink-0" style={{ color: LEVEL_COLORS[h.level] ?? '#B66AFF' }} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold">{h.plan_name}</p>
                    <p className="text-[11px] text-muted" dir="ltr">
                      {new Date(h.starts_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} → {new Date(h.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  <Chip>{t('vip.days', { n: Math.round((new Date(h.expires_at).getTime() - new Date(h.starts_at).getTime()) / 86_400_000) })}</Chip>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* confirm */}
      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title={t('extra.confirmPurchase')}>
        {confirm && (
          <div>
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-night/70 p-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl" style={{ background: `${colorOf(confirm)}22`, color: colorOf(confirm) }}>
                <Crown className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-black">{confirm.name}</p>
                <p className="text-[12px] text-muted">{t('vip.days', { n: confirm.duration_days })}</p>
              </div>
              <p className="flex items-center gap-1 text-[16px] font-black tabular"><CoinIcon size={16} />{num(confirm.price_coins)}</p>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-white/4 px-4 py-2.5 text-[13px]">
              <span className="text-muted">{t('extra.yourBalance')}</span>
              <span className="flex items-center gap-1 font-bold tabular"><CoinIcon size={14} />{num(me?.coins ?? 0)}</span>
            </div>
            {affordable ? (
              <Button variant="gold" full className="mt-4" loading={buying} onClick={() => void buy()} icon={<Lock className="h-4 w-4" />}>
                {t('wallet.confirm')}
              </Button>
            ) : (
              <div className="mt-4">
                <p className="text-center text-[13px] font-semibold text-danger">{t('extra.notEnoughCoins', { n: num(confirm.price_coins - (me?.coins ?? 0)) })}</p>
                <Button variant="secondary" full className="mt-3" onClick={() => { setConfirm(null); navigate('/app/wallet'); }} icon={<Wallet className="h-4 w-4" />}>
                  {t('extra.goToWallet')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Dialog>

      {/* success */}
      <Dialog open={!!success} onClose={() => setSuccess(null)}>
        <div className="flex flex-col items-center pb-1 text-center">
          <div className="relative h-[210px] w-[240px]">
            <CharacterPortrait guideKey={me?.guideKey} anim="celebrate" reduced={reduce} units={4} centerY={1.65} />
            <AnimatePresence>
              {!reduce && (
                <motion.span key="crown" initial={{ y: 40, opacity: 0, scale: 0.4 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 240, damping: 13, delay: 0.3 }} className="absolute left-1/2 top-2 -translate-x-1/2">
                  <Crown className="h-10 w-10 text-gold" fill="#F5C45E" />
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <h3 className="text-[20px] font-black text-gradient-gold">{t('vip.success', { level: success?.level ?? '' })}</h3>
          <p className="mt-1 text-[13px] text-muted">{t('vip.successBody', { plan: success?.name ?? '' })}</p>
          <Button variant="gold" full className="mt-5" onClick={() => setSuccess(null)}>{t('common.done')}</Button>
        </div>
      </Dialog>
    </div>
  );
}

function PreviewTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-line/60 bg-card/70 px-2 py-3">
      {children}
      <span className="text-[11px] font-semibold text-muted">{label}</span>
    </div>
  );
}
