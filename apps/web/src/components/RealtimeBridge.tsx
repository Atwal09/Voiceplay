import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getSocket } from '@/lib/socket';
import { bindRoomEvents } from '@/stores/room';
import { bindGameEvents } from '@/stores/games';
import { useAppStore } from '@/stores/app';
import { useAuthStore } from '@/stores/auth';
import { useFeedbackStore } from '@/stores/feedback';
import { useGiftStore } from '@/stores/gifts';
import { queryClient } from '@/main';
import type { DirectMessage, SentGift, Gift, Room } from '@/lib/types';
import { sfx } from '@/lib/audio';

/**
 * Single place that maps realtime events to UI state (toasts, badges, overlays).
 * Mounted once inside the app frame.
 */
export function RealtimeBridge() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const lang = useAppStore((s) => s.lang);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const app = () => useAppStore.getState();

    const unbindRoom = () => {};
    const handlers: Array<[string, (p: any) => void]> = [];

    const on = (event: string, fn: (p: any) => void) => {
      socket.on(event, fn);
      handlers.push([event, fn]);
    };

    bindRoomEvents(socket, t as never);
    bindGameEvents(socket, t as never, navigate);

    on('notification:new', (n) => {
      app().setUnread(app().unreadNotifications + 1);
      sfx.message();
      // Tapping the toast takes the user to whatever it is about.
      const d = (n.data ?? {}) as { conversationId?: string; roomId?: string; userId?: string };
      const target = d.conversationId ? `/app/messages/${d.conversationId}` : d.roomId ? `/app/room/${d.roomId}` : d.userId ? `/app/u/${d.userId}` : n.type === 'vip' ? '/app/vip' : null;
      app().toast({ kind: 'info', title: n.title, message: n.body, duration: 4000, onClick: target ? () => navigate(target) : undefined });
    });

    on('user:levelup', (p) => {
      useFeedbackStore.getState().showLevelUp(p);
      sfx.levelUp();
    });

    on('user:achievement', (p) => {
      useFeedbackStore.getState().pushAchievement(p);
    });

    on('user:wallet', (p) => {
      const me = useAuthStore.getState().user;
      if (!me) return;
      if (p?.balance) useAuthStore.getState().patchUser({ coins: p.balance.coins ?? me.coins, gems: p.balance.gems ?? me.gems });
      else if (p?.delta) useAuthStore.getState().patchUser({ coins: Math.max(0, me.coins + (p.delta.coins ?? 0)), gems: Math.max(0, me.gems + (p.delta.gems ?? 0)) });
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
    });

    on('user:update', () => {
      void useAuthStore.getState().refreshMe();
    });

    on('dm:new', (m: DirectMessage) => {
      const meId = useAuthStore.getState().user?.id;
      // The thread is an infinite query whose pages are newest-first, so a fresh message goes in front of page one.
      queryClient.setQueryData<{ pages: DirectMessage[][]; pageParams: unknown[] }>(['messages', m.conversationId], (old) =>
        old?.pages?.length ? { ...old, pages: [[m, ...old.pages[0]], ...old.pages.slice(1)] } : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      // Text messages already arrive as a notification (that toast carries the sender) and gifts play
      // their own overlay, so only a room invite needs a toast here.
      if (m.senderId !== meId && m.type === 'room_invite') {
        sfx.message();
        app().toast({
          kind: 'info',
          title: m.user?.nickname ?? '',
          message: t('messages.inviteRoom'),
          duration: 4000,
          onClick: () => navigate(`/app/messages/${m.conversationId}`),
        });
      }
    });

    on('gift:received', (g: SentGift) => {
      const meId = useAuthStore.getState().user?.id;
      if (g.receiverId !== meId) return;
      const mine = g.senderId === meId;
      useGiftStore.getState().enqueue({
        id: g.id,
        gift: g.gift,
        quantity: g.quantity,
        mine,
        sender: g.sender,
        receiver: g.receiver,
        conversationId: g.conversationId,
      });
    });

    on('room:gift', (g: SentGift & { sender: { id: string }; receiver: { id: string } }) => {
      const meId = useAuthStore.getState().user?.id;
      useGiftStore.getState().enqueue({ id: g.id, gift: g.gift, quantity: g.quantity, mine: g.sender?.id === meId, sender: g.sender, receiver: g.receiver });
      queryClient.setQueryData(['gifts-received', g.receiver?.id], (old: Gift[] | undefined) => old);
    });

    on('friend:request', () => {
      app().setUnread(app().unreadNotifications + 1);
      void queryClient.invalidateQueries({ queryKey: ['friend-requests'] });
    });
    on('friend:accepted', () => {
      void queryClient.invalidateQueries({ queryKey: ['friends'] });
      void queryClient.invalidateQueries({ queryKey: ['friend-requests'] });
    });

    on('room:invite', (p: { roomId: string; roomName: string }) => {
      sfx.join();
      app().toast({ kind: 'info', title: p.roomName, message: t('room.backToRoom'), duration: 6000 });
    });

    const refreshRooms = () => {
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
    };
    on('room:closing', (p: { roomId: string }) => {
      queryClient.setQueriesData<Room[]>({ queryKey: ['rooms'] }, (rooms) => rooms?.filter((room) => room.id !== p.roomId));
      refreshRooms();
    });
    on('room:closed', refreshRooms);
    on('rooms:changed', refreshRooms);

    on('presence', (p: { userId: string; online: boolean }) => {
      void p;
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      void queryClient.invalidateQueries({ queryKey: ['friends'] });
    });

    return () => {
      unbindRoom();
      for (const [event, fn] of handlers) socket.off(event, fn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  return null;
}
