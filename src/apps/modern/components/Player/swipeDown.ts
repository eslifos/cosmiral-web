/**
 * The full player follows a finger down and, past a distance, goes back to the small bar (as the small bar opens it
 * with a finger up). Not from what scrolls or slides on its own: the queue, the lyrics, the studio, a slider, or a
 * part that is already scrolled down.
 */
import { type RefObject, useEffect, useRef } from 'react';

/** How far down closes it. */
const CLOSE_PX = 90;
/** What a finger moves by itself. */
const OWN_GESTURE = '.abp-chapters, .abp-lyrics, .abp-studio-body, input, [role="slider"], textarea, select';

/** Whether a finger put on this target belongs to something that scrolls or slides. */
export const startsOwnGesture = (target: Element | null, root: Element) => {
    if (!target || target.closest(OWN_GESTURE)) return true;
    for (let el: Element | null = target; el && el !== root; el = el.parentElement) {
        if (el.scrollTop > 0) return true;
    }
    return false;
};

export const useSwipeDownToClose = (root: RefObject<HTMLElement>, onClose: () => void) => {
    const latest = useRef(onClose);
    latest.current = onClose;
    useEffect(() => {
        const element = root.current;
        if (!element) return;
        let start: { x: number, y: number, id: number } | null = null;
        const move = (dy: number) => {
            element.style.translate = dy ? `0 ${dy}px` : '';
            element.style.opacity = dy ? String(Math.max(0.4, 1 - (dy / 400))) : '';
        };
        const onDown = (e: PointerEvent) => {
            if (e.pointerType === 'mouse' || startsOwnGesture(e.target as Element | null, element)) return;
            start = { x: e.clientX, y: e.clientY, id: e.pointerId };
        };
        const onMove = (e: PointerEvent) => {
            if (start?.id !== e.pointerId) return;
            const dy = e.clientY - start.y;
            const dx = e.clientX - start.x;
            move(dy > Math.abs(dx) ? dy * 0.6 : 0);
        };
        const onUp = (e: PointerEvent) => {
            if (start?.id !== e.pointerId) return;
            const dy = e.clientY - start.y;
            const dx = e.clientX - start.x;
            start = null;
            move(0);
            if (dy >= CLOSE_PX && dy > Math.abs(dx) * 1.5) latest.current();
        };
        const onCancel = () => {
            start = null;
            move(0);
        };
        element.addEventListener('pointerdown', onDown);
        element.addEventListener('pointermove', onMove);
        element.addEventListener('pointerup', onUp);
        element.addEventListener('pointercancel', onCancel);
        return () => {
            element.removeEventListener('pointerdown', onDown);
            element.removeEventListener('pointermove', onMove);
            element.removeEventListener('pointerup', onUp);
            element.removeEventListener('pointercancel', onCancel);
        };
    }, [ root ]);
};
