/** The DJ for the screens of the app: whether the user hears it (the rest, without the app, is in talks.ts). */
import { useQuery } from '@tanstack/react-query';

import { useApi } from 'hooks/useApi';

import { djStatus, STATUS_TTL_MS } from './talks';

export * from './talks';

export const useDjStatus = () => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ 'CosmiralDjStatus', user?.Id ],
        queryFn: () => djStatus(api!),
        enabled: !!api && !!user,
        staleTime: STATUS_TTL_MS
    });
};
