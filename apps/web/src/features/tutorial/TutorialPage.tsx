import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '@/app/AppShell';
import { HomePage } from '@/features/home/HomePage';
import { CHARACTERS } from '@/components/three/character/presets';
import { useGuideStore, type GuideStep } from '@/stores/guide';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useConfig } from '@/hooks/useMe';
import { get, post } from '@/lib/api';
import { DailyRewardSheet } from '@/features/rewards/DailyRewardSheet';
import type { PublicUser } from '@/lib/types';

/**
 * First-time tutorial. The real Home screen sits underneath while the 3D guide
 * walks in from the side, explains the app and points at the actual UI.
 */
export function TutorialPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const user = useAuthStore((s) => s.user);
  const reduce = useAppStore((s) => s.reducedMotion);
  const start = useGuideStore((s) => s.start);
  const { data: config } = useConfig();
  const { data: people } = useQuery({ queryKey: ['suggest'], queryFn: () => get<PublicUser[]>('/users/suggest') });
  const [introDone, setIntroDone] = useState(false);
  const [showDaily, setShowDaily] = useState(false);
  // The tour starts once Home has its data, so steps for the banner and the people row only appear when they exist.
  const [dataWaitOver, setDataWaitOver] = useState(false);
  const isRtl = i18n.language === 'ar';
  // The guide stands on the side that keeps the spotlighted element clear; `side` also names the physical screen side.
  const side = isRtl ? 'left' : 'right';
  const opposite = isRtl ? 'right' : 'left';

  useEffect(() => {
    const timer = setTimeout(() => setDataWaitOver(true), reduce ? 600 : 2200);
    return () => clearTimeout(timer);
  }, [reduce]);

  const ready = dataWaitOver || (config !== undefined && people !== undefined);

  useEffect(() => {
    if (!ready) return;
    const key = user?.guideKey && user.guideKey in CHARACTERS ? user.guideKey : 'luna';
    const name = CHARACTERS[key].name;
    const steps: GuideStep[] = [
      { text: t('tutorial.hello', { name }), animation: 'wave', placement: side },
      { text: t('tutorial.home'), animation: 'pointLeft', highlight: '[data-guide="home-header"]', placement: side },
      { text: t('tutorial.wallet'), animation: 'pointRight', highlight: '[data-guide="home-wallet"]', placement: side },
      // sections are scrolled to the top so the guide below stays clear of them
      { text: t('tutorial.banner'), animation: 'pointRight', highlight: '[data-guide="home-banner"]', scroll: 'top', placement: opposite },
      { text: t('tutorial.roomsHere'), animation: 'pointRight', highlight: '[data-guide="home-rooms"]', scroll: 'top', placement: opposite },
      { text: t('tutorial.rooms'), animation: 'pointDown', highlight: '[data-guide="nav-rooms"]', placement: side },
      { text: t('tutorial.gamesHere'), animation: 'pointLeft', highlight: '[data-guide="home-games"]', scroll: 'top', placement: side },
      { text: t('tutorial.games'), animation: 'pointDown', highlight: '[data-guide="nav-games"]', placement: side },
      { text: t('tutorial.people'), animation: 'pointRight', highlight: '[data-guide="home-people"]', scroll: 'top', placement: opposite },
      { text: t('tutorial.messages'), animation: 'pointDown', highlight: '[data-guide="nav-messages"]', placement: opposite },
      { text: t('tutorial.rewards'), animation: 'pointRight', highlight: '[data-guide="home-rewards"]', scroll: 'top', placement: opposite },
      { text: t('tutorial.profile'), animation: 'pointDown', highlight: '[data-guide="nav-profile"]', placement: opposite },
      { text: t('tutorial.ready'), animation: 'celebrate', placement: 'center' },
    ].filter((step) => (step.highlight !== '[data-guide="home-banner"]' || (config?.banners.length ?? 0) > 0) && (step.highlight !== '[data-guide="home-people"]' || (people?.length ?? 0) > 0));
    const timer = setTimeout(() => start(steps, { guideKey: key, onComplete: () => setIntroDone(true), onSkip: () => setIntroDone(true) }), reduce ? 300 : 900);
    return () => {
      clearTimeout(timer);
      useGuideStore.getState().skip();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // After the tour: mark onboarding complete server-side and show the daily reward card once.
  useEffect(() => {
    if (!introDone) return;
    void (async () => {
      try {
        await post('/users/me/onboarding');
        await refreshMe();
        qc.invalidateQueries({ queryKey: ['me'] });
      } finally {
        setTimeout(() => setShowDaily(true), 1400);
      }
    })();
  }, [introDone, refreshMe, qc]);

  return (
    <>
      <AppShell>
        <HomePage />
      </AppShell>
      <DailyRewardSheet open={showDaily} onClose={() => setShowDaily(false)} intro onFinished={() => navigate('/app/home', { replace: true })} />
    </>
  );
}

export default TutorialPage;
