import { useQuery } from '@tanstack/react-query';
import type { AppConfig, Me } from '@/lib/types';
import { get } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';

export const useMe = () => {
  const user = useAuthStore((s) => s.user);
  return useQuery({
    queryKey: ['me'],
    queryFn: () => get<Me>('/auth/me'),
    enabled: !!user,
    staleTime: 60_000,
    select: (data) => {
      useAuthStore.getState().setUser(data);
      return data;
    },
  });
};

export const useConfig = () =>
  useQuery<AppConfig>({
    queryKey: ['config'],
    queryFn: () => get<AppConfig>('/config', { noAuth: true }),
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
  });

/** Simple online/offline flag. */
export function useOnline() {
  const online = navigator.onLine;
  return online;
}
