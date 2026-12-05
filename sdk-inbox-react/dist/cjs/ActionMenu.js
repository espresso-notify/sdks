"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ActionMenu = ActionMenu;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
/**
 * A button with a menu of actions: the keyboard way to every action a gesture would do. The first action takes the focus on open, the arrows,
 * Home and End move, Escape closes and gives the focus back to the button, and a press outside closes.
 */
function ActionMenu(props) {
    const { label, actions } = props;
    const menuId = (0, react_1.useId)();
    const [open, setOpen] = (0, react_1.useState)(false);
    const root = (0, react_1.useRef)(null);
    const trigger = (0, react_1.useRef)(null);
    const close = (refocus) => {
        setOpen(false);
        if (refocus && trigger.current)
            trigger.current.focus();
    };
    (0, react_1.useEffect)(() => {
        if (!open)
            return undefined;
        const down = (event) => {
            if (root.current && !root.current.contains(event.target))
                setOpen(false);
        };
        document.addEventListener('pointerdown', down);
        return () => document.removeEventListener('pointerdown', down);
    }, [open]);
    (0, react_1.useEffect)(() => {
        if (open && root.current) {
            const first = root.current.querySelector('[role="menuitem"]');
            if (first)
                first.focus();
        }
    }, [open]);
    const onKey = (event) => {
        const items = Array.from(event.currentTarget.querySelectorAll('[role="menuitem"]'));
        const at = items.indexOf(document.activeElement);
        const go = (i) => {
            event.preventDefault();
            items[(i + items.length) % items.length].focus();
        };
        if (event.key === 'ArrowDown')
            go(at + 1);
        else if (event.key === 'ArrowUp')
            go(at - 1);
        else if (event.key === 'Home')
            go(0);
        else if (event.key === 'End')
            go(items.length - 1);
        else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close(true);
        }
        else if (event.key === 'Tab')
            setOpen(false);
    };
    return ((0, jsx_runtime_1.jsxs)("div", { ref: root, className: ['esp-inbox-item-menu', props.className].filter(Boolean).join(' '), children: [(0, jsx_runtime_1.jsx)("button", { ref: trigger, type: "button", className: "esp-inbox-icon-button", "aria-label": label, "aria-haspopup": "menu", "aria-expanded": open, "aria-controls": open ? menuId : undefined, onClick: () => setOpen((v) => !v), children: (0, jsx_runtime_1.jsxs)("svg", { width: "18", height: "18", viewBox: "0 0 18 18", "aria-hidden": "true", focusable: "false", children: [(0, jsx_runtime_1.jsx)("circle", { cx: "9", cy: "3.5", r: "1.6", fill: "currentColor" }), (0, jsx_runtime_1.jsx)("circle", { cx: "9", cy: "9", r: "1.6", fill: "currentColor" }), (0, jsx_runtime_1.jsx)("circle", { cx: "9", cy: "14.5", r: "1.6", fill: "currentColor" })] }) }), open ? ((0, jsx_runtime_1.jsx)("ul", { id: menuId, className: "esp-inbox-menu", role: "menu", "aria-label": label, onKeyDown: onKey, children: actions.map((a) => ((0, jsx_runtime_1.jsx)("li", { role: "none", children: (0, jsx_runtime_1.jsx)("button", { type: "button", role: "menuitem", className: ['esp-inbox-menu-item', a.danger ? 'esp-inbox-menu-item-danger' : ''].filter(Boolean).join(' '), onClick: () => {
                            close(true);
                            a.onSelect();
                        }, children: a.label }) }, a.key))) })) : null] }));
}
