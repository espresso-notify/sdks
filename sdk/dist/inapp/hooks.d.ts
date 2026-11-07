import * as React from 'react';
import type { NativeModules } from './Host';
import type { MessageRef } from '../core/inapp/types';
/**
 * The React side of the in-app messages (IAM-18.3): `InAppHost`, mounted once at the root of the app, draws the message the engine chose; `useInApp()` tells a
 * screen what is on and holds or releases the messages. Neither takes the client: the client sets itself as the active one when it is made.
 */
export interface InAppHostProps {
    /** The parts of `react-native` the host uses; loaded from the package by default (tests hand in fakes). */
    native?: NativeModules;
    /** The WebView component; `react-native-webview` by default. */
    loadWebView?: () => React.ComponentType<any> | null;
}
export declare function InAppHost(props: InAppHostProps): React.ReactElement | null;
export interface UseInApp {
    /** The message on the screen now (or about to be), or null. */
    current: MessageRef | null;
    /** True after `pause()` and until `resume()`. */
    paused: boolean;
    /** Holds every message; the queue is kept. */
    pause(): void;
    resume(): void;
}
export declare function useInApp(): UseInApp;
