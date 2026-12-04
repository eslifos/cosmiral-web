import { useMutation, useQuery } from '@tanstack/react-query';

import { useApi } from 'hooks/useApi';
import { queryClient } from 'utils/query/queryClient';

import type { CosmiralNotificationFeed } from './format';

export const NOTIFICATIONS_KEY = [ 'CosmiralNotifications' ];

/** How often the bell asks the server, while the page is open. */
export const NOTIFICATIONS_INTERVAL = 60 * 1000;

/** The notifications of the signed-in user; null when the server does not have the center (old image). */
export const useNotifications = () => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ ...NOTIFICATIONS_KEY, user?.Id ],
        queryFn: async ({ signal }) => {
            try {
                const res = await api!.axiosInstance.get<CosmiralNotificationFeed>(`${api!.basePath}/Cosmiral/Notifications`, {
                    headers: { Authorization: api!.authorizationHeader },
                    params: { limit: 30 },
                    signal
                });
                return res.data;
            } catch (err) {
                if ((err as { response?: { status?: number } }).response?.status === 404) return null;
                throw err;
            }
        },
        enabled: !!api && !!user,
        refetchInterval: NOTIFICATIONS_INTERVAL,
        refetchOnWindowFocus: true,
        retry: false
    });
};

/** Marks everything as seen (when the list is opened). */
export const useMarkNotificationsRead = () => {
    const { api } = useApi();
    return useMutation({
        mutationFn: async () => {
            await api!.axiosInstance.post(`${api!.basePath}/Cosmiral/Notifications/Read`, null, {
                headers: { Authorization: api!.authorizationHeader }
            });
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY })
    });
};
