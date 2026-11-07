"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectButtons = collectButtons;
exports.hasCloseBlock = hasCloseBlock;
exports.buttonVisible = buttonVisible;
exports.assessActions = assessActions;
/** Every `button` block of a document, in reading order, inside columns and button groups too. */
function collectButtons(blocks) {
    const out = [];
    for (const block of blocks) {
        if (block.type === 'button')
            out.push(block);
        for (const column of block.columns || [])
            out.push(...collectButtons(column));
        if (block.buttons)
            out.push(...collectButtons(block.buttons));
    }
    return out;
}
function hasCloseBlock(blocks) {
    for (const block of blocks) {
        if (block.type === 'close')
            return true;
        for (const column of block.columns || [])
            if (hasCloseBlock(column))
                return true;
        if (block.buttons && hasCloseBlock(block.buttons))
            return true;
    }
    return false;
}
/**
 * Whether a button is drawn on this device (IAM-16.2 to IAM-16.4): the permission button disappears once the permission is granted (and, on web,
 * once it is denied, since the page cannot ask again); `open_store` needs a store address in the kit for the platform and does not exist on web.
 */
function buttonVisible(button, device, kit) {
    const type = button.action ? button.action.type : undefined;
    if (type === 'request_push_permission') {
        if (device.permission === 'granted')
            return false;
        if (device.platform === 'web' && device.permission === 'denied')
            return false;
        return true;
    }
    if (type === 'open_store') {
        if (device.platform === 'web')
            return false;
        const url = device.platform === 'ios' ? kit === null || kit === void 0 ? void 0 : kit.ios_store_url : kit === null || kit === void 0 ? void 0 : kit.android_store_url;
        return !!url;
    }
    return true;
}
/**
 * IAM-13.6. A button whose only action is `dismiss` is not a useful button. A message with a useful button that is gone on this device (the
 * permission was already granted, no store address) is not shown; a message with no useful button is shown only if it has a way to close. Both
 * refusals are the `no_actions_left` error.
 */
function assessActions(doc, device, kit, autoDismissSeconds) {
    var _a;
    const buttons = collectButtons(doc.blocks);
    const useful = buttons.filter((b) => b.action && b.action.type !== 'dismiss');
    if (useful.length > 0) {
        return useful.some((b) => buttonVisible(b, device, kit)) ? 'ok' : 'no_actions_left';
    }
    const closable = hasCloseBlock(doc.blocks) || buttons.some((b) => b.action && b.action.type === 'dismiss') || autoDismissSeconds > 0 || ((_a = doc.dismiss) === null || _a === void 0 ? void 0 : _a.backdrop) === true;
    return closable ? 'ok' : 'no_actions_left';
}
