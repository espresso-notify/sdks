"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HostRefusal = void 0;
exports.prepareFrame = prepareFrame;
exports.frameDismissAllowed = frameDismissAllowed;
exports.routeFrameMessage = routeFrameMessage;
exports.cappedHeight = cappedHeight;
exports.runCustomRenderer = runCustomRenderer;
exports.customRenderPayload = customRenderPayload;
const frame_1 = require("./frame");
const render_1 = require("./render");
const safety_1 = require("./safety");
const tokens_1 = require("./tokens");
/** The host cannot show the message; `code` is what the `error` event carries. */
class HostRefusal extends Error {
    constructor(code, detail = '') {
        super('host refused: ' + code + (detail ? ' (' + detail + ')' : ''));
        this.code = code;
        Object.setPrototypeOf(this, HostRefusal.prototype);
    }
}
exports.HostRefusal = HostRefusal;
/**
 * Renders the message and builds the page of its frame with a nonce made for this frame. An image that is not in the cache is `render_timeout` (the
 * message is never shown half-drawn, IAM-14.5); a document the renderer refuses is `render_invalid`.
 */
function prepareFrame(request, random, options = {}) {
    const nonce = (0, safety_1.newNonce)(random);
    (0, safety_1.assertNonce)(nonce);
    try {
        const rendered = (0, render_1.renderMessage)(request.content, request.kit, {
            locale: request.device.locale,
            theme: request.colorScheme || 'auto',
            reducedMotion: options.reducedMotion === true,
            campaignName: request.campaignName,
            device: request.device,
            images: request.images,
            variables: request.variables,
            event: request.event,
        });
        return { rendered, nonce, html: (0, frame_1.buildFrameDocument)(rendered, nonce) };
    }
    catch (e) {
        if (e instanceof safety_1.RenderInvalid)
            throw new HostRefusal(e.reason === 'image_missing' ? 'render_timeout' : 'render_invalid', e.reason);
        throw e;
    }
}
/** Whether the message allows this dismissal: the close control always, Escape and the swipe only when the document says so. */
function frameDismissAllowed(reason, rendered) {
    if (reason === 'close_button')
        return rendered.dismiss.mode !== 'blocking';
    if (reason === 'escape')
        return rendered.dismiss.escape;
    return rendered.dismiss.swipe && rendered.format === 'bottom_sheet';
}
/**
 * The messages that act on the engine: a button the card drew is run, a dismissal the message allows is reported. `ready`, `size` and `focus_edge`
 * belong to the host. Returns whether the engine was told.
 */
function routeFrameMessage(message, rendered, sink) {
    if (message.t === 'action') {
        if (rendered.buttons.indexOf(message.button_id) < 0)
            return false;
        sink.runButton(message.button_id);
        return true;
    }
    if (message.t === 'dismiss') {
        if (!frameDismissAllowed(message.reason, rendered))
            return false;
        sink.dismiss(message.reason);
        return true;
    }
    return false;
}
/** The height of the frame: the content, but never more than 90% of the window (the card scrolls inside itself beyond it, IAM-15.5). */
function cappedHeight(contentHeight, viewportHeight) {
    return Math.max(0, Math.min(Math.floor(contentHeight), Math.floor(viewportHeight * render_1.INAPP_MAX_HEIGHT_RATIO)));
}
/**
 * Hands the message to the renderer of the app instead of a frame. Returns false when no renderer is registered (the host draws its own), true when
 * the renderer took it; a renderer that throws, or a document that cannot be resolved, is `render_invalid` and the message is not shown.
 */
function runCustomRenderer(renderer, request, sink) {
    if (!renderer)
        return false;
    try {
        renderer(customRenderPayload(request), {
            displayed: () => sink.reportDisplayed(),
            action: (buttonId) => sink.runButton(buttonId),
            dismiss: (reason) => sink.dismiss(reason || 'programmatic'),
        });
    }
    catch (_a) {
        sink.reportRenderFailed('render_invalid');
    }
    return true;
}
/** The object a renderer registered with `registerRenderer(fn)` receives instead of a frame. Throws `RenderInvalid` like the renderer does. */
function customRenderPayload(request) {
    const tokens = (0, tokens_1.readKitTokens)(request.kit);
    if (!tokens)
        throw new safety_1.RenderInvalid('kit_invalid', 'kit.tokens');
    const doc = request.content;
    const matched = (0, render_1.pickLocale)(doc.locales, request.device.locale);
    const texts = (matched ? doc.locales[matched] : {}) || {};
    const source = { values: request.variables, event: request.event };
    const used = {};
    const fill = (text, path) => {
        for (const v of (0, safety_1.parseVariables)(text).variables) {
            const key = v.event ? 'event.' + v.name : v.name;
            used[key] = (0, safety_1.substituteVariables)(v.raw, source, path);
        }
        return (0, safety_1.substituteVariables)(text, source, path);
    };
    const walk = (blocks) => blocks.map((block) => {
        const copy = Object.assign({}, block);
        for (const field of ['text', 'label', 'alt', 'label_denied']) {
            const replaced = texts[block.id] && texts[block.id][field] !== undefined ? texts[block.id][field] : block[field];
            if (typeof replaced === 'string')
                copy[field] = fill(replaced, block.id);
        }
        if (block.columns)
            copy.columns = block.columns.map((column) => walk(column));
        if (block.buttons)
            copy.buttons = walk(block.buttons);
        return copy;
    });
    const resolved = Object.assign(Object.assign({}, doc), { blocks: walk(doc.blocks) });
    delete resolved.locales;
    const kit = request.kit || {};
    return {
        'document': resolved,
        variables: used,
        kit: { tokens: tokens, radius: kit.radius, font_stack: kit.font_stack, theme_mode: kit.theme_mode },
        data: doc.data || null,
    };
}
