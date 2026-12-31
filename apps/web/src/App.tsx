import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { Me } from '@/lib/types';
import { useAuthStore } from '@/stores/auth';
import { RealtimeBridge } from '@/components/RealtimeBridge';
import { GuideOverlay } from '@/components/guide/GuideOverlay';
import { GiftOverlay } from '@/components/gifts/GiftOverlay';
import { LevelUpOverlay, AchievementToast } from '@/components/feedback/Celebrations';
import { Toaster, OfflineBanner, CenterSpinner } from '@/components/ui/Primitives';
import { AmbientBackground } from '@/components/layout/AmbientBackground';
import { AppShell } from '@/app/AppShell';
import { useVoiceEngine } from '@/features/voice/useVoice';

const Splash = lazy(() => import('@/features/splash/Splash'));
const AuthPage = lazy(() => import('@/features/auth/AuthPage'));
const SetupPage = lazy(() => import('@/features/setup/SetupPage'));
const GuidePicker = lazy(() => import('@/features/setup/GuidePicker'));
const TutorialPage = lazy(() => import('@/features/tutorial/TutorialPage'));
const HomePage = lazy(() => import('@/features/home/HomePage'));
const RoomsPage = lazy(() => import('@/features/rooms/RoomsPage'));
const RoomScreen = lazy(() => import('@/features/rooms/RoomScreen'));
const GamesPage = lazy(() => import('@/features/games/GamesPage'));
const GameScreen = lazy(() => import('@/features/games/GameScreen'));
const MessagesPage = lazy(() => import('@/features/messages/MessagesPage'));
const ConversationScreen = lazy(() => import('@/features/messages/ConversationScreen'));
const ProfilePage = lazy(() => import('@/features/profile/ProfilePage'));
const EditProfilePage = lazy(() => import('@/features/profile/EditProfilePage'));
const UserProfilePage = lazy(() => import('@/features/profile/UserProfilePage'));
const UserListPage = lazy(() => import('@/features/profile/UserListPage'));
const WalletPage = lazy(() => import('@/features/wallet/WalletPage'));
const VipPage = lazy(() => import('@/features/vip/VipPage'));
const RewardsPage = lazy(() => import('@/features/rewards/RewardsPage'));
const LeaderboardsPage = lazy(() => import('@/features/leaderboards/LeaderboardsPage'));
const NotificationsPage = lazy(() => import('@/features/notifications/NotificationsPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));
const CharacterLab = import.meta.env.DEV ? lazy(() => import('@/features/dev/CharacterLab')) : null;
const RestrictedPage = lazy(() => import('@/features/auth/RestrictedPage'));

const Load = () => <CenterSpinner className="h-full" />;

/* ------------------------------ guards ------------------------------ */
// "authenticated" without a user object means the session is still being restored.
const isReady = (status: string, user: Me | null) => status !== 'restoring' && !(status === 'authenticated' && !user);

function RequireAuth({ children, needsProfile = true, needsOnboarding = true }: { children: ReactNode; needsProfile?: boolean; needsOnboarding?: boolean }) {
  const { status, user } = useAuthStore();
  const location = useLocation();
  if (!isReady(status, user)) return <Load />;
  if (status === 'guest' || !user) return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  if (needsProfile && !user.profileCompleted) return <Navigate to="/setup" replace />;
  if (needsOnboarding && !user.onboardingCompleted) return <Navigate to="/tutorial" replace />;
  return <>{children}</>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { status, user } = useAuthStore();
  if (!isReady(status, user)) return <Load />;
  if (status === 'authenticated' && user) {
    if (!user.profileCompleted) return <Navigate to="/setup" replace />;
    if (!user.onboardingCompleted) return <Navigate to="/tutorial" replace />;
    return <Navigate to="/app" replace />;
  }
  return <>{children}</>;
}

function Gate() {
  const { status, user } = useAuthStore();
  if (!isReady(status, user)) return <Load />;
  if (status === 'guest' || !user) return <Splash />;
  if (!user.profileCompleted) return <Navigate to="/setup" replace />;
  if (!user.onboardingCompleted) return <Navigate to="/tutorial" replace />;
  return <Navigate to="/app" replace />;
}

function VoiceEngineBridge() {
  useVoiceEngine();
  return null;
}

/* ------------------------------- app -------------------------------- */
export default function App() {
  const status = useAuthStore((s) => s.status);
  const restore = useAuthStore((s) => s.restore);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  useEffect(() => {
    void restore();
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [restore]);

  return (
    <div className="stage">
      <div id="app-frame" className="app-frame">
        <AmbientBackground />
        <Suspense fallback={<Load />}>
          <Routes>
            <Route path="/" element={<Gate />} />
            <Route path="/splash" element={<Splash standalone />} />
            <Route path="/auth" element={<GuestOnly><AuthPage /></GuestOnly>} />
            <Route path="/setup" element={<RequireAuth needsProfile={false} needsOnboarding={false}><SetupPage /></RequireAuth>} />
            <Route path="/setup/guide" element={<RequireAuth needsProfile={false} needsOnboarding={false}><GuidePicker /></RequireAuth>} />
            <Route path="/tutorial" element={<RequireAuth needsOnboarding={false}><TutorialPage /></RequireAuth>} />
            <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
              <Route index element={<Navigate to="/app/home" replace />} />
              <Route path="home" element={<HomePage />} />
              <Route path="rooms" element={<RoomsPage />} />
              <Route path="games" element={<GamesPage />} />
              <Route path="messages" element={<MessagesPage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>
            <Route path="/app/room/:id" element={<RequireAuth><RoomScreen /></RequireAuth>} />
            <Route path="/app/games/:key" element={<RequireAuth><GameScreen /></RequireAuth>} />
            <Route path="/app/messages/:id" element={<RequireAuth><ConversationScreen /></RequireAuth>} />
            <Route path="/app/profile/edit" element={<RequireAuth><EditProfilePage /></RequireAuth>} />
            <Route path="/app/wallet" element={<RequireAuth><WalletPage /></RequireAuth>} />
            <Route path="/app/vip" element={<RequireAuth><VipPage /></RequireAuth>} />
            <Route path="/app/rewards" element={<RequireAuth><RewardsPage /></RequireAuth>} />
            <Route path="/app/leaderboards" element={<RequireAuth><LeaderboardsPage /></RequireAuth>} />
            <Route path="/app/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
            <Route path="/app/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
            <Route path="/app/u/:ref" element={<RequireAuth><UserProfilePage /></RequireAuth>} />
            <Route path="/app/u/:ref/:list" element={<RequireAuth><UserListPage /></RequireAuth>} />
            <Route path="/app/restricted" element={<RestrictedPage />} />
            {CharacterLab && <Route path="/dev/characters" element={<CharacterLab />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>

        {status === 'authenticated' && (
          <>
            <RealtimeBridge />
            <VoiceEngineBridge />
            <GiftOverlay />
            <LevelUpOverlay />
            <AchievementToast />
          </>
        )}
        <GuideOverlay />
        <Toaster />
        {!online && status === 'authenticated' && <OfflineBanner />}
      </div>
    </div>
  );
}
