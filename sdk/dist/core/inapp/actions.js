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
exports.buttonLabelOverride = buttonLabelOverride;
exports.presentButton = presentButton;
exports.createActionExecutor = createActionExecutor;
const constants_1 = require("./constants");
const urlSafety_1 = require("./urlSafety");
const usability_1 = require("./usability");
/** The label a denied permission shows on React Native when the document does not set its own (IAM-16.2). */
const OPEN_SETTINGS = { en: 'Open settings', pt: 'Abrir ajustes', es: 'Abrir ajustes' };
/** The label of the button for this device: the document label is used (`undefined`) except for a denied permission on an app. */
function buttonLabelOverride(button, device) {
    var _a;
    if (((_a = button.action) === null || _a === void 0 ? void 0 : _a.type) !== 'request_push_permission' || device.permission !== 'denied' || device.platform === 'web')
        return undefined;
    if (typeof button.label_denied === 'string' && button.label_denied !== '')
        return button.label_denied;
    const language = (device.locale || 'en').toLowerCase().split(/[-_]/)[0];
    return OPEN_SETTINGS[language] || OPEN_SETTINGS.en;
}
function presentButton(button, device, kit) {
    const visible = (0, usability_1.buttonVisible)(button, device, kit);
    return { visible, label: visible ? buttonLabelOverride(button, device) : undefined };
}
const ATTRIBUTE_KEYS = 'attribute_keys';
function createActionExecutor(opts) {
    const { ports, host } = opts;
    let keys = null;
    function loadKeys() {
        return __awaiter(this, void 0, void 0, function* () {
            if (keys)
                return keys;
            keys = [];
            if (opts.storage) {
                try {
                    const raw = yield opts.storage.get(ATTRIBUTE_KEYS);
                    if (raw)
                        keys = JSON.parse(raw);
                }
                catch (_a) {
                    keys = [];
                }
            }
            return keys;
        });
    }
    function perform(action, button, ctx) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c;
            const resolve = ctx.resolve || ((t) => t);
            switch (action.type) {
                case 'dismiss':
                    return null;
                case 'open_url': {
                    const url = resolve(action.url || '');
                    if ((0, urlSafety_1.urlProblem)(url, { linkSchemes: (_a = ctx.kit) === null || _a === void 0 ? void 0 : _a.link_schemes }, ports.platform === 'web') !== '')
                        return 'url_not_allowed';
                    try {
                        yield ports.openUrl(url);
                        return null;
                    }
                    catch (_d) {
                        return 'open_url_failed';
                    }
                }
                case 'request_push_permission': {
                    const state = ports.getPermission();
                    if (state === 'granted')
                        return null;
                    if (state === 'denied') {
                        if (ports.platform === 'web')
                            return null; // the page cannot ask again; the button is not drawn
                        if (!ports.openAppSettings)
                            return 'permission_unavailable';
                        try {
                            yield ports.openAppSettings();
                            return null;
                        }
                        catch (_e) {
                            return 'open_settings_failed';
                        }
                    }
                    if (!ports.requestPushPermission)
                        return 'permission_unavailable';
                    try {
                        yield ports.requestPushPermission();
                        return null;
                    }
                    catch (_f) {
                        return 'permission_failed';
                    }
                }
                case 'custom':
                    try {
                        ports.onCustom({ name: action.name || '', value: action.value, button_id: button.id, data: ctx.data });
                        return null;
                    }
                    catch (_g) {
                        return 'custom_failed';
                    }
                case 'set_attribute': {
                    const key = action.key || '';
                    const known = yield loadKeys();
                    if (!known.includes(key) && known.length >= constants_1.INAPP_ATTRIBUTE_KEYS_MAX)
                        return 'attribute_limit';
                    try {
                        yield ports.setAttribute(key, action.value);
                    }
                    catch (_h) {
                        return 'set_attribute_failed';
                    }
                    if (!known.includes(key)) {
                        known.push(key);
                        if (opts.storage) {
                            try {
                                yield opts.storage.set(ATTRIBUTE_KEYS, JSON.stringify(known));
                            }
                            catch (_j) {
                                /* in memory */
                            }
                        }
                    }
                    return null;
                }
                case 'open_store': {
                    const url = ports.platform === 'ios' ? (_b = ctx.kit) === null || _b === void 0 ? void 0 : _b.ios_store_url : ports.platform === 'android' ? (_c = ctx.kit) === null || _c === void 0 ? void 0 : _c.android_store_url : undefined;
                    if (!url || !ports.openStore)
                        return 'store_unavailable';
                    if ((0, urlSafety_1.urlProblem)(url, {}, false) !== '')
                        return 'url_not_allowed';
                    try {
                        yield ports.openStore(url);
                        return null;
                    }
                    catch (_k) {
                        return 'open_store_failed';
                    }
                }
                default:
                    return 'action_unknown';
            }
        });
    }
    return {
        run(button, ctx) {
            return __awaiter(this, void 0, void 0, function* () {
                const action = button.action;
                if (!action)
                    return;
                const extra = action.type === 'custom' ? { name: action.name, value: action.value } : undefined;
                host.reportClick(button.id, action.type, extra);
                const failure = yield perform(action, button, ctx);
                if (failure)
                    host.reportError(failure);
                // Every action closes the message afterwards (IAM-16.1); a failed one closes it too (IAM-16.8), even with keep_open.
                if (failure || action.type === 'dismiss' || !action.keep_open)
                    host.dismiss('action');
            });
        },
    };
}
