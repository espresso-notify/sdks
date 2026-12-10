import type { Dictionary, DictionaryKey } from './dictionaries';
export type { Dictionary, DictionaryKey, Entry } from './dictionaries';
export declare const FALLBACK_LANGUAGE = "en-US";
/** The built-in language that matches a tag (`pt`, `pt-PT`, `es_MX`, `en-GB`), or the fallback. */
export declare function resolveLanguage(tag: string | undefined | null): string;
export declare function directionOf(tag: string | undefined | null): 'ltr' | 'rtl';
export interface Translator {
    /** The language in use (a `code` of the language list). */
    readonly language: string;
    readonly dir: 'ltr' | 'rtl';
    /** The text of a key; for a plural entry pass the number as `n`. A missing key falls back to English; the override wins over both. */
    t(key: DictionaryKey, n?: number): string;
    /** A whole number with Latin digits, grouped by the language. */
    number(n: number): string;
    /** A moment, relative when it is recent ("5 min ago") and a date otherwise, always with Latin digits. */
    time(iso: string, now?: number): string;
    /** The full date and time, for the tooltip and the `<time>` element. */
    dateTime(iso: string): string;
}
export declare function createTranslator(options: {
    language?: string | null;
    messages?: Partial<Dictionary>;
}): Translator;
