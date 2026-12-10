import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { InboxBell } from './InboxBell';
import { InboxSheet } from './InboxSheet';
/** The bell and the sheet it opens, wired together: the badge reads zero while the sheet is open and the messages are being marked seen. */
export function InboxBellSheet(props) {
    const { children, onOpen, onAction, ...bell } = props;
    const [open, setOpen] = useState(false);
    return (_jsxs(_Fragment, { children: [_jsx(InboxBell, { ...bell, expanded: open, zeroBadge: open, onPress: () => {
                    if (onOpen)
                        onOpen();
                    setOpen(true);
                } }), _jsx(InboxSheet, { open: open, onClose: () => setOpen(false), onAction: onAction, children: children })] }));
}
