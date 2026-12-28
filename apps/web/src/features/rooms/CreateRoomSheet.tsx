import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { Plus, X, Globe, Lock } from 'lucide-react';
import { Sheet } from '@/components/ui/Overlays';
import { Button } from '@/components/ui/Button';
import { Input, Textarea, Field } from '@/components/ui/Input';
import { Toggle } from '@/components/ui/Primitives';
import { CoverArt } from '@/components/art/Artwork';
import { useConfig } from '@/hooks/useMe';
import { post, patch, ApiError } from '@/lib/api';
import { useAppStore } from '@/stores/app';
import { cn } from '@/lib/utils';
import type { Room } from '@/lib/types';

const BACKGROUNDS = ['aurora', 'nebula', 'sunset', 'forest', 'ocean', 'gold'] as const;

export function CreateRoomSheet({ open, onClose, onCreated, edit }: { open: boolean; onClose: () => void; onCreated: (room: Room) => void; edit?: Room | null }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: config } = useConfig();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [password, setPassword] = useState('');
  const [background, setBackground] = useState<(typeof BACKGROUNDS)[number]>('aurora');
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
    } else {
      setName('');
      setDescription('');
      setCategoryId(config?.roomCategories?.[0]?.id ?? '');
      setTags([]);
      setIsPrivate(false);
      setPassword('');
      setBackground('aurora');
    }
    setError(null);
  }, [open, edit, config]);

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

  return (
    <Sheet open={open} onClose={onClose} title={edit ? t('rooms.editTitle') : t('rooms.createTitle')} className="max-h-[92%]">
      <div className="flex flex-col gap-4">
        {/* preview */}
        <div className="relative h-[120px] overflow-hidden rounded-2xl border border-line">
          <CoverArt backgroundKey={background} className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-midnight/80 to-transparent" />
          <div className="absolute bottom-2.5 start-3">
            <p className="text-[16px] font-extrabold">{name.trim() || t('rooms.namePlaceholder')}</p>
            <p className="flex items-center gap-1 text-[11px] text-muted">{isPrivate ? <Lock className="h-3 w-3 text-gold" /> : <Globe className="h-3 w-3 text-aqua" />} {isPrivate ? t('rooms.privateRoom') : t('rooms.public')}</p>
          </div>
        </div>

        <Input label={t('rooms.name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t('rooms.namePlaceholder')} />
        <Textarea label={t('rooms.description')} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} placeholder={t('rooms.descriptionPlaceholder')} className="min-h-20" />

        <Field label={t('rooms.category')}>
          <div className="hide-scrollbar-x flex gap-2">
            {(config?.roomCategories ?? []).map((c) => (
              <button key={c.id} type="button" onClick={() => setCategoryId(c.id)} className={cn('shrink-0 rounded-full border px-3.5 py-2 text-[12px] font-semibold transition', categoryId === c.id ? 'border-transparent bg-gradient-to-r from-brand to-violet text-white' : 'border-line bg-night/70 text-muted')} style={categoryId === c.id ? undefined : { borderColor: `${c.color}55`, color: c.color ?? undefined }}>
                {c.icon} {c.name}
              </button>
            ))}
          </div>
        </Field>

        <Field label={t('rooms.tags')} hint={t('rooms.tagsHint')}>
          <div className="flex flex-wrap items-center gap-2">
            {tags.map((tg) => (
              <span key={tg} className="inline-flex items-center gap-1 rounded-full bg-brand/15 px-2.5 py-1 text-[12px] font-semibold text-violet">
                #{tg}
                <button type="button" onClick={() => setTags(tags.filter((x) => x !== tg))}><X className="h-3 w-3" /></button>
              </span>
            ))}
            {tags.length < 5 && (
              <div className="flex items-center gap-1">
                <input value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())} placeholder="music" className="h-8 w-28 rounded-full border border-line bg-night px-3 text-[12px] outline-none focus:border-brand" />
                <button type="button" onClick={addTag} className="grid h-8 w-8 place-items-center rounded-full bg-white/8 text-muted"><Plus className="h-3.5 w-3.5" /></button>
              </div>
            )}
          </div>
        </Field>

        <Field label={t('rooms.background')}>
          <div className="grid grid-cols-6 gap-2">
            {BACKGROUNDS.map((b) => (
              <button key={b} type="button" onClick={() => setBackground(b)} className={cn('relative h-12 overflow-hidden rounded-xl transition', background === b ? 'ring-2 ring-violet ring-offset-2 ring-offset-night' : 'opacity-70')}>
                <CoverArt backgroundKey={b} className="h-full w-full" />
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
