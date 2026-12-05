"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLICK_WAIT_MS = void 0;
exports.openMessage = openMessage;
const safeUrl_1 = require("./safeUrl");
/** How long the page waits for the `click` request before it leaves for the link of the message. */
exports.CLICK_WAIT_MS = 800;
/**
 * What activating a message does (INB-21.6): `click` is sent; then, if the app registered `onAction`, the app takes over and no link is opened;
 * otherwise the `web_url` opens in the same tab, only when it is a safe link. The page waits a moment for the request before it leaves.
 */
function openMessage(options) {
    const { client, message, onAction } = options;
    const sent = client ? client.click(message.id).catch(() => undefined) : Promise.resolve();
    if (onAction) {
        onAction(message);
        return;
    }
    const link = (0, safeUrl_1.safeLink)(message.webUrl);
    if (!link)
        return;
    const wait = new Promise((resolve) => setTimeout(resolve, exports.CLICK_WAIT_MS));
    void Promise.race([sent, wait]).then(() => (options.navigate ? options.navigate(link) : window.location.assign(link)));
}
