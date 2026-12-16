/**
 * Settings of the DJ that talks between the songs of a radio (server: Cosmiral/Dj/Settings). Everything is on the
 * local network: Ollama (or Gemini) writes what it says, a natural voice or Piper (it comes with Cosmiral) reads it.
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
    /** This server has the Piper that comes with Cosmiral. */
    FallbackBundled?: boolean;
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

/** What the server found for the DJ (Ollama, a natural voice, Piper) and the settings it suggests (not saved). */
export interface DjSetup {
    OllamaUrl?: string | null;
    OllamaModels: string[];
    ModelToDownload?: string | null;
    GeminiReady: boolean;
    VoiceUrl?: string | null;
    Voices: string[];
    PiperUrl?: string | null;
    PiperBundled: boolean;
    Suggested: DjSettings;
}

export interface DjDownload {
    Model: string;
    Running: boolean;
    Done: boolean;
    Error?: string | null;
    Completed: number;
    Total: number;
}

/** Looks for what the DJ uses where it usually is; takes a few seconds. */
export const useDetectDj = () => {
    const { api } = useApi();
    return useMutation({
        mutationFn: async () => {
            const res = await api!.axiosInstance.post<DjSetup>(`${api!.basePath}/Cosmiral/Dj/Setup/Detect`, null, {
                headers: { Authorization: api!.authorizationHeader },
                timeout: 30_000
            });
            return res.data;
        }
    });
};

/** Starts downloading a model into Ollama. */
export const useStartDjDownload = () => {
    const { api } = useApi();
    return useMutation({
        mutationFn: async (request: { OllamaUrl: string, Model: string }) => {
            const res = await api!.axiosInstance.post<DjDownload>(`${api!.basePath}/Cosmiral/Dj/Setup/Download`, request, {
                headers: { Authorization: api!.authorizationHeader }
            });
            return res.data;
        },
        onSuccess: data => queryClient.setQueryData(DJ_DOWNLOAD_KEY, data)
    });
};

export const DJ_DOWNLOAD_KEY = [ 'CosmiralDjDownload' ];

/** How the download goes, asked every second and a half while it runs. */
export const useDjDownload = (watch: boolean) => {
    const { api } = useApi();
    return useQuery({
        queryKey: DJ_DOWNLOAD_KEY,
        queryFn: async ({ signal }) => {
            const res = await api!.axiosInstance.get<DjDownload | ''>(`${api!.basePath}/Cosmiral/Dj/Setup/Download`, {
                headers: { Authorization: api!.authorizationHeader }, signal
            });
            return res.data || null;
        },
        enabled: !!api && watch,
        refetchInterval: query => (query.state.data?.Running ? 1500 : false)
    });
};
