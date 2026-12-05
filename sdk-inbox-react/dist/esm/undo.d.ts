import type { ReactElement, ReactNode } from 'react';
/** How long "Undo" stays after an archive (INB-21.12). */
export declare const UNDO_MS = 5000;
export interface UndoApi {
    /** Shows "Undo" for these archived messages; a new call replaces the pending one. */
    archived(ids: string[]): void;
}
/** The "Undo" of the row and the bulk bar. Without a host above it, an archive simply shows no undo. */
export declare function useUndo(): UndoApi;
/**
 * Hosts the "Undo" bar: any archive below it (a row, the menu, a bulk action) shows "Undo" for 5 seconds that unarchives the same messages.
 * A new archive replaces the pending one. The bar is a polite live region at the bottom of the host.
 */
export declare function UndoHost(props: {
    children?: ReactNode;
}): ReactElement;
