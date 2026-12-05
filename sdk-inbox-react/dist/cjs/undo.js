"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UNDO_MS = void 0;
exports.useUndo = useUndo;
exports.UndoHost = UndoHost;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const provider_1 = require("./provider");
const ui_1 = require("./ui");
/** How long "Undo" stays after an archive (INB-21.12). */
exports.UNDO_MS = 5000;
const UndoContext = (0, react_1.createContext)({ archived() { } });
/** The "Undo" of the row and the bulk bar. Without a host above it, an archive simply shows no undo. */
function useUndo() {
    return (0, react_1.useContext)(UndoContext);
}
/**
 * Hosts the "Undo" bar: any archive below it (a row, the menu, a bulk action) shows "Undo" for 5 seconds that unarchives the same messages.
 * A new archive replaces the pending one. The bar is a polite live region at the bottom of the host.
 */
function UndoHost(props) {
    const { client } = (0, provider_1.useInbox)();
    const { translator: tr } = (0, ui_1.useInboxUi)();
    const [pending, setPending] = (0, react_1.useState)(null);
    const timer = (0, react_1.useRef)(null);
    const clear = (0, react_1.useCallback)(() => {
        if (timer.current)
            clearTimeout(timer.current);
        timer.current = null;
        setPending(null);
    }, []);
    const archived = (0, react_1.useCallback)((ids) => {
        if (timer.current)
            clearTimeout(timer.current);
        if (ids.length === 0)
            return clear();
        setPending(ids);
        timer.current = setTimeout(clear, exports.UNDO_MS);
    }, [clear]);
    (0, react_1.useEffect)(() => () => {
        if (timer.current)
            clearTimeout(timer.current);
    }, []);
    const api = (0, react_1.useMemo)(() => ({ archived }), [archived]);
    const undo = () => {
        const ids = pending;
        clear();
        if (ids && client)
            client.unarchive(ids).catch(() => undefined);
    };
    return ((0, jsx_runtime_1.jsxs)(UndoContext.Provider, { value: api, children: [props.children, (0, jsx_runtime_1.jsx)("div", { className: "esp-inbox-undo-region", role: "status", "aria-live": "polite", children: pending ? ((0, jsx_runtime_1.jsxs)("div", { className: "esp-inbox-undo", children: [(0, jsx_runtime_1.jsx)("span", { className: "esp-inbox-undo-text", children: tr.t('undo.archived', pending.length) }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-undo-button", onClick: undo, children: tr.t('undo.action') })] })) : null })] }));
}
