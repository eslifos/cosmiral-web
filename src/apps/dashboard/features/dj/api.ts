/**
 * Settings of the DJ that talks between the songs of a radio (server: Cosmiral/Dj/Settings). Everything is on the
 * local network: Ollama writes what it says, a natural voice (on a computer with a GPU) or Piper reads it.
 */
import { useMutation, useQuery } from '@tanstack/react-query';

import { useApi } from 'hooks/useApi';
import { queryClient } from 'utils/query/queryClient';

export interface DjSettings {
    EnabledUserIds: string[];
    LlmUrl: string;
    LlmModel: string;
    VoiceUrl: string;
    VoiceModel: string;
    VoiceName: string;
    FallbackUrl: string;
    FallbackVoice: string;
    SongsPerTalk: number;
}

export interface DjTestResult {
    Talk: { Id: string, Text?: string | null, Voice?: string | null };
    LlmOk: boolean;
    LlmError?: string | null;
    VoiceOk: boolean;
    VoiceError?: string | null;
    FallbackOk: boolean;
    FallbackError?: string | null;
}

export const DJ_SETTINGS_KEY = [ 'CosmiralDjSettings' ];

/** The settings; null when the server does not have the DJ (older image). */
export const useDjSettings = () => {
    const { api } = useApi();
    return useQuery({
        queryKey: DJ_SETTINGS_KEY,
        queryFn: async ({ signal }) => {
            try {
                const res = await api!.axiosInstance.get<DjSettings>(`${api!.basePath}/Cosmiral/Dj/Settings`, {
                    headers: { Authorization: api!.authorizationHeader }, signal
                });
                return res.data;
            } catch (err) {
                if ((err as { response?: { status?: number } }).response?.status === 404) return null;
                throw err;
            }
        },
        enabled: !!api,
        retry: false
    });
};

export const useSaveDjSettings = () => {
    const { api } = useApi();
    return useMutation({
        mutationFn: async (settings: DjSettings) => {
            const res = await api!.axiosInstance.post<DjSettings>(`${api!.basePath}/Cosmiral/Dj/Settings`, settings, {
                headers: { Authorization: api!.authorizationHeader }
            });
            return res.data;
        },
        onSuccess: data => {
            queryClient.setQueryData(DJ_SETTINGS_KEY, data);
            void queryClient.invalidateQueries({ queryKey: [ 'CosmiralDjStatus' ] });
        }
    });
};

/** Writes and reads a talk with the saved settings: what worked, and a talk to listen to. */
export const useTestDj = () => {
    const { api } = useApi();
    return useMutation({
        mutationFn: async () => {
            const res = await api!.axiosInstance.post<DjTestResult>(`${api!.basePath}/Cosmiral/Dj/Test`, null, {
                headers: { Authorization: api!.authorizationHeader },
                // Loading the model and the voices for the first time takes a while
                timeout: 240_000
            });
            return res.data;
        }
    });
};

/** The address of the audio of a talk, for an <audio> of the page. */
export const useTalkAudioUrl = (id: string | undefined) => {
    const { api } = useApi();
    if (!api || !id) return undefined;
    return `${api.basePath}/Cosmiral/Dj/Talks/${encodeURIComponent(id)}/Audio?ApiKey=${encodeURIComponent(api.accessToken)}`;
};
