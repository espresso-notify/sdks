import type { ReactElement, ReactNode } from 'react';
import type { InboxCount, InboxMessage } from '@espresso-notify/core/inbox';
import type { InboxTab } from './tabs';
/** What a custom bell receives. Render a pressable of at least 44 dp and call `onPress` from it. */
export interface BellSlotContext {
    /** What the badge would show; 0 while the sheet is open. */
    count: number;
    /** False while the number is being fetched or could not be: show no badge and say no 0. */
    known: boolean;
    showBadge: boolean;
    /** The accessible name the default bell would use, in the language of the UI. */
    label: string;
    expanded: boolean;
    inert: boolean;
    onPress(): void;
}
export interface HeaderSlotContext {
    title: string;
    unseen: number;
    unread: number;
    /** False while loading, after an error with no cache, and when the list is empty. */
    canMarkAllRead: boolean;
    markAllRead(): void;
    /** Closes the sheet; absent on the full screen. */
    close?: () => void;
}
export interface ItemSlotContext {
    message: InboxMessage;
    /** True while the list is selecting several messages. */
    selecting: boolean;
    selected: boolean;
    toggleSelected(): void;
    actions: {
        markRead(): void;
        markUnread(): void;
        archive(): void;
        unarchive(): void;
        remove(): void;
    };
    /** What activating the row does: sends `click`, then calls `onAction` or opens `web_url` through the linking of the app. */
    open(): void;
    /** The built-in row, to wrap or decorate. */
    renderDefault(): ReactElement;
}
export interface EmptySlotContext {
    tab: InboxTab | null;
}
export interface LoadingSlotContext {
    /** How many placeholder rows the default shows. */
    rows: number;
}
export interface ErrorSlotContext {
    /** The `code` of the failure, or null. */
    code: string | null;
    offline: boolean;
    /** `origin_not_allowed`: no retry fixes it, the integrator has to add the origin to the project. */
    blocked: boolean;
    /** True when a list is on screen under the notice (a cache or the previous load). */
    hasItems: boolean;
    retry(): void;
}
export interface FooterSlotContext {
    hasMore: boolean;
    loading: boolean;
    count: number;
    loadMore(): void;
}
export interface TabsSlotContext {
    tabs: InboxTab[];
    selected: string;
    select(id: string): void;
    /** The numbers of the tabs by id; empty when the request failed or is loading. */
    counts: Readonly<Record<string, InboxCount>>;
    failed: boolean;
}
/** The parts of the screens an app can replace. A part left out uses the default one. Each receives a typed context (INB-23.3). */
export interface InboxSlots {
    renderBell?: (context: BellSlotContext) => ReactNode;
    renderHeader?: (context: HeaderSlotContext) => ReactNode;
    renderItem?: (context: ItemSlotContext) => ReactNode;
    renderEmpty?: (context: EmptySlotContext) => ReactNode;
    renderLoading?: (context: LoadingSlotContext) => ReactNode;
    renderError?: (context: ErrorSlotContext) => ReactNode;
    renderFooter?: (context: FooterSlotContext) => ReactNode;
    renderTabs?: (context: TabsSlotContext) => ReactNode;
}
export declare const SLOT_NAMES: readonly ["renderBell", "renderHeader", "renderItem", "renderEmpty", "renderLoading", "renderError", "renderFooter", "renderTabs"];
export declare function useSlots(): InboxSlots;
/** The slots among some props, and nothing else. */
export declare function pickSlots(props: InboxSlots): InboxSlots;
/** Gives the parts below it the slots of this screen, over those of the screen above. */
export declare function SlotsProvider(props: {
    slots: InboxSlots;
    children?: ReactNode;
}): ReactElement;
