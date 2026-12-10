/** One text: a string, or the forms of a plural by CLDR category (`zero` is used for exactly 0 before the category). `{n}` is the number. */
export type Entry = string | {
    zero?: string;
    one?: string;
    two?: string;
    few?: string;
    many?: string;
    other: string;
};
/** Every text the screens show, including the accessibility labels. The content of a message is never in here and is never translated (INB-23.4). */
export interface Dictionary {
    'bell.label': string;
    'bell.label.unseen': Entry;
    'bell.label.unread': Entry;
    'bell.label.unseen.over': string;
    'bell.label.unread.over': string;
    'panel.title': string;
    'panel.close': string;
    'panel.viewAll': string;
    'header.markAllRead': string;
    'header.archiveRead': string;
    'header.deleteAll': string;
    'header.select': string;
    'header.cancelSelect': string;
    'header.moreActions': string;
    'header.selected': Entry;
    'header.markRead': string;
    'item.select': string;
    'confirm.deleteAll.title': string;
    'confirm.deleteAll.body': string;
    'list.label': string;
    'list.loading': string;
    'list.empty.title': string;
    'list.empty.body': string;
    'list.error.title': string;
    'list.error.retry': string;
    'list.error.disabledOrigin': string;
    'list.stale': string;
    'list.offline.empty': string;
    'list.offline': string;
    'list.loadMore': string;
    'list.loadingMore': string;
    'list.end': string;
    'list.unidentified': string;
    'list.newPill': Entry;
    'tabs.label': string;
    'tabs.all': string;
    'tabs.count': Entry;
    'item.unread': string;
    'item.read': string;
    'item.archived': string;
    'item.menu': string;
    'item.menu.markRead': string;
    'item.menu.markUnread': string;
    'item.menu.archive': string;
    'item.menu.unarchive': string;
    'item.menu.delete': string;
    'item.severity.low': string;
    'item.severity.medium': string;
    'item.severity.high': string;
    'item.image': string;
    'time.now': string;
    'time.minutes': Entry;
    'time.hours': Entry;
    'time.days': Entry;
    'undo.action': string;
    'undo.archived': Entry;
    'confirm.delete.title': Entry;
    'confirm.delete.body': string;
    'confirm.delete.confirm': string;
    'confirm.cancel': string;
    'bulk.working': string;
    'bulk.failed': string;
    'live.newMessage': Entry;
}
export type DictionaryKey = keyof Dictionary;
/** The languages built in, keyed by the `code` of `i18n/languages.json`: every language released at launch (en, pt, es, fr, ru, ja, zh-Hans and zh-Hant on 2026-11-25). The other languages join when they are released. */
export declare const DICTIONARIES: Readonly<Record<string, Dictionary>>;
/**
 * The `short` tag of each language, to match `pt`, `pt-PT` or `es-MX` to the built-in dictionary of the same language. Chinese has no entry here: the script
 * or the region of the tag decides between `zh-Hans` and `zh-Hant` (see `resolveLanguage`).
 */
export declare const LANGUAGE_BY_SHORT: Readonly<Record<string, string>>;
/** Languages written right to left (the web CSS mirrors through `dir`). */
export declare const RTL_SHORTS: readonly string[];
