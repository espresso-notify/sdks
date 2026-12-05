"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxItem = InboxItem;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const ActionMenu_1 = require("./ActionMenu");
const open_1 = require("./open");
const provider_1 = require("./provider");
const safeUrl_1 = require("./safeUrl");
const undo_1 = require("./undo");
const ui_1 = require("./ui");
function SeverityMark(props) {
    const { severity } = props;
    if (severity === 'none')
        return null;
    return ((0, jsx_runtime_1.jsx)("svg", { className: `esp-inbox-severity esp-inbox-severity-${severity}`, width: "14", height: "14", viewBox: "0 0 14 14", "aria-hidden": "true", focusable: "false", children: severity === 'high' ? (0, jsx_runtime_1.jsx)("path", { d: "M7 1.5 13 12.5H1z", fill: "currentColor" }) : severity === 'medium' ? (0, jsx_runtime_1.jsx)("rect", { x: "2", y: "2", width: "10", height: "10", rx: "2", fill: "currentColor" }) : (0, jsx_runtime_1.jsx)("circle", { cx: "7", cy: "7", r: "5", fill: "currentColor" }) }));
}
/** One message of the inbox: unread dot, severity, image, title, body, time and the actions menu. Place it in a `<ul>`. */
function InboxItem(props) {
    const { message } = props;
    const { client } = (0, provider_1.useInbox)();
    const ui = (0, ui_1.useInboxUi)();
    const tr = ui.translator;
    const undo = (0, undo_1.useUndo)();
    const [imageFailed, setImageFailed] = (0, react_1.useState)(false);
    const onAction = props.onAction || ui.onAction;
    const selection = props.selection;
    const link = onAction || selection ? null : (0, safeUrl_1.safeLink)(message.webUrl);
    const image = imageFailed ? null : (0, safeUrl_1.safeImage)(message.imageUrl);
    const state = message.archived ? 'archived' : message.read ? 'read' : 'unread';
    const activate = (0, react_1.useCallback)((event) => {
        if (selection) {
            event.preventDefault();
            selection.onToggle();
            return;
        }
        // The app owns the navigation, or the message has no link that is safe to open: `click` is sent and nothing else happens.
        if (onAction || !link) {
            event.preventDefault();
            (0, open_1.openMessage)({ client, message, onAction });
            return;
        }
        // A click with a modifier, or a middle click, keeps its meaning (a new tab): the browser follows the link and the request is already sent.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            if (client)
                client.click(message.id).catch(() => undefined);
            return;
        }
        event.preventDefault();
        (0, open_1.openMessage)({ client, message, navigate: ui.navigate });
    }, [client, message, onAction, link, ui, selection]);
    const run = (kind) => {
        if (!client)
            return;
        const id = message.id;
        let job;
        if (kind === 'read')
            job = message.read ? client.markUnread(id) : client.markRead(id);
        else if (kind === 'archive') {
            job = message.archived ? client.unarchive(id) : client.archive(id);
            if (!message.archived)
                undo.archived([id]);
        }
        else
            job = client.remove(id);
        job.catch(() => undefined);
    };
    const content = ((0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [state === 'unread' ? (0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-dot", "aria-hidden": "true" }) : null, (0, jsx_runtime_1.jsxs)("span", { className: "esp-inbox-item-text", children: [(0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-vh", children: `${tr.t(state === 'unread' ? 'item.unread' : state === 'archived' ? 'item.archived' : 'item.read')}. ` }), message.severity !== 'none' ? (0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-vh", children: `${tr.t(`item.severity.${message.severity}`)}. ` }) : null, (0, jsx_runtime_1.jsxs)("span", { className: "esp-inbox-item-title", children: [(0, jsx_runtime_1.jsx)(SeverityMark, { severity: message.severity }), (0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-item-title-text", children: message.title })] }), message.body ? (0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-item-body", children: message.body }) : null, (0, jsx_runtime_1.jsx)("time", { className: "esp-inbox-item-time", dateTime: message.createdAt, title: tr.dateTime(message.createdAt), suppressHydrationWarning: true, children: tr.time(message.createdAt) })] }), image ? (0, jsx_runtime_1.jsx)("img", { className: "esp-inbox-item-image", src: image, alt: "", loading: "lazy", decoding: "async", onError: () => setImageFailed(true) }) : null] }));
    const Row = props.bare ? 'div' : 'li';
    return ((0, jsx_runtime_1.jsxs)(Row, { className: "esp-inbox-item", "data-state": state, "data-severity": message.severity, "data-id": message.id, "data-selected": selection ? String(selection.selected) : undefined, "aria-posinset": props.position ? props.position.index + 1 : undefined, "aria-setsize": props.position ? props.position.size : undefined, children: [selection ? ((0, jsx_runtime_1.jsx)("label", { className: "esp-inbox-check", children: (0, jsx_runtime_1.jsx)("input", { type: "checkbox", checked: selection.selected, onChange: selection.onToggle, "aria-label": `${tr.t('item.select')}: ${message.title}` }) })) : null, link ? ((0, jsx_runtime_1.jsx)("a", { className: "esp-inbox-item-main", href: link, onClick: activate, children: content })) : ((0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-item-main", onClick: activate, children: content })), (0, jsx_runtime_1.jsx)(ActionMenu_1.ActionMenu, { label: tr.t('item.menu'), actions: [
                    { key: 'read', label: tr.t(message.read ? 'item.menu.markUnread' : 'item.menu.markRead'), onSelect: () => run('read') },
                    { key: 'archive', label: tr.t(message.archived ? 'item.menu.unarchive' : 'item.menu.archive'), onSelect: () => run('archive') },
                    { key: 'delete', label: tr.t('item.menu.delete'), danger: true, onSelect: () => run('delete') },
                ] })] }));
}
