import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AppShell } from '@/app/AppShell';
import { HomePage } from '@/features/home/HomePage';
import { useGuideStore, type GuideStep } from '@/stores/guide';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { post } from '@/lib/api';
import { DailyRewardSheet } from '@/features/rewards/DailyRewardSheet';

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
  const [introDone, setIntroDone] = useState(false);
  const [showDaily, setShowDaily] = useState(false);
  const isRtl = i18n.language === 'ar';
  // The guide stands beside the tabs it presents, on the far side from Messages so it never covers it.
  const side = isRtl ? 'left' : 'right';
  const opposite = isRtl ? 'right' : 'left';

  useEffect(() => {
    const name = user?.guideKey ? ({ luna: 'Luna', zayn: 'Zayn', noor: 'Noor', omar: 'Omar', ember: 'Ember' } as const)[user.guideKey] ?? 'Luna' : 'Luna';
    const steps: GuideStep[] = [
      { text: t('tutorial.hello', { name }), animation: 'wave', placement: side },
      { text: t('tutorial.rooms'), animation: 'pointDown', highlight: '[data-guide="nav-rooms"]', placement: side },
      { text: t('tutorial.games'), animation: 'pointDown', highlight: '[data-guide="nav-games"]', placement: side },
      { text: t('tutorial.messages'), animation: 'pointDown', highlight: '[data-guide="nav-messages"]', placement: opposite },
      { text: t('tutorial.rewards'), animation: 'pointLeft', highlight: '[data-guide="home-rewards"]', placement: opposite },
      { text: t('tutorial.ready'), animation: 'celebrate', placement: 'center' },
    ];
    const timer = setTimeout(() => start(steps, { guideKey: user?.guideKey ?? undefined, onComplete: () => setIntroDone(true), onSkip: () => setIntroDone(true) }), reduce ? 300 : 900);
    return () => {
      clearTimeout(timer);
      useGuideStore.getState().skip();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
