/**
 * The arithmetic of the live TV guide for the remote: a window of hours that moves by half an hour, the program of a
 * channel at a given time, and where each program sits in the window. Times are milliseconds.
 */

export const MINUTE = 60_000;
/** The window moves by this much. */
export const STEP = 30 * MINUTE;
/** The hours seen at once. */
export const SPAN = 2 * 60 * MINUTE;

export interface GuideProgram {
    id: string;
    start: number;
    end: number;
}

/** The half hour a time is in (09:47 → 09:30). */
export const floorToStep = (time: number) => Math.floor(time / STEP) * STEP;

/**
 * The window start that shows `time`: the current one if it already does, else moved by half hours, never before
 * `earliest` (the half hour of now: the guide does not go back to what already ended).
 */
export const windowFor = (time: number, windowStart: number, earliest: number) => {
    let start = windowStart;
    const target = Math.max(time, earliest);
    while (target >= start + SPAN) start += STEP;
    while (target < start && start > earliest) start -= STEP;
    return Math.max(start, earliest);
};

/** Where the focus and the hours go with an arrow. */
export interface GuideStep<T extends GuideProgram> {
    program: T;
    windowStart: number;
}

/**
 * Right: while the program in focus goes on past the hours on screen, they move on by half an hour (it keeps the
 * focus); then the next program. Null at the end of the guide.
 */
export const stepRight = <T extends GuideProgram>(program: T, next: T | undefined, windowStart: number, earliest: number): GuideStep<T> | null => {
    if (program.end > windowStart + SPAN) return { program, windowStart: windowStart + STEP };
    if (!next) return null;
    return { program: next, windowStart: windowFor(next.start, windowStart, earliest) };
};

/**
 * Left: while the program in focus started before the hours on screen (and they are not at now yet), they go back by
 * half an hour; then the previous program, showing its last half hour. Null when there is nothing before (the focus
 * goes on to the menu).
 */
export const stepLeft = <T extends GuideProgram>(program: T, previous: T | undefined, windowStart: number, earliest: number): GuideStep<T> | null => {
    if (program.start < windowStart && windowStart > earliest) return { program, windowStart: windowStart - STEP };
    if (!previous || previous.end <= earliest) return null;
    const target = Math.max(previous.start, previous.end - STEP, earliest);
    return { program: previous, windowStart: windowFor(target, windowStart, earliest) };
};

/** The program of a channel at `time`: the one on then, else the next one, else the last one. */
export const programAt = <T extends GuideProgram>(programs: T[], time: number): T | undefined =>
    programs.find(p => p.start <= time && time < p.end)
    ?? programs.find(p => p.start >= time)
    ?? programs[programs.length - 1];

/** The programs of a channel that show in the window. */
export const inWindow = <T extends GuideProgram>(programs: T[], windowStart: number) =>
    programs.filter(p => p.end > windowStart && p.start < windowStart + SPAN);

/** Where a program sits in the window, in px from the left, with `pxPerMinute`. */
export const cellBox = (program: GuideProgram, windowStart: number, pxPerMinute: number) => {
    const from = Math.max(program.start, windowStart);
    const to = Math.min(program.end, windowStart + SPAN);
    return {
        left: ((from - windowStart) / MINUTE) * pxPerMinute,
        width: Math.max(0, ((to - from) / MINUTE) * pxPerMinute)
    };
};

/** Whether a program is on at `now`. */
export const isOnNow = (program: GuideProgram, now: number) => program.start <= now && now < program.end;

/** The half hours of the window, for the row of times above the grid. */
export const windowSteps = (windowStart: number) => {
    const steps: number[] = [];
    for (let t = windowStart; t < windowStart + SPAN; t += STEP) steps.push(t);
    return steps;
};
