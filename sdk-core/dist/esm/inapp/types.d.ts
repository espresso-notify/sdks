/**
 * The vocabulary of the in-app module: the bundle the server serves (GET /v1/in-app/bundle), the document of a message, the events the
 * SDK sends (POST /v1/in-app/events) and the events it emits to the app. Hooks and events are typed here once for the web and the React
 * Native packages (IAM-17.7).
 */
export type Platform = 'ios' | 'android' | 'web';
export type Priority = 'critical' | 'high' | 'normal' | 'low';
export type DismissReason = 'close_button' | 'backdrop' | 'escape' | 'swipe' | 'back' | 'timeout' | 'action' | 'programmatic';
export type OutEventType = 'impression' | 'click' | 'dismiss' | 'control_eligible' | 'conversion';
export type PermissionState = 'granted' | 'denied' | 'default' | 'unknown';
export type FilterOp = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'exists';
export interface TriggerFilter {
    property: string;
    op: FilterOp;
    value?: string | number | boolean;
}
export type UrlPart = 'url' | 'domain' | 'path' | 'hash' | 'query';
export type UrlOp = 'equals' | 'starts_with' | 'contains' | 'pattern';
export interface UrlRule {
    part: UrlPart;
    op: UrlOp;
    value: string;
    /** The query parameter, for part `query`. */
    param?: string;
}
interface TriggerBase {
    delay_seconds?: number;
}
export type Trigger = (TriggerBase & {
    type: 'session_start';
}) | (TriggerBase & {
    type: 'push_open';
    category?: string;
}) | (TriggerBase & {
    type: 'screen_view';
    screen: string;
}) | (TriggerBase & {
    type: 'custom_event';
    name: string;
    filters?: TriggerFilter[];
}) | (TriggerBase & {
    type: 'url_rule';
    include: UrlRule[];
    exclude?: UrlRule[];
});
export interface Targeting {
    audiences?: {
        include?: string[];
        exclude?: string[];
    };
    platforms?: Platform[];
    app_version?: {
        min?: string | null;
        max?: string | null;
    };
    locales?: string[];
    starts_at?: string | null;
    ends_at?: string | null;
}
export type FrequencyMode = 'once' | 'every_trigger' | 'limit';
export interface Controls {
    priority?: Priority;
    frequency?: {
        mode: FrequencyMode;
        max_count?: number;
        interval_seconds?: number;
    };
    auto_dismiss_seconds?: number | null;
}
export interface Conversion {
    event: string;
    window_hours: number;
}
/** What the server knows about this person (or device) and a campaign. */
export interface PersonState {
    shown_count: number;
    first_shown_at?: string | null;
    last_shown_at?: string | null;
    clicked?: boolean;
    dismissed?: boolean;
}
/** The brand kit frozen with each item of the bundle (outside the content hash). */
export interface BundleKit {
    tokens?: Record<string, unknown>;
    radius?: number;
    font_stack?: string;
    theme_mode?: string;
    ios_store_url?: string;
    android_store_url?: string;
    link_schemes?: string[];
}
export interface BundleItem {
    id: string;
    version: number;
    content_hash: string;
    content_url: string;
    asset_urls: string[];
    assets: Record<string, string>;
    kit: BundleKit;
    triggers: Trigger[];
    targeting: Targeting;
    controls: Controls;
    priority: Priority;
    variant: string;
    control: boolean;
    state: PersonState | null;
    conversion: Conversion | null;
}
export interface GrantItem extends BundleItem {
    grant_id: string;
    expires_at: string | null;
}
export interface BundleSettings {
    paused: boolean;
    min_interval_seconds: number;
    daily_cap: number | null;
}
export interface Bundle {
    version: string;
    server_time: string;
    settings: BundleSettings;
    campaigns: BundleItem[];
    grants: GrantItem[];
}
export interface ActionSpec {
    type: 'dismiss' | 'open_url' | 'request_push_permission' | 'custom' | 'set_attribute' | 'open_store';
    keep_open?: boolean;
    url?: string;
    name?: string;
    key?: string;
    value?: string | number | boolean;
}
export interface DocBlock {
    id: string;
    type: 'title' | 'text' | 'image' | 'button' | 'button_group' | 'columns' | 'divider' | 'spacer' | 'close';
    text?: string;
    label?: string;
    label_denied?: string;
    action?: ActionSpec;
    columns?: DocBlock[][];
    buttons?: DocBlock[];
    [key: string]: unknown;
}
export interface InAppDocument {
    schema: number;
    format: 'modal' | 'fullscreen' | 'banner_top' | 'banner_bottom' | 'bottom_sheet';
    dismiss: {
        mode: 'dismissible' | 'blocking';
        backdrop?: boolean;
        escape?: boolean;
        swipe?: boolean;
        auto_dismiss_seconds?: number;
    };
    blocks: DocBlock[];
    data?: Record<string, unknown>;
    [key: string]: unknown;
}
export interface OutEvent {
    id: string;
    type: OutEventType;
    campaign_id: string;
    version: number;
    at: string;
    variant?: string;
    grant_id?: string;
    button_id?: string;
    reason?: DismissReason;
}
export interface MessageRef {
    campaignId: string;
    version: number;
    variant: string;
    grantId?: string;
    /** The `data` of the document (up to 4096 bytes); never a resolved variable or the text of the message. */
    data: Record<string, unknown> | null;
}
export interface InAppEventMap {
    willDisplay: MessageRef;
    didDisplay: MessageRef & {
        timing_ms: number;
    };
    click: MessageRef & {
        button_id: string;
        action: ActionSpec['type'];
        name?: string;
        value?: string | number | boolean;
    };
    didDismiss: MessageRef & {
        reason: DismissReason;
    };
    suppressed: MessageRef & {
        reason: string;
    };
    error: Partial<MessageRef> & {
        code: string;
    };
}
export type BeforeDisplayDecision = 'show' | 'defer' | 'discard' | {
    action: 'discard';
    countAgainstFrequency?: boolean;
};
export type BeforeDisplayHook = (message: MessageRef) => BeforeDisplayDecision | Promise<BeforeDisplayDecision>;
/** The first rule that blocks a message on this device (IAM-08.9). */
export type ExplainReason = 'not_started' | 'ended' | 'paused' | 'targeting_platform' | 'targeting_version' | 'targeting_locale' | 'frequency' | 'min_interval' | 'queue_wait' | 'no_trigger_yet';
/** What happens in the app that can fire a trigger. */
export type TriggerEvent = {
    type: 'session_start';
} | {
    type: 'push_open';
    category?: string;
} | {
    type: 'screen_view';
    screen: string;
} | {
    type: 'custom_event';
    name: string;
    properties?: Record<string, unknown>;
}
/** The page address changed (web only): load, pushState, replaceState, popstate. */
 | {
    type: 'url_change';
    url: string;
};
export interface DeviceFacts {
    platform: Platform;
    appVersion?: string;
    /** BCP-47 tag of the device, e.g. `pt-BR`. */
    locale?: string;
    permission: PermissionState;
}
export {};
