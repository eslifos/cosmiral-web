import { describe, expect, it } from 'vitest';

import { MODELS, withCurrentModels } from './models';
import type { AssistantSettings } from './api';

const settings = (GeminiModel: string): AssistantSettings => ({
    Provider: 'gemini',
    ClaudeModel: 'claude-opus-5-5',
    GeminiModel,
    OpenAiModel: 'gpt-5-mini',
    HasClaudeKey: false,
    HasGeminiKey: true,
    HasOpenAiKey: false,
    EnabledUserIds: [],
    DailyLimit: 30
});

describe('withCurrentModels', () => {
    it('swaps the retired Gemini 2.5 models for the aliases on the list', () => {
        expect(withCurrentModels(settings('gemini-2.5-flash')).GeminiModel).toBe('gemini-flash-latest');
        expect(withCurrentModels(settings('gemini-2.5-pro')).GeminiModel).toBe('gemini-pro-latest');
        const offered = MODELS.gemini.map(m => m.id);
        expect(offered).toContain(withCurrentModels(settings('gemini-2.5-pro')).GeminiModel);
    });

    it('keeps any other model as it was typed', () => {
        const typed = settings('gemini-3.8-flash');
        expect(withCurrentModels(typed)).toBe(typed);
    });
});
