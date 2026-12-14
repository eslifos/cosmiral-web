/**
 * Settings of the assistant (server: Cosmiral/Assistant/Settings). The keys are never sent back: only whether each one
 * is saved. A null key in what is saved keeps the one on the server; an empty one removes it.
 */
import { useMutation, useQuery } from '@tanstack/react-query';

import { useApi } from 'hooks/useApi';
import { queryClient } from 'utils/query/queryClient';

export type AssistantProvider = 'claude' | 'gemini' | 'openai';

export interface AssistantSettings {
    Provider: AssistantProvider;
    ClaudeModel: string;
    GeminiModel: string;
    OpenAiModel: string;
    HasClaudeKey: boolean;
    HasGeminiKey: boolean;
    HasOpenAiKey: boolean;
    ClaudeApiKey?: string | null;
    GeminiApiKey?: string | null;
    OpenAiApiKey?: string | null;
    EnabledUserIds: string[];
    DailyLimit: number;
}

export const ASSISTANT_SETTINGS_KEY = [ 'CosmiralAssistantSettings' ];

/** The settings; null when the server does not have the assistant (older image). */
export const useAssistantSettings = () => {
    const { api } = useApi();
    return useQuery({
        queryKey: ASSISTANT_SETTINGS_KEY,
        queryFn: async ({ signal }) => {
            try {
                const res = await api!.axiosInstance.get<AssistantSettings>(`${api!.basePath}/Cosmiral/Assistant/Settings`, {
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

export const useSaveAssistantSettings = () => {
    const { api } = useApi();
    return useMutation({
        mutationFn: async (settings: AssistantSettings) => {
            const res = await api!.axiosInstance.post<AssistantSettings>(`${api!.basePath}/Cosmiral/Assistant/Settings`, settings, {
                headers: { Authorization: api!.authorizationHeader }
            });
            return res.data;
        },
        onSuccess: data => {
            queryClient.setQueryData(ASSISTANT_SETTINGS_KEY, data);
            // The users just enabled (or disabled) see the change on their next page
            void queryClient.invalidateQueries({ queryKey: [ 'CosmiralAssistantStatus' ] });
        }
    });
};

/** Checks the saved key and model; null when they work, otherwise what failed (Key, Model, Limit, Provider). */
export const useTestAssistant = () => {
    const { api } = useApi();
    return useMutation({
        mutationFn: async () => {
            const res = await api!.axiosInstance.post<{ Code?: string | null }>(`${api!.basePath}/Cosmiral/Assistant/Test`, null, {
                headers: { Authorization: api!.authorizationHeader },
                timeout: 60_000
            });
            return res.data.Code ?? null;
        }
    });
};

/** The models offered for each provider; any other name can be typed. */
export const MODELS: Record<AssistantProvider, { id: string, labelKey: string }[]> = {
    claude: [
        { id: 'claude-opus-5-5', labelKey: 'AiModelOpus' },
        { id: 'claude-sonnet-5-5', labelKey: 'AiModelSonnet' },
        { id: 'claude-haiku-5-5', labelKey: 'AiModelHaiku' }
    ],
    gemini: [
        { id: 'gemini-2.5-flash', labelKey: 'AiModelGeminiFlash' },
        { id: 'gemini-2.5-pro', labelKey: 'AiModelGeminiPro' }
    ],
    openai: [
        { id: 'gpt-5-mini', labelKey: 'AiModelGptMini' },
        { id: 'gpt-5', labelKey: 'AiModelGpt' }
    ]
};
