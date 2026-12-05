import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useState } from 'react';
import { ActionMenu } from './ActionMenu';
import { openMessage } from './open';
import { useInbox } from './provider';
import { safeImage, safeLink } from './safeUrl';
import { useUndo } from './undo';
import { useInboxUi } from './ui';
function SeverityMark(props) {
    const { severity } = props;
    if (severity === 'none')
        return null;
    return (_jsx("svg", { className: `esp-inbox-severity esp-inbox-severity-${severity}`, width: "14", height: "14", viewBox: "0 0 14 14", "aria-hidden": "true", focusable: "false", children: severity === 'high' ? _jsx("path", { d: "M7 1.5 13 12.5H1z", fill: "currentColor" }) : severity === 'medium' ? _jsx("rect", { x: "2", y: "2", width: "10", height: "10", rx: "2", fill: "currentColor" }) : _jsx("circle", { cx: "7", cy: "7", r: "5", fill: "currentColor" }) }));
}
/** One message of the inbox: unread dot, severity, image, title, body, time and the actions menu. Place it in a `<ul>`. */
export function InboxItem(props) {
    const { message } = props;
    const { client } = useInbox();
    const ui = useInboxUi();
    const tr = ui.translator;
    const undo = useUndo();
    const [imageFailed, setImageFailed] = useState(false);
    const onAction = props.onAction || ui.onAction;
    const selection = props.selection;
    const link = onAction || selection ? null : safeLink(message.webUrl);
    const image = imageFailed ? null : safeImage(message.imageUrl);
    const state = message.archived ? 'archived' : message.read ? 'read' : 'unread';
    const activate = useCallback((event) => {
        if (selection) {
            event.preventDefault();
            selection.onToggle();
            return;
        }
        // The app owns the navigation, or the message has no link that is safe to open: `click` is sent and nothing else happens.
        if (onAction || !link) {
            event.preventDefault();
            openMessage({ client, message, onAction });
            return;
        }
        // A click with a modifier, or a middle click, keeps its meaning (a new tab): the browser follows the link and the request is already sent.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            if (client)
                client.click(message.id).catch(() => undefined);
            return;
        }
        event.preventDefault();
        openMessage({ client, message, navigate: ui.navigate });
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
    const content = (_jsxs(_Fragment, { children: [state === 'unread' ? _jsx("span", { className: "esp-inbox-dot", "aria-hidden": "true" }) : null, _jsxs("span", { className: "esp-inbox-item-text", children: [_jsx("span", { className: "esp-inbox-vh", children: `${tr.t(state === 'unread' ? 'item.unread' : state === 'archived' ? 'item.archived' : 'item.read')}. ` }), message.severity !== 'none' ? _jsx("span", { className: "esp-inbox-vh", children: `${tr.t(`item.severity.${message.severity}`)}. ` }) : null, _jsxs("span", { className: "esp-inbox-item-title", children: [_jsx(SeverityMark, { severity: message.severity }), _jsx("span", { className: "esp-inbox-item-title-text", children: message.title })] }), message.body ? _jsx("span", { className: "esp-inbox-item-body", children: message.body }) : null, _jsx("time", { className: "esp-inbox-item-time", dateTime: message.createdAt, title: tr.dateTime(message.createdAt), suppressHydrationWarning: true, children: tr.time(message.createdAt) })] }), image ? _jsx("img", { className: "esp-inbox-item-image", src: image, alt: "", loading: "lazy", decoding: "async", onError: () => setImageFailed(true) }) : null] }));
    const Row = props.bare ? 'div' : 'li';
    return (_jsxs(Row, { className: "esp-inbox-item", "data-state": state, "data-severity": message.severity, "data-id": message.id, "data-selected": selection ? String(selection.selected) : undefined, "aria-posinset": props.position ? props.position.index + 1 : undefined, "aria-setsize": props.position ? props.position.size : undefined, children: [selection ? (_jsx("label", { className: "esp-inbox-check", children: _jsx("input", { type: "checkbox", checked: selection.selected, onChange: selection.onToggle, "aria-label": `${tr.t('item.select')}: ${message.title}` }) })) : null, link ? (_jsx("a", { className: "esp-inbox-item-main", href: link, onClick: activate, children: content })) : (_jsx("button", { type: "button", className: "esp-inbox-item-main", onClick: activate, children: content })), _jsx(ActionMenu, { label: tr.t('item.menu'), actions: [
                    { key: 'read', label: tr.t(message.read ? 'item.menu.markUnread' : 'item.menu.markRead'), onSelect: () => run('read') },
                    { key: 'archive', label: tr.t(message.archived ? 'item.menu.unarchive' : 'item.menu.archive'), onSelect: () => run('archive') },
                    { key: 'delete', label: tr.t('item.menu.delete'), danger: true, onSelect: () => run('delete') },
                ] })] }));
}
