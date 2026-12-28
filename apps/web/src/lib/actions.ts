import { useMutation, useQueryClient } from '@tanstack/react-query';
import { post, del, patch, get } from './api';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useTranslation } from 'react-i18next';
import type { Me, PublicUser } from './types';

/** Small imperative actions shared by profile cards, lists and DMs. */
export function useUserActions() {
  const qc = useQueryClient();
  const { t } = useTranslation();
  const toast = useAppStore((s) => s.toast);

  const follow = useMutation({
    mutationFn: (vars: { userId: string; follow: boolean }) => (vars.follow ? post(`/users/${vars.userId}/follow`) : del(`/users/${vars.userId}/follow`)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['user'] });
      qc.invalidateQueries({ queryKey: ['suggest'] });
      qc.invalidateQueries({ queryKey: ['leaderboard'] });
    },
    onError: (e) => toast({ kind: 'error', title: (e as Error).message }),
  });

  const friendRequest = useMutation({
    mutationFn: (vars: { userId: string; action: 'send' | 'cancel' }) => (vars.action === 'send' ? post(`/users/${vars.userId}/friend-request`) : del(`/users/${vars.userId}/friend-request`)),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['user'] });
      qc.invalidateQueries({ queryKey: ['friend-requests'] });
      if (vars.action === 'send') toast({ kind: 'success', title: t('profile.friendRequestSent') });
    },
    onError: (e) => toast({ kind: 'error', title: (e as Error).message }),
  });

  const respondRequest = useMutation({
    mutationFn: (vars: { id: string; accept: boolean }) => post(`/users/requests/${vars.id}/${vars.accept ? 'accept' : 'decline'}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['friend-requests'] });
      qc.invalidateQueries({ queryKey: ['friends'] });
      qc.invalidateQueries({ queryKey: ['user'] });
    },
  });

  const block = useMutation({
    mutationFn: (vars: { userId: string; block: boolean }) => (vars.block ? post(`/users/${vars.userId}/block`) : del(`/users/${vars.userId}/block`)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['user'] });
      qc.invalidateQueries({ queryKey: ['blocks'] });
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: (e) => toast({ kind: 'error', title: (e as Error).message }),
  });

  const report = useMutation({
    mutationFn: (vars: { userId: string; reason: string; details?: string }) => post('/users/reports', vars),
    onSuccess: () => toast({ kind: 'success', title: t('profile.reportSent') }),
    onError: (e) => toast({ kind: 'error', title: (e as Error).message }),
  });

  const openConversation = useMutation({
    mutationFn: (userId: string) => post<{ id: string }>('/conversations/open', { userId }),
  });

  return {
    follow: (userId: string, value = true) => follow.mutate({ userId, follow: value }),
    friendRequest: (userId: string, action: 'send' | 'cancel' = 'send') => friendRequest.mutate({ userId, action }),
    respondRequest: (id: string, accept: boolean) => respondRequest.mutate({ id, accept }),
    block: (userId: string, value = true) => block.mutate({ userId, block: value }),
    report: (userId: string, reason: string, details?: string) => report.mutate({ userId, reason, details }),
    message: async (userId: string, navigate: (to: string) => void) => {
      const res = await openConversation.mutateAsync(userId).catch(() => null);
      if (res) navigate(`/app/messages/${res.id}`);
    },
  };
}

/** Keep the cached "me" and the auth store in sync after profile edits. */
export function applyMe(me: Me) {
  useAuthStore.getState().setUser(me);
}

export const fetchUser = (ref: string) => get<PublicUser & { relationship: any; counts: any; gifts: any[]; achievements: any; lastSeenAt: string | null }>(`/users/${ref}`);

export const updateProfile = (patchBody: Partial<Me> | Record<string, unknown>) => patch<Me>('/users/me', patchBody);
