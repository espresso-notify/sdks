"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDialog = isDialog;
exports.attachA11y = attachA11y;
const inapp_render_1 = require("../core/inapp-render");
/**
 * Focus, keyboard and the pause of the countdown for a message that behaves as a dialog (IAM-15.1, IAM-15.2, IAM-15.8, IAM-08.10).
 *
 * The card lives in a sandboxed frame the page cannot reach into, so the work is shared. The frame moves the focus inside itself when the host asks
 * (`focus`) and tells the host when Tab or Shift+Tab leave its last or first control (`focus_edge`); the host keeps the focus from leaving the dialog
 * (two sentinels around the frame, a guard on `focusin`, the page made `inert` when the browser can), closes on Escape when the focus is on the page,
 * and puts the focus back where it was when the message goes. A banner is not a dialog: it takes no focus, traps none and ignores Escape.
 */
const SENTINEL = 'data-espresso-sentinel';
const HIDDEN = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;';
function isDialog(format) {
    return format === 'modal' || format === 'fullscreen' || format === 'bottom_sheet';
}
function attachA11y(args) {
    const { win, root, frame, rendered, nonce, sink } = args;
    const doc = win.document;
    const undo = [];
    let pointer = false;
    let focus = false;
    const listen = (target, type, handler, capture = false) => {
        target.addEventListener(type, handler, capture);
        undo.push(() => target.removeEventListener(type, handler, capture));
    };
    const post = (where) => {
        const target = frame.contentWindow;
        if (target)
            target.postMessage((0, inapp_render_1.focusCommand)(nonce, where), '*');
    };
    // The focus the host puts into the frame itself is not "the focus is on the message" of IAM-08.10: with it a dialog could never close by itself.
    let placing = false;
    const enterFrame = (where) => {
        placing = true;
        try {
            frame.focus();
        }
        finally {
            placing = false;
        }
        focus = doc.activeElement === frame;
        post(where);
    };
    // The countdown of an automatic dismissal waits while the pointer or the focus is on the message (IAM-08.10). A tap in the frame leaves the frame
    // as the active element of the page, so the focus case covers the touch.
    const report = () => sink.setInteraction(pointer || focus);
    listen(frame, 'pointerenter', () => {
        pointer = true;
        report();
    });
    listen(frame, 'pointerleave', () => {
        pointer = false;
        report();
    });
    const checkFocus = () => {
        if (placing)
            return;
        const inside = doc.activeElement === frame;
        if (inside !== focus) {
            focus = inside;
            report();
        }
    };
    listen(win, 'blur', () => win.setTimeout(checkFocus, 0));
    listen(win, 'focus', checkFocus);
    listen(frame, 'focus', checkFocus);
    listen(frame, 'blur', checkFocus);
    if (!isDialog(rendered.format)) {
        return { onReady: () => undefined, onEdge: () => undefined, detach: () => undo.splice(0).forEach((u) => u()) };
    }
    const previous = doc.activeElement;
    // Sentinels: a Tab that gets past the frame lands on one of them and is sent back in.
    const before = doc.createElement('div');
    const after = doc.createElement('div');
    for (const sentinel of [before, after]) {
        sentinel.setAttribute(SENTINEL, '');
        sentinel.setAttribute('tabindex', '0');
        sentinel.style.cssText = HIDDEN;
    }
    root.insertBefore(before, frame);
    root.appendChild(after);
    listen(before, 'focus', () => enterFrame('last'));
    listen(after, 'focus', () => enterFrame('first'));
    undo.push(() => {
        if (before.parentNode)
            before.parentNode.removeChild(before);
        if (after.parentNode)
            after.parentNode.removeChild(after);
    });
    // The focus never rests on the page behind a dialog.
    listen(doc, 'focusin', (event) => {
        const target = event.target;
        if (target && !root.contains(target))
            enterFrame('first');
    }, true);
    // Escape with the focus on the page; with the focus in the frame the frame says so itself.
    listen(doc, 'keydown', (event) => {
        if (event.key !== 'Escape' || !rendered.dismiss.escape)
            return;
        event.preventDefault();
        sink.dismiss('escape');
    }, true);
    // The page behind a dialog is inert where the browser knows `inert`; where it does not, the focus guard above does the work.
    const inerted = [];
    if ('inert' in win.HTMLElement.prototype) {
        for (const child of Array.from(doc.body.children)) {
            if (child === root)
                continue;
            inerted.push({ element: child, had: child.hasAttribute('inert') });
            child.setAttribute('inert', '');
        }
        undo.push(() => {
            for (const { element, had } of inerted)
                if (!had)
                    element.removeAttribute('inert');
        });
    }
    return {
        onReady: () => enterFrame('initial'),
        onEdge: (edge) => enterFrame(edge === 'end' ? 'first' : 'last'),
        detach: () => {
            undo.splice(0).reverse().forEach((u) => u());
            // Focus goes back to where it was, once the guard that would send it into the frame is gone.
            if (previous && typeof previous.focus === 'function' && doc.contains(previous))
                previous.focus();
        },
    };
}
