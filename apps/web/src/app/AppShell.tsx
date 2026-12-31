import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Gamepad2, Home, MessageCircle, Mic2, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuthStore } from '@/stores/auth';
import { get } from '@/lib/api';
import type { Conversation } from '@/lib/types';
import { MiniRoomPlayer } from '@/components/layout/MiniRoomPlayer';
import { cn } from '@/lib/utils';

const tabs = [
  { to: '/app/home', key: 'home', icon: Home },
  { to: '/app/rooms', key: 'rooms', icon: Mic2 },
  { to: '/app/games', key: 'games', icon: Gamepad2 },
  { to: '/app/messages', key: 'messages', icon: MessageCircle },
  { to: '/app/profile', key: 'profile', icon: UserRound },
];

export function BottomNav() {
  const { t } = useTranslation();
  const location = useLocation();
  // The Messages badge counts unread chats (it shares the inbox query cache); the
  // bell on Home carries the notification count instead.
  const user = useAuthStore((s) => s.user);
  const { data: conversations } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => get<Conversation[]>('/conversations'),
    enabled: !!user,
    staleTime: 15_000,
  });
  const unread = (conversations ?? []).reduce((n, c) => n + (c.unread || 0), 0);
  const isActive = (to: string) => location.pathname.startsWith(to);
  return (
    <nav className="pointer-events-none absolute inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)]">
      <div className="pointer-events-auto relative mx-auto grid h-[66px] w-full max-w-[480px] grid-cols-5 border-t border-line bg-[#fffdf8]/95 px-1.5 pt-1 pb-1 backdrop-blur-xl shadow-[0_-8px_30px_-18px_rgb(84_62_30/0.25)]">
        {tabs.map((tab) => {
          const active = isActive(tab.to);
          const Icon = tab.icon;
          const center = tab.key === 'games';
          return (
            <NavLink key={tab.to} to={tab.to} data-guide={`nav-${tab.key}`} className="relative flex min-w-0 flex-col items-center justify-center gap-1" style={{ viewTransitionName: `nav-${tab.key}` }}>
              {center ? (
                <span className="-mt-4 grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-brand text-white shadow-[0_0_0_4px_rgb(255_253_248/0.95),0_10px_24px_-8px_rgb(140_98_57/0.6)]">
                  <Icon className="h-5 w-5" strokeWidth={2.5} fill="currentColor" />
                </span>
              ) : (
                <motion.span
                  animate={{ color: active ? '#8c6239' : '#8a7f6e' }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="grid h-5 w-5 place-items-center"
                >
                  <Icon className="h-[17px] w-[17px]" strokeWidth={active ? 2.4 : 2} fill={active && tab.key === 'home' ? 'currentColor' : 'none'} />
                </motion.span>
              )}
              <motion.span
                animate={{ color: active ? '#8c6239' : '#8a7f6e' }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="text-[10px] font-semibold leading-none"
              >
                {t(`nav.${tab.key}`)}
              </motion.span>
              {active && !center && (
                <motion.span
                  layoutId="bottom-nav-indicator"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute bottom-[1px] h-[3px] w-3 rounded-full bg-brand"
                />
              )}
              {tab.key === 'messages' && unread > 0 && (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute end-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">
                  {unread > 99 ? '99+' : unread}
                </motion.span>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

export function AppShell({ children }: { children?: ReactNode }) {
  const location = useLocation();
  const inRoom = location.pathname.startsWith('/app/room/');
  const isHome = location.pathname === '/app/home';
  return (
    <div className="absolute inset-0 flex flex-col">
      <main className="relative flex-1 overflow-y-auto no-scrollbar">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={location.pathname.split('/').slice(0, 4).join('/')} className={cn('absolute inset-0 overflow-y-auto no-scrollbar', isHome && 'bg-midnight', !inRoom && !isHome && 'pb-[calc(92px+env(safe-area-inset-bottom))]')} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.22 }}>
            {children ?? <Outlet />}
          </motion.div>
        </AnimatePresence>
      </main>
      {!inRoom && <BottomNav />}
      <MiniRoomPlayer />
    </div>
  );
}
