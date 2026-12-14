/**
 * New versions of Cosmiral (server: Cosmiral/Update): the installed version, the newest one published, what
 * changed, and downloading and installing it from the control panel.
 */
import { useMutation, useQuery } from '@tanstack/react-query';

import { useApi } from 'hooks/useApi';
import { queryClient } from 'utils/query/queryClient';

export type InstallKind = 'Unknown' | 'Windows' | 'Debian' | 'Docker' | 'Portable';
export type UpdateState = 'Idle' | 'Downloading' | 'Installing' | 'Failed';

/** What changed in one version (the "## Novedades" list of its release). */
export interface CosmiralReleaseChanges {
    Version: string;
    PublishedAt?: string | null;
    Items: string[];
}

export interface CosmiralUpdateInfo {
    CurrentVersion?: string | null;
    LatestVersion?: string | null;
    UpdateAvailable: boolean;
    ReleaseUrl?: string | null;
    ReleaseNotes?: string | null;
    /** What changed in each version after the installed one, newest first. */
    Changes?: CosmiralReleaseChanges[] | null;
    PublishedAt?: string | null;
    CheckedAt?: string | null;
    CheckError?: string | null;
    InstallKind: InstallKind;
    CanInstall: boolean;
    DownloadUrl?: string | null;
    State: UpdateState;
    Progress: number;
    Error?: string | null;
}

export const UPDATE_KEY = [ 'CosmiralUpdate' ];

/** While it downloads or the server restarts, it is asked often; otherwise now and then. */
const BUSY_INTERVAL = 3 * 1000;
const IDLE_INTERVAL = 10 * 60 * 1000;

const isBusy = (info?: CosmiralUpdateInfo | null) => info?.State === 'Downloading' || info?.State === 'Installing';

/** What the server knows about new versions; null when the server does not have updates (older image). */
export const useCosmiralUpdate = (waiting = false) => {
    const { api } = useApi();
    return useQuery({
        queryKey: UPDATE_KEY,
        queryFn: async ({ signal }) => {
            try {
                const res = await api!.axiosInstance.get<CosmiralUpdateInfo>(`${api!.basePath}/Cosmiral/Update`, {
                    headers: { Authorization: api!.authorizationHeader }, signal
                });
                return res.data;
            } catch (err) {
                if ((err as { response?: { status?: number } }).response?.status === 404) return null;
                throw err;
            }
        },
        enabled: !!api,
        // Asked every time the control panel opens (the saved answer may be from before an update)
        staleTime: 0,
        // Waiting for the server to come back: every few seconds even while it does not answer
        refetchInterval: query => (waiting || isBusy(query.state.data) ? BUSY_INTERVAL : IDLE_INTERVAL),
        retry: false
    });
};

const useUpdateAction = (path: string) => {
    const { api } = useApi();
    return useMutation({
        mutationFn: async () => (await api!.axiosInstance.post<CosmiralUpdateInfo>(`${api!.basePath}/Cosmiral/Update/${path}`, null, {
            headers: { Authorization: api!.authorizationHeader }
        })).data,
        onSuccess: data => queryClient.setQueryData(UPDATE_KEY, data)
    });
};

/** Looks for a new version now. */
export const useCheckUpdate = () => useUpdateAction('Check');

/** Downloads and installs the newest version (the server restarts by itself). */
export const useInstallUpdate = () => useUpdateAction('Install');
