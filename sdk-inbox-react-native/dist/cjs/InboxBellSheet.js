"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxBellSheet = InboxBellSheet;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const InboxBell_1 = require("./InboxBell");
const InboxSheet_1 = require("./InboxSheet");
/** The bell and the sheet it opens, wired together: the badge reads zero while the sheet is open and the messages are being marked seen. */
function InboxBellSheet(props) {
    const { children, onOpen, onAction, ...bell } = props;
    const [open, setOpen] = (0, react_1.useState)(false);
    return ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)(InboxBell_1.InboxBell, { ...bell, expanded: open, zeroBadge: open, onPress: () => {
                    if (onOpen)
                        onOpen();
                    setOpen(true);
                } }), (0, jsx_runtime_1.jsx)(InboxSheet_1.InboxSheet, { open: open, onClose: () => setOpen(false), onAction: onAction, children: children })] }));
}
