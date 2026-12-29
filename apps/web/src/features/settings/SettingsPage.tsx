import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Mail, Phone, ShieldCheck, KeyRound, LogOut, Users, Info, Smartphone, Eye, EyeOff, Ban as BanIcon, Building2, Check, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, OtpInput } from '@/components/ui/Input';
import { Dialog } from '@/components/ui/Overlays';
import { PageHeader, Segmented, Toggle, Chip, Skeleton } from '@/components/ui/Primitives';
import { Avatar } from '@/components/ui/Avatar';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { get, post, put, del, patch, ApiError } from '@/lib/api';
import { PRESET_COLORS, presetOf } from '@/lib/avatar';
import { DIAL_CODES } from '@/lib/countries';
import { googleSignIn, facebookSignIn } from '@/lib/social';
import { cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { GuideKey, Lang, Me } from '@/lib/types';

const APP_VERSION = '0.1.0';
const PROVIDERS = ['google', 'facebook'] as const;
type Provider = (typeof PROVIDERS)[number];

interface SessionRow {
  id: string;
  device_name: string | null;
  ip: string | null;
  created_at: string;
  expires_at: string;
  is_active: boolean;
  is_current: boolean;
}

type Confirm = 'logout' | 'logoutAll' | null;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-1.5 px-1 text-[12px] font-bold uppercase tracking-wide text-muted">{title}</h2>
      <div className="overflow-hidden rounded-3xl border border-line/60 bg-card/70">{children}</div>
    </section>
  );
}

interface RowProps {
  icon?: ReactNode;
  iconColor?: string;
  label: ReactNode;
  value?: ReactNode;
  chip?: ReactNode;
  onClick?: () => void;
  trailing?: ReactNode;
  last?: boolean;
}

function Row({ icon, iconColor = '#B66AFF', label, value, chip, onClick, trailing, last }: RowProps) {
  const inner = (
    <>
      {icon && (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${iconColor}22`, color: iconColor }}>
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold text-ink">{label}</span>
        {value && <span className="block truncate text-[12px] text-muted">{value}</span>}
      </span>
      {chip}
      {trailing ?? (onClick && <ChevronRight className="h-4 w-4 shrink-0 text-muted rtl:rotate-180" />)}
    </>
  );
  const cls = cn('flex w-full items-center gap-3 px-4 py-3 text-start', !last && 'border-b border-white/5');
  return onClick ? (
    <button onClick={onClick} className={cn(cls, 'transition active:bg-white/5')}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export default function SettingsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const logoutLocal = useAuthStore((s) => s.logoutLocal);
  const lang = useAppStore((s) => s.lang);
  const setLang = useAppStore((s) => s.setLang);
  const reducedMotion = useAppStore((s) => s.reducedMotion);
  const setReducedMotion = useAppStore((s) => s.setReducedMotion);
  const sfxEnabled = useAppStore((s) => s.sfxEnabled);
  const setSfx = useAppStore((s) => s.setSfx);
  const toast = useAppStore((s) => s.toast);
  const { data: config } = useConfig();

  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [linking, setLinking] = useState<Provider | null>(null);

  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => get<SessionRow[]>('/auth/sessions') });
  const others = (sessions.data ?? []).filter((s) => !s.is_current);

  const saveSettings = async (body: { privacy?: Partial<Me['privacy']>; settings?: Partial<Me['settings']> }) => {
    try {
      const res = await put<{ privacy: Me['privacy']; settings: Me['settings'] }>('/users/me/settings', body);
      useAuthStore.getState().patchUser({ privacy: res.privacy, settings: res.settings });
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
    }
  };

  const pickGuide = async (key: GuideKey) => {
    if (!me || me.guideKey === key) return;
    sfx.pop();
    try {
      const body: Record<string, unknown> = { guideKey: key };
      // Keep a preset avatar in sync with the companion character.
      if (presetOf(me.avatarUrl)) body.avatarUrl = `preset:${key}`;
      const updated = await patch<Me>('/users/me', body);
      useAuthStore.getState().setUser(updated);
      qc.invalidateQueries({ queryKey: ['user'] });
      toast({ kind: 'success', title: t('setup.guideChanged'), duration: 2200 });
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
    }
  };

  const link = async (provider: Provider) => {
    setLinking(provider);
    try {
      const token = provider === 'google' ? await googleSignIn() : await facebookSignIn();
      const res = await post<{ me: Me }>('/auth/link/social', { provider, token });
      useAuthStore.getState().setUser(res.me);
      sfx.success();
      toast({ kind: 'success', title: t('extra.linkSocial', { provider: provider === 'google' ? 'Google' : 'Facebook' }) });
    } catch (e) {
      toast({ kind: 'error', title: (e as Error).message });
    } finally {
      setLinking(null);
    }
  };

  const revoke = async (id: string) => {
    try {
      await del(`/auth/sessions/${id}`);
      qc.invalidateQueries({ queryKey: ['sessions'] });
      toast({ kind: 'info', title: t('settings.sessions') });
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
    }
  };

  const doLogout = async () => {
    setBusy(true);
    try {
      if (confirm === 'logoutAll') {
        await post('/auth/logout-all').catch(() => {});
        logoutLocal();
      } else {
        await logout();
      }
      navigate('/auth', { replace: true });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const privacyOptions = [
    { value: 'everyone' as const, label: t('settings.everyone') },
    { value: 'friends' as const, label: t('settings.friendsOnly') },
    { value: 'nobody' as const, label: t('settings.nobody') },
  ];

  return (
    <div className="absolute inset-0 overflow-y-auto no-scrollbar">
      <PageHeader title={t('settings.title')} />
      <div className="mx-auto w-full max-w-[480px] px-4 pb-10">
        {/* account */}
        <Section title={t('settings.account')}>
          <Row
            icon={me ? <Avatar src={me.avatarUrl} name={me.nickname} size={36} vipLevel={me.vip?.level ?? 0} /> : undefined}
            label={me?.nickname}
            value={me ? `@${me.username ?? '—'} · ${me.publicId}` : undefined}
            onClick={() => navigate('/app/profile/edit')}
          />
          <Row
            icon={<Mail className="h-4 w-4" />}
            iconColor="#27D8E8"
            label={t('extra.email')}
            value={me?.email ?? '—'}
            chip={me?.email ? <Chip color={me.emailVerified ? '#39C98A' : '#F5C45E'}>{me.emailVerified ? t('extra.verified') : t('extra.notVerified')}</Chip> : undefined}
            onClick={me?.email && !me.emailVerified ? () => setEmailOpen(true) : undefined}
          />
          <Row
            icon={<Phone className="h-4 w-4" />}
            iconColor="#39C98A"
            label={me?.phone ? t('extra.phone') : t('extra.addPhone')}
            value={me?.phone ?? undefined}
            chip={me?.phone ? <Chip color={me.phoneVerified ? '#39C98A' : '#F5C45E'}>{me.phoneVerified ? t('extra.verified') : t('extra.notVerified')}</Chip> : undefined}
            onClick={!me?.phoneVerified ? () => setPhoneOpen(true) : undefined}
          />
          <div className={cn('flex w-full items-center gap-3 px-4 py-3 text-start border-b border-white/5')}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#B66AFF]22 text-violet">
              <Link2 className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-ink">{t('settings.linked')}</span>
              <span className="block text-[12px] text-muted">
                {me?.identities.filter((i) => i !== 'email' && i !== 'phone').map((i) => (i === 'google' ? 'Google' : i === 'facebook' ? 'Facebook' : i)).join(' · ') || '—'}
              </span>
            </span>
            <span className="flex gap-1.5">
              {PROVIDERS.map((p) =>
                me?.identities.includes(p) ? (
                  <Chip key={p} color="#39C98A">
                    <Check className="h-3 w-3" />
                    {p === 'google' ? 'G' : 'f'}
                  </Chip>
                ) : (
                  <motion.button key={p} whileTap={{ scale: 0.92 }} disabled={!!linking} onClick={() => void link(p)} className="h-8 rounded-full border border-line bg-night/70 px-3 text-[12px] font-bold text-ink/85 disabled:opacity-50">
                    {linking === p ? '…' : p === 'google' ? 'Google' : 'Facebook'}
                  </motion.button>
                ),
              )}
            </span>
          </div>
        </Section>

        {/* preferences */}
        <Section title={t('settings.language')}>
          <div className="px-4 py-3">
            <Segmented<Lang>
              value={lang}
              onChange={(v) => {
                setLang(v, true);
                sfx.toggle();
              }}
              items={[
                { value: 'en', label: t('settings.english') },
                { value: 'ar', label: t('settings.arabic') },
              ]}
            />
          </div>
          <div className="px-4">
            <Toggle checked={reducedMotion} onChange={(v) => setReducedMotion(v)} label={t('settings.reducedMotion')} hint={t('settings.reducedMotionHint')} className="border-b border-white/5" />
            <Toggle checked={sfxEnabled} onChange={setSfx} label={t('settings.sound')} hint={t('settings.soundHint')} className="border-b border-white/5" />
            <Toggle
              checked={me?.settings.notifications !== false}
              onChange={(v) => void saveSettings({ settings: { notifications: v } })}
              label={t('settings.notificationPref')}
              className="[&]:py-3"
            />
          </div>
        </Section>

        {/* guide */}
        <Section title={t('settings.guide')}>
          <div className="hide-scrollbar-x flex gap-3 px-4 py-3">
            {(config?.guides ?? []).map((g) => {
              const active = me?.guideKey === g.key;
              return (
                <button key={g.key} onClick={() => void pickGuide(g.key)} className={cn('flex shrink-0 flex-col items-center gap-1 rounded-2xl border px-3 py-2 transition active:scale-95', active ? 'border-violet bg-brand/15' : 'border-line bg-night/60')}>
                  <span className="rounded-full p-0.5" style={{ background: PRESET_COLORS[g.key] ? `linear-gradient(135deg, ${PRESET_COLORS[g.key][0]}, ${PRESET_COLORS[g.key][1]})` : undefined }}>
                    <Avatar src={`preset:${g.key}`} name={g.name} size={40} />
                  </span>
                  <span className={cn('text-[11px] font-bold', active ? 'text-violet' : 'text-muted')}>{g.name}</span>
                </button>
              );
            })}
          </div>
        </Section>

        {/* privacy */}
        <Section title={t('settings.privacy')}>
          <div className="px-4 py-3">
            <p className="mb-2 text-[13px] font-semibold text-ink">{t('settings.onlineStatus')}</p>
            <Segmented value={me?.privacy.onlineStatus ?? 'everyone'} onChange={(v) => void saveSettings({ privacy: { onlineStatus: v } })} items={privacyOptions} size="sm" />
            <p className="mb-2 mt-4 text-[13px] font-semibold text-ink">{t('settings.lastSeen')}</p>
            <Segmented value={me?.privacy.lastSeen ?? 'everyone'} onChange={(v) => void saveSettings({ privacy: { lastSeen: v } })} items={privacyOptions} size="sm" />
          </div>
          <Row icon={<BanIcon className="h-4 w-4" />} iconColor="#F06472" label={t('settings.blocked')} onClick={() => navigate(`/app/u/${me?.publicId ?? ''}/blocked`)} last />
        </Section>

        {/* security */}
        <Section title={t('settings.security')}>
          {me?.hasPassword && <Row icon={<KeyRound className="h-4 w-4" />} label={t('settings.changePassword')} onClick={() => setPwOpen(true)} />}
          <div className={cn('px-4 py-3', others.length > 0 && 'border-b border-white/5')}>
            <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <ShieldCheck className="h-4 w-4 text-success" />
              {t('settings.sessions')}
            </p>
            {sessions.isLoading ? (
              <Skeleton className="mt-2 h-10" />
            ) : (
              <p className="mt-1 flex items-center gap-2 text-[12px] text-muted">
                <Smartphone className="h-3.5 w-3.5" />
                <span className="truncate">{sessions.data?.find((s) => s.is_current)?.device_name ?? navigator.userAgent.slice(0, 48)}</span>
                <Chip color="#39C98A">{t('settings.thisDevice')}</Chip>
              </p>
            )}
          </div>
          {sessions.isLoading && <Skeleton className="h-10" />}
          {sessions.data && others.length === 0 && !sessions.isLoading && (
            <p className="px-4 py-3 text-[12px] text-muted">{t('extra.noSessions')}</p>
          )}
          {others.map((s) => (
            <div key={s.id} className="flex items-center gap-3 border-b border-white/5 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-ink/90">{s.device_name || '—'}</p>
                <p className="truncate text-[11px] text-muted" dir="ltr">
                  {s.ip ?? ''} · {new Date(s.created_at).toLocaleDateString(i18n.language === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' })}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => void revoke(s.id)}>
                {t('extra.revoke')}
              </Button>
            </div>
          ))}
          <Row icon={<LogOut className="h-4 w-4" />} iconColor="#F5C45E" label={t('settings.logoutAll')} onClick={() => setConfirm('logoutAll')} last />
        </Section>

        {/* host centre */}
        <Section title={t('profile.hostCentre')}>
          <Row icon={<Building2 className="h-4 w-4" />} iconColor="#F5C45E" label={t('profile.hostCentreDesc')} chip={<Chip>{t('common.comingSoon')}</Chip>} last />
        </Section>

        {/* about */}
        <Section title={t('settings.about')}>
          <Row icon={<Info className="h-4 w-4" />} label="VoicePlay" value={t('extra.version', { v: APP_VERSION })} last />
        </Section>

        <Button variant="danger" full className="mt-5" onClick={() => setConfirm('logout')} icon={<LogOut className="h-4 w-4" />}>
          {t('settings.logout')}
        </Button>
      </div>

      {/* dialogs */}
      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title={confirm === 'logoutAll' ? t('settings.logoutAll') : t('settings.logout')}>
        <p className="text-[13px] leading-relaxed text-muted">{confirm === 'logoutAll' ? t('settings.logoutAllConfirm') : t('settings.logoutConfirm')}</p>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" full onClick={() => setConfirm(null)}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" full loading={busy} onClick={() => void doLogout()}>
            {t('common.confirm')}
          </Button>
        </div>
      </Dialog>

      <PasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} />
      <VerifyEmailDialog open={emailOpen} onClose={() => setEmailOpen(false)} />
      <PhoneDialog open={phoneOpen} onClose={() => setPhoneOpen(false)} phone={me?.phone ?? ''} />
    </div>
  );
}

/* ----------------------------- password ----------------------------- */
function PasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useAppStore((s) => s.toast);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setCurrent('');
      setNext('');
      setAgain('');
      setError(null);
    }
  }, [open]);

  const submit = async () => {
    if (next.length < 8) return setError(t('auth.passwordTooShort'));
    if (next.length > 15) return setError(t('auth.passwordTooLong'));
    if (!/[a-zA-Z]/.test(next)) return setError(t('auth.passwordNeedsLetter'));
    if (next !== again) return setError(t('auth.passwordsDiffer'));
    setSaving(true);
    try {
      await post('/auth/password', { currentPassword: current, newPassword: next });
      sfx.success();
      toast({ kind: 'success', title: t('settings.passwordChanged') });
      onClose();
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  const eye = (
    <button type="button" onClick={() => setShow((s) => !s)} className="text-muted">
      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );

  return (
    <Dialog open={open} onClose={onClose} title={t('settings.changePassword')}>
      <div className="flex flex-col gap-3">
        <Input type={show ? 'text' : 'password'} label={t('settings.currentPassword')} value={current} onChange={(e) => setCurrent(e.target.value)} rightSlot={eye} autoComplete="current-password" />
        <Input type={show ? 'text' : 'password'} label={t('settings.newPassword')} value={next} onChange={(e) => setNext(e.target.value)} maxLength={15} rightSlot={eye} hint={t('auth.passwordRule')} autoComplete="new-password" />
        <Input type={show ? 'text' : 'password'} label={t('auth.confirmPassword')} value={again} onChange={(e) => setAgain(e.target.value)} maxLength={15} rightSlot={eye} autoComplete="new-password" />
        <AnimatePresence>{error && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl bg-danger/12 px-3 py-2 text-[12px] font-medium text-danger">{error}</motion.p>}</AnimatePresence>
        <Button full loading={saving} onClick={() => void submit()} disabled={!current || next.length < 8}>
          {t('common.save')}
        </Button>
      </div>
    </Dialog>
  );
}

/* --------------------------- verify email --------------------------- */
function VerifyEmailDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const me = useAuthStore((s) => s.user);
  const toast = useAppStore((s) => s.toast);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const res = await post<{ verification?: { devCode?: string; resendAfter?: number } }>('/auth/resend-verification');
      if (res.verification?.devCode) toast({ kind: 'info', title: t('auth.devCode', { code: res.verification.devCode }), duration: 15000, icon: '🔑' });
      setResendIn(res.verification?.resendAfter ?? 60);
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (!open) {
      setCode('');
      setError(null);
      return;
    }
    void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || resendIn <= 0) return;
    const id = setInterval(() => setResendIn((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [open, resendIn]);

  const verify = async () => {
    if (code.length !== 6) return;
    try {
      await post('/auth/verify-email', { code });
      sfx.success();
      toast({ kind: 'success', title: t('extra.verified') });
      void refreshMe();
      onClose();
    } catch (e) {
      setError((e as ApiError).message);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={t('settings.verifyEmail')}>
      <p className="mb-4 text-[13px] leading-relaxed text-muted">{t('extra.sentCode', { destination: me?.email ?? '' })}</p>
      <OtpInput value={code} onChange={(v) => { setCode(v); setError(null); if (v.length === 6) void post('/auth/verify-email', { code: v }).then(() => { sfx.success(); toast({ kind: 'success', title: t('extra.verified') }); void refreshMe(); onClose(); }).catch((e: ApiError) => setError(e.message)); }} error={error} autoFocus />
      <div className="mt-5 flex flex-col gap-2">
        <Button full loading={sending} onClick={() => void verify()} disabled={code.length !== 6}>
          {t('auth.verifyNow')}
        </Button>
        <Button variant="ghost" full disabled={resendIn > 0 || sending} onClick={() => void send()}>
          {resendIn > 0 ? t('auth.resendIn', { s: resendIn }) : t('auth.resend')}
        </Button>
      </div>
    </Dialog>
  );
}

/* ----------------------------- add phone ----------------------------- */
function PhoneDialog({ open, onClose, phone }: { open: boolean; onClose: () => void; phone: string }) {
  const { t } = useTranslation();
  const setUser = useAuthStore((s) => s.setUser);
  const toast = useAppStore((s) => s.toast);
  const [dial, setDial] = useState(() => DIAL_CODES.find((c) => phone.startsWith(`+${c.dial}`))?.dial ?? DIAL_CODES[0].dial);
  const [national, setNational] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const full = `+${dial}${national.replace(/\D/g, '')}`;

  useEffect(() => {
    if (!open) {
      setCode('');
      setNational('');
      setStep('phone');
      setError(null);
    }
  }, [open]);

  const request = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await post<{ devCode?: string }>('/auth/link/phone/request', { phone: full });
      if (res.devCode) toast({ kind: 'info', title: t('auth.devCode', { code: res.devCode }), duration: 15000, icon: '🔑' });
      sfx.pop();
      setStep('code');
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (value: string) => {
    setBusy(true);
    try {
      const res = await post<{ me: Me }>('/auth/link/phone/verify', { phone: full, code: value });
      setUser(res.me);
      sfx.success();
      toast({ kind: 'success', title: t('extra.verified') });
      onClose();
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={step === 'phone' ? t('extra.addPhone') : t('auth.verifyPhone')}>
      {step === 'phone' ? (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] text-muted">{t('auth.enterPhone')}</p>
          <div className="flex gap-2" dir="ltr">
            <select value={dial} onChange={(e) => setDial(e.target.value)} className="h-12 rounded-2xl border border-line bg-night px-3 text-[15px] text-ink outline-none focus:border-brand">
              {DIAL_CODES.map((c) => (
                <option key={c.code} value={c.dial}>
                  {c.flag} +{c.dial}
                </option>
              ))}
            </select>
            <Input type="tel" inputMode="tel" value={national} onChange={(e) => { setNational(e.target.value.replace(/[^\d]/g, '').slice(0, 12)); setError(null); }} placeholder="10 1234 5678" autoComplete="tel" error={error} className="flex-1" />
          </div>
          <Button full loading={busy} disabled={national.length < 6} onClick={() => void request()}>
            {t('auth.sendCode')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-center text-[13px] text-muted">{t('auth.otpSent', { phone: full })}</p>
          <OtpInput value={code} onChange={(v) => { setCode(v); setError(null); if (v.length === 6) void confirm(v); }} error={error} autoFocus />
          <Button full loading={busy} disabled={code.length !== 6} onClick={() => void confirm(code)}>
            {t('common.confirm')}
          </Button>
          <Button variant="ghost" full onClick={() => setStep('phone')}>
            {t('common.back')}
          </Button>
        </div>
      )}
    </Dialog>
  );
}
