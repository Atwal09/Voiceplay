import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Swords, Bot, UserPlus, Lock, Users } from 'lucide-react';
import { EmptyState } from '@/components/ui/Primitives';
import { getGameTheme } from '@/components/games/GameVisuals';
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
        <p className="text-[11px] font-semibold text-muted">VoicePlay</p>
        <h1 className="text-[24px] font-black leading-tight">{t('games.title')}</h1>
      </header>

      <div className="mt-4 grid grid-cols-3 gap-1 rounded-2xl border border-line bg-night/80 p-1">
        {([
          { value: 'all', label: t('common.all') },
          { value: '1v1', label: t('games.oneVOne') },
          { value: 'group', label: t('games.group') },
        ] as const).map((item) => {
          const active = group === item.value;
          return (
            <motion.button
              key={item.value}
              type="button"
              whileTap={{ scale: 0.97 }}
              aria-pressed={active}
              onClick={() => {
                sfx.toggle();
                setGroup(item.value);
              }}
              className={`min-h-10 min-w-0 rounded-xl px-2 py-2 text-center text-[11px] font-semibold leading-tight transition-colors ${active ? 'bg-gradient-to-r from-brand to-violet text-white shadow-glow-brand' : 'text-muted hover:bg-card-2 hover:text-ink'}`}
            >
              {item.label}
            </motion.button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-4">
        {games.map((g, i) => {
          const theme = getGameTheme(g.key);
          const Icon = theme.icon;
          return (
            <motion.button
              key={g.key}
              type="button"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => void play(g)}
              className="group relative overflow-hidden rounded-[24px] border border-white/70 text-start shadow-[0_14px_32px_-16px_rgba(60,42,24,0.28)]"
              style={{ background: theme.cardGradient }}
            >
              {/* Artwork banner */}
              <div className="relative aspect-[16/8.2] w-full overflow-hidden">
                <img
                  src={theme.image}
                  alt={g.name}
                  draggable={false}
                  className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04] ${!g.active ? 'saturate-75 brightness-95' : ''}`}
                />
                <div className="pointer-events-none absolute inset-0" style={{ background: theme.scrim }} />

                {/* Mode badge */}
                <span
                  className="absolute end-3 top-3 inline-flex h-6 items-center gap-1 rounded-full bg-white/92 px-2.5 text-[10px] font-bold shadow-sm backdrop-blur-sm"
                  style={{ color: theme.accent }}
                >
                  {g.group === 'group' ? <Users className="h-3 w-3" /> : <Swords className="h-3 w-3" />}
                  {g.group === 'group' ? t('games.group') : '1v1'}
                </span>

                {/* Icon pill + title overlay */}
                <div className="absolute inset-x-3 bottom-3 flex items-center gap-2.5">
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white shadow-lg ring-2 ring-white/40"
                    style={{ background: theme.ctaGradient }}
                  >
                    <Icon className="h-5 w-5" strokeWidth={2.4} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[17px] font-black leading-tight text-white drop-shadow-sm">{g.name}</h3>
                    <p className="mt-0.5 line-clamp-1 text-[11.5px] font-medium text-white/85">{g.description}</p>
                  </div>
                </div>
              </div>

              {/* Action row */}
              <div className="grid grid-cols-1 gap-2 p-3 min-[340px]:grid-cols-2">
                {g.active ? (
                  <>
                    <span
                      className="flex min-h-10 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[12px] font-bold text-white shadow-md"
                      style={{ background: theme.ctaGradient }}
                    >
                      <Swords className="h-3.5 w-3.5 shrink-0" /> {t('games.quickMatch')}
                    </span>
                    <span
                      className="flex min-h-10 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border bg-white/75 px-3 py-2 text-[12px] font-bold backdrop-blur-sm"
                      style={{ borderColor: `${theme.accent}35`, color: theme.accent }}
                    >
                      <Bot className="h-3.5 w-3.5 shrink-0" /> {t('games.vsAi')}
                    </span>
                  </>
                ) : (
                  <span
                    className="col-span-full flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full border bg-white/70 px-3 py-2 text-[12px] font-bold backdrop-blur-sm"
                    style={{ borderColor: `${theme.accent}35`, color: theme.accent }}
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0" /> {t('common.comingSoon')}
                  </span>
                )}
              </div>
            </motion.button>
          );
        })}
        {!games.length && <EmptyState title={t('common.nothingHere')} />}
      </div>

      <div className="mt-5 rounded-2xl border border-line/60 bg-night/50 p-4 text-[12px] leading-relaxed text-muted">
        <p className="flex items-center gap-2 font-semibold text-ink/80"><UserPlus className="h-4 w-4 text-aqua" /> {t('games.vsFriend')}</p>
        <p className="mt-1">{t('games.roomInvite')}</p>
      </div>
    </div>
  );
}

export default GamesPage;
