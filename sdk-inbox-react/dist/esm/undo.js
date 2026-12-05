import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useInbox } from './provider';
import { useInboxUi } from './ui';
/** How long "Undo" stays after an archive (INB-21.12). */
export const UNDO_MS = 5000;
const UndoContext = createContext({ archived() { } });
/** The "Undo" of the row and the bulk bar. Without a host above it, an archive simply shows no undo. */
export function useUndo() {
    return useContext(UndoContext);
}
/**
 * Hosts the "Undo" bar: any archive below it (a row, the menu, a bulk action) shows "Undo" for 5 seconds that unarchives the same messages.
 * A new archive replaces the pending one. The bar is a polite live region at the bottom of the host.
 */
export function UndoHost(props) {
    const { client } = useInbox();
    const { translator: tr } = useInboxUi();
    const [pending, setPending] = useState(null);
    const timer = useRef(null);
    const clear = useCallback(() => {
        if (timer.current)
            clearTimeout(timer.current);
        timer.current = null;
        setPending(null);
    }, []);
    const archived = useCallback((ids) => {
        if (timer.current)
            clearTimeout(timer.current);
        if (ids.length === 0)
            return clear();
        setPending(ids);
        timer.current = setTimeout(clear, UNDO_MS);
    }, [clear]);
    useEffect(() => () => {
        if (timer.current)
            clearTimeout(timer.current);
    }, []);
    const api = useMemo(() => ({ archived }), [archived]);
    const undo = () => {
        const ids = pending;
        clear();
        if (ids && client)
            client.unarchive(ids).catch(() => undefined);
    };
    return (_jsxs(UndoContext.Provider, { value: api, children: [props.children, _jsx("div", { className: "esp-inbox-undo-region", role: "status", "aria-live": "polite", children: pending ? (_jsxs("div", { className: "esp-inbox-undo", children: [_jsx("span", { className: "esp-inbox-undo-text", children: tr.t('undo.archived', pending.length) }), _jsx("button", { type: "button", className: "esp-inbox-undo-button", onClick: undo, children: tr.t('undo.action') })] })) : null })] }));
}
