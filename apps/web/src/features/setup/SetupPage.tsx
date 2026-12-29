import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Camera, Check, X, Sparkles, ArrowRight, UserRound, Calendar, Globe, MapPin, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Textarea, Field } from '@/components/ui/Input';
import { Segmented, ProgressBar } from '@/components/ui/Primitives';
import { Avatar } from '@/components/ui/Avatar';
import { STATIC_AVATARS, StaticAvatar, staticAvatarId } from '@/components/ui/StaticAvatar';
import { AmbientBackground } from '@/components/layout/AmbientBackground';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { patch, post, get, ApiError } from '@/lib/api';
import { COUNTRIES } from '@/lib/countries';
import { cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { Me } from '@/lib/types';

const STEPS = ['identity', 'personal', 'location', 'review'] as const;
type Step = (typeof STEPS)[number];

function suggestUsername(seed?: string | null) {
  const base = (seed ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'player';
  return `${base}${Math.floor(100 + Math.random() * 900)}`.slice(0, 20);
}

/** Turns an uploaded image into a 512px JPEG data URL via canvas (client-side crop/resize). */
export async function resizeImage(file: File, size = 512, quality = 0.86): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('crop failed'))), 'image/jpeg', quality));
}

export default function SetupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const toast = useAppStore((s) => s.toast);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl ?? null);
  const [nickname, setNickname] = useState(user?.nickname && !/^\w+\d{3}$/.test(user.nickname) ? user.nickname : '');
  const [username, setUsername] = useState(user?.username ?? suggestUsername(user?.nickname));
  const [usernameState, setUsernameState] = useState<'idle' | 'checking' | 'ok' | 'taken' | 'invalid'>('idle');
  const [usernameReason, setUsernameReason] = useState('');
  const [dob, setDob] = useState(user?.dateOfBirth ?? '');
  const [gender, setGender] = useState<'male' | 'female' | 'private'>((user?.gender as 'male' | 'female' | 'private') ?? 'private');
  const [country, setCountry] = useState(user?.country ?? '');
  const [language, setLanguage] = useState<'en' | 'ar'>(user?.language ?? useAppStore.getState().lang);
  const [bio, setBio] = useState(user?.bio ?? '');
  const [step, setStep] = useState<Step>(() => {
    if (!nickname.trim() || !username) return 'identity';
    if (!dob || !avatarUrl) return 'personal';
    if (!country || !language) return 'location';
    if (!bio.trim()) return 'identity';
    return 'review';
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const suggestions = useMemo(() => {
    const base = (nickname || username || 'Star').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8).replace(/^[^a-z]+/, '') || 'player';
    return [base, `${base}Moon`, `${base}Play`, `Lucky${base}`].map((s) => s.slice(0, 20).toLowerCase()).filter((s) => s.length >= 3);
  }, [nickname, username]);

  /* username availability (debounced) */
  useEffect(() => {
    if (step !== 'identity' || username.length < 3) {
      setUsernameState('idle');
      return;
    }
    if (username === user?.username) {
      setUsernameState('ok');
      setUsernameReason('');
      return;
    }
    const ctl = new AbortController();
    setUsernameState('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await get<{ available: boolean; reason?: string }>(`/auth/check-username?q=${encodeURIComponent(username)}`, { noAuth: true, signal: ctl.signal });
        setUsernameState(res.available ? 'ok' : 'taken');
        setUsernameReason(res.reason ?? '');
      } catch {
        setUsernameState('invalid');
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [username, step, user?.username]);

  const index = STEPS.indexOf(step);
  const progress = (index + 1) / STEPS.length;
  const selectedStaticAvatar = staticAvatarId(avatarUrl);
  const avatarOptions = gender === 'private' ? STATIC_AVATARS : STATIC_AVATARS.filter((avatar) => avatar.gender === gender);

  const canContinue: Record<Step, boolean> = {
    identity: usernameState === 'ok' && nickname.trim().length >= 2,
    personal: /^\d{4}-\d{2}-\d{2}$/.test(dob) && !!avatarUrl && !!gender,
    location: country.length > 0 && !!language,
    review: true,
  };

  const completionFields: Array<{ complete: boolean; step: Step }> = [
    { complete: !!nickname.trim(), step: 'identity' },
    { complete: !!username, step: 'identity' },
    { complete: !!bio.trim(), step: 'identity' },
    { complete: !!avatarUrl, step: 'personal' },
    { complete: !!dob, step: 'personal' },
    { complete: !!gender, step: 'personal' },
    { complete: !!country, step: 'location' },
    { complete: !!language, step: 'location' },
  ];
  const incompleteFields = completionFields.filter((field) => !field.complete);
  const completionPercent = Math.round(((completionFields.length - incompleteFields.length) / completionFields.length) * 100);

  const upload = async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast({ kind: 'error', title: t('setup.invalidImage') });
    setUploading(true);
    try {
      const blob = await resizeImage(file, 512);
      const form = new FormData();
      form.append('file', blob, 'avatar.jpg');
      const res = await post<{ url: string }>('/users/me/avatar', form);
      setAvatarUrl(res.url);
      sfx.success();
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
    } finally {
      setUploading(false);
    }
  };

  const next = async () => {
    setError(null);
    if (step === 'review') {
      sfx.levelUp();
      navigate('/setup/guide', { replace: true });
      return;
    }
    setSaving(true);
    try {
      if (step === 'identity') await patch('/users/me', { username, nickname: nickname.trim(), bio: bio.trim() });
      if (step === 'personal') await patch('/users/me', { dateOfBirth: dob, gender, avatarUrl });
      if (step === 'location') {
        const updated = await patch<Me>('/users/me', { country, language });
        setUser(updated);
      }
      setStep(STEPS[index + 1]);
    } catch (e) {
      const err = e as ApiError;
      setError(err.details ? (err.details as Array<{ message: string }>)[0]?.message ?? err.message : err.message);
    } finally {
      setSaving(false);
    }
  };

  const completeProfile = () => {
    setError(null);
    setStep(incompleteFields[0]?.step ?? 'identity');
  };

  const back = () => (index === 0 ? navigate(-1) : setStep(STEPS[index - 1]));

  return (
    <div className="absolute inset-0 overflow-hidden">
      <AmbientBackground />
      <div className="relative mx-auto flex h-full w-full max-w-[440px] flex-col px-5 pt-[calc(env(safe-area-inset-top)+14px)]">
        {/* header */}
        <div className="flex items-center gap-3">
          <button onClick={back} className="grid h-10 w-10 place-items-center rounded-full bg-white/6 border border-white/5 text-ink">
            <X className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-violet">{t('setup.step', { n: index + 1, total: STEPS.length })}</p>
            <h1 className="text-[18px] font-extrabold leading-tight">{t('setup.title')}</h1>
          </div>
        </div>
        <div className="mt-3">
          <ProgressBar value={progress} height={6} glow />
        </div>

        {/* body */}
        <div className="relative flex-1 overflow-y-auto no-scrollbar py-4">
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }} className="flex flex-col gap-5">
              {step === 'identity' && (
                <>
                  <p className="text-[13px] text-muted">{t('setup.identityHint')}</p>
                  <Input label={t('setup.name')} value={nickname} onChange={(e) => setNickname(e.target.value)} hint={t('setup.nicknameHint')} maxLength={24} leftIcon={<Sparkles className="h-4 w-4" />} />
                  <Input
                    label={t('setup.username')}
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                    hint={usernameState === 'taken' ? usernameReason : usernameState === 'ok' ? t('setup.available') : t('setup.usernameHint')}
                    leftIcon={<UserRound className="h-4 w-4" />}
                    rightSlot={usernameState === 'checking' ? <Loader2 className="h-4 w-4 animate-spin text-muted" /> : usernameState === 'ok' ? <Check className="h-4 w-4 text-success" /> : usernameState === 'taken' ? <X className="h-4 w-4 text-danger" /> : null}
                    maxLength={20}
                    autoCapitalize="none"
                    autoCorrect="off"
                    dir="ltr"
                  />
                  <div>
                    <p className="mb-2 text-[12px] font-semibold text-muted">{t('setup.usernameSuggestions')}</p>
                    <div className="flex flex-wrap gap-2">
                      {suggestions.map((s) => (
                        <button key={s} onClick={() => setUsername(s)} className="h-8 rounded-full border border-line bg-night/70 px-3 text-[12px] font-semibold text-ink/85 hover:border-brand/60">
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Textarea
                    label={`${t('setup.bio')} · ${t('common.optional')}`}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={160}
                    hint={`${bio.length}/160`}
                    placeholder={t('setup.bioHint')}
                  />
                </>
              )}

              {step === 'personal' && (
                <>
                  <Field label={t('setup.dob')} hint={t('setup.dobHint')}>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                      <input
                        type="date"
                        value={dob}
                        max={new Date(Date.now() - 13 * 365.25 * 86400000).toISOString().slice(0, 10)}
                        onChange={(e) => setDob(e.target.value)}
                        className="h-12 w-full rounded-2xl border border-line bg-night ps-12 pr-4 text-[15px] text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/20 [color-scheme:dark]"
                      />
                    </div>
                  </Field>
                  <Field label={t('setup.gender')}>
                    <Segmented
                      value={gender}
                      onChange={(value) => {
                        setGender(value);
                        const selected = STATIC_AVATARS.find((avatar) => avatar.id === selectedStaticAvatar);
                        if (value !== 'private' && selected && selected.gender !== value) setAvatarUrl(null);
                      }}
                      items={[
                        { value: 'male', label: t('setup.male') },
                        { value: 'female', label: t('setup.female') },
                        { value: 'private', label: t('setup.private') },
                      ]}
                    />
                  </Field>
                  <Field label={t('setup.avatar')} hint={gender === 'private' ? t('setup.avatarMixHint') : t('setup.avatarHint')}>
                    <div className="grid grid-cols-4 gap-3">
                      {avatarOptions.map((avatar, i) => {
                        const value = `avatar:${avatar.id}`;
                        const active = avatarUrl === value;
                        return (
                          <button
                            key={avatar.id}
                            type="button"
                            aria-label={t('setup.avatarOption', { n: i + 1 })}
                            aria-pressed={active}
                            onClick={() => setAvatarUrl(value)}
                            className={cn('flex flex-col items-center gap-1.5 rounded-2xl border p-2 transition active:scale-95', active ? 'border-violet bg-brand/15' : 'border-line bg-night/60')}
                          >
                            <StaticAvatar id={avatar.id} size={56} />
                            <span className="text-[11px] font-semibold text-muted">{t('setup.avatarOption', { n: i + 1 })}</span>
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                  {avatarUrl?.startsWith('http') && <Avatar src={avatarUrl} name={nickname} size={88} className="mx-auto" />}
                  <Button variant="outline" full loading={uploading} onClick={() => fileRef.current?.click()} icon={<Camera className="h-5 w-5" />}>
                    {t('setup.upload')}
                  </Button>
                  <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void upload(file);
                    e.target.value = '';
                  }} />
                </>
              )}

              {step === 'location' && (
                <>
                  <Field label={t('setup.country')}>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                      <select value={country} onChange={(e) => setCountry(e.target.value)} className="h-12 w-full appearance-none rounded-2xl border border-line bg-night ps-12 pr-4 text-[15px] text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/20">
                        <option value="">{t('setup.pickCountry')}</option>
                        {COUNTRIES.map((c) => (
                          <option key={c} value={c}>
                            {t(`countries.${c}`)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </Field>
                  <Field label={t('setup.language')}>
                    <Segmented
                      value={language}
                      onChange={(v) => {
                        setLanguage(v);
                        useAppStore.getState().setLang(v);
                      }}
                      items={[
                        { value: 'en', label: 'English', icon: <Globe className="h-3.5 w-3.5" /> },
                        { value: 'ar', label: 'العربية' },
                      ]}
                    />
                  </Field>
                </>
              )}

              {step === 'review' && (
                <div className="flex flex-col gap-4">
                  <div>
                    <h2 className="text-[20px] font-extrabold">{t('setup.profileOverview')}</h2>
                    <p className="mt-1 text-[13px] text-muted">{t('setup.profileOverviewHint')}</p>
                  </div>
                  <div className="flex items-center gap-4 rounded-3xl border border-line bg-card/80 p-4">
                    <Avatar src={avatarUrl} name={nickname} size={64} />
                    <div className="min-w-0">
                      <p className="truncate text-[18px] font-extrabold">{nickname}</p>
                      <p className="truncate text-[13px] text-muted" dir="ltr">@{username} · {user?.publicId}</p>
                      <p className="text-[11px] text-violet">{t(`countries.${country}`)} · {language === 'ar' ? 'العربية' : 'English'}</p>
                      <p className="text-[11px] text-muted">{t('setup.gender')}: {t(`setup.${gender}`)}</p>
                    </div>
                  </div>
                  {bio.trim() ? <p className="rounded-2xl bg-night/70 px-4 py-3 text-[13px] text-ink/85">{bio}</p> : <p className="rounded-2xl bg-night/70 px-4 py-3 text-[13px] text-muted">{t('setup.bioMissing')}</p>}
                  <div className="rounded-3xl border border-line bg-card/80 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-semibold">{t('setup.completion', { percent: completionPercent })}</span>
                      <span className={cn('text-[12px] font-bold', completionPercent === 100 ? 'text-success' : 'text-gold')}>{completionPercent}%</span>
                    </div>
                    <ProgressBar value={completionPercent / 100} color={completionPercent === 100 ? '#39C98A' : '#F5C45E'} className="mt-2" glow />
                  </div>
                  {completionPercent < 100 && <p className="text-[12px] text-muted">{t('setup.incompleteHint')}</p>}
                </div>
              )}
              <AnimatePresence>
                {error && (
                  <motion.p
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    role="alert"
                    className="rounded-xl bg-danger/12 px-3 py-2 text-[12px] font-medium text-danger"
                  >
                    {error}
                  </motion.p>
                )}
              </AnimatePresence>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* footer */}
        {step === 'review' ? (
          <div className="flex flex-col gap-2 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
            <Button size="lg" full loading={saving} onClick={() => void next()} icon={<ArrowRight className="h-5 w-5 rtl:rotate-180" />}>
              {t('setup.finishSetup')}
            </Button>
            {completionPercent < 100 && (
              <Button variant="outline" full onClick={completeProfile}>
                {t('setup.completeProfile')}
              </Button>
            )}
            <Button variant="ghost" onClick={back}>
              {t('common.back')}
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-3 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
            <Button variant="ghost" onClick={back} className="px-4">
              {t('common.back')}
            </Button>
            <Button size="lg" full loading={saving || uploading} disabled={!canContinue[step]} onClick={() => void next()} icon={<ArrowRight className="h-5 w-5 rtl:rotate-180" />}>
              {t('common.continue')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
