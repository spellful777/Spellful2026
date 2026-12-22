import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/lib/auth/auth-client';
import {
  notificationCountsKey,
  ZERO_NOTIFICATION_COUNTS,
  type NotificationCounts,
} from '@/lib/notification-state';

export type { NotificationCounts } from '@/lib/notification-state';

/** One account-scoped cache for notification menus and activity pop-ups. */
export function useNotificationCounts() {
  const { session } = useSession();
  const userId = session?.user?.id;
  const query = useQuery({
    queryKey: notificationCountsKey(userId),
    queryFn: async ({ signal }): Promise<NotificationCounts> => {
      const response = await fetch('/api/notifications/summary', {
        credentials: 'include', cache: 'no-store', signal,
      });
      if (!response.ok) throw new Error('Notification counts could not be loaded.');
      return response.json() as Promise<NotificationCounts>;
    },
    enabled: !!userId,
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  });

  return {
    counts: userId ? query.data ?? ZERO_NOTIFICATION_COUNTS : ZERO_NOTIFICATION_COUNTS,
    loaded: !!userId && !!query.data,
    refresh: query.refetch,
  };
}
