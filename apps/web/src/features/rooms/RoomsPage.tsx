import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Plus, Search, Mic2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Segmented, Pills, EmptyState, Skeleton } from '@/components/ui/Primitives';
import { RoomCard } from './RoomCard';
import { CreateRoomSheet } from './CreateRoomSheet';
import { useConfig } from '@/hooks/useMe';
import { get } from '@/lib/api';
import { useAppStore } from '@/stores/app';
import { useDebounce } from '@/hooks/useDebounce';
import type { Room } from '@/lib/types';

type Sort = 'recommended' | 'popular' | 'newest' | 'mine';
const SORTS: Sort[] = ['recommended', 'popular', 'newest', 'mine'];

export function RoomsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: config } = useConfig();
  const [createOpen, setCreateOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('recommended');
  const [category, setCategory] = useState('all');
  const q = useDebounce(search, 350);

  const { data: rooms, isLoading } = useQuery({
    queryKey: ['rooms', 'list', q, sort, category],
    queryFn: () => get<Room[]>(`/rooms?sort=${sort}&category=${encodeURIComponent(category)}${q ? `&search=${encodeURIComponent(q)}` : ''}&limit=50`),
  });

  const categories = useMemo(() => [{ value: 'all', label: t('rooms.all') }, ...(config?.roomCategories ?? []).map((c) => ({ value: c.slug, label: c.name }))], [config, t]);
  const list = rooms ?? [];
  const featured = category === 'all' && !q ? list.slice(0, 4) : [];
  const rest = category === 'all' && !q ? list.slice(4) : list;

  return (
    <div className="mx-auto w-full max-w-[480px] px-4 pb-6 pt-[calc(env(safe-area-inset-top)+14px)]">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold text-muted">VoicePlay</p>
          <h1 className="text-[24px] font-black leading-tight">{t('nav.rooms')}</h1>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)} icon={<Plus className="h-4 w-4" />} className="ps-3 pe-4">
          {t('rooms.create')}
        </Button>
      </header>

      <div className="relative mt-4">
        <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('rooms.searchPlaceholder')}
          className="h-12 w-full rounded-2xl border border-line bg-night/80 pe-4 ps-11 text-[14px] text-ink outline-none placeholder:text-muted/60 focus:border-brand focus:ring-4 focus:ring-brand/20"
        />
        {search && (
          <button onClick={() => setSearch('')} className="absolute end-3 top-1/2 -translate-y-1/2 text-[12px] text-muted">
            ✕
          </button>
        )}
      </div>

      <div className="mt-3">
        <Segmented items={SORTS.map((s) => ({ value: s, label: t(`rooms.${s}`) }))} value={sort} onChange={setSort} size="sm" />
      </div>
      <Pills className="mt-3" items={categories} value={category} onChange={setCategory} />

      <div className="mt-4">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[224px] rounded-[22px]" />)}
          </div>
        ) : list.length === 0 ? (
          <EmptyState icon={<Mic2 className="h-8 w-8 text-violet" />} title={t('rooms.empty')} hint={t('rooms.emptyHint')} action={<Button size="sm" onClick={() => setCreateOpen(true)}>{t('rooms.create')}</Button>} />
        ) : (
          <>
            {featured.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {featured.map((r, i) => (
                  <motion.div key={r.id} className="min-w-0" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                    <RoomCard room={r} fillWidth />
                  </motion.div>
                ))}
              </div>
            )}
            {featured.length > 0 && rest.length > 0 && (
              <hr className="my-4 border-0 border-t border-line" />
            )}
            {rest.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {rest.map((r, i) => (
                  <motion.div key={r.id} className="min-w-0" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                    <RoomCard room={r} fillWidth />
                  </motion.div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <CreateRoomSheet open={createOpen} onClose={() => setCreateOpen(false)} onCreated={(room) => navigate(`/app/room/${room.id}`)} />
    </div>
  );
}


export default RoomsPage;
