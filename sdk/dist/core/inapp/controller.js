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
exports.INAPP_API_METHODS = void 0;
exports.createInAppController = createInAppController;
const session_1 = require("../session");
const actions_1 = require("./actions");
const bundleClient_1 = require("./bundleClient");
const eventQueue_1 = require("./eventQueue");
const hooks_1 = require("./hooks");
const scheduler_1 = require("./scheduler");
const store_1 = require("./store");
/** The names of the sixteen methods, for the tests that compare the two SDKs. */
exports.INAPP_API_METHODS = [
    'start',
    'pause',
    'resume',
    'setEnabled',
    'screen',
    'track',
    'setContext',
    'refresh',
    'explain',
    'onBeforeDisplay',
    'on',
    'registerRenderer',
    'dismissCurrent',
    'notifyReady',
    'suppressUntil',
    'clear',
];
function findButton(blocks, id) {
    for (const block of blocks) {
        if (block.id === id && block.action)
            return block;
        const nested = findButton([...(block.buttons || []), ...(block.columns || []).reduce((all, column) => all.concat(column), [])], id);
        if (nested)
            return nested;
    }
    return null;
}
function passesStaticRules(item, facts, now) {
    const t = item.targeting || {};
    if (t.starts_at && Date.parse(t.starts_at) > now)
        return false;
    if (t.ends_at && Date.parse(t.ends_at) <= now)
        return false;
    if (t.platforms && t.platforms.length > 0 && t.platforms.indexOf(facts.platform) < 0)
        return false;
    const range = t.app_version;
    if (range && (range.min || range.max)) {
        if (!facts.appVersion)
            return false;
        if (range.min && (0, scheduler_1.compareVersions)(facts.appVersion, range.min) < 0)
            return false;
        if (range.max && (0, scheduler_1.compareVersions)(facts.appVersion, range.max) > 0)
            return false;
    }
    return (0, scheduler_1.localeMatches)(t.locales || [], facts.locale);
}
function createInAppController(env) {
    const { ports } = env;
    const log = (code) => {
        if (env.log)
            env.log(code);
    };
    const hooks = (0, hooks_1.createHooks)({ ports, log });
    const store = (0, store_1.createInAppStore)({ ports, loader: env.loader, projectKey: env.projectKey, storage: env.storage });
    let engine = null;
    let building = null;
    let startedFlag = false;
    let enabledFlag = env.autoStart !== false;
    let paused = false;
    let renderer = null;
    let context = {};
    let lastEvent = null;
    let destroyed = false;
    let detach = null;
    const emitOut = (name, payload) => hooks.emit(name, payload);
    function permission() {
        return env.facts().permission;
    }
    // ---- the host sink: what a drawn message tells the engine ----
    const sink = {
        reportDisplayed: () => engine === null || engine === void 0 ? void 0 : engine.scheduler.reportDisplayed(),
        reportRenderFailed: (code) => engine === null || engine === void 0 ? void 0 : engine.scheduler.reportRenderFailed(code),
        reportError: (code) => engine === null || engine === void 0 ? void 0 : engine.scheduler.reportError(code),
        dismiss: (reason) => engine === null || engine === void 0 ? void 0 : engine.scheduler.dismiss(reason),
        setInteraction: (active) => engine === null || engine === void 0 ? void 0 : engine.scheduler.setInteraction(active),
        setScreenReader: (on) => engine === null || engine === void 0 ? void 0 : engine.scheduler.setScreenReader(on),
        runButton: (buttonId) => {
            const e = engine;
            const shown = shownNow;
            if (!e || !shown)
                return;
            const button = findButton(shown.content.blocks, buttonId);
            if (!button)
                return;
            void e.executor.run(button, { kit: shown.item.kit, data: shown.content.data || null });
        },
    };
    let shownNow = null;
    function showRequest(request, owner) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const images = {};
            for (const id of Object.keys(request.item.assets || {})) {
                const data = yield store.getImage(request.item.assets[id]);
                if (data)
                    images[id] = data;
            }
            // The message may have been dismissed or the person may have changed while the images were read.
            if (engine !== owner || ((_a = owner.scheduler.current()) === null || _a === void 0 ? void 0 : _a.campaignId) !== request.ref.campaignId)
                return;
            shownNow = request;
            const event = lastEvent && (request.item.triggers || []).some((t) => t.type === 'custom_event' && t.name === lastEvent.name) ? lastEvent.properties : undefined;
            env.show({
                content: request.content,
                kit: request.item.kit,
                images,
                variables: context,
                event,
                device: env.facts(),
                colorScheme: env.colorScheme ? env.colorScheme() : undefined,
                autoDismissSeconds: request.autoDismissSeconds,
            });
        });
    }
    // ---- the engine of one person ----
    function build(externalId) {
        return __awaiter(this, void 0, void 0, function* () {
            const partition = store.partitionOf(externalId);
            const scoped = store.scoped(partition);
            const session = (0, session_1.createSession)({ ports, rule: env.sessionRule, lifecycle: env.lifecycle });
            const holder = {};
            const queue = (0, eventQueue_1.createInAppEventQueue)({
                ports,
                http: env.http,
                storage: scoped,
                deviceId: env.device.id,
                deviceSecret: env.device.secret,
                enabled: enabledFlag,
                onError: (code) => log(code),
            });
            yield queue.load();
            const client = (0, bundleClient_1.createBundleClient)({
                http: env.http,
                ports,
                deviceId: env.device.id,
                deviceSecret: env.device.secret,
                facts: () => {
                    const f = env.facts();
                    return { platform: f.platform, appVersion: f.appVersion, locale: f.locale };
                },
                onError: (code) => {
                    log(code);
                    emitOut('error', { code });
                },
            });
            const scheduler = (0, scheduler_1.createScheduler)({
                ports,
                store,
                facts: () => env.facts(),
                serverNow: () => client.serverNow(),
                state: scoped,
                record: (input) => void queue.record(input),
                emit: (name, payload) => hooks.emit(name, payload),
                display: (request) => {
                    const owner = holder.engine;
                    if (owner)
                        void showRequest(request, owner);
                },
                hide: () => {
                    shownNow = null;
                    env.hide();
                },
                beforeDisplay: (ref) => hooks.beforeDisplay(ref),
                onScreenChange: (screen) => hooks.onScreenChange(screen),
                tabLock: env.tabLock,
                session,
            });
            hooks.attach(scheduler);
            const executor = (0, actions_1.createActionExecutor)({
                ports: {
                    platform: env.facts().platform,
                    getPermission: permission,
                    requestPushPermission: env.actions.requestPushPermission,
                    openAppSettings: env.actions.openAppSettings,
                    openUrl: env.actions.openUrl,
                    openStore: env.actions.openStore,
                    setAttribute: env.actions.setAttribute,
                    onCustom: () => undefined,
                },
                host: scheduler,
                storage: scoped,
            });
            const built = { partition, externalId, session, scheduler, queue, client, executor, scoped, retry: null, sessionOff: [] };
            holder.engine = built;
            yield scheduler.init();
            if (paused)
                scheduler.setHold('api', true);
            built.sessionOff.push(session.events.on('foreground', () => void syncAndApply(built, false, true)), session.events.on('online', () => {
                void queue.nudge();
                void syncAndApply(built, false, false);
            }));
            return built;
        });
    }
    function stopEngine(e) {
        if (e.retry !== null)
            ports.clearTimer(e.retry);
        for (const off of e.sessionOff)
            off();
        e.session.stop();
        e.scheduler.destroy();
        e.queue.stop();
    }
    function applyBundle(e, bundle) {
        return __awaiter(this, void 0, void 0, function* () {
            const facts = env.facts();
            const now = e.client.serverNow();
            const ordered = (0, store_1.sortByPriority)((0, store_1.bundleItems)(bundle).filter((item) => passesStaticRules(item, facts, now)));
            // The resources come first: a message whose document or image is not stored is never shown half-drawn (IAM-12.2).
            const report = yield store.prefetch(ordered);
            if (engine !== e)
                return;
            for (const problem of report.incomplete)
                emitOut('error', { campaignId: problem.id, code: problem.reason });
            yield e.scheduler.setBundle(bundle);
        });
    }
    function syncAndApply(e, force, foreground) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!enabledFlag || engine !== e)
                return;
            const result = foreground ? yield e.client.syncOnForeground() : yield e.client.sync({ force });
            if (engine !== e)
                return;
            if (result.kind === 'updated') {
                yield store.saveBundle(e.partition, result.etag, result.bundle);
                yield applyBundle(e, result.bundle);
            }
            else {
                // Nothing new, skipped or failed: the cache is what there is, so held triggers are answered with it (IAM-13.8).
                e.scheduler.markReady();
                if (result.kind === 'failed')
                    scheduleRetry(e, result.until);
            }
            void e.queue.flush();
        });
    }
    function scheduleRetry(e, until) {
        if (e.retry !== null)
            ports.clearTimer(e.retry);
        e.retry = ports.setTimer(() => {
            e.retry = null;
            void syncAndApply(e, false, false);
        }, Math.max(1, until - ports.now()));
    }
    function open(externalId) {
        return __awaiter(this, void 0, void 0, function* () {
            yield store.init();
            const e = yield build(externalId);
            engine = e;
            const cached = yield store.restore(e.partition);
            if (cached) {
                e.client.restore(cached.etag);
                yield e.scheduler.setBundle(cached.bundle);
            }
            e.session.start();
            const url = env.currentUrl ? env.currentUrl() : undefined;
            if (url)
                e.scheduler.trigger({ type: 'url_change', url });
            if (!detach && env.attach)
                detach = env.attach(control);
            yield syncAndApply(e, true, false);
        });
    }
    // ---- the public API ----
    function start() {
        return __awaiter(this, void 0, void 0, function* () {
            if (destroyed)
                return;
            enabledFlag = true;
            if (engine && startedFlag) {
                engine.queue.setEnabled(true);
                yield syncAndApply(engine, false, false);
                return;
            }
            if (building)
                return building;
            startedFlag = true;
            building = open(env.externalId()).finally(() => {
                building = null;
            });
            return building;
        });
    }
    const api = {
        start,
        pause() {
            paused = true;
            hooks.pause();
        },
        resume() {
            paused = false;
            hooks.resume();
        },
        setEnabled(enabled) {
            return __awaiter(this, void 0, void 0, function* () {
                if (!enabled) {
                    enabledFlag = false;
                    if (engine) {
                        engine.queue.setEnabled(false);
                        engine.scheduler.dismiss('programmatic');
                    }
                    return;
                }
                yield start();
            });
        },
        screen(name) {
            if (!engine || !enabledFlag)
                return;
            engine.scheduler.trigger({ type: 'screen_view', screen: name });
        },
        track(name, properties) {
            if (!engine || !enabledFlag)
                return;
            lastEvent = { name, properties: properties || {} };
            engine.scheduler.trigger({ type: 'custom_event', name, properties });
            void engine.queue.trackBusinessEvent(name);
        },
        setContext(next) {
            context = Object.assign({}, (next || {}));
        },
        refresh() {
            return __awaiter(this, void 0, void 0, function* () {
                if (!engine || !enabledFlag)
                    return;
                yield syncAndApply(engine, true, false);
            });
        },
        explain: (campaignId) => (engine ? engine.scheduler.explain(campaignId) : 'no_trigger_yet'),
        onBeforeDisplay: (hook) => hooks.onBeforeDisplay(hook),
        on: (name, listener) => hooks.on(name, listener),
        registerRenderer(next) {
            renderer = next;
            return () => {
                if (renderer === next)
                    renderer = null;
            };
        },
        dismissCurrent: () => hooks.dismissCurrent(),
        notifyReady: () => hooks.notifyReady(),
        suppressUntil: (screen) => hooks.suppressUntil(screen),
        clear() {
            return __awaiter(this, void 0, void 0, function* () {
                const e = engine;
                engine = null;
                startedFlag = false;
                shownNow = null;
                if (e) {
                    stopEngine(e);
                    env.hide();
                }
                if (detach)
                    detach();
                detach = null;
                yield store.init();
                yield store.eraseAll();
            });
        },
    };
    const control = {
        sink,
        renderer: () => renderer,
        identityChanged(externalId, incoming) {
            return __awaiter(this, void 0, void 0, function* () {
                const previous = engine, keep = externalId !== null && externalId !== void 0 ? externalId : incoming;
                if (!previous || previous.externalId === externalId)
                    return store.eraseUsers(keep);
                stopEngine(previous);
                env.hide();
                shownNow = null;
                // A person who left (logout, identify(null)) takes the bundle, state, grants and queued events with them, as does anyone an earlier run left (IAM-12.5).
                yield store.eraseUsers(keep);
                if (!enabledFlag) {
                    engine = null;
                    startedFlag = false;
                    return;
                }
                engine = null;
                yield open(externalId);
            });
        },
        pushReceived() {
            if (engine && enabledFlag)
                void syncAndApply(engine, false, false);
        },
        pushOpened(category) {
            if (engine && enabledFlag)
                engine.scheduler.trigger({ type: 'push_open', category });
        },
        urlChanged(url) {
            if (engine && enabledFlag)
                engine.scheduler.trigger({ type: 'url_change', url });
        },
        started: () => startedFlag,
        enabled: () => enabledFlag,
        destroy() {
            destroyed = true;
            if (engine)
                stopEngine(engine);
            engine = null;
            if (detach)
                detach();
            detach = null;
        },
    };
    // The control is for the SDK adapters, not for the app: it is on the object but not among its enumerable members.
    Object.defineProperty(api, 'control', { value: control, enumerable: false });
    return api;
}
