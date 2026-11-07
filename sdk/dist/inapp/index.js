"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.INAPP_HOST_WAIT_SECONDS = void 0;
exports.createNativeCredential = createNativeCredential;
exports.createNativeInApp = createNativeInApp;
const http_1 = require("../core/http");
const controller_1 = require("../core/inapp/controller");
const loader_1 = require("../core/inapp/loader");
const ports_1 = require("../core/ports");
const sha256_1 = require("../core/sha256");
const storage_1 = require("../core/storage");
const network_1 = require("./network");
const hostStore_1 = require("./hostStore");
const keys_1 = require("./keys");
const registry_1 = require("./registry");
/** Seconds a message may wait for the host component before the development warning (IAM-18.3). */
exports.INAPP_HOST_WAIT_SECONDS = 5;
function adapterOf(store) {
    if (!store)
        return (0, storage_1.createMemoryStorage)();
    return (0, storage_1.resilientStorage)({
        get: (key) => store.getItem(key),
        set: (key, value) => store.setItem(key, value),
        remove: (key) => __awaiter(this, void 0, void 0, function* () {
            if (typeof store.removeItem === 'function')
                yield store.removeItem(key);
            else
                yield store.setItem(key, '');
        }),
    });
}
function createNativeCredential(options) {
    const key = keys_1.IN_APP_KEY_PREFIX + 'secret.' + (0, sha256_1.sha256Hex)(options.projectKey).slice(0, 12);
    let id = '';
    let secret;
    let loaded = null;
    return {
        key: () => key,
        load() {
            if (!loaded) {
                loaded = (() => __awaiter(this, void 0, void 0, function* () {
                    let installed;
                    try {
                        installed = yield options.deviceId();
                    }
                    catch (_a) {
                        installed = undefined;
                    }
                    id = installed || options.uuid();
                    try {
                        const raw = yield options.secretStore.getItem(key);
                        secret = raw ? raw : undefined;
                    }
                    catch (_b) {
                        secret = undefined;
                    }
                }))();
            }
            return loaded;
        },
        id: () => id,
        secret: () => secret,
        adopt(answer) {
            return __awaiter(this, void 0, void 0, function* () {
                if (!answer || typeof answer !== 'object')
                    return;
                const issued = answer.in_app_device_secret;
                if (typeof issued !== 'string' || !issued)
                    return;
                secret = issued;
                try {
                    yield options.secretStore.setItem(key, issued);
                }
                catch (_a) {
                    /* kept for this run only */
                }
            });
        },
        forget() {
            return __awaiter(this, void 0, void 0, function* () {
                secret = undefined;
                loaded = null;
                id = '';
                try {
                    if (typeof options.secretStore.removeItem === 'function')
                        yield options.secretStore.removeItem(key);
                    else
                        yield options.secretStore.setItem(key, '');
                }
                catch (_a) {
                    /* nothing left to remove */
                }
            });
        },
    };
}
function createNativeInApp(options) {
    const ports = options.ports || (0, ports_1.defaultPorts)();
    const hostStore = (0, hostStore_1.createHostStore)(() => ports.now());
    const credential = createNativeCredential({ projectKey: options.projectKey, secretStore: options.secretStore, deviceId: options.deviceId, uuid: () => ports.uuid() });
    // The calls go through the transport of the SDK: the core's request layer sees it as `fetch`.
    const apiPorts = Object.assign(Object.assign({}, ports), { fetch: (0, network_1.apiFetch)(options.transport, options.baseUrl) });
    // A message with no host mounted waits for one. In development the first such wait is logged once after 5 seconds, so the missing
    // `InAppHost` is found; a production build says nothing.
    let hostTimer = null;
    let hostWarned = false;
    const watchForHost = () => {
        if (hostStore.isMounted() || hostWarned || hostTimer !== null)
            return;
        hostTimer = ports.setTimer(() => {
            hostTimer = null;
            if (hostStore.isMounted() || hostWarned || hostStore.get() === null)
                return;
            hostWarned = true;
            if (globalThis.__DEV__ === true) {
                console.warn('[espresso-notify] host_not_mounted: an in-app message is waiting and no InAppHost is mounted. Mount <InAppHost /> once at the root of the app.');
            }
        }, exports.INAPP_HOST_WAIT_SECONDS * 1000);
    };
    // The system permission as the engine sees it: read before the messages start and when the app returns to the foreground.
    let permissionState = 'unknown';
    const readPermission = (status) => (status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : status === 'undetermined' ? 'default' : 'unknown');
    const refreshPermission = () => __awaiter(this, void 0, void 0, function* () {
        if (!options.permission)
            return;
        try {
            permissionState = readPermission(yield options.permission.get());
        }
        catch (_a) {
            /* the last known state stays */
        }
    });
    const env = {
        ports: apiPorts,
        http: (0, http_1.createHttp)({ baseUrl: options.baseUrl, ports: apiPorts, headers: () => ({}), tokenSource: options.tokenSource }),
        projectKey: options.projectKey,
        storage: adapterOf(options.cacheStore),
        loader: (0, loader_1.createResourceLoader)((0, network_1.resourceFetch)()),
        sessionRule: { kind: 'app', outOfFocusMs: 30000 },
        lifecycle: (handlers) => {
            const state = options.appState;
            if (!state || typeof state.addEventListener !== 'function')
                return () => undefined;
            let previous = state.currentState || 'active';
            const subscription = state.addEventListener('change', (next) => {
                if (next === 'active' && previous !== 'active') {
                    void refreshPermission(); // the person may have changed it in the settings
                    handlers.foreground();
                }
                else if (next !== 'active' && previous === 'active')
                    handlers.background();
                previous = next;
            });
            return () => {
                if (subscription && typeof subscription.remove === 'function')
                    subscription.remove();
            };
        },
        facts: () => ({ platform: options.platform(), appVersion: options.appVersion(), locale: options.locale(), permission: permissionState }),
        device: { id: () => credential.id(), secret: () => credential.secret() },
        externalId: () => options.externalId() || null,
        show: (request) => {
            hostStore.set(request);
            watchForHost();
        },
        hide: () => hostStore.set(null),
        actions: {
            openUrl: (url) => __awaiter(this, void 0, void 0, function* () {
                if (!options.linking)
                    throw new Error('no_linking');
                yield options.linking.openURL(url);
            }),
            setAttribute: (key, value) => options.setAttribute(key, value),
            requestPushPermission: options.permission
                ? () => __awaiter(this, void 0, void 0, function* () {
                    // Never asked before: the system prompt. The answer is read again, so the button of the next message follows it.
                    try {
                        permissionState = readPermission(yield options.permission.request());
                    }
                    catch (_a) {
                        yield refreshPermission();
                    }
                })
                : undefined,
            openAppSettings: options.linking && typeof options.linking.openSettings === 'function' ? () => __awaiter(this, void 0, void 0, function* () { return void (yield options.linking.openSettings()); }) : undefined,
            openStore: options.linking ? (url) => __awaiter(this, void 0, void 0, function* () { return void (yield options.linking.openURL(url)); }) : undefined,
        },
        autoStart: options.autoStart,
        attach: options.attach,
    };
    const api = (0, controller_1.createInAppController)(env);
    // The install id is read from the storage before anything is asked of the API.
    const start = api.start;
    const setEnabled = api.setEnabled;
    api.start = () => __awaiter(this, void 0, void 0, function* () {
        yield Promise.all([credential.load(), refreshPermission()]);
        yield start();
    });
    api.setEnabled = (enabled) => __awaiter(this, void 0, void 0, function* () {
        if (enabled)
            yield Promise.all([credential.load(), refreshPermission()]);
        yield setEnabled(enabled);
    });
    if (options.autoStart === true)
        void Promise.resolve().then(() => api.start()).catch(() => undefined);
    const runtime = { api, hostStore, credential, ports, hostStartsIt: options.autoStart === undefined };
    (0, registry_1.setActiveRuntime)(runtime);
    return runtime;
}
