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
    <nav className="absolute inset-x-0 bottom-0 z-40 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pointer-events-none">
      <div className="pointer-events-auto relative mx-auto flex max-w-[440px] items-end justify-between rounded-[26px] border border-white/8 bg-[#1a1428]/90 px-2 pt-2 pb-2 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.8)] backdrop-blur-xl">
        {tabs.map((tab) => {
          const active = isActive(tab.to);
          const Icon = tab.icon;
          const center = tab.key === 'games';
          return (
            <NavLink key={tab.to} to={tab.to} data-guide={`nav-${tab.key}`} className="relative flex w-[64px] flex-col items-center gap-0.5 py-1" style={{ viewTransitionName: `nav-${tab.key}` }}>
              {active && (
                <motion.span
                  layoutId="nav-pill"
                  className={cn('absolute -top-1 h-[52px] w-[52px] rounded-2xl', center ? 'bg-gradient-to-b from-gold to-gold-2 shadow-glow-gold' : 'bg-gradient-to-b from-brand to-violet shadow-glow-brand')}
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                />
              )}
              <motion.span animate={{ y: active ? -3 : 0, scale: active ? 1.12 : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }} className={cn('relative grid h-9 w-9 place-items-center', active ? 'text-white' : 'text-muted')}>
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 2} />
              </motion.span>
              <span className={cn('relative text-[10px] font-semibold', active ? 'text-ink' : 'text-muted')}>{t(`nav.${tab.key}`)}</span>
              {tab.key === 'messages' && unread > 0 && (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute end-1 top-0 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">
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
  return (
    <div className="absolute inset-0 flex flex-col">
      <main className={cn('relative flex-1 overflow-y-auto no-scrollbar', !inRoom && 'pb-[92px]')}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={location.pathname.split('/').slice(0, 4).join('/')} className="absolute inset-0 overflow-y-auto no-scrollbar" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.22 }}>
            {children ?? <Outlet />}
          </motion.div>
        </AnimatePresence>
      </main>
      {!inRoom && <BottomNav />}
      <MiniRoomPlayer />
    </div>
  );
}
