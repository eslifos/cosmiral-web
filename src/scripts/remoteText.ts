/**
 * Words typed on a phone that controls this app (the "SendString" command of a remote control): into the text field in
 * focus, as if typed there; on a TV without one, into its search (opened with them when it is not on screen).
 */
import { REMOTE_TEXT_EVENT } from 'apps/modern/components/TvSearch/events';
import layoutManager from 'components/layoutManager';

const NOT_TEXT = [ 'button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'file', 'color' ];

const textField = (el: Element | null): HTMLInputElement | HTMLTextAreaElement | null => {
    if (el instanceof HTMLTextAreaElement) return el;
    return el instanceof HTMLInputElement && !NOT_TEXT.includes(el.type) ? el : null;
};

export const receiveRemoteText = (text: string) => {
    const field = textField(document.activeElement);
    if (field) {
        // Through the setter of the element, so the pages that follow the field (React) see the change
        const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(field, text);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        return;
    }
    if (!layoutManager.tv) return;
    if (window.location.hash.startsWith('#/search')) {
        window.dispatchEvent(new CustomEvent(REMOTE_TEXT_EVENT, { detail: { text } }));
    } else if (text) {
        window.location.hash = `#/search?query=${encodeURIComponent(text)}`;
    }
};
