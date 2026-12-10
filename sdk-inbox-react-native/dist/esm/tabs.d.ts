import type { InboxBulkFilter, InboxConfig, InboxFilter } from '@espresso-notify/core/inbox';
export interface InboxTab {
    id: string;
    label: string;
    filter: InboxFilter;
}
/** The feed of the core that holds the messages when there is no tab bar. */
export declare const ALL_FEED = "all";
/** The name of a tab in the language of the UI: the full tag, the tag in lowercase (the key the API takes for `zh-Hans` and `zh-Hant` is `zh-hans` and `zh-hant`), the short one, then English, then the first the project wrote. */
export declare function tabLabel(names: Record<string, string>, language: string, fallback: string): string;
export declare function tabsOf(config: InboxConfig | null, language: string, fallback: string): InboxTab[];
export interface InboxTabsState {
    tabs: InboxTab[];
    /** False when there is one tab or none: the bar is not drawn and the list shows the single feed (INB-21). */
    show: boolean;
    selected: string;
    select(id: string): void;
    /** The feed of the core the list shows. */
    feedId: string;
    filter: InboxFilter;
    /** What a bulk action on this tab sends: its categories and severities. */
    bulkFilter: InboxBulkFilter | undefined;
}
/** The tabs of the project and which one is selected. A tab that disappears from the settings sends the selection back to the first. */
export declare function useInboxTabs(): InboxTabsState;
