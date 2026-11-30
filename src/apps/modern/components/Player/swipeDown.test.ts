import { describe, expect, it } from 'vitest';

import { startsOwnGesture } from './swipeDown';

const player = () => {
    const root = document.createElement('div');
    root.innerHTML = `
        <header class="abp-top"><span class="label">Now playing</span></header>
        <aside class="abp-chapters"><button class="song">A song</button></aside>
        <input type="range" class="seek" />
        <div class="scroller"><p class="deep">Lyrics</p></div>`;
    return root;
};

describe('startsOwnGesture', () => {
    it('a finger on the top of the player closes it', () => {
        const root = player();
        expect(startsOwnGesture(root.querySelector('.label'), root)).toBe(false);
    });

    it('the queue and the sliders keep their own gestures', () => {
        const root = player();
        expect(startsOwnGesture(root.querySelector('.song'), root)).toBe(true);
        expect(startsOwnGesture(root.querySelector('.seek'), root)).toBe(true);
    });

    it('a part already scrolled down scrolls back instead of closing', () => {
        const root = player();
        const scroller = root.querySelector('.scroller') as HTMLElement;
        Object.defineProperty(scroller, 'scrollTop', { value: 40 });
        expect(startsOwnGesture(root.querySelector('.deep'), root)).toBe(true);
    });
});
