/**
 * Handlers that keep the same function between drawings (react/jsx-no-bind), for the usual cases of a form: a field
 * that writes its value or its check into the state, a button that sets a value or opens a page.
 */
import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

/** Writes the value of the field (a text field, a select) into the state. */
export const useTargetValue = <T extends string>(set: (value: T) => void) => useCallback(
    (e: { target: { value: string } }) => set(e.target.value as T),
    [ set ]
);

/** Writes whether the box (a switch, a checkbox) is checked into the state. */
export const useTargetChecked = (set: (checked: boolean) => void) => useCallback(
    (e: { target: { checked: boolean } }) => set(e.target.checked),
    [ set ]
);

/** Sets the state to this value (open or close a dialog, choose a tab). */
export const useSetTo = <T>(set: (value: T) => void, value: T) => useCallback(() => set(value), [ set, value ]);

/**
 * The setters of the fields of an object being edited, each the same function between drawings:
 *  - value('Url'): (value) => update({ Url: value }), for a component that gives the value;
 *  - input('TunerCount', toNumber): for a text field (with a conversion, a function that does not change);
 *  - checked('Hidden'): for a switch or a checkbox.
 */
export const useFieldSetters = <T extends object>(update: (patch: Partial<T>) => void) => useMemo(() => fieldSetters(update), [ update ]);

const asIs = <V>(raw: string) => raw as V;

/** The setters of useFieldSetters, each made the first time it is asked. */
const fieldSetters = <T extends object>(update: (patch: Partial<T>) => void) => {
    const made = new Map<string, unknown>();
    const once = <F>(id: string, make: () => F): F => {
        if (!made.has(id)) made.set(id, make());
        return made.get(id) as F;
    };
    const patch = <K extends keyof T>(key: K, value: T[K]) => update({ [key]: value } as unknown as Partial<T>);
    const setValue = <K extends keyof T>(key: K) => (value: T[K]) => patch(key, value);
    const setInput = <K extends keyof T>(key: K, parse: (raw: string) => T[K]) => (e: { target: { value: string } }) => patch(key, parse(e.target.value));
    const setChecked = <K extends keyof T>(key: K) => (e: { target: { checked: boolean } }) => update({ [key]: e.target.checked } as unknown as Partial<T>);
    return {
        value: <K extends keyof T>(key: K) => once(`value:${String(key)}`, () => setValue(key)),
        input: <K extends keyof T>(key: K, parse: (raw: string) => T[K] = asIs) => once(`input:${String(key)}`, () => setInput(key, parse)),
        checked: <K extends keyof T>(key: K) => once(`checked:${String(key)}`, () => setChecked(key))
    };
};

/** Opens this page of the app. */
export const useGoTo = (path: string) => {
    const navigate = useNavigate();
    return useCallback(() => navigate(path), [ navigate, path ]);
};
