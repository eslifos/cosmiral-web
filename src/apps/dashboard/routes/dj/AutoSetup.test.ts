import { describe, expect, it, vi } from 'vitest';

import type { DjSettings, DjSetup } from '../../features/dj/api';
import { setupLines } from './AutoSetup';

vi.mock('lib/globalize', () => ({ default: { translate: (key: string) => key } }));
vi.mock('hooks/useApi', () => ({ useApi: () => ({}) }));

const settings = (over: Partial<DjSettings> = {}): DjSettings => ({
    EnabledUserIds: [], LlmUrl: '', LlmModel: 'qwen3:1.7b', VoiceUrl: '', VoiceModel: 'tts-1-es', VoiceName: 'Ryan',
    FallbackUrl: '', FallbackVoice: 'es_MX-claude-high', SongsPerTalk: 3, ...over
});
const found = (over: Partial<DjSetup> = {}): DjSetup => ({
    OllamaModels: [], GeminiReady: false, Voices: [], PiperBundled: true, Suggested: settings(), ...over
});
const texts = (setup: DjSetup) => setupLines(setup).map(l => `${l.severity}:${l.text}`);

describe('setupLines', () => {
    it('Ollama with its model, no natural voice, the bundled Piper', () => {
        const setup = found({ OllamaUrl: 'http://127.0.0.1:11434', OllamaModels: [ 'qwen3:1.7b' ], Suggested: settings({ LlmUrl: 'http://127.0.0.1:11434' }) });
        expect(texts(setup)).toEqual([ 'success:DjSetupOllama', 'info:DjSetupNoVoice', 'success:DjSetupPiperBundled' ]);
    });

    it('Gemini writes even when Ollama has no model', () => {
        const setup = found({ OllamaUrl: 'http://127.0.0.1:11434', ModelToDownload: 'qwen3:1.7b', GeminiReady: true, Suggested: settings({ LlmUrl: 'gemini' }) });
        expect(texts(setup)[0]).toBe('success:DjSetupGemini');
    });

    it('asks to download the model when nothing else writes', () => {
        const setup = found({ OllamaUrl: 'http://127.0.0.1:11434', ModelToDownload: 'qwen3:1.7b', Suggested: settings({ LlmUrl: 'http://127.0.0.1:11434' }) });
        expect(texts(setup)[0]).toBe('warning:DjSetupOllamaEmpty');
    });

    it('warns when nothing writes and there is no Piper', () => {
        const setup = found({ PiperBundled: false, Suggested: settings({ VoiceUrl: 'http://127.0.0.1:8881', VoiceName: 'mx_mujer' }) });
        expect(texts(setup)).toEqual([ 'warning:DjSetupNoWriter', 'success:DjSetupVoice', 'warning:DjSetupNoPiper' ]);
    });
});
