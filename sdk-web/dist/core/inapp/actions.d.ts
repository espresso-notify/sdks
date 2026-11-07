import type { StorageAdapter } from '../storage';
import type { ActionSpec, BundleKit, DeviceFacts, DismissReason, DocBlock, MessageRef, PermissionState, Platform } from './types';
/** The label of the button for this device: the document label is used (`undefined`) except for a denied permission on an app. */
export declare function buttonLabelOverride(button: DocBlock, device: DeviceFacts): string | undefined;
export interface ButtonPresentation {
    visible: boolean;
    label?: string;
}
export declare function presentButton(button: DocBlock, device: DeviceFacts, kit: BundleKit | undefined): ButtonPresentation;
/** What the host SDK does for the actions. The core decides; the SDK provides the system calls. */
export interface ActionPorts {
    platform: Platform;
    getPermission(): PermissionState;
    /** The system prompt (apps) or the browser permission request, called from the click (web). */
    requestPushPermission?(): Promise<unknown>;
    /** The system settings of the app (React Native). */
    openAppSettings?(): Promise<void>;
    openUrl(url: string): Promise<void>;
    openStore?(url: string): Promise<void>;
    /** The existing metadata call of the SDK. */
    setAttribute(key: string, value: string | number | boolean): Promise<void>;
    onCustom(payload: {
        name: string;
        value: string | number | boolean | undefined;
        button_id: string;
        data: Record<string, unknown> | null;
    }): void;
}
/** The engine side: the scheduler implements it. */
export interface ActionHost {
    reportClick(buttonId: string, action: ActionSpec['type'], extra?: {
        name?: string;
        value?: string | number | boolean;
    }): void;
    dismiss(reason: DismissReason): void;
    reportError(code: string): void;
    current(): MessageRef | null;
}
export interface ActionContext {
    kit: BundleKit | undefined;
    /** `data` of the document, handed to the app with a custom action. */
    data: Record<string, unknown> | null;
    /** Fills the variables of a text; the identity when the message has none. */
    resolve?(text: string): string;
}
export interface ActionExecutor {
    /** Runs the action of a button: one `click`, the system call, then the dismissal unless `keep_open`. */
    run(button: DocBlock, ctx: ActionContext): Promise<void>;
}
export declare function createActionExecutor(opts: {
    ports: ActionPorts;
    host: ActionHost;
    storage?: StorageAdapter;
}): ActionExecutor;
