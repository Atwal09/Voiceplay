import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Swords, Bot, UserPlus, Lock } from 'lucide-react';
import { Chip, EmptyState, Segmented } from '@/components/ui/Primitives';
import { GameArt } from '@/components/art/Artwork';
import { useConfig } from '@/hooks/useMe';
import { sfx } from '@/lib/audio';
import type { GameInfo } from '@/lib/types';

export function GamesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: config } = useConfig();
  const [group, setGroup] = useState<'all' | '1v1' | 'group'>('all');
  const games = (config?.games ?? []).filter((g) => group === 'all' || g.group === group);

  const play = async (g: GameInfo) => {
    if (!g.active) return;
    sfx.pop();
    navigate(`/app/games/${g.key}`);
  };

  return (
    <div className="mx-auto w-full max-w-[480px] px-4 pb-6 pt-[calc(env(safe-area-inset-top)+14px)]">
      <header>
        <p className="text-[11px] font-semibold text-muted">{t('home.playNow')}</p>
        <h1 className="text-[24px] font-black leading-tight">{t('games.title')}</h1>
      </header>
      <Segmented className="mt-4" value={group} onChange={setGroup} items={[{ value: 'all', label: t('common.all') }, { value: '1v1', label: t('games.oneVOne') }, { value: 'group', label: t('games.group') }]} />

      <div className="mt-4 flex flex-col gap-3">
        {games.map((g, i) => (
          <motion.button
            key={g.key}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => void play(g)}
            className="relative overflow-hidden rounded-[24px] border border-white/8 bg-card p-4 text-start shadow-card"
          >
            <div className="absolute -end-10 -top-10 h-40 w-40 rounded-full opacity-30" style={{ background: `radial-gradient(closest-side, ${g.color}, transparent)` }} />
            <div className="relative flex items-center gap-4">
              <motion.div animate={{ y: [0, -6, 0], rotate: [0, -3, 3, 0] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}>
                <GameArt icon={g.icon} color={g.color} size={92} />
              </motion.div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-[17px] font-extrabold">{g.name}</h3>
                  {g.group === 'group' ? <Chip color="#27D8E8">{t('games.group')}</Chip> : <Chip color="#F06472">1v1</Chip>}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-muted">{g.description}</p>
                <div className="mt-3 flex items-center gap-2">
                  {g.active ? (
                    <>
                      <span className="flex items-center gap-1 rounded-full bg-gradient-to-r from-brand to-violet px-3 py-1.5 text-[12px] font-bold text-white shadow-glow-brand"><Swords className="h-3.5 w-3.5" /> {t('games.quickMatch')}</span>
                      <span className="flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-muted"><Bot className="h-3.5 w-3.5" /> {t('games.vsAi')}</span>
                    </>
                  ) : (
                    <span className="flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-muted"><Lock className="h-3.5 w-3.5" /> {t('common.comingSoon')}</span>
                  )}
                </div>
              </div>
            </div>
          </motion.button>
        ))}
        {!games.length && <EmptyState title={t('common.nothingHere')} />}
      </div>
      <div className="mt-4 rounded-2xl border border-line/60 bg-night/50 p-3 text-[12px] leading-relaxed text-muted">
        <p className="flex items-center gap-2 font-semibold text-ink/80"><UserPlus className="h-4 w-4 text-aqua" /> {t('games.vsFriend')}</p>
        <p className="mt-1">{t('games.roomInvite')}</p>
      </div>
    </div>
  );
}

export default GamesPage;
