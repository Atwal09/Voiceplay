import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StaticAvatar } from '@/components/ui/StaticAvatar';
import { CharacterPortrait } from '@/components/three/character/AnimatedCharacter';
import { AmbientBackground } from '@/components/layout/AmbientBackground';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { patch, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';
import type { GuideKey } from '@/lib/types';

type GuideChoice = 'luna' | 'zayn' | 'noor' | 'omar';

const GUIDE_KEYS: ReadonlySet<GuideKey> = new Set(['luna', 'zayn', 'noor', 'omar']);
const GUIDE_AVATARS: Record<GuideKey, string> = {
  luna: 'female-1',
  zayn: 'male-1',
  noor: 'female-4',
  omar: 'male-3',
  ember: 'female-2',
};
const GULF_COUNTRIES = new Set(['Saudi Arabia', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain', 'Oman']);
const ARAB_COUNTRIES = new Set(['Egypt', 'Jordan', 'Morocco', 'Iraq', 'Lebanon', 'Tunisia', 'Algeria', 'Libya', 'Sudan', 'Yemen', 'Palestine', 'Syria']);
const ASIAN_COUNTRIES = new Set(['India', 'Pakistan', 'Bangladesh', 'Indonesia', 'Malaysia', 'Philippines', 'Sri Lanka', 'Vietnam', 'Thailand', 'Singapore']);

function isGuideChoice(key: GuideKey): key is GuideChoice {
  return GUIDE_KEYS.has(key);
}

function recommendedGuide(country?: string | null): GuideChoice {
  if (country && GULF_COUNTRIES.has(country)) return 'omar';
  if (country && ARAB_COUNTRIES.has(country)) return 'noor';
  if (country && ASIAN_COUNTRIES.has(country)) return 'zayn';
  return 'luna';
}

export default function GuidePicker() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const toast = useAppStore((s) => s.toast);
  const { data: config } = useConfig();
  const suggested = recommendedGuide(user?.country);
  const [selected, setSelected] = useState<GuideKey>(() => user?.guideKey && isGuideChoice(user.guideKey) ? user.guideKey : suggested);
  const [saving, setSaving] = useState(false);
  const [wave, setWave] = useState(0);

  const guides = (config?.guides ?? []).filter((guide) => isGuideChoice(guide.key));
  const chosen = guides.find((g) => g.key === selected);

  const next = async () => {
    setSaving(true);
    try {
      await patch('/users/me', { guideKey: selected });
      await refreshMe();
      navigate('/tutorial', { replace: true });
    } catch (e) {
      toast({ kind: 'error', title: (e as ApiError).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="absolute inset-0 overflow-hidden">
      <AmbientBackground />
      <div className="relative mx-auto flex h-full w-full max-w-[440px] flex-col px-5 pt-[calc(env(safe-area-inset-top)+24px)]">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-violet">{t('setup.step', { n: 5, total: 5 })}</p>
          <h1 className="text-[24px] font-black leading-tight">{t('setup.chooseGuide')}</h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{t('setup.guideSubtitle')}</p>
        </motion.div>

        <div className="relative mt-2 flex-1">
          <motion.div key={selected} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }} className="absolute inset-0">
            <CharacterPortrait guideKey={selected} anim="wave" animationKey={wave + 1} units={4.0} centerY={1.65} scale={1.05} />
          </motion.div>
          {chosen && (
            <motion.div key={chosen.key + 'l'} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="absolute bottom-2 start-1/2 w-[300px] -translate-x-1/2 rtl:translate-x-1/2 rounded-2xl border border-white/8 bg-night/85 px-4 py-3 text-center backdrop-blur-md">
              <p className="text-[16px] font-extrabold">{chosen.name}</p>
              <p className="text-[12px] font-semibold text-violet">{chosen.title}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">{chosen.description}</p>
            </motion.div>
          )}
        </div>

        <div className="flex justify-center gap-3 pb-3">
          {guides.map((g) => {
            const active = g.key === selected;
            return (
              <motion.button
                key={g.key}
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  setSelected(g.key);
                  setWave((w) => w + 1);
                  sfx.pop();
                }}
                className={cn('relative flex flex-col items-center gap-1 rounded-2xl border px-2 py-2 transition-colors', active ? 'border-violet bg-brand/15' : 'border-transparent bg-white/3')}
              >
                {g.key === suggested && <span className="absolute -top-2 rounded-full bg-gold px-1.5 text-[8px] font-black uppercase text-[#2a1d05]">{t('setup.suggested')}</span>}
                <StaticAvatar id={GUIDE_AVATARS[g.key]} size={44} />
                <span className={cn('text-[11px] font-semibold', active ? 'text-ink' : 'text-muted')}>{g.name}</span>
              </motion.button>
            );
          })}
        </div>

        <Button size="lg" full loading={saving} onClick={() => void next()} icon={<ArrowRight className="h-5 w-5 rtl:rotate-180" />}>
          {t('common.continue')}
        </Button>
        <p className="mb-[calc(env(safe-area-inset-bottom)+16px)] mt-3 text-center text-[11px] text-muted/80">{t('setup.guideChanged')}</p>
      </div>
    </div>
  );
}
