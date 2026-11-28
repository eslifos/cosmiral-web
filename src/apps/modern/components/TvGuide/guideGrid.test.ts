import { describe, expect, it } from 'vitest';

import { cellBox, floorToStep, inWindow, isOnNow, MINUTE, programAt, SPAN, STEP, stepLeft, stepRight, windowFor, windowSteps } from './guideGrid';

const at = (h: number, m = 0) => Date.UTC(2026, 10, 28, h, m);
const program = (id: string, h1: number, m1: number, h2: number, m2: number) => ({ id, start: at(h1, m1), end: at(h2, m2) });

describe('guideGrid', () => {
    it('floors to the half hour', () => {
        expect(floorToStep(at(9, 47))).toBe(at(9, 30));
        expect(floorToStep(at(9, 30))).toBe(at(9, 30));
        expect(floorToStep(at(9, 5))).toBe(at(9));
    });

    it('keeps the window when the time is already in it', () => {
        expect(windowFor(at(10, 15), at(9), at(9))).toBe(at(9));
    });

    it('moves forward by half hours until the time shows', () => {
        // Window 09:00–11:00; a program at 11:00 moves it to 09:30, one at 12:10 to 10:30
        expect(windowFor(at(11), at(9), at(9))).toBe(at(9, 30));
        expect(windowFor(at(12, 10), at(9), at(9))).toBe(at(10, 30));
    });

    it('moves back by half hours, never before the earliest', () => {
        expect(windowFor(at(10), at(11), at(9))).toBe(at(10));
        expect(windowFor(at(7), at(11), at(9))).toBe(at(9));
    });

    it('finds the program on at a time, else the next, else the last', () => {
        const list = [ program('a', 9, 0, 10, 0), program('b', 10, 0, 11, 30), program('c', 12, 0, 13, 0) ];
        expect(programAt(list, at(10, 15))?.id).toBe('b');
        expect(programAt(list, at(11, 45))?.id).toBe('c');
        expect(programAt(list, at(14))?.id).toBe('c');
        expect(programAt([], at(10))).toBeUndefined();
    });

    it('lists the programs in the window', () => {
        const list = [ program('a', 7, 0, 9, 0), program('b', 8, 30, 9, 30), program('c', 11, 0, 12, 0) ];
        expect(inWindow(list, at(9)).map(p => p.id)).toEqual([ 'b' ]);
    });

    it('places a program, cut to the window', () => {
        expect(cellBox(program('a', 9, 30, 10, 0), at(9), 10)).toEqual({ left: 300, width: 300 });
        // Started before the window and ends after it: the whole width
        expect(cellBox(program('b', 8, 0, 12, 0), at(9), 10)).toEqual({ left: 0, width: (SPAN / MINUTE) * 10 });
    });

    it('knows what is on now', () => {
        expect(isOnNow(program('a', 9, 0, 10, 0), at(9, 59))).toBe(true);
        expect(isOnNow(program('a', 9, 0, 10, 0), at(10))).toBe(false);
    });

    it('right moves the hours by half an hour while the program goes on, then to the next one', () => {
        const long = program('a', 9, 0, 12, 0);
        const next = program('b', 12, 0, 12, 30);
        // Window 09:00–11:00, then 09:30–11:30: the long one goes on past them, the hours move on
        expect(stepRight(long, next, at(9), at(9))).toEqual({ program: long, windowStart: at(9, 30) });
        expect(stepRight(long, next, at(9, 30), at(9))).toEqual({ program: long, windowStart: at(10) });
        // 10:00–12:00: it ends on screen; on to the next one, the hours half an hour on so it shows
        expect(stepRight(long, next, at(10), at(9))).toEqual({ program: next, windowStart: at(10, 30) });
        // The end of the guide
        expect(stepRight(next, undefined, at(11), at(9))).toBeNull();
    });

    it('left moves the hours back by half an hour, then to the previous one, never before now', () => {
        const previous = program('a', 9, 0, 11, 0);
        const current = program('b', 11, 0, 12, 0);
        expect(stepLeft(current, previous, at(10), at(9))).toEqual({ program: previous, windowStart: at(10) });
        // The previous one started before: its last half hour shows
        expect(stepLeft(current, previous, at(11), at(9))).toEqual({ program: previous, windowStart: at(10, 30) });
        // A program that started before the hours on screen: they go back first
        expect(stepLeft(previous, undefined, at(10), at(9))).toEqual({ program: previous, windowStart: at(9, 30) });
        // At now, with nothing before: null (on to the menu)
        expect(stepLeft(previous, undefined, at(9), at(9))).toBeNull();
        // A previous one that already ended: nothing before either
        expect(stepLeft(current, program('z', 7, 0, 9, 0), at(11), at(9))).toBeNull();
    });

    it('lists the half hours of the window', () => {
        expect(windowSteps(at(9))).toEqual([ at(9), at(9) + STEP, at(10), at(10) + STEP ]);
    });
});
