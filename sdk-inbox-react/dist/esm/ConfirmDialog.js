import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useRef } from 'react';
/** The question before a deletion that cannot be undone. The focus starts on Cancel, Tab stays inside, Escape cancels. */
export function ConfirmDialog(props) {
    const titleId = useId();
    const bodyId = useId();
    const box = useRef(null);
    const cancel = useRef(null);
    const { onCancel } = props;
    const opener = useRef(null);
    useEffect(() => {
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
    return (_jsx("div", { className: "esp-inbox-confirm-backdrop", onKeyDown: key, children: _jsxs("div", { ref: box, className: "esp-inbox-confirm", role: "alertdialog", "aria-modal": "true", "aria-labelledby": titleId, "aria-describedby": bodyId, children: [_jsx("h3", { id: titleId, className: "esp-inbox-confirm-title", children: props.title }), _jsx("p", { id: bodyId, className: "esp-inbox-confirm-body", children: props.body }), _jsxs("div", { className: "esp-inbox-confirm-actions", children: [_jsx("button", { ref: cancel, type: "button", className: "esp-inbox-button", onClick: onCancel, children: props.cancelLabel }), _jsx("button", { type: "button", className: "esp-inbox-button esp-inbox-button-danger", onClick: props.onConfirm, children: props.confirmLabel })] })] }) }));
}
