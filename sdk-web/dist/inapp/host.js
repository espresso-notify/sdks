"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InAppWebHost = void 0;
exports.framedByOtherSite = framedByOtherSite;
const a11y_1 = require("./a11y");
const inapp_render_1 = require("../core/inapp-render");
/**
 * The web host of the in-app messages (IAM-14, IAM-15): it shows the message the core drew in an `iframe` with `srcdoc` and `sandbox="allow-scripts"`
 * and nothing else, so what the document says can never run in the page of the customer. The frame has no network (its policy allows nothing), its
 * messages come through the closed bridge of the core, and the host does every action from outside: the address a button opens, the permission request
 * (called from the click that reached the host, which is what the browser needs), the dismissal.
 *
 * One message at a time: the scheduler never asks for two. The host only draws; whether and when to show is the engine's.
 */
const Z_INDEX = '2147483000';
const EXIT_MS = 150;
const FRAME_BASE = 'border:0;display:block;background:transparent;margin:0;padding:0;';
/** Random numbers for the nonce: the browser's generator when it has one. */
function randomFrom(win, ports) {
    const crypto = win.crypto;
    if (crypto && typeof crypto.getRandomValues === 'function') {
        return () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
    }
    return () => ports.random();
}
/** True when the page itself sits in a frame of another site: nothing is drawn there (an attacker's page could cover a button of ours). */
function framedByOtherSite(win) {
    try {
        if (win.top === win)
            return false;
        void win.top.location.href;
        return false;
    }
    catch (_a) {
        return true;
    }
}
function viewportHeight(win) {
    const visual = win.visualViewport;
    return visual && visual.height > 0 ? visual.height : win.innerHeight;
}
class InAppWebHost {
    constructor(options) {
        this.options = options;
        this.active = null;
        this.win = options.window || globalThis.window;
    }
    isShowing() {
        return this.active !== null;
    }
    /** The frame of the message on the screen, for tests and for the host of the focus. */
    frameElement() {
        return this.active ? this.active.frame : null;
    }
    show(request) {
        const { sink, ports } = this.options;
        if (this.active)
            this.hide();
        if ((0, inapp_render_1.runCustomRenderer)(this.options.renderer ? this.options.renderer() : null, request, sink))
            return;
        if (framedByOtherSite(this.win)) {
            sink.reportRenderFailed('embedded_frame');
            return;
        }
        let prepared;
        try {
            prepared = (0, inapp_render_1.prepareFrame)(request, randomFrom(this.win, ports), { reducedMotion: this.reducedMotion() });
        }
        catch (e) {
            if (e instanceof inapp_render_1.HostRefusal) {
                sink.reportRenderFailed(e.code);
                return;
            }
            throw e;
        }
        const doc = this.win.document;
        const format = prepared.rendered.format;
        const frame = doc.createElement('iframe');
        // The attribute is exactly this and nothing more: no allow-same-origin, allow-popups, allow-top-navigation or allow-forms (IAM-14.2).
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.setAttribute('referrerpolicy', 'no-referrer');
        frame.setAttribute('title', request.campaignName || 'Message');
        frame.srcdoc = prepared.html;
        const root = doc.createElement('div');
        root.setAttribute('data-espresso-inapp', format);
        this.applyLayout(root, frame, prepared);
        root.appendChild(frame);
        const watchdog = (0, inapp_render_1.createReadyWatchdog)(ports, () => this.onNoReady());
        const active = { request, prepared, root, frame, watchdog, ready: false, loads: 0, contentHeight: 0, restoreScroll: null, a11y: null, cleanups: [] };
        this.active = active;
        const onMessage = (event) => this.onMessage(active, event);
        this.win.addEventListener('message', onMessage);
        active.cleanups.push(() => this.win.removeEventListener('message', onMessage));
        const onLoad = () => this.onLoad(active);
        frame.addEventListener('load', onLoad);
        const onResize = () => this.applyHeight(active);
        this.win.addEventListener('resize', onResize);
        active.cleanups.push(() => this.win.removeEventListener('resize', onResize));
        const visual = this.win.visualViewport;
        if (visual) {
            visual.addEventListener('resize', onResize);
            active.cleanups.push(() => visual.removeEventListener('resize', onResize));
        }
        if ((format === 'modal' || format === 'bottom_sheet') && prepared.rendered.dismiss.backdrop) {
            const onBackdrop = (event) => {
                if (event.target === root)
                    this.options.sink.dismiss('backdrop');
            };
            root.addEventListener('click', onBackdrop);
        }
        if (format === 'banner_top')
            doc.body.insertBefore(root, doc.body.firstChild);
        else
            doc.body.appendChild(root);
        if (format !== 'banner_top' && format !== 'banner_bottom')
            active.restoreScroll = this.lockScroll();
        active.a11y = (0, a11y_1.attachA11y)({ win: this.win, root, frame, rendered: prepared.rendered, nonce: prepared.nonce, sink, ports });
    }
    hide() {
        const active = this.active;
        if (!active)
            return;
        this.active = null;
        active.watchdog.cancel();
        for (const undo of active.cleanups)
            undo();
        if (active.a11y)
            active.a11y.detach();
        if (active.restoreScroll)
            active.restoreScroll();
        this.remove(active.root);
    }
    /** The message goes out softly, or at once when the person asked for no motion (or the browser cannot say) (IAM-15.4). */
    remove(root) {
        if (!root.parentNode)
            return;
        if (this.reducedMotion()) {
            root.parentNode.removeChild(root);
            return;
        }
        root.style.transition = 'opacity ' + EXIT_MS + 'ms ease-out';
        root.style.pointerEvents = 'none';
        root.style.opacity = '0';
        this.options.ports.setTimer(() => {
            if (root.parentNode)
                root.parentNode.removeChild(root);
        }, EXIT_MS);
    }
    destroy() {
        this.hide();
    }
    // ---- private ----
    /** True unless the browser says the person is fine with motion: a browser that cannot say gets none. */
    reducedMotion() {
        const match = this.win.matchMedia;
        try {
            return !(typeof match === 'function' && match.call(this.win, '(prefers-reduced-motion: reduce)').matches === false);
        }
        catch (_a) {
            return true;
        }
    }
    lockScroll() {
        const html = this.win.document.documentElement;
        const previous = html.style.overflow;
        html.style.overflow = 'hidden';
        return () => {
            if (html.style.overflow === 'hidden')
                html.style.overflow = previous;
        };
    }
    applyLayout(root, frame, prepared) {
        const { rendered } = prepared;
        const width = 'min(' + rendered.maxWidth + 'px,100%)';
        const backdrop = 'background:rgba(0,0,0,' + rendered.backdropOpacity + ');';
        const fixed = 'position:fixed;z-index:' + Z_INDEX + ';';
        switch (rendered.format) {
            case 'modal':
                root.style.cssText = fixed + 'top:0;right:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:16px;' + backdrop;
                frame.style.cssText = FRAME_BASE + 'visibility:hidden;width:' + width + ';height:0;';
                break;
            case 'bottom_sheet':
                root.style.cssText = fixed + 'top:0;right:0;bottom:0;left:0;display:flex;align-items:flex-end;justify-content:center;box-sizing:border-box;' + backdrop;
                frame.style.cssText = FRAME_BASE + 'visibility:hidden;width:' + width + ';height:0;';
                break;
            case 'fullscreen':
                root.style.cssText = fixed + 'top:0;right:0;bottom:0;left:0;';
                frame.style.cssText = FRAME_BASE + 'visibility:hidden;width:100%;height:100%;';
                break;
            case 'banner_top':
                root.style.cssText = fixed + 'top:0;right:0;left:0;';
                frame.style.cssText = FRAME_BASE + 'visibility:hidden;width:100%;height:0;';
                break;
            case 'banner_bottom':
                root.style.cssText = fixed + 'bottom:0;right:0;left:0;';
                frame.style.cssText = FRAME_BASE + 'visibility:hidden;width:100%;height:0;';
                break;
        }
    }
    applyHeight(active) {
        if (active.prepared.rendered.format === 'fullscreen' || this.active !== active)
            return;
        active.frame.style.height = (0, inapp_render_1.cappedHeight)(active.contentHeight, viewportHeight(this.win)) + 'px';
    }
    onNoReady() {
        const active = this.active;
        if (!active)
            return;
        this.hide();
        this.options.sink.reportRenderFailed('render_timeout');
    }
    onLoad(active) {
        active.loads += 1;
        if (active.loads < 2 || this.active !== active)
            return;
        // The frame loaded a second page: it navigated, which a card with no link and no form cannot do by itself. Take it down.
        const wasReady = active.ready;
        this.hide();
        if (wasReady) {
            this.options.sink.reportError('frame_navigated');
            this.options.sink.dismiss('programmatic');
        }
        else {
            this.options.sink.reportRenderFailed('frame_navigated');
        }
    }
    onMessage(active, event) {
        if (this.active !== active)
            return;
        // Only the window of the frame this host created: not the page, not another frame, not an extension.
        if (!(0, inapp_render_1.isFromFrame)(event.source, active.frame.contentWindow))
            return;
        const message = (0, inapp_render_1.parseFrameMessage)(event.data, active.prepared.nonce);
        if (!message)
            return;
        switch (message.t) {
            case 'ready':
                if (!active.watchdog.ready())
                    return;
                active.ready = true;
                active.frame.style.visibility = 'visible';
                this.applyHeight(active);
                this.options.sink.reportDisplayed();
                if (active.a11y)
                    active.a11y.onReady();
                return;
            case 'size':
                active.contentHeight = message.height;
                this.applyHeight(active);
                return;
            case 'action':
            case 'dismiss':
                if (active.ready)
                    (0, inapp_render_1.routeFrameMessage)(message, active.prepared.rendered, this.options.sink);
                return;
            case 'focus_edge':
                if (active.ready && active.a11y)
                    active.a11y.onEdge(message.edge);
                return;
            default:
                return;
        }
    }
}
exports.InAppWebHost = InAppWebHost;
