import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Camera, Check, X, Sparkles, ArrowRight, UserRound, Calendar, Globe, MapPin, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Textarea, Field } from '@/components/ui/Input';
import { Segmented, ProgressBar } from '@/components/ui/Primitives';
import { CharacterPortrait } from '@/components/three/character/AnimatedCharacter';
import { Avatar } from '@/components/ui/Avatar';
import { AmbientBackground } from '@/components/layout/AmbientBackground';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { patch, post, get, ApiError } from '@/lib/api';
import { PRESET_COLORS } from '@/lib/avatar';
import { COUNTRIES } from '@/lib/countries';
import { cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { GuideKey } from '@/lib/types';

const STEPS = ['photo', 'identity', 'personal', 'about', 'review'] as const;
type Step = (typeof STEPS)[number];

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
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const toast = useAppStore((s) => s.toast);
  const { data: config } = useConfig();
  const [step, setStep] = useState<Step>('photo');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl ?? null);
  const [guideKey, setGuideKey] = useState<GuideKey>((user?.guideKey as GuideKey) ?? 'luna');
  const [username, setUsername] = useState(user?.username ?? '');
  const [usernameState, setUsernameState] = useState<'idle' | 'checking' | 'ok' | 'taken' | 'invalid'>('idle');
  const [usernameReason, setUsernameReason] = useState('');
  const [nickname, setNickname] = useState(user?.nickname && !/^\w+\d{3}$/.test(user.nickname) ? user.nickname : '');
  const [dob, setDob] = useState(user?.dateOfBirth ?? '');
  const [gender, setGender] = useState<'male' | 'female' | 'private'>((user?.gender as 'male' | 'female' | 'private') ?? 'private');
  const [country, setCountry] = useState(user?.country ?? '');
  const [language, setLanguage] = useState<'en' | 'ar'>(user?.language ?? useAppStore.getState().lang);
  const [bio, setBio] = useState(user?.bio ?? '');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const suggestions = useMemo(() => {
    const base = (nickname || username || 'Star').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 8);
    return [`${base}`, `${base}Moon`, `${base}Play`, `Lucky${base}`].map((s) => s.slice(0, 20)).filter((s) => s.length >= 3);
  }, [nickname, username]);

  /* username availability (debounced) */
  useEffect(() => {
    if (step !== 'identity' || username.length < 3) {
      setUsernameState('idle');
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
  }, [username, step]);

  const index = STEPS.indexOf(step);
  const progress = (index + 1) / STEPS.length;

  const canContinue: Record<Step, boolean> = {
    photo: !!avatarUrl,
    identity: usernameState === 'ok' && nickname.trim().length >= 2,
    personal: /^\d{4}-\d{2}-\d{2}$/.test(dob),
    about: country.length > 0 && !!language,
    review: true,
  };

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
    if (step === 'identity') {
      // save username/nickname as we go so they are reserved
      try {
        await patch('/users/me', { username, nickname: nickname.trim() });
      } catch (e) {
        const err = e as ApiError;
        setError(err.message);
        return;
      }
    }
    if (index < STEPS.length - 1) {
      setStep(STEPS[index + 1]);
      return;
    }
    setSaving(true);
    try {
      // Uploaded photos are already stored; a chosen 3D avatar still needs to be saved,
      // otherwise the profile never counts as complete and onboarding would loop.
      const presetAvatar = avatarUrl?.startsWith('preset:') ? avatarUrl : undefined;
      await patch('/users/me', { dateOfBirth: dob, gender, country, language, bio: bio.trim(), guideKey, ...(presetAvatar ? { avatarUrl: presetAvatar } : {}) });
      await refreshMe();
      sfx.levelUp();
      navigate('/setup/guide', { replace: true });
    } catch (e) {
      const err = e as ApiError;
      setError(err.details ? (err.details as Array<{ message: string }>)[0]?.message ?? err.message : err.message);
    } finally {
      setSaving(false);
    }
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
              {step === 'photo' && (
                <>
                  <p className="text-[13px] text-muted">{t('setup.photoHint')}</p>
                  <div className="relative mx-auto h-[280px] w-[280px]">
                    <CharacterPortrait guideKey={guideKey} anim={avatarUrl?.startsWith('preset:') ? 'happy' : 'idle'} animationKey={index} units={3.6} centerY={1.5} scale={1.15} />
                    {avatarUrl?.startsWith('http') && (
                      <div className="absolute inset-0 grid place-items-center">
                        <Avatar src={avatarUrl} name={nickname} size={190} />
                      </div>
                    )}
                  </div>
                  <div className="flex justify-center gap-3">
                    {(config?.guides ?? []).map((g) => (
                      <button
                        key={g.key}
                        onClick={() => {
                          setGuideKey(g.key);
                          setAvatarUrl(`preset:${g.key}`);
                        }}
                        className={cn('relative rounded-full p-0.5 transition-transform active:scale-95', avatarUrl === `preset:${g.key}` ? 'ring-2 ring-violet' : 'ring-1 ring-white/10')}
                        style={{ background: PRESET_COLORS[g.key] ? `linear-gradient(135deg, ${PRESET_COLORS[g.key][0]}, ${PRESET_COLORS[g.key][1]})` : undefined }}
                      >
                        <Avatar src={`preset:${g.key}`} name={g.name} size={52} />
                      </button>
                    ))}
                  </div>
                  <Button variant="outline" full loading={uploading} onClick={() => fileRef.current?.click()} icon={<Camera className="h-5 w-5" />}>
                    {t('setup.upload')}
                  </Button>
                  <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
                </>
              )}

              {step === 'identity' && (
                <>
                  <Input
                    label={t('setup.username')}
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                    hint={usernameState === 'taken' ? usernameReason : usernameState === 'ok' ? t('setup.available') : t('setup.usernameHint')}
                    error={undefined}
                    leftIcon={<UserRound className="h-4 w-4" />}
                    rightSlot={usernameState === 'checking' ? <Loader2 className="h-4 w-4 animate-spin text-muted" /> : usernameState === 'ok' ? <Check className="h-4 w-4 text-success" /> : usernameState === 'taken' ? <X className="h-4 w-4 text-danger" /> : null}
                    autoCapitalize="none"
                    autoCorrect="off"
                    dir="ltr"
                  />
                  <Input label={t('setup.nickname')} value={nickname} onChange={(e) => setNickname(e.target.value)} hint={t('setup.nicknameHint')} maxLength={24} leftIcon={<Sparkles className="h-4 w-4" />} />
                  <div>
                    <p className="mb-2 text-[12px] font-semibold text-muted">{t('setup.suggestions')}</p>
                    <div className="flex flex-wrap gap-2">
                      {suggestions.map((s) => (
                        <button key={s} onClick={() => setNickname(s)} className="h-8 rounded-full border border-line bg-night/70 px-3 text-[12px] font-semibold text-ink/85 hover:border-brand/60">
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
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
                      onChange={setGender}
                      items={[
                        { value: 'male', label: t('setup.male') },
                        { value: 'female', label: t('setup.female') },
                        { value: 'private', label: t('setup.private') },
                      ]}
                    />
                  </Field>
                </>
              )}

              {step === 'about' && (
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
                  <Textarea label={`${t('setup.bio')} · ${t('common.optional')}`} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} hint={`${bio.length}/160`} placeholder={t('setup.bioHint')} />
                </>
              )}

              {step === 'review' && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-4 rounded-3xl border border-line bg-card/80 p-4">
                    {avatarUrl?.startsWith('http') ? <Avatar src={avatarUrl} name={nickname} size={64} /> : <div className="relative h-16 w-16"><CharacterPortrait guideKey={guideKey} units={3.6} centerY={1.55} dpr={[1, 1]} /></div>}
                    <div className="min-w-0">
                      <p className="truncate text-[18px] font-extrabold">{nickname}</p>
                      <p className="truncate text-[13px] text-muted" dir="ltr">@{username} · {user?.publicId}</p>
                      <p className="text-[11px] text-violet">{t(`countries.${country}`)} · {language === 'ar' ? 'العربية' : 'English'}</p>
                    </div>
                  </div>
                  {bio && <p className="rounded-2xl bg-night/70 px-4 py-3 text-[13px] text-ink/85">{bio}</p>}
                  <div className="rounded-3xl border border-line bg-card/80 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-semibold">{t('setup.completion', { percent: 100 })}</span>
                      <span className="text-[12px] text-success">100%</span>
                    </div>
                    <ProgressBar value={1} color="#39C98A" className="mt-2" glow />
                  </div>
                  <AnimatePresence>
                    {error && <motion.p className="rounded-xl bg-danger/12 px-3 py-2 text-[12px] font-medium text-danger">{error}</motion.p>}
                  </AnimatePresence>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* footer */}
        <div className="flex items-center gap-3 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
          <Button variant="ghost" onClick={back} className="px-4">
            {t('common.back')}
          </Button>
          <Button size="lg" full loading={saving || uploading} disabled={!canContinue[step]} onClick={() => void next()} icon={<ArrowRight className="h-5 w-5 rtl:rotate-180" />}>
            {step === 'review' ? t('setup.finish') : t('common.continue')}
          </Button>
        </div>
      </div>
    </div>
  );
}
