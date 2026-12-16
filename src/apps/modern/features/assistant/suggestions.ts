/** Ready-made questions for the kind of library; after the first answer, follow-ups. */
export const suggestionKeys = (collectionType?: string | null, followUp = false) => {
    if (followUp) return [ 'AiFollowMore', 'AiFollowShorter', 'AiFollowDifferent' ];
    switch (collectionType) {
        case 'music': return [ 'AiSuggestMusicMood', 'AiSuggestMusicNew', 'AiSuggestMusicLike' ];
        case 'books': return [ 'AiSuggestBookShort', 'AiSuggestBookNew', 'AiSuggestBookLike' ];
        default: return [ 'AiSuggestTonight', 'AiSuggestShort', 'AiSuggestSurprise', 'AiSuggestFamily' ];
    }
};

/** Why the assistant could not answer (the code the server sends, or Network when it was not reached). */
export type AssistantError = 'Disabled' | 'Empty' | 'DailyLimit' | 'Key' | 'Model' | 'Limit' | 'Busy' | 'Refused' | 'Provider' | 'Network';

/** The text to show for each error. */
export const ERROR_KEYS: Record<AssistantError, string> = {
    Disabled: 'AiErrorDisabled',
    Empty: 'AiErrorProvider',
    DailyLimit: 'AiErrorDailyLimit',
    Key: 'AiErrorConfig',
    Model: 'AiErrorConfig',
    Limit: 'AiErrorBusy',
    Busy: 'AiErrorBusy',
    Refused: 'AiErrorRefused',
    Provider: 'AiErrorProvider',
    Network: 'AiErrorNetwork'
};
