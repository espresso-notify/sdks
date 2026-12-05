"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BRIDGE_VERSION = void 0;
exports.parseFrameMessage = parseFrameMessage;
exports.isFromFrame = isFromFrame;
exports.focusCommand = focusCommand;
exports.frameScript = frameScript;
exports.createReadyWatchdog = createReadyWatchdog;
const constants_1 = require("../inapp/constants");
const safety_1 = require("./safety");
/**
 * The bridge between a frame and the host (IAM-14.4): a closed list of five messages from the frame to the host, each carrying the version of the
 * protocol and the nonce of the instance, and one command from the host to the frame to move the focus. Anything else is ignored: an unknown type, an
 * extra field, a field of the wrong type, a wrong nonce or version, a source that is not the frame the host created.
 *
 *   frame -> host   ready                          the card is drawn
 *                   action {button_id}             a button was activated
 *                   dismiss {reason}               close_button | escape | swipe (the backdrop and the back button belong to the host)
 *                   size {height}                  the content height in CSS pixels
 *                   focus_edge {edge}              Tab left the last control (end) or Shift+Tab left the first (start)
 *   host -> frame   focus {where}                  initial | first | last
 *
 * In a React Native WebView the frame has no parent window: it posts the same messages as JSON strings through `ReactNativeWebView`, and the host
 * sends the focus command as a JSON string. Both carry the version and the nonce like on the web.
 */
exports.BRIDGE_VERSION = 1;
const BUTTON_ID = /^[a-z0-9_-]{1,32}$/;
const MAX_HEIGHT = 100000;
const KEYS = {
    ready: ['n', 't', 'v'],
    action: ['button_id', 'n', 't', 'v'],
    dismiss: ['n', 'reason', 't', 'v'],
    size: ['height', 'n', 't', 'v'],
    focus_edge: ['edge', 'n', 't', 'v'],
};
/** A plain data object: not an array, not a class instance, no symbol keys, no accessor. */
function plain(value) {
    if (value === null || typeof value !== 'object' || Array.isArray(value))
        return null;
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null)
        return null;
    if (Object.getOwnPropertySymbols(value).length > 0)
        return null;
    const out = {};
    for (const key of Object.getOwnPropertyNames(value)) {
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (!descriptor || !('value' in descriptor) || !descriptor.enumerable)
            return null;
        out[key] = descriptor.value;
    }
    return out;
}
/** The message of a frame, or `null` when it is not exactly one of the five. The source is checked apart, by `isFromFrame`. */
function parseFrameMessage(data, nonce) {
    const m = plain(data);
    if (!m)
        return null;
    if (m.v !== exports.BRIDGE_VERSION || typeof m.n !== 'string' || m.n !== nonce || typeof m.t !== 'string')
        return null;
    if (!Object.prototype.hasOwnProperty.call(KEYS, m.t))
        return null;
    const keys = Object.keys(m).sort();
    const expected = KEYS[m.t];
    if (keys.length !== expected.length || keys.some((k, i) => k !== expected[i]))
        return null;
    switch (m.t) {
        case 'ready':
            return { t: 'ready' };
        case 'action':
            return typeof m.button_id === 'string' && BUTTON_ID.test(m.button_id) ? { t: 'action', button_id: m.button_id } : null;
        case 'dismiss':
            return m.reason === 'close_button' || m.reason === 'escape' || m.reason === 'swipe' ? { t: 'dismiss', reason: m.reason } : null;
        case 'size':
            return typeof m.height === 'number' && Number.isInteger(m.height) && m.height >= 0 && m.height <= MAX_HEIGHT ? { t: 'size', height: m.height } : null;
        case 'focus_edge':
            return m.edge === 'start' || m.edge === 'end' ? { t: 'focus_edge', edge: m.edge } : null;
        default:
            return null;
    }
}
/** True only for the window of the frame the host created: a message from the page, another frame or an extension is not the frame's. */
function isFromFrame(source, frameWindow) {
    return source !== null && source !== undefined && frameWindow !== null && frameWindow !== undefined && source === frameWindow;
}
/** The command that moves the focus inside the frame. */
function focusCommand(nonce, where) {
    (0, safety_1.assertNonce)(nonce);
    return { v: exports.BRIDGE_VERSION, n: nonce, t: 'focus', where };
}
/**
 * The script of the frame: the only code that runs inside the sandbox. It reads the card it sits in, reports clicks, the keys that leave the dialog, the
 * height and the swipe, and obeys `focus`. It makes no request and builds no code: a scan test fails when the text holds a network or code-building API.
 */
function frameScript(nonce) {
    (0, safety_1.assertNonce)(nonce);
    return [
        '(function(){',
        '"use strict";',
        'var N="' + nonce + '",V=' + exports.BRIDGE_VERSION + ',W=window,D=document,P=W.parent;',
        'var root=D.querySelector(".esp-root"),content=D.querySelector(".esp-content");',
        // On the web the host is the parent window; in a React Native WebView the host is the native side, which hears strings through ReactNativeWebView.
        'function send(m){m.v=V;m.n=N;var rn=W.ReactNativeWebView;if(rn&&typeof rn.postMessage==="function")rn.postMessage(JSON.stringify(m));else P.postMessage(m,"*")}',
        'function items(){var l=D.querySelectorAll("button,[href],input,select,textarea,[tabindex]"),o=[],i,t;for(i=0;i<l.length;i++){t=l[i].getAttribute("tabindex");if(t!==null&&Number(t)<0)continue;if(l[i].disabled)continue;o.push(l[i])}return o}',
        'D.addEventListener("click",function(e){var t=e.target;while(t&&t.nodeType===1){if(t.hasAttribute("data-esp-button")){send({t:"action",button_id:t.getAttribute("data-esp-button")});return}if(t.hasAttribute("data-esp-close")){send({t:"dismiss",reason:"close_button"});return}t=t.parentNode}});',
        'D.addEventListener("keydown",function(e){',
        'if(e.key==="Escape"){if(root&&root.hasAttribute("data-esp-escape"))send({t:"dismiss",reason:"escape"});return}',
        'if(e.key!=="Tab"||!root||root.getAttribute("role")!=="dialog")return;',
        'var l=items(),a=D.activeElement;',
        'if(!l.length){e.preventDefault();return}',
        'if(e.shiftKey){if(a===l[0]||l.indexOf(a)<0){e.preventDefault();send({t:"focus_edge",edge:"start"})}}',
        'else if(a===l[l.length-1]){e.preventDefault();send({t:"focus_edge",edge:"end"})}',
        '});',
        'function command(e){var d=e.data,l,x=null;',
        'if(typeof d==="string"){if(!W.ReactNativeWebView)return;try{d=JSON.parse(d)}catch(err){return}}else if(e.source!==P)return;',
        'if(!d||d.v!==V||d.n!==N||d.t!=="focus")return;l=items();',
        'if(d.where==="initial")x=D.querySelector("[data-esp-initial]")||l[0]||root;else if(d.where==="first")x=l[0]||root;else if(d.where==="last")x=l[l.length-1]||root;',
        'if(x&&x.focus)x.focus()}',
        'W.addEventListener("message",command);D.addEventListener("message",command);',
        'var last=-1;function size(){var h=Math.ceil((content||D.body).getBoundingClientRect().height);if(h!==last){last=h;send({t:"size",height:h})}}',
        'if(typeof ResizeObserver==="function"&&content){new ResizeObserver(size).observe(content)}else{W.addEventListener("resize",size)}',
        'if(root&&root.hasAttribute("data-esp-swipe")){var sy=null;',
        'D.addEventListener("touchstart",function(e){sy=root.scrollTop<=0&&e.touches.length===1?e.touches[0].clientY:null},{passive:true});',
        'D.addEventListener("touchmove",function(e){if(sy!==null&&e.touches[0].clientY-sy>72){sy=null;send({t:"dismiss",reason:"swipe"})}},{passive:true})}',
        'function ready(){size();send({t:"ready"})}',
        'if(D.readyState==="complete")ready();else W.addEventListener("load",ready);',
        '})();',
    ].join('\n');
}
/** If `ready` does not arrive in 2 seconds the host removes the frame and reports `render_timeout`, with no impression (IAM-14.5). */
function createReadyWatchdog(ports, onTimeout, seconds = constants_1.INAPP_RENDER_TIMEOUT_SECONDS) {
    let state = 'waiting';
    const handle = ports.setTimer(() => {
        if (state !== 'waiting')
            return;
        state = 'timed_out';
        onTimeout();
    }, seconds * 1000);
    return {
        ready() {
            if (state !== 'waiting')
                return false;
            state = 'ready';
            ports.clearTimer(handle);
            return true;
        },
        cancel() {
            if (state === 'waiting')
                ports.clearTimer(handle);
            if (state === 'waiting' || state === 'ready')
                state = 'cancelled';
        },
    };
}
