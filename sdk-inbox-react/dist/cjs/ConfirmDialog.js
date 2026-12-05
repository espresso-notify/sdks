"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfirmDialog = ConfirmDialog;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
/** The question before a deletion that cannot be undone. The focus starts on Cancel, Tab stays inside, Escape cancels. */
function ConfirmDialog(props) {
    const titleId = (0, react_1.useId)();
    const bodyId = (0, react_1.useId)();
    const box = (0, react_1.useRef)(null);
    const cancel = (0, react_1.useRef)(null);
    const { onCancel } = props;
    const opener = (0, react_1.useRef)(null);
    (0, react_1.useEffect)(() => {
        opener.current = document.activeElement;
        if (cancel.current)
            cancel.current.focus();
        return () => {
            const el = opener.current;
            if (el && typeof el.focus === 'function' && document.contains(el))
                el.focus();
        };
    }, []);
    const key = (event) => {
        if (event.key === 'Escape') {
            event.stopPropagation();
            event.preventDefault();
            onCancel();
        }
        else if (event.key === 'Tab' && box.current) {
            const items = Array.from(box.current.querySelectorAll('button'));
            const first = items[0];
            const last = items[items.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            }
            else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
    };
    return ((0, jsx_runtime_1.jsx)("div", { className: "esp-inbox-confirm-backdrop", onKeyDown: key, children: (0, jsx_runtime_1.jsxs)("div", { ref: box, className: "esp-inbox-confirm", role: "alertdialog", "aria-modal": "true", "aria-labelledby": titleId, "aria-describedby": bodyId, children: [(0, jsx_runtime_1.jsx)("h3", { id: titleId, className: "esp-inbox-confirm-title", children: props.title }), (0, jsx_runtime_1.jsx)("p", { id: bodyId, className: "esp-inbox-confirm-body", children: props.body }), (0, jsx_runtime_1.jsxs)("div", { className: "esp-inbox-confirm-actions", children: [(0, jsx_runtime_1.jsx)("button", { ref: cancel, type: "button", className: "esp-inbox-button", onClick: onCancel, children: props.cancelLabel }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: "esp-inbox-button esp-inbox-button-danger", onClick: props.onConfirm, children: props.confirmLabel })] })] }) }));
}
