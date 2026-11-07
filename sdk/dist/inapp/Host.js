"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.WEBVIEW_LOCKDOWN = void 0;
exports.InAppNativeHost = InAppNativeHost;
const React = __importStar(require("react"));
const inapp_render_1 = require("../core/inapp-render");
/** Random numbers for the nonce: the system generator when the runtime has one. */
function randomFrom(ports) {
    const crypto = globalThis.crypto;
    if (crypto && typeof crypto.getRandomValues === 'function')
        return () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
    return () => ports.random();
}
function defaultWebView() {
    try {
        const mod = require('react-native-webview');
        return mod.WebView || mod.default || null;
    }
    catch (_a) {
        return null;
    }
}
function defaultNative() {
    try {
        const rn = require('react-native');
        return rn;
    }
    catch (_a) {
        return null;
    }
}
/**
 * The properties every message's WebView gets (IAM-14.3). Exported so the test can read the list that the spec fixes. There is no `injectedJavaScript` and
 * no `injectedJavaScriptBeforeContentLoaded` here, on purpose.
 */
exports.WEBVIEW_LOCKDOWN = {
    originWhitelist: ['about:blank'],
    javaScriptEnabled: true,
    domStorageEnabled: false,
    cacheEnabled: false,
    incognito: true,
    sharedCookiesEnabled: false,
    thirdPartyCookiesEnabled: false,
    allowFileAccess: false,
    allowFileAccessFromFileURLs: false,
    allowUniversalAccessFromFileURLs: false,
    allowsLinkPreview: false,
    allowsInlineMediaPlayback: false,
    mixedContentMode: 'never',
    setSupportMultipleWindows: false,
    geolocationEnabled: false,
    textZoom: 100,
    bounces: false,
    overScrollMode: 'never',
    showsHorizontalScrollIndicator: false,
    showsVerticalScrollIndicator: false,
    automaticallyAdjustContentInsets: false,
    contentInsetAdjustmentBehavior: 'never',
};
const BACKDROP = 'rgba(0,0,0,';
const Z = 2147483000;
function InAppNativeHost(props) {
    const { request, sink, ports } = props;
    const native = props.native || defaultNative();
    const window = native ? native.useWindowDimensions() : { width: 360, height: 640 };
    const [shown, setShown] = React.useState(null);
    const [height, setHeight] = React.useState(0);
    const [ready, setReady] = React.useState(false);
    const webRef = React.useRef(null);
    const boxRef = React.useRef(null);
    const readyRef = React.useRef(false);
    const loadsRef = React.useRef(0);
    const missingReported = React.useRef(false);
    const watchdogRef = React.useRef(null);
    const latest = React.useRef({ sink, renderer: props.renderer, loadWebView: props.loadWebView });
    latest.current = { sink, renderer: props.renderer, loadWebView: props.loadWebView };
    // A message on the screen, or about to be: draw it, hand it to the renderer of the app, or turn the in-app off when there is no WebView.
    React.useEffect(() => {
        setShown(null);
        setHeight(0);
        setReady(false);
        readyRef.current = false;
        loadsRef.current = 0;
        if (!request || !native)
            return undefined;
        const { sink: s, renderer, loadWebView } = latest.current;
        if ((0, inapp_render_1.runCustomRenderer)(renderer ? renderer() : null, request, s))
            return undefined;
        const WebView = (loadWebView || defaultWebView)();
        if (!WebView) {
            // Once with the error; after that the message is dropped without a word so a missing package is not an error at every trigger.
            if (!missingReported.current) {
                missingReported.current = true;
                s.reportRenderFailed('webview_missing');
            }
            else {
                s.dismiss('programmatic');
            }
            return undefined;
        }
        let alive = true;
        const start = (reduceMotion) => {
            if (!alive)
                return;
            let prepared;
            try {
                prepared = (0, inapp_render_1.prepareFrame)(request, randomFrom(ports), { reducedMotion: reduceMotion });
            }
            catch (e) {
                if (e instanceof inapp_render_1.HostRefusal) {
                    s.reportRenderFailed(e.code);
                    return;
                }
                throw e;
            }
            watchdogRef.current = (0, inapp_render_1.createReadyWatchdog)(ports, () => {
                if (!alive)
                    return;
                alive = false;
                setShown(null);
                latest.current.sink.reportRenderFailed('render_timeout');
            });
            setShown({ prepared, WebView, reduceMotion });
        };
        let motion;
        try {
            motion = Promise.resolve(native.AccessibilityInfo.isReduceMotionEnabled());
        }
        catch (_a) {
            motion = Promise.resolve(true);
        }
        motion.then(start, () => start(true));
        return () => {
            alive = false;
            if (watchdogRef.current)
                watchdogRef.current.cancel();
            watchdogRef.current = null;
        };
        // The request is the only thing that starts a message; the rest is read at that moment.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [request]);
    // A screen reader on: the message is not dismissed by timeout (IAM-08.10).
    React.useEffect(() => {
        if (!shown || !native)
            return undefined;
        let alive = true;
        let last = false;
        // The engine assumes no screen reader; it hears only about a change.
        const tell = (on) => {
            if (!alive || on === last)
                return;
            last = on;
            latest.current.sink.setScreenReader(on);
        };
        const info = native.AccessibilityInfo;
        Promise.resolve(info.isScreenReaderEnabled()).then((on) => tell(on === true), () => undefined);
        const subscription = info.addEventListener('screenReaderChanged', (on) => tell(on === true));
        return () => {
            alive = false;
            if (subscription && typeof subscription.remove === 'function')
                subscription.remove();
        };
    }, [shown, native]);
    if (!request || !shown || !native)
        return null;
    const { prepared, WebView, reduceMotion } = shown;
    const { rendered, nonce } = prepared;
    const { Modal, View, Pressable } = native;
    const format = rendered.format;
    const dialog = format === 'modal' || format === 'fullscreen' || format === 'bottom_sheet';
    const onMessage = (event) => {
        const raw = event && event.nativeEvent ? event.nativeEvent.data : undefined;
        if (typeof raw !== 'string')
            return;
        let data;
        try {
            data = JSON.parse(raw);
        }
        catch (_a) {
            return;
        }
        const message = (0, inapp_render_1.parseFrameMessage)(data, nonce);
        if (!message)
            return;
        switch (message.t) {
            case 'ready': {
                if (!watchdogRef.current || !watchdogRef.current.ready())
                    return;
                readyRef.current = true;
                setReady(true);
                sink.reportDisplayed();
                if (dialog) {
                    // Put the accessibility focus on the card and the focus of the page on its title (IAM-15.1).
                    const handle = native.findNodeHandle ? native.findNodeHandle(boxRef.current) : null;
                    if (handle !== null && handle !== undefined && native.AccessibilityInfo.setAccessibilityFocus)
                        native.AccessibilityInfo.setAccessibilityFocus(handle);
                    if (webRef.current && typeof webRef.current.postMessage === 'function')
                        webRef.current.postMessage(JSON.stringify((0, inapp_render_1.focusCommand)(nonce, 'initial')));
                }
                return;
            }
            case 'size':
                setHeight(message.height);
                return;
            case 'action':
            case 'dismiss':
                if (readyRef.current)
                    (0, inapp_render_1.routeFrameMessage)(message, rendered, sink);
                return;
            default:
                return;
        }
    };
    // The first load is the page itself; nothing else may load, whatever the page does (IAM-14.3).
    const onShouldStartLoadWithRequest = (req) => {
        loadsRef.current += 1;
        return loadsRef.current === 1 && typeof req.url === 'string' && req.url.indexOf('about:') === 0;
    };
    const maxWidth = format === 'fullscreen' || format === 'banner_top' || format === 'banner_bottom' ? window.width : Math.min(rendered.maxWidth, window.width - 32);
    const tall = format === 'fullscreen' ? window.height : (0, inapp_render_1.cappedHeight)(height, window.height);
    const card = {
        width: maxWidth,
        height: ready || format === 'fullscreen' ? Math.max(tall, 1) : 1,
        opacity: ready ? 1 : 0,
        backgroundColor: 'transparent',
    };
    const web = (React.createElement(WebView, Object.assign({}, exports.WEBVIEW_LOCKDOWN, { ref: webRef, source: { html: prepared.html }, onMessage: onMessage, onShouldStartLoadWithRequest: onShouldStartLoadWithRequest, scrollEnabled: true, style: { backgroundColor: 'transparent', width: '100%', height: '100%' }, containerStyle: { backgroundColor: 'transparent' }, accessibilityLabel: request.campaignName || 'Message' })));
    const touch = {
        onTouchStart: () => sink.setInteraction(true),
        onTouchEnd: () => sink.setInteraction(false),
        onTouchCancel: () => sink.setInteraction(false),
    };
    if (!dialog) {
        const edge = format === 'banner_top' ? { top: 0 } : { bottom: 0 };
        return (React.createElement(View, { pointerEvents: "box-none", style: Object.assign({ position: 'absolute', left: 0, right: 0, zIndex: Z, elevation: Z }, edge), testID: "espresso-inapp-banner" },
            React.createElement(View, Object.assign({ ref: boxRef, accessible: false, style: card }, touch), web)));
    }
    const blocking = rendered.dismiss.mode === 'blocking';
    const sheet = format === 'bottom_sheet';
    const shade = format === 'fullscreen' ? 'transparent' : BACKDROP + rendered.backdropOpacity + ')';
    return (React.createElement(Modal, { visible: true, transparent: true, animationType: reduceMotion ? 'none' : 'fade', statusBarTranslucent: true, hardwareAccelerated: true, supportedOrientations: ['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right'], onRequestClose: () => {
            // The Android back button (IAM-15.8); a blocking message ignores it (IAM-27.2).
            if (!blocking)
                sink.dismiss('back');
        } },
        React.createElement(View, { style: { flex: 1, alignItems: 'center', justifyContent: sheet ? 'flex-end' : 'center', backgroundColor: shade }, testID: "espresso-inapp-dialog" },
            format !== 'fullscreen' ? (React.createElement(Pressable, { accessible: false, importantForAccessibility: "no", style: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, onPress: () => {
                    if (rendered.dismiss.backdrop)
                        sink.dismiss('backdrop');
                } })) : null,
            React.createElement(View, Object.assign({ ref: boxRef, accessibilityViewIsModal: true, importantForAccessibility: "yes", style: card }, touch), web))));
}
