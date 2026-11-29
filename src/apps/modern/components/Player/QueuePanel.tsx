/**
 * The list next to the player: "Up next" for songs, the parts of an audiobook. Tap one to jump to it; it keeps what
 * plays in sight. The songs played here can be changed:
 *  - moved: dragging the handle (mouse or finger), or with the remote and the keyboard: OK on the handle, ↑ / ↓, OK;
 *  - taken out: the ✕ of the row, or swiping it to the left on a phone (not the one that plays);
 *  - all of them taken out ("Clear", the one that plays stays) or kept as a playlist ("Save as playlist").
 */
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import React, { type FC, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import globalize from 'lib/globalize';

import { centerInside } from './MusicVisual';
import { dropIndex, stepIndex } from './queueEdit';
import { TICKS_PER_MS, clock } from './time';

/** What can be done with the list of songs played here. */
export interface QueueEdit {
    onMove: (playlistItemId: string, newIndex: number) => void;
    onRemove: (playlistItemId: string) => void;
    onClear: () => void;
    onSave: () => void;
}

interface QueuePanelProps {
    title: string;
    playlist: BaseItemDto[];
    index: number;
    playing: boolean;
    onPick: (e: React.MouseEvent<HTMLButtonElement>) => void;
    /** Only for the songs played on this device. */
    edit?: QueueEdit | null;
}

/** How far a finger or the mouse goes before it is a drag (or a swipe), not a tap. */
const MOVE_PX = 8;
/** How far a row is swiped to the left to take it out. */
const REMOVE_PX = 90;

const idOf = (row: Element | null) => (row as HTMLElement | null)?.dataset.id ?? '';

/**
 * A finger or the mouse on the list: the handle drags a song to another place, a row swiped to the left goes out.
 * The tap that ends either does not play the song.
 */
const usePointerEdit = (list: React.RefObject<HTMLOListElement>, edit: QueueEdit | null | undefined) => {
    const latest = useRef(edit);
    latest.current = edit;
    useEffect(() => {
        const element = list.current;
        if (!element || !edit) return;
        let gesture: { kind: 'drag' | 'swipe', row: HTMLElement, from: number, x: number, y: number, middles: number[], id: number, moved: boolean } | null = null;
        let swallowClick = false;
        const rows = () => [ ...element.querySelectorAll<HTMLElement>(':scope > li') ];
        const reset = (row: HTMLElement) => {
            row.style.translate = '';
            row.style.opacity = '';
            row.classList.remove('is-dragging');
        };
        const onDown = (e: PointerEvent) => {
            const target = e.target as HTMLElement;
            const row = target.closest<HTMLElement>('li[data-id]');
            if (!row || e.button > 0) return;
            const handle = target.closest('.abp-q-handle');
            // Swipes are for fingers, on the rows that can go out
            const kind = handle ? 'drag' : 'swipe';
            if (kind === 'swipe' && (e.pointerType === 'mouse' || !row.querySelector('.abp-q-remove'))) return;
            const all = rows();
            gesture = {
                kind, row, from: all.indexOf(row), x: e.clientX, y: e.clientY, id: e.pointerId, moved: false,
                middles: all.map(r => {
                    const box = r.getBoundingClientRect();
                    return box.top + (box.height / 2);
                })
            };
            if (kind === 'drag') handle?.setPointerCapture?.(e.pointerId);
        };
        const onMove = (e: PointerEvent) => {
            if (gesture?.id !== e.pointerId) return;
            const dx = e.clientX - gesture.x;
            const dy = e.clientY - gesture.y;
            if (!gesture.moved && Math.hypot(dx, dy) < MOVE_PX) return;
            // A finger going up or down on a row scrolls the list
            if (!gesture.moved && gesture.kind === 'swipe' && Math.abs(dy) > Math.abs(dx)) {
                gesture = null;
                return;
            }
            gesture.moved = true;
            if (gesture.kind === 'drag') {
                gesture.row.classList.add('is-dragging');
                gesture.row.style.translate = `0 ${dy}px`;
            } else {
                gesture.row.style.translate = `${Math.min(0, dx)}px 0`;
                gesture.row.style.opacity = String(Math.max(0.3, 1 + (Math.min(0, dx) / (REMOVE_PX * 2))));
            }
        };
        const onUp = (e: PointerEvent) => {
            if (gesture?.id !== e.pointerId) return;
            const { kind, row, from, middles, moved, x } = gesture;
            gesture = null;
            reset(row);
            if (!moved) return;
            swallowClick = true;
            const id = idOf(row);
            if (kind === 'drag') {
                const to = dropIndex(middles, from, e.clientY);
                if (to !== from) latest.current?.onMove(id, to);
            } else if (e.clientX - x <= -REMOVE_PX) {
                latest.current?.onRemove(id);
            }
        };
        const onCancel = () => {
            if (gesture) reset(gesture.row);
            gesture = null;
        };
        const onClick = (e: MouseEvent) => {
            if (!swallowClick) return;
            swallowClick = false;
            e.stopPropagation();
            e.preventDefault();
        };
        element.addEventListener('pointerdown', onDown);
        element.addEventListener('pointermove', onMove);
        element.addEventListener('pointerup', onUp);
        element.addEventListener('pointercancel', onCancel);
        element.addEventListener('click', onClick, true);
        return () => {
            element.removeEventListener('pointerdown', onDown);
            element.removeEventListener('pointermove', onMove);
            element.removeEventListener('pointerup', onUp);
            element.removeEventListener('pointercancel', onCancel);
            element.removeEventListener('click', onClick, true);
        };
    }, [ list, edit ]);
};

const HandleIcon = () => <svg viewBox='0 0 24 24' aria-hidden='true'><path d='M8 6h8M8 12h8M8 18h8' /></svg>;

interface RowProps {
    item: BaseItemDto;
    place: number;
    current: boolean;
    playing: boolean;
    editable: boolean;
    moving: boolean;
    onPick: (e: React.MouseEvent<HTMLButtonElement>) => void;
    onHandle: (e: React.MouseEvent<HTMLButtonElement>) => void;
    onHandleKey: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
    onRemove: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

const QueueRow: FC<RowProps> = ({ item, place, current, playing, editable, moving, onPick, onHandle, onHandleKey, onRemove }) => {
    const id = item.PlaylistItemId ?? '';
    const name = item.Name ?? '';
    return (
        <li data-id={id} className={moving ? 'is-moving' : undefined}>
            <button type='button' data-id={id} className={current ? 'abp-q-pick is-current' : 'abp-q-pick'} onClick={onPick}>
                <span className='abp-ch-n'>{current && playing ? <span className='abp-eq'><i /><i /><i /></span> : place + 1}</span>
                <span className='abp-ch-name'>{name}</span>
                {item.RunTimeTicks ? <span className='abp-ch-time'>{clock(item.RunTimeTicks / TICKS_PER_MS)}</span> : null}
            </button>
            {editable && (
                <>
                    <button
                        type='button'
                        data-id={id}
                        className='abp-q-handle'
                        onClick={onHandle}
                        onKeyDown={onHandleKey}
                        aria-pressed={moving}
                        aria-label={globalize.translate(moving ? 'ApQueueMoving' : 'ApQueueMove', name)}
                        title={globalize.translate('ApQueueMoveHint')}
                    >
                        <HandleIcon />
                    </button>
                    {current ? <span className='abp-q-space' aria-hidden='true' /> : (
                        <button type='button' data-id={id} className='abp-q-remove' onClick={onRemove} aria-label={globalize.translate('ApQueueRemove', name)} title={globalize.translate('ApQueueRemove', name)}>✕</button>
                    )}
                </>
            )}
        </li>
    );
};

const QueuePanel: FC<QueuePanelProps> = ({ title, playlist, index, playing, onPick, edit }) => {
    const list = useRef<HTMLOListElement>(null);
    useEffect(() => {
        centerInside(list.current, list.current?.querySelector('.is-current'));
    }, [ index, playlist.length ]);
    usePointerEdit(list, edit);

    // The song being moved with the arrows (OK on its handle starts and ends it)
    const [ moving, setMoving ] = useState<string | null>(null);
    const onHandle = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const id = e.currentTarget.dataset.id ?? '';
        setMoving(m => (m === id ? null : id));
    }, []);
    const onHandleKey = useCallback((e: React.KeyboardEvent<HTMLButtonElement>) => {
        const id = e.currentTarget.dataset.id ?? '';
        if (moving !== id || !edit) return;
        if (e.key === 'Escape') {
            setMoving(null);
            return;
        }
        const step = ({ ArrowUp: -1, ArrowDown: 1 } as Record<string, -1 | 1>)[e.key];
        if (!step) return;
        // The arrows move the song, not the focus
        e.preventDefault();
        e.stopPropagation();
        const from = playlist.findIndex(p => p.PlaylistItemId === id);
        const to = stepIndex(from, playlist.length, step);
        if (to !== null) edit.onMove(id, to);
    }, [ moving, edit, playlist ]);
    // Moving ends when the focus goes to something else. Moved in the list, its button leaves the page an instant
    // (it loses the focus without going anywhere): it gets the focus back
    const onBlur = useCallback((e: React.FocusEvent<HTMLOListElement>) => {
        if ((e.target as HTMLElement).classList.contains('abp-q-handle') && e.relatedTarget) setMoving(null);
    }, []);
    useLayoutEffect(() => {
        if (!moving) return;
        const handle = [ ...list.current?.querySelectorAll<HTMLElement>('.abp-q-handle') ?? [] ].find(h => h.dataset.id === moving);
        if (!handle) {
            setMoving(null);
            return;
        }
        if (document.activeElement !== handle) handle.focus({ preventScroll: true });
        handle.scrollIntoView({ block: 'nearest' });
    }, [ moving, playlist ]);
    const onRemove = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
        const id = e.currentTarget.dataset.id;
        if (!id || !edit) return;
        // The focus goes on to the next song (or the one before), not out of the list
        const row = e.currentTarget.closest('li');
        const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>('.abp-q-pick');
        next?.focus();
        edit.onRemove(id);
    }, [ edit ]);

    const editable = !!edit;
    return (
        <aside className={editable ? 'abp-chapters abp-queue is-editable' : 'abp-chapters abp-queue'}>
            <h3>{title}</h3>
            <ol ref={list} onBlur={onBlur}>
                {playlist.map((p, i) => (
                    <QueueRow
                        key={p.PlaylistItemId ?? p.Id}
                        item={p}
                        place={i}
                        current={i === index}
                        playing={playing}
                        editable={editable && !!p.PlaylistItemId}
                        moving={moving !== null && moving === p.PlaylistItemId}
                        onPick={onPick}
                        onHandle={onHandle}
                        onHandleKey={onHandleKey}
                        onRemove={onRemove}
                    />
                ))}
            </ol>
            {edit && (
                <div className='abp-q-actions'>
                    {playlist.length > 1 && <button type='button' className='abp-chip' onClick={edit.onClear}>{globalize.translate('ApQueueClear')}</button>}
                    <button type='button' className='abp-chip' onClick={edit.onSave}>{globalize.translate('ApQueueSave')}</button>
                </div>
            )}
        </aside>
    );
};

export default QueuePanel;
