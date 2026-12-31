import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Camera, Check, X, Loader2, UserRound, Sparkles, Save, Calendar, MapPin, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Textarea, Field } from '@/components/ui/Input';
import { Segmented } from '@/components/ui/Primitives';
import { Avatar } from '@/components/ui/Avatar';
import { CoverArt } from '@/components/art/Artwork';
import { PROFILE_COVER_PRESETS, ProfileCoverArt, profileCoverPresetKey, profileCoverUrl } from '@/components/profile/ProfileCover';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { patch, post, get, ApiError } from '@/lib/api';
import { AVATAR_PHOTOS, PRESET_COLORS, imageUrl, presetOf, avatarPhotoUrl, avatarPhotoValue } from '@/lib/avatar';
import { COUNTRIES } from '@/lib/countries';
import { cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import { resizeImage } from '@/features/setup/SetupPage';
import type { GuideKey, Me } from '@/lib/types';

type Gender = 'male' | 'female' | 'private';

export default function EditProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const toast = useAppStore((s) => s.toast);
  const reduce = useAppStore((s) => s.reducedMotion);
  const { data: config } = useConfig();

  const [avatarUrl, setAvatarUrl] = useState<string | null>(me?.avatarUrl ?? null);
  const [coverUrl, setCoverUrl] = useState<string | null>(me?.coverUrl ?? null);
  const [guideKey, setGuideKey] = useState<GuideKey | null>(me?.guideKey ?? null);
  const [nickname, setNickname] = useState(me?.nickname ?? '');
  const [username, setUsername] = useState(me?.username ?? '');
  const [usernameState, setUsernameState] = useState<'idle' | 'checking' | 'ok' | 'taken' | 'invalid'>(me?.username ? 'ok' : 'idle');
  const [bio, setBio] = useState(me?.bio ?? '');
  const [gender, setGender] = useState<Gender>(me?.gender ?? 'private');
  const [country, setCountry] = useState(me?.country ?? '');
  const [dob, setDob] = useState(me?.dateOfBirth ?? '');
  const [uploading, setUploading] = useState<'avatar' | 'cover' | null>(null);
  const [saving, setSaving] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const usernameChanged = username.trim().toLowerCase() !== (me?.username ?? '').toLowerCase();

  /* username availability (only when it actually changed) */
  useEffect(() => {
    if (!usernameChanged || username.length < 3) {
      setUsernameState(usernameChanged ? 'idle' : 'ok');
      return;
    }
    const ctl = new AbortController();
    setUsernameState('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await get<{ available: boolean; reason?: string }>(`/auth/check-username?q=${encodeURIComponent(username)}`, { noAuth: true, signal: ctl.signal });
        setUsernameState(res.available ? 'ok' : 'taken');
      } catch {
        if (!ctl.signal.aborted) setUsernameState('invalid');
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [username, usernameChanged]);

  const upload = async (kind: 'avatar' | 'cover', file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast({ kind: 'error', title: t('setup.invalidImage') });
    setUploading(kind);
    try {
      const blob = await resizeImage(file, kind === 'avatar' ? 512 : 1280);
      const form = new FormData();
      form.append('file', blob, `${kind}.jpg`);
      const res = await post<{ url: string }>(`/users/me/${kind}`, form);
      if (kind === 'avatar') setAvatarUrl(res.url);
      else setCoverUrl(res.url);
      sfx.success();
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
    } finally {
      setUploading(null);
    }
  };

  const pickPreset = (key: GuideKey) => {
    setGuideKey(key);
    setAvatarUrl(`preset:${key}`);
    sfx.pop();
  };

  const canSave = nickname.trim().length >= 2 && usernameState === 'ok' && !uploading;

  const save = async () => {
    setSaving(true);
    try {
      const body: Record<string, unknown> = { nickname: nickname.trim(), bio: bio.trim(), gender, country, dateOfBirth: dob || undefined };
      if (guideKey) body.guideKey = guideKey;
      if (usernameChanged) body.username = username.trim().toLowerCase();
      const coverPresetKey = profileCoverPresetKey(coverUrl);
      if (coverPresetKey && coverUrl !== me?.coverUrl) body.coverUrl = profileCoverUrl(coverPresetKey);
      // Uploaded photos are saved immediately; a picked portrait or guide character is saved with the rest.
      if ((avatarUrl?.startsWith('preset:') || avatarUrl?.startsWith('photo:')) && avatarUrl !== me?.avatarUrl) body.avatarUrl = avatarUrl;
      const updated = await patch<Me>('/users/me', body);
      useAuthStore.getState().setUser(updated);
      qc.invalidateQueries({ queryKey: ['user'] });
      qc.invalidateQueries({ queryKey: ['me'] });
      toast({ kind: 'success', title: t('extra.saved') });
      navigate(-1);
    } catch (e) {
      const err = e as ApiError;
      toast({ kind: 'error', title: err.details ? (err.details as Array<{ message: string }>)[0]?.message ?? err.message : err.message });
    } finally {
      setSaving(false);
    }
  };

  const cover = imageUrl(coverUrl);
  const coverPreset = profileCoverPresetKey(coverUrl);
  const preset = presetOf(avatarUrl);

  return (
    <div className="absolute inset-0 overflow-y-auto no-scrollbar">
      {/* cover */}
      <div className="absolute inset-x-0 top-0 z-40 flex items-center justify-between px-3 pt-[calc(env(safe-area-inset-top)+10px)]">
        <motion.button whileTap={{ scale: 0.9 }} onClick={() => navigate(-1)} className="grid h-10 w-10 place-items-center rounded-full bg-white/80 text-ink backdrop-blur-md border border-line" aria-label="back">
          <svg viewBox="0 0 24 24" className="h-5 w-5 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </motion.button>
        <h1 className="rounded-full bg-white/80 px-4 py-1.5 text-[14px] font-bold backdrop-blur-md border border-line">{t('extra.editTitle')}</h1>
        <span className="h-10 w-10" />
      </div>

      <div className="relative h-[168px] overflow-hidden">
        {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : coverPreset ? <ProfileCoverArt presetKey={coverPreset} className="h-full w-full" /> : <CoverArt backgroundKey="nebula" className="h-full w-full" />}
        <div className="absolute inset-0 bg-gradient-to-t from-midnight via-midnight/30 to-midnight/40" />
        <motion.button whileTap={{ scale: 0.94 }} onClick={() => coverInput.current?.click()} className="absolute bottom-3 end-3 flex h-9 items-center gap-1.5 rounded-full bg-[#07050d]/60 px-3.5 text-[12px] font-semibold backdrop-blur-md border border-line">
          {uploading === 'cover' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
          {t('extra.cover')}
        </motion.button>
        <input ref={coverInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload('cover', f); e.target.value = ''; }} />
      </div>

      <div className="mx-auto w-full max-w-[480px] px-4 pb-40">
        {/* avatar, overlapping the foot of the cover */}
        <div className="-mt-14 flex items-end gap-4">
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} className="relative">
            <div className="relative h-[116px] w-[116px] overflow-hidden rounded-full border-[3px] border-midnight bg-night shadow-glow-brand">
              <Avatar src={avatarUrl} name={nickname} gender={gender} size={110} />
            </div>
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={() => avatarInput.current?.click()}
              className="absolute -bottom-1 -end-1 grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand to-violet text-white shadow-glow-brand"
              aria-label="change photo"
            >
              {uploading === 'avatar' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            </motion.button>
          </motion.div>
          <div className="pb-2">
            <p className="text-[12px] font-semibold text-muted">{t('extra.photo')}</p>
            <p className="text-[15px] font-extrabold">{nickname || me?.nickname}</p>
            <p className="text-[11px] text-muted" dir="ltr">@{username || me?.username}</p>
          </div>
        </div>
        <input ref={avatarInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload('avatar', f); e.target.value = ''; }} />

        <Field label={t('setup.cover')} hint={t('extra.coverPresetsHint')}>
          <div className="grid grid-cols-3 gap-2">
            {PROFILE_COVER_PRESETS.map((coverPresetOption) => {
              const active = coverPreset === coverPresetOption.key;
              return (
                <button
                  key={coverPresetOption.key}
                  type="button"
                  aria-label={t(coverPresetOption.label)}
                  aria-pressed={active}
                  onClick={() => setCoverUrl(profileCoverUrl(coverPresetOption.key))}
                  className={cn('flex min-w-0 flex-col gap-1 rounded-xl border p-1.5 text-start transition active:scale-95', active ? 'border-violet bg-brand/15' : 'border-line bg-night/60')}
                >
                  <span className="relative aspect-[2/1] w-full overflow-hidden rounded-lg">
                    <ProfileCoverArt presetKey={coverPresetOption.key} className="absolute inset-0" />
                    {active && <Check className="absolute end-1 top-1 h-4 w-4 rounded-full bg-night/80 p-0.5 text-success" />}
                  </span>
                  <span className="w-full truncate px-0.5 text-[10px] font-semibold text-muted">{t(coverPresetOption.label)}</span>
                </button>
              );
            })}
          </div>
        </Field>

        {/* portraits */}
        <div className="mt-4">
          <p className="mb-2 text-[12px] font-semibold text-muted">{t('extra.portraits')}</p>
          <div className="grid grid-cols-7 gap-2">
            {AVATAR_PHOTOS.map((photo, i) => {
              const value = avatarPhotoValue(photo);
              const active = avatarUrl === value;
              return (
                <button
                  key={photo.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={t('setup.avatarOption', { n: i + 1 })}
                  onClick={() => {
                    setAvatarUrl(value);
                    sfx.pop();
                  }}
                  className={cn('overflow-hidden rounded-full border-2 transition active:scale-95', active ? 'border-brand ring-2 ring-brand/30' : 'border-transparent')}
                >
                  <img src={avatarPhotoUrl(photo)} alt="" draggable={false} className="aspect-square w-full object-cover" />
                </button>
              );
            })}
          </div>
        </div>

        {/* guide characters */}
        <div className="mt-4">
          <p className="mb-2 text-[12px] font-semibold text-muted">{t('extra.presetHint')}</p>
          <div className="flex flex-wrap gap-3">
            {(config?.guides ?? []).map((g) => {
              const active = preset === g.key;
              return (
                <button key={g.key} onClick={() => pickPreset(g.key)} className={cn('flex flex-col items-center gap-1 rounded-2xl border px-3 py-2 transition active:scale-95', active ? 'border-violet bg-brand/15' : 'border-line bg-night/60')}>
                  <span className="rounded-full p-0.5" style={{ background: PRESET_COLORS[g.key] ? `linear-gradient(135deg, ${PRESET_COLORS[g.key][0]}, ${PRESET_COLORS[g.key][1]})` : undefined }}>
                    <Avatar src={`preset:${g.key}`} name={g.name} size={40} />
                  </span>
                  <span className={cn('text-[11px] font-bold', active ? 'text-violet' : 'text-muted')}>{g.name}</span>
                  {active && <Check className="h-3 w-3 text-success" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* fields */}
        <div className="mt-6 flex flex-col gap-4">
          <Input
            label={t('setup.username')}
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
            hint={usernameState === 'taken' ? t('setup.usernameHint') : usernameChanged && usernameState === 'ok' ? t('setup.available') : t('setup.usernameHint')}
            leftIcon={<UserRound className="h-4 w-4" />}
            rightSlot={usernameChanged ? usernameState === 'checking' ? <Loader2 className="h-4 w-4 animate-spin text-muted" /> : usernameState === 'ok' ? <Check className="h-4 w-4 text-success" /> : usernameState === 'taken' ? <X className="h-4 w-4 text-danger" /> : null : null}
            maxLength={20}
            autoCapitalize="none"
            autoCorrect="off"
            dir="ltr"
          />
          <Input label={t('setup.nickname')} value={nickname} onChange={(e) => setNickname(e.target.value)} hint={t('setup.nicknameHint')} maxLength={24} leftIcon={<Sparkles className="h-4 w-4" />} />
          <Textarea label={`${t('setup.bio')} · ${t('common.optional')}`} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} hint={`${bio.length}/160`} placeholder={t('setup.bioHint')} />
          <Field label={t('setup.gender')}>
            <Segmented value={gender} onChange={setGender} items={[{ value: 'male', label: t('setup.male') }, { value: 'female', label: t('setup.female') }, { value: 'private', label: t('setup.private') }]} />
          </Field>
          <Field label={t('setup.dob')} hint={t('setup.dobHint')}>
            <div className="relative">
              <Calendar className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input type="date" value={dob} max={new Date(Date.now() - 13 * 365.25 * 86400000).toISOString().slice(0, 10)} onChange={(e) => setDob(e.target.value)} className="h-12 w-full rounded-2xl border border-line bg-night ps-12 pe-4 text-[15px] text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/20 [color-scheme:dark]" />
            </div>
          </Field>
          <Field label={t('setup.country')}>
            <div className="relative">
              <MapPin className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <select value={country} onChange={(e) => setCountry(e.target.value)} className="h-12 w-full appearance-none rounded-2xl border border-line bg-night ps-12 pe-10 text-[15px] text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/20">
                <option value="">{t('setup.pickCountry')}</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>{t(`countries.${c}`)}</option>
                ))}
              </select>
            </div>
          </Field>
        </div>
      </div>

      {/* save */}
      <div className="sticky bottom-0 z-30 bg-gradient-to-t from-midnight via-midnight/95 to-transparent px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+16px)]">
        <Button size="lg" full loading={saving} disabled={!canSave} onClick={() => void save()} icon={<Save className="h-5 w-5" />}>
          {t('extra.saveChanges')}
        </Button>
      </div>
    </div>
  );
}
