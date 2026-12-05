"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MIN_CONTRAST = exports.BLOCK_CONTRAST = void 0;
exports.publishProblems = publishProblems;
exports.blockPair = blockPair;
exports.blockContrastProblems = blockContrastProblems;
exports.auditDocument = auditDocument;
exports.suggestPassingColor = suggestPassingColor;
const tokens_1 = require("./tokens");
const safety_1 = require("./safety");
exports.BLOCK_CONTRAST = 'block_contrast';
exports.MIN_CONTRAST = 4.5;
function walk(blocks, visit) {
    for (const b of blocks || []) {
        visit(b);
        for (const column of b.columns || [])
            walk(column, visit);
        walk(b.buttons, visit);
    }
}
const str = (value) => (typeof value === 'string' ? value : '');
function addVariableProblems(out, blockId, texts) {
    for (const text of texts) {
        for (const code of (0, safety_1.variableProblems)(text)) {
            if (!out.some((p) => p.code === code && (p.block_id || '') === blockId))
                out.push(blockId === '' ? { code } : { code, block_id: blockId });
        }
    }
}
function dataStrings(value, visit) {
    if (typeof value === 'string')
        visit(value);
    else if (Array.isArray(value))
        for (const item of value)
            dataStrings(item, visit);
    else if (value && typeof value === 'object')
        for (const key of Object.keys(value).sort())
            dataStrings(value[key], visit);
}
/** The publish problems of the backend (`inappschema.PublishProblems`), in the same order. */
function publishProblems(doc, ctx = {}) {
    const out = [];
    const dismissIn = (doc.dismiss || {});
    const blocking = dismissIn.mode === 'blocking';
    const backdrop = dismissIn.backdrop !== false;
    const autoDismiss = typeof dismissIn.auto_dismiss_seconds === 'number' ? dismissIn.auto_dismiss_seconds : 0;
    let hasClose = false;
    let dismissesByButton = false;
    let buttonCount = 0;
    let onlyButtonIsStore = false;
    walk(doc.blocks, (b) => {
        const action = (b.action || undefined);
        const texts = [str(b.text), str(b.label), str(b.label_denied), str(b.alt)];
        if (action) {
            texts.push(str(action.url));
            if (typeof action.value === 'string')
                texts.push(action.value);
        }
        addVariableProblems(out, b.id, texts);
        switch (b.type) {
            case 'title':
            case 'text':
                if (str(b.text).trim() === '')
                    out.push({ code: 'text_required', block_id: b.id });
                break;
            case 'image':
                if (str(b.asset_id) === '')
                    out.push({ code: 'image_asset_required', block_id: b.id });
                if (b.decorative !== true && str(b.alt).trim() === '')
                    out.push({ code: 'image_alt_required', block_id: b.id });
                break;
            case 'close':
                hasClose = true;
                break;
            case 'button':
                if (str(b.label).trim() === '')
                    out.push({ code: 'button_label_required', block_id: b.id });
                if (!action || !action.type) {
                    out.push({ code: 'button_action_required', block_id: b.id });
                }
                else if ((action.type === 'open_url' && str(action.url).trim() === '') ||
                    (action.type === 'custom' && str(action.name).trim() === '') ||
                    (action.type === 'set_attribute' && str(action.key).trim() === '')) {
                    out.push({ code: 'action_target_required', block_id: b.id });
                }
                buttonCount++;
                onlyButtonIsStore = !!action && action.type === 'open_store';
                if (action && action.type && (action.type === 'dismiss' || !action.keep_open))
                    dismissesByButton = true;
                break;
        }
    });
    const locales = (doc.locales || {});
    for (const tag of Object.keys(locales).sort()) {
        for (const id of Object.keys(locales[tag]).sort()) {
            const fields = locales[tag][id];
            addVariableProblems(out, id, [str(fields.text), str(fields.label), str(fields.alt)]);
        }
    }
    const texts = [];
    dataStrings(doc.data, (s) => texts.push(s));
    addVariableProblems(out, '', texts);
    if (blocking) {
        // The one message that may have no way to close is a forced update: fullscreen, nothing that closes it, one open_store button, a version rule.
        const ok = doc.format === 'fullscreen' && !hasClose && autoDismiss === 0 && buttonCount === 1 && onlyButtonIsStore && ctx.hasAppVersionMax === true;
        if (!ok)
            out.push({ code: 'blocking_requires_fullscreen_store_and_version' });
        return out;
    }
    // The backdrop counts as a way to close only in a modal or a bottom sheet (IAM-15.8), the same deviation the backend documents.
    const backdropCloses = backdrop && (doc.format === 'modal' || doc.format === 'bottom_sheet');
    if (!hasClose && !dismissesByButton && autoDismiss === 0 && !backdropCloses)
        out.push({ code: 'no_way_to_close' });
    return out;
}
/** The two tokens a block draws: its text over its surface, or a button label over its fill. `null` for a block with no text (IAM-05.10). */
function blockPair(block, background) {
    switch (block.type) {
        case 'title':
        case 'text':
            return { foreground: (0, tokens_1.isColorToken)(block.color) ? block.color : 'brand.text', surface: background };
        case 'button': {
            const style = typeof block.style === 'string' ? block.style : '';
            if (style === '' || style === 'primary')
                return { foreground: 'brand.on_primary', surface: 'brand.primary' };
            if (style === 'danger')
                return { foreground: 'brand.on_danger', surface: 'brand.danger' };
            if (style === 'secondary' || style === 'text')
                return { foreground: 'brand.text', surface: background };
            return null;
        }
        default:
            return null;
    }
}
/** The blocks whose text is below 4.5:1 in the light or the dark set of the kit. */
function blockContrastProblems(doc, kit) {
    var _a;
    const tokens = (0, tokens_1.readKitTokens)(kit);
    if (!tokens)
        return [];
    const background = (0, tokens_1.isColorToken)((_a = doc.style) === null || _a === void 0 ? void 0 : _a.background) ? doc.style.background : 'brand.surface';
    const out = [];
    walk(doc.blocks, (b) => {
        const pair = blockPair(b, background);
        if (!pair)
            return;
        const fg = tokens[pair.foreground];
        const bg = tokens[pair.surface];
        if ((0, tokens_1.contrastRatio)(fg.light, bg.light) < exports.MIN_CONTRAST || (0, tokens_1.contrastRatio)(fg.dark, bg.dark) < exports.MIN_CONTRAST)
            out.push({ code: exports.BLOCK_CONTRAST, block_id: b.id });
    });
    return out;
}
function warnings(doc) {
    const out = [];
    let buttons = 0;
    walk(doc.blocks, (b) => {
        if (b.type !== 'button')
            return;
        buttons++;
        if (Array.from(str(b.label).trim()).length === 1)
            out.push({ code: 'button_label_single_character', block_id: b.id });
    });
    if ((doc.format === 'banner_top' || doc.format === 'banner_bottom') && buttons > 1)
        out.push({ code: 'banner_multiple_buttons' });
    return out;
}
function auditDocument(doc, kit, ctx = {}) {
    return { blocking: [...publishProblems(doc, ctx), ...blockContrastProblems(doc, kit)], warnings: warnings(doc) };
}
const channels = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const distance = (a, b) => {
    const x = channels(a);
    const y = channels(b);
    return Math.sqrt((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2);
};
/**
 * The colour of the kit closest to the one a block draws now that reads at 4.5:1 or more over its surface in both sets (IAM-05.11), or `null` when the
 * kit has none. The foreground that already passes is its own answer. Ties go to the token that comes first in the list of the nine.
 */
function suggestPassingColor(pair, kit) {
    const tokens = (0, tokens_1.readKitTokens)(kit);
    if (!tokens)
        return null;
    const surface = tokens[pair.surface];
    const current = tokens[pair.foreground];
    let best = null;
    let bestDistance = Infinity;
    for (const token of tokens_1.COLOR_TOKENS) {
        const candidate = tokens[token];
        if ((0, tokens_1.contrastRatio)(candidate.light, surface.light) < exports.MIN_CONTRAST || (0, tokens_1.contrastRatio)(candidate.dark, surface.dark) < exports.MIN_CONTRAST)
            continue;
        const d = distance(candidate.light, current.light) + distance(candidate.dark, current.dark);
        if (d < bestDistance) {
            best = token;
            bestDistance = d;
        }
    }
    return best;
}
