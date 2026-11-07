import * as React from 'react';
import type { Ports } from '../core/ports';
import type { CustomRenderer, HostSink, ShowRequest } from '../core/inapp-render';
/**
 * The React Native host of the in-app messages (IAM-14, IAM-15): the message the core rendered goes into a WebView that can load nothing but that page,
 * inside a `Modal` (modal, fullscreen, bottom sheet) or an absolute `View` (banners). The WebView gets the properties of IAM-14.3 and no injected
 * script: no file access, no mixed content, no cookies or cache shared with anything, a whitelist of `about:blank`, every navigation after the first
 * refused, and `onMessage` read through the closed bridge of the core. The host runs the buttons itself, from outside.
 *
 * `react-native-webview` is an optional peer: without it, and without a renderer registered by the app, the in-app is turned off with the error
 * `webview_missing` once and the push keeps working (IAM-14.9). With a renderer registered (IAM-14.8) no WebView is created.
 */
type AnyComponent = React.ComponentType<any>;
/** The parts of `react-native` the host uses; handed in by tests, loaded from the package otherwise. */
export interface NativeModules {
    Modal: AnyComponent;
    View: AnyComponent;
    Pressable: AnyComponent;
    AccessibilityInfo: {
        isReduceMotionEnabled(): Promise<boolean>;
        isScreenReaderEnabled(): Promise<boolean>;
        addEventListener(name: string, handler: (value: boolean) => void): {
            remove(): void;
        } | undefined;
        setAccessibilityFocus?(reactTag: number): void;
    };
    useWindowDimensions(): {
        width: number;
        height: number;
    };
    findNodeHandle?(instance: unknown): number | null;
}
export interface NativeHostProps {
    /** What to show now, or `null` when nothing is on the screen; the engine changes it when it shows and hides. */
    request: ShowRequest | null;
    sink: HostSink;
    ports: Ports;
    /** Read at every message: when it returns a renderer, no WebView is created. */
    renderer?: () => CustomRenderer | null | undefined;
    /** The WebView component; `react-native-webview` by default. Returning `null` means it is not installed. */
    loadWebView?: () => AnyComponent | null;
    native?: NativeModules;
}
/**
 * The properties every message's WebView gets (IAM-14.3). Exported so the test can read the list that the spec fixes. There is no `injectedJavaScript` and
 * no `injectedJavaScriptBeforeContentLoaded` here, on purpose.
 */
export declare const WEBVIEW_LOCKDOWN: {
    readonly originWhitelist: readonly ["about:blank"];
    readonly javaScriptEnabled: true;
    readonly domStorageEnabled: false;
    readonly cacheEnabled: false;
    readonly incognito: true;
    readonly sharedCookiesEnabled: false;
    readonly thirdPartyCookiesEnabled: false;
    readonly allowFileAccess: false;
    readonly allowFileAccessFromFileURLs: false;
    readonly allowUniversalAccessFromFileURLs: false;
    readonly allowsLinkPreview: false;
    readonly allowsInlineMediaPlayback: false;
    readonly mixedContentMode: "never";
    readonly setSupportMultipleWindows: false;
    readonly geolocationEnabled: false;
    readonly textZoom: 100;
    readonly bounces: false;
    readonly overScrollMode: "never";
    readonly showsHorizontalScrollIndicator: false;
    readonly showsVerticalScrollIndicator: false;
    readonly automaticallyAdjustContentInsets: false;
    readonly contentInsetAdjustmentBehavior: "never";
};
export declare function InAppNativeHost(props: NativeHostProps): React.ReactElement | null;
export {};
