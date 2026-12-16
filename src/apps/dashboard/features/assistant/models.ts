import type { AssistantProvider, AssistantSettings } from './api';

/** The models offered for each provider; any other name can be typed. */
export const MODELS: Record<AssistantProvider, { id: string, labelKey: string }[]> = {
    claude: [
        { id: 'claude-opus-5-5', labelKey: 'AiModelOpus' },
        { id: 'claude-sonnet-5-5', labelKey: 'AiModelSonnet' },
        { id: 'claude-haiku-5-5', labelKey: 'AiModelHaiku' }
    ],
    // Google's aliases follow the current model; fixed versions get retired (2.5 no longer works for new keys)
    gemini: [
        { id: 'gemini-flash-lite-latest', labelKey: 'AiModelGeminiFlashLite' },
        { id: 'gemini-flash-latest', labelKey: 'AiModelGeminiFlash' },
        { id: 'gemini-pro-latest', labelKey: 'AiModelGeminiPro' }
    ],
    openai: [
        { id: 'gpt-5-mini', labelKey: 'AiModelGptMini' },
        { id: 'gpt-5', labelKey: 'AiModelGpt' }
    ]
};

/** Gemini models this page used to offer, which Google retired, and the alias that replaces each. */
const RETIRED_GEMINI: Record<string, string> = {
    'gemini-2.5-flash': 'gemini-flash-latest',
    'gemini-2.5-pro': 'gemini-pro-latest'
};

/** The settings with a retired Gemini model swapped for its alias, so the list shows it and the next save fixes it. */
export const withCurrentModels = (settings: AssistantSettings): AssistantSettings => {
    const current = RETIRED_GEMINI[settings.GeminiModel];
    return current ? { ...settings, GeminiModel: current } : settings;
};
