import type { ReactElement } from 'react';
export interface ConfirmDialogProps {
    title: string;
    body: string;
    confirmLabel: string;
    cancelLabel: string;
    onConfirm: () => void;
    onCancel: () => void;
}
/** The question before a deletion that cannot be undone. Cancel comes first, the back action cancels. */
export declare function ConfirmDialog(props: ConfirmDialogProps): ReactElement;
export interface MenuAction {
    key: string;
    label: string;
    danger?: boolean;
    onSelect(): void;
}
/** A button that opens a list of actions in a sheet at the bottom: the menu of the bulk actions. */
export declare function ActionMenu(props: {
    label: string;
    cancelLabel: string;
    actions: MenuAction[];
    glyph?: string;
}): ReactElement;
