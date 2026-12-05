import type { ReactElement } from 'react';
export interface MenuAction {
    key: string;
    label: string;
    danger?: boolean;
    onSelect(): void;
}
/**
 * A button with a menu of actions: the keyboard way to every action a gesture would do. The first action takes the focus on open, the arrows,
 * Home and End move, Escape closes and gives the focus back to the button, and a press outside closes.
 */
export declare function ActionMenu(props: {
    label: string;
    actions: MenuAction[];
    className?: string;
}): ReactElement;
