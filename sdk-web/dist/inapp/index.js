"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createWebInApp = createWebInApp;
const http_1 = require("../core/http");
const ports_1 = require("../core/ports");
const controller_1 = require("../core/inapp/controller");
const loader_1 = require("../core/inapp/loader");
const host_1 = require("./host");
const lock_1 = require("./lock");
const storage_1 = require("./storage");
const wiring_1 = require("./wiring");
function factPermission(state) {
    if (state === "granted" || state === "denied" || state === "default")
        return state;
    // A browser that cannot do Web Push never gets a permission button.
    return "denied";
}
function localStorageOf(win) {
    try {
        return (win && win.localStorage) || null;
    }
    catch (_a) {
        return null;
    }
}
function createWebInApp(options) {
    const win = options.win || globalThis.window;
    const ports = options.ports || (0, ports_1.defaultPorts)();
    const local = options.local === undefined ? localStorageOf(win) : options.local;
    const holder = {};
    const host = () => {
        if (!holder.host) {
            holder.host = new host_1.InAppWebHost({
                ports,
                window: win,
                sink: holder.controller.control.sink,
                renderer: () => holder.controller.control.renderer(),
            });
        }
        return holder.host;
    };
    const env = {
        ports,
        http: (0, http_1.createHttp)({ baseUrl: options.apiUrl, ports, headers: options.headers, tokenSource: options.tokenSource }),
        projectKey: options.projectKey,
        storage: (0, storage_1.createIndexedDbStorage)(options.indexedDB === undefined ? undefined : options.indexedDB),
        loader: (0, loader_1.createResourceLoader)(async (url) => {
            const res = await ports.fetch(url, {});
            const bytes = new Uint8Array(await res.arrayBuffer());
            return { status: res.status, contentType: res.headers.get("Content-Type"), bytes };
        }),
        sessionRule: { kind: "web", inactivityMs: 30 * 60000 },
        lifecycle: (handlers) => {
            const doc = win.document;
            const onVisibility = () => (doc.visibilityState === "hidden" ? handlers.background() : handlers.foreground());
            const onOnline = () => handlers.online();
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
        show: (request) => host().show(request),
        hide: () => {
            if (holder.host)
                holder.host.hide();
        },
        actions: {
            requestPushPermission: () => options.requestPermission(),
            openUrl: async (url) => {
                win.location.assign(url);
            },
            setAttribute: (key, value) => options.setAttribute(key, value),
        },
        tabLock: (0, lock_1.createTabLock)({ key: "espresso-notify:inapp-lock", storage: local, ports }),
        autoStart: options.autoStart,
        currentUrl: () => {
            try {
                return win.location.href;
            }
            catch (_a) {
                return undefined;
            }
        },
        attach: (control) => (0, wiring_1.attachWebWiring)({ win, control }),
    };
    const controller = (0, controller_1.createInAppController)(env);
    holder.controller = controller;
    return controller;
}
