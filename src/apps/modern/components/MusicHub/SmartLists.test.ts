import { describe, expect, it, vi } from 'vitest';

vi.mock('components/playback/playbackmanager', () => ({ playbackManager: {} }));
vi.mock('components/toast/toast', () => ({ default: vi.fn() }));
vi.mock('lib/globalize', () => ({ default: { translate: (key: string) => key } }));
vi.mock('../QuickHome/parts', () => ({ get: vi.fn() }));

import { listOfDraft, smartListName } from './SmartLists';

const draft = {
    name: '  Para correr ',
    genres: 'Dance, trance , ',
    artists: '',
    yearFrom: '1990',
    yearTo: '',
    mood: 'workout',
    energy: 'high',
    bpmMin: '150',
    bpmMax: '175',
    plays: 'never',
    added: '30',
    favorites: false,
    favoriteArtists: true,
    minutesMax: '6',
    limit: '5000',
    order: 'Random' as const
};

describe('listOfDraft', () => {
    it('turns what was written into the rules the server keeps', () => {
        const list = listOfDraft(draft);
        expect(list.Name).toBe('Para correr');
        expect(list.Limit).toBe(1000);
        expect(list.Rules).toMatchObject({
            Genres: [ 'Dance', 'trance' ],
            Artists: [],
            YearFrom: 1990,
            YearTo: null,
            Moods: [ 'workout' ],
            EnergyMin: 0.65,
            EnergyMax: null,
            BpmMin: 150,
            BpmMax: 175,
            PlaysMin: null,
            PlaysMax: 0,
            AddedWithinDays: 30,
            FavoriteArtists: true,
            SecondsMax: 360
        });
    });

    it('leaves out what was left empty or set to any', () => {
        const list = listOfDraft({ ...draft, mood: '', energy: 'any', plays: 'any', added: '0', minutesMax: '', bpmMin: 'x' });
        expect(list.Rules).toMatchObject({ Moods: [], EnergyMin: null, PlaysMax: null, AddedWithinDays: null, SecondsMax: null, BpmMin: null });
    });
});

describe('smartListName', () => {
    it('names the examples in the language of the app and the own lists by their name', () => {
        expect(smartListName({ Id: '1', Name: 'For running', Rules: {}, Order: 'Random', Limit: 1, Example: 'running' })).toBe('MhSmart_running');
        expect(smartListName({ Id: '1', Name: 'Mis rolas', Rules: {}, Order: 'Random', Limit: 1 })).toBe('Mis rolas');
    });
});
