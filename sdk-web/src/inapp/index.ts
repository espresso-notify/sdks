import { createHttp } from "../core/http";
import type { TokenSource } from "../core/identity";
import { Ports, defaultPorts } from "../core/ports";
import type { PermissionState as PermissionFact } from "../core/inapp/types";
import { InAppController, InAppEnv, createInAppController } from "../core/inapp/controller";
import { createResourceLoader } from "../core/inapp/loader";
import type { ShowRequest } from "../core/inapp-render";
import type { PermissionState } from "../support";
import type { DeviceCredential, StorageLike } from "./device";
import { InAppWebHost } from "./host";
import { createTabLock } from "./lock";
import { createIndexedDbStorage } from "./storage";
import { attachWebWiring } from "./wiring";

export type { BeforeDisplayHook, BeforeDisplayDecision, ExplainReason, InAppEventMap, MessageRef } from "../core/inapp/types";
export type { InAppApi } from "../core/inapp/controller";
export type { CustomRenderer, CustomRenderControls, CustomRenderPayload } from "../core/inapp-render";

/** What the page client hands the in-app module. Everything the module reads from the client goes through here. */
export interface WebInAppOptions {
  /** The public key of the project. */
  projectKey: string;
  apiUrl: string;
  /** The headers every call of the client carries (the key and the SDK version). */
  headers(): Record<string, string>;
  appVersion?: string;
  credential: DeviceCredential;
  /** The identity token source of the page: the token of the identified user and its one renewal (AD-232). */
  tokenSource: TokenSource;
  /** The user of the last `identify`, or undefined. */
  externalId(): string | undefined;
  permission(): PermissionState;
  requestPermission(): Promise<unknown>;
  setAttribute(key: string, value: string | number | boolean): Promise<void>;
  autoStart?: boolean;
  /** The page; the global one by default. */
  win?: Window;
  /** The `localStorage` of the page, or null. */
  local?: StorageLike | null;
  ports?: Ports;
  indexedDB?: { open(name: string, version: number): unknown } | null;
}

function factPermission(state: PermissionState): PermissionFact {
  if (state === "granted" || state === "denied" || state === "default") return state;
  // A browser that cannot do Web Push never gets a permission button.
  return "denied";
}

function localStorageOf(win: Window | undefined): StorageLike | null {
  try {
    return (win && win.localStorage) || null;
  } catch {
    return null;
  }
}

export function createWebInApp(options: WebInAppOptions): InAppController {
  const win = options.win || (globalThis as unknown as { window: Window }).window;
  const ports = options.ports || defaultPorts();
  const local = options.local === undefined ? localStorageOf(win) : options.local;
  const holder: { controller?: InAppController; host?: InAppWebHost } = {};
  const host = (): InAppWebHost => {
    if (!holder.host) {
      holder.host = new InAppWebHost({
        ports,
        window: win,
        sink: (holder.controller as InAppController).control.sink,
        renderer: () => (holder.controller as InAppController).control.renderer(),
      });
    }
    return holder.host;
  };

  const env: InAppEnv = {
    ports,
    http: createHttp({ baseUrl: options.apiUrl, ports, headers: options.headers, tokenSource: options.tokenSource }),
    projectKey: options.projectKey,
    storage: createIndexedDbStorage(options.indexedDB === undefined ? undefined : (options.indexedDB as { open(name: string, version: number): never } | null)),
    loader: createResourceLoader(async (url) => {
      const res = await ports.fetch(url, {});
      const bytes = new Uint8Array(await (res as unknown as { arrayBuffer(): Promise<ArrayBuffer> }).arrayBuffer());
      return { status: res.status, contentType: res.headers.get("Content-Type"), bytes };
    }),
    sessionRule: { kind: "web", inactivityMs: 30 * 60_000 },
    lifecycle: (handlers) => {
      const doc = win.document;
      const onVisibility = (): void => (doc.visibilityState === "hidden" ? handlers.background() : handlers.foreground());
      const onOnline = (): void => handlers.online();
      doc.addEventListener("visibilitychange", onVisibility);
      win.addEventListener("online", onOnline);
      return () => {
        doc.removeEventListener("visibilitychange", onVisibility);
        win.removeEventListener("online", onOnline);
      };
    },
    facts: () => ({
      platform: "web",
      appVersion: options.appVersion,
      locale: win && win.navigator && win.navigator.language ? win.navigator.language : undefined,
      permission: factPermission(options.permission()),
    }),
    device: { id: () => options.credential.id(), secret: () => options.credential.secret() },
    externalId: () => options.externalId() || null,
    show: (request: ShowRequest) => host().show(request),
    hide: () => {
      if (holder.host) holder.host.hide();
    },
    actions: {
      requestPushPermission: () => options.requestPermission(),
      openUrl: async (url) => {
        win.location.assign(url);
      },
      setAttribute: (key, value) => options.setAttribute(key, value),
    },
    tabLock: createTabLock({ key: "espresso-notify:inapp-lock", storage: local, ports }),
    autoStart: options.autoStart,
    currentUrl: () => {
      try {
        return win.location.href;
      } catch {
        return undefined;
      }
    },
    attach: (control) => attachWebWiring({ win, control }),
  };
  const controller = createInAppController(env);
  holder.controller = controller;
  return controller;
}
