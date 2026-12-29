import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { Plus, X, Globe, Lock, Check } from 'lucide-react';
import { Sheet } from '@/components/ui/Overlays';
import { Button } from '@/components/ui/Button';
import { Input, Textarea, Field } from '@/components/ui/Input';
import { Toggle } from '@/components/ui/Primitives';
import { CoverArt } from '@/components/art/Artwork';
import { RoomCategoryIcon, ROOM_COVER_PRESETS, RoomCoverArtwork, roomCoverPresetKey } from '@/components/rooms/RoomVisuals';
import { useConfig } from '@/hooks/useMe';
import { post, patch, ApiError } from '@/lib/api';
import { useAppStore } from '@/stores/app';
import { useAuthStore } from '@/stores/auth';
import { imageUrl } from '@/lib/avatar';
import { cn } from '@/lib/utils';
import type { Room } from '@/lib/types';

const BACKGROUNDS = ['aurora', 'nebula', 'sunset', 'forest', 'ocean', 'gold'] as const;

export function CreateRoomSheet({ open, onClose, onCreated, edit }: { open: boolean; onClose: () => void; onCreated: (room: Room) => void; edit?: Room | null }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: config } = useConfig();
  const me = useAuthStore((s) => s.user);
  const roomMicLimits = config?.roomMicLimits ?? { min: 3, freeMax: 5, memberMax: 21 };
  const hasMembership = !!me?.vip;
  const maxAllowedMics = hasMembership ? roomMicLimits.memberMax : roomMicLimits.freeMax;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [password, setPassword] = useState('');
  const [background, setBackground] = useState<(typeof BACKGROUNDS)[number]>('aurora');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [maxMics, setMaxMics] = useState(5);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (edit) {
      setName(edit.name);
      setDescription(edit.description);
      setCategoryId(edit.categoryId ?? '');
      setTags(edit.tags);
      setIsPrivate(edit.isPrivate);
      setBackground((edit.backgroundKey as (typeof BACKGROUNDS)[number]) ?? 'aurora');
      setCoverUrl(edit.coverUrl);
      setMaxMics(edit.maxMics);
    } else {
      setName('');
      setDescription('');
      setCategoryId(config?.roomCategories?.[0]?.id ?? '');
      setTags([]);
      setIsPrivate(false);
      setPassword('');
      setBackground('aurora');
      setCoverUrl(`preset:room-cover-${ROOM_COVER_PRESETS[0].key}`);
      setMaxMics(maxAllowedMics);
    }
    setError(null);
  }, [open, edit, config, maxAllowedMics]);

  const addTag = () => {
    const v = tagInput.trim().toLowerCase().replace(/\s+/g, '-');
    if (v.length < 2 || tags.length >= 5 || tags.includes(v)) return;
    setTags([...tags, v]);
    setTagInput('');
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { name: name.trim(), description: description.trim(), categoryId: categoryId || undefined, tags, isPrivate, backgroundKey: background };
      if (!edit) body.maxMics = maxMics;
      if (!edit || coverUrl !== edit.coverUrl) body.coverUrl = coverUrl ?? undefined;
      if (isPrivate) body.password = password;
      const room = edit ? await patch<Room>(`/rooms/${edit.id}`, body) : await post<Room>('/rooms', body);
      qc.invalidateQueries({ queryKey: ['rooms'] });
      onClose();
      if (!edit) onCreated(room);
      else useAppStore.getState().toast({ kind: 'success', title: t('rooms.saveBtn') });
    } catch (e) {
      const err = e as ApiError;
      setError(err.details ? (err.details as Array<{ message: string }>)[0]?.message ?? err.message : err.message);
    } finally {
      setSaving(false);
    }
  };

  const valid = name.trim().length >= 3 && (!isPrivate || password.length >= 4);
  const selectedCoverKey = roomCoverPresetKey(coverUrl);
  const uploadedCover = imageUrl(coverUrl);

  return (
    <Sheet open={open} onClose={onClose} title={edit ? t('rooms.editTitle') : t('rooms.createTitle')} className="max-h-[92%]">
      <div className="flex flex-col gap-4">
        {/* preview */}
        <div className="relative h-[120px] overflow-hidden rounded-2xl border border-line">
          {uploadedCover ? (
            <img src={uploadedCover} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : selectedCoverKey ? (
            <RoomCoverArtwork presetKey={selectedCoverKey} className="absolute inset-0 h-full w-full" />
          ) : (
            <CoverArt backgroundKey={background} className="absolute inset-0 h-full w-full" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-midnight/80 to-transparent" />
          <div className="absolute bottom-2.5 start-3">
            <p className="text-[16px] font-extrabold">{name.trim() || t('rooms.namePlaceholder')}</p>
            <p className="flex items-center gap-1 text-[11px] text-muted">{isPrivate ? <Lock className="h-3 w-3 text-gold" /> : <Globe className="h-3 w-3 text-aqua" />} {isPrivate ? t('rooms.privateRoom') : t('rooms.public')}</p>
          </div>
        </div>

        <Input label={t('rooms.name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t('rooms.namePlaceholder')} />
        <Textarea label={t('rooms.description')} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} placeholder={t('rooms.descriptionPlaceholder')} className="min-h-20" />

        <Field label={t('rooms.category')}>
          <div className="grid grid-cols-3 gap-2">
            {(config?.roomCategories ?? []).map((c) => (
              <button key={c.id} type="button" aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)} className={cn('flex min-h-[72px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-2 text-center text-[11px] font-semibold transition', categoryId === c.id ? 'border-violet/70 bg-violet/15 text-ink' : 'border-line bg-night/70 text-muted')}>
                <span className="grid h-8 w-8 place-items-center rounded-full bg-white/5">
                  <RoomCategoryIcon slug={c.slug} color={c.color} className="h-[18px] w-[18px]" />
                </span>
                <span className="line-clamp-2">{c.name}</span>
              </button>
            ))}
          </div>
        </Field>

        {!edit && (
          <Field
            label={t('rooms.micSeats')}
            hint={t(hasMembership ? 'rooms.micSeatsMemberHint' : 'rooms.micSeatsFreeHint', { min: roomMicLimits.min, max: maxAllowedMics })}
          >
            <select
              value={maxMics}
              onChange={(e) => setMaxMics(Number(e.target.value))}
              aria-label={t('rooms.micSeats')}
              className="h-12 w-full rounded-2xl border border-line bg-night px-4 text-[15px] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/20"
            >
              {Array.from({ length: maxAllowedMics - roomMicLimits.min + 1 }, (_, index) => roomMicLimits.min + index).map((count) => (
                <option key={count} value={count}>{count}</option>
              ))}
            </select>
          </Field>
        )}

        <Field label={t('rooms.tags')} hint={t('rooms.tagsHint')}>
          <div className="rounded-2xl border border-line bg-night/70 p-3">
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {tags.map((tg) => (
                  <span key={tg} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-brand/25 bg-brand/12 ps-2.5 pe-1.5 text-[12px] font-semibold text-violet">
                    <span>#{tg}</span>
                    <button type="button" aria-label={t('rooms.removeTag', { tag: tg })} onClick={() => setTags(tags.filter((x) => x !== tg))} className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/8 hover:text-ink">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {tags.length < 5 && (
              <div className={cn('flex items-center gap-2', tags.length > 0 && 'mt-3 border-t border-line/70 pt-3')}>
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                  placeholder={t('rooms.tagPlaceholder')}
                  aria-label={t('rooms.tagPlaceholder')}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-[#100d1b] px-3 text-[12px] outline-none transition focus:border-brand"
                />
                <button type="button" onClick={addTag} disabled={tagInput.trim().length < 2} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-violet px-3 text-[12px] font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-40">
                  <Plus className="h-3.5 w-3.5" /> {t('rooms.tagAdd')}
                </button>
              </div>
            )}
          </div>
        </Field>

        <Field label={t('rooms.coverImages')} hint={t('rooms.coverImagesHint')}>
          <div className="grid grid-cols-3 gap-2.5">
            {ROOM_COVER_PRESETS.map((preset) => {
              const value = `preset:room-cover-${preset.key}`;
              const selected = coverUrl === value;
              return (
                <button key={preset.key} type="button" aria-pressed={selected} onClick={() => setCoverUrl(value)} className={cn('overflow-hidden rounded-xl border text-start transition', selected ? 'border-violet ring-2 ring-violet/50' : 'border-line opacity-85 hover:opacity-100')}>
                  <span className="relative block h-[62px] overflow-hidden">
                    <RoomCoverArtwork presetKey={preset.key} />
                    {selected && <span className="absolute end-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-violet text-white"><Check className="h-3 w-3" /></span>}
                  </span>
                  <span className="block truncate px-2 py-1.5 text-[10px] font-semibold">{t(preset.label)}</span>
                </button>
              );
            })}
          </div>
        </Field>

        <Field label={t('rooms.background')}>
          <div className="grid grid-cols-3 gap-2.5">
            {BACKGROUNDS.map((b) => (
              <button key={b} type="button" aria-label={t(`rooms.backgrounds.${b}`)} aria-pressed={background === b} onClick={() => setBackground(b)} className={cn('relative h-14 overflow-hidden rounded-xl border transition', background === b ? 'border-violet ring-2 ring-violet/50' : 'border-line opacity-75 hover:opacity-100')}>
                <CoverArt backgroundKey={b} className="h-full w-full" />
                <span className="absolute inset-x-0 bottom-0 bg-midnight/75 px-1 py-0.5 text-center text-[9px] font-semibold">{t(`rooms.backgrounds.${b}`)}</span>
              </button>
            ))}
          </div>
        </Field>

        <Toggle checked={isPrivate} onChange={setIsPrivate} label={t('rooms.privateRoom')} hint={t('rooms.private')} />
        <AnimatePresencePrivate show={isPrivate}>
          <Input type="password" label={t('rooms.password')} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        </AnimatePresencePrivate>

        {error && <p className="rounded-xl bg-danger/12 px-3 py-2 text-[12px] font-medium text-danger">{error}</p>}

        <Button size="lg" full loading={saving} disabled={!valid} onClick={() => void submit()}>
          {edit ? t('rooms.saveBtn') : t('rooms.createBtn')}
        </Button>
      </div>
    </Sheet>
  );
}

function AnimatePresencePrivate({ show, children }: { show: boolean; children: React.ReactNode }) {
  if (!show) return null;
  return children;
}

export default CreateRoomSheet;
