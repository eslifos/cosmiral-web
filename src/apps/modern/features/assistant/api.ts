import { useQuery } from '@tanstack/react-query';
import type { Api } from '@jellyfin/sdk';

import { useApi } from 'hooks/useApi';
import type { HomeCard } from 'apps/modern/components/QuickHome/parts';

import type { AssistantError } from './suggestions';

export type { AssistantError } from './suggestions';

export const ASSISTANT_STATUS_KEY = [ 'CosmiralAssistantStatus' ];

export interface AssistantStatus {
    Enabled: boolean;
    Remaining?: number | null;
}

export interface AssistantMessage {
    Role: 'user' | 'assistant';
    Text: string;
}

export interface AssistantRecommendation {
    Id: string;
    Reason: string;
    Card?: HomeCard | null;
}

export interface AssistantAnswer {
    Text: string;
    Items: AssistantRecommendation[];
    Remaining?: number | null;
}

/** An error of the assistant, with why (a plain object: `instanceof` on a subclass of Error fails once transpiled). */
export interface AssistantFailure {
    assistantError: AssistantError;
}

const failure = (code: AssistantError): AssistantFailure => ({ assistantError: code });

/** Why a question failed: the code the server sent, or Provider for anything unexpected. */
export const failureCode = (err: unknown): AssistantError =>
    (err as Partial<AssistantFailure> | null)?.assistantError ?? 'Provider';

/** Whether the signed-in user can use the assistant; disabled when the server does not have it (old image). */
export const useAssistantStatus = () => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: [ ...ASSISTANT_STATUS_KEY, user?.Id ],
        queryFn: async ({ signal }) => {
            try {
                const res = await api!.axiosInstance.get<AssistantStatus>(`${api!.basePath}/Cosmiral/Assistant/Status`, {
                    headers: { Authorization: api!.authorizationHeader },
                    signal
                });
                return res.data;
            } catch (err) {
                if ((err as { response?: { status?: number } }).response?.status === 404) return { Enabled: false };
                throw err;
            }
        },
        enabled: !!api && !!user,
        staleTime: 5 * 60 * 1000,
        retry: false
    });
};

/** Asks the assistant, with the conversation so far (the last message is the new question). */
export const askAssistant = async (api: Api, messages: AssistantMessage[], libraryId: string | undefined, signal: AbortSignal) => {
    try {
        const res = await api.axiosInstance.post<AssistantAnswer>(`${api.basePath}/Cosmiral/Assistant/Chat`, {
            Messages: messages,
            LibraryId: libraryId ?? null
        }, {
            headers: { Authorization: api.authorizationHeader },
            signal,
            // Searching the libraries and thinking can take a while
            timeout: 120_000
        });
        return res.data;
    } catch (err) {
        const response = (err as { response?: { status?: number, data?: { Code?: AssistantError } } }).response;
        if (!response) throw failure('Network');
        throw failure(response.data?.Code ?? 'Provider');
    }
};
