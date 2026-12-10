"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openMessage = openMessage;
const react_native_1 = require("react-native");
const safeUrl_1 = require("./safeUrl");
/**
 * What activating a message does (INB-22.6): `click` is sent; then, if the app registered `onAction`, the app takes over and no link is opened;
 * otherwise the `web_url` is opened through the linking of the app, only when it is a safe link (`http`, `https`, `mailto`, `tel`).
 */
function openMessage(options) {
    const { client, message, onAction } = options;
    if (client)
        client.click(message.id).catch(() => undefined);
    if (onAction) {
        onAction(message);
        return;
    }
    const link = (0, safeUrl_1.safeLink)(message.webUrl);
    if (link)
        react_native_1.Linking.openURL(link).catch(() => undefined);
}
