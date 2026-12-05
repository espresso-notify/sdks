import type { ReactElement } from 'react';
export interface ConfirmDialogProps {
    title: string;
    body: string;
    confirmLabel: string;
    cancelLabel: string;
    onConfirm: () => void;
    onCancel: () => void;
}
/** The question before a deletion that cannot be undone. The focus starts on Cancel, Tab stays inside, Escape cancels. */
export declare function ConfirmDialog(props: ConfirmDialogProps): ReactElement;
