"use strict";
/**
 * Escape and failure of the renderer (IAM-14.1). Everything the generated markup holds as text or as an attribute value goes through
 * `escapeText`; a value that cannot be escaped (a lone surrogate, a control character) fails the render instead of reaching the markup.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_VARIABLE_VALUE_CHARS = exports.MAX_VARIABLE_FALLBACK_CHARS = exports.MAX_VARIABLE_NAME_CHARS = exports.RenderInvalid = void 0;
exports.escapeText = escapeText;
exports.fallbackUsable = fallbackUsable;
exports.parseVariables = parseVariables;
exports.variableProblems = variableProblems;
exports.hasVariable = hasVariable;
exports.substituteVariables = substituteVariables;
exports.assertNoVariable = assertNoVariable;
exports.assertNonce = assertNonce;
exports.newNonce = newNonce;
exports.buildCsp = buildCsp;
exports.bytesToBase64 = bytesToBase64;
exports.imageDataUri = imageDataUri;
exports.assertImageDataUri = assertImageDataUri;
/** The render refused to emit markup: `reason` says why, `path` where in the document (a block id when it concerns one). */
class RenderInvalid extends Error {
    constructor(reason, path = '') {
        super('render_invalid: ' + reason + (path ? ' at ' + path : ''));
        this.code = 'render_invalid';
        this.reason = reason;
        this.path = path;
        Object.setPrototypeOf(this, RenderInvalid.prototype);
    }
}
exports.RenderInvalid = RenderInvalid;
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
// A control character (except tab and line feed), or a surrogate with no partner: neither has a faithful text form.
const NOT_ESCAPABLE = /[\u0000-\u0008\u000b-\u001f\u007f]|[\ud800-\udbff](?![\udc00-\udfff])|(?:[^\ud800-\udbff]|^)[\udc00-\udfff]/;
/** Escapes a text for an element body or a quoted attribute value. Throws `RenderInvalid` for a value that cannot be escaped. */
function escapeText(value, path = '') {
    if (typeof value !== 'string')
        throw new RenderInvalid('text_invalid', path);
    if (NOT_ESCAPABLE.test(value))
        throw new RenderInvalid('text_not_escapable', path);
    return value.replace(/[&<>"'`]/g, (ch) => ENTITIES[ch]);
}
// ---- Variables (IAM-05.3, IAM-05.4) ----
//
// A text may hold `{{name|"fallback"}}` or `{{event.name|"fallback"}}`. The rules are the ones of `inappschema/variables.go`; both read the same list of
// samples (backend/internal/pkg/inappschema/testdata/cases.json, section `variables`), so a rule that one side changes and the other does not follow
// fails a test. The name is 1 to 40 characters of a-z, 0-9 and _; the fallback is 1 to 60 characters between double quotes and holds no double quote.
exports.MAX_VARIABLE_NAME_CHARS = 40;
exports.MAX_VARIABLE_FALLBACK_CHARS = 60;
/** A value from the device is cut to this many characters: a variable is a name or a number, never a paragraph (decision of T32). */
exports.MAX_VARIABLE_VALUE_CHARS = 600;
const isNameChar = (c) => c === '_' || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
/** Matches `{{name}}`, `{{name|"fallback"}}` and the `event.` forms at the start of `s`; `end` is how many characters it takes. */
function matchVariable(s) {
    let i = 2;
    const readName = () => {
        const from = i;
        while (i < s.length && isNameChar(s[i]))
            i++;
        return s.slice(from, i);
    };
    let name = readName();
    if (name === '')
        return null;
    let event = false;
    if (name === 'event' && s[i] === '.') {
        i++;
        event = true;
        name = readName();
        if (name === '')
            return null;
    }
    if (s.startsWith('}}', i))
        return { variable: { name, event, fallback: '', hasFallback: false, raw: s.slice(0, i + 2) }, end: i + 2 };
    if (!s.startsWith('|"', i))
        return null;
    i += 2;
    const close = s.indexOf('"', i);
    if (close < 0)
        return null;
    const fallback = s.slice(i, close);
    i = close + 1;
    if (!s.startsWith('}}', i))
        return null;
    return { variable: { name, event, fallback, hasFallback: true, raw: s.slice(0, i + 2) }, end: i + 2 };
}
/** Reads the text left to right: every `{{` is a variable (all its characters are consumed) or a malformed opening (two are, and the rest is read again). */
function scan(text) {
    const out = [];
    let i = 0;
    while (i < text.length) {
        const start = text.indexOf('{{', i);
        if (start < 0)
            break;
        const matched = matchVariable(text.slice(start));
        if (matched) {
            out.push({ start, end: start + matched.end, variable: matched.variable });
            i = start + matched.end;
        }
        else {
            out.push({ start, end: start + 2, variable: null });
            i = start + 2;
        }
    }
    return out;
}
const codePoints = (s) => Array.from(s).length;
/** True when the fallback has something to draw: not absent, not empty, not only spaces. */
function fallbackUsable(variable) {
    return variable.hasFallback && variable.fallback.trim() !== '';
}
/** The variables of a text in order; `error` is set (with the variables read before it) for a name over 40 or a fallback over 60 characters. */
function parseVariables(text) {
    const variables = [];
    for (const token of scan(text)) {
        if (!token.variable)
            continue;
        if (codePoints(token.variable.name) > exports.MAX_VARIABLE_NAME_CHARS)
            return { variables, error: 'variable_name_too_long' };
        if (codePoints(token.variable.fallback) > exports.MAX_VARIABLE_FALLBACK_CHARS)
            return { variables, error: 'variable_fallback_too_long' };
        variables.push(token.variable);
    }
    return { variables, error: null };
}
/** The publish problems of a text, a code once per kind: `variable_malformed` and `variable_fallback_required`. */
function variableProblems(text) {
    const out = [];
    const add = (code) => {
        if (out.indexOf(code) < 0)
            out.push(code);
    };
    for (const token of scan(text)) {
        if (!token.variable)
            add('variable_malformed');
        else if (!fallbackUsable(token.variable))
            add('variable_fallback_required');
    }
    return out;
}
function hasVariable(text) {
    return text.indexOf('{{') >= 0;
}
function lookup(map, name) {
    if (!map || !Object.prototype.hasOwnProperty.call(map, name))
        return null;
    const value = map[name];
    let text;
    if (typeof value === 'string')
        text = value;
    else if (typeof value === 'number' && isFinite(value))
        text = String(value);
    else if (typeof value === 'boolean')
        text = value ? 'true' : 'false';
    else
        return null;
    if (text === '')
        return null;
    const chars = Array.from(text);
    return chars.length > exports.MAX_VARIABLE_VALUE_CHARS ? chars.slice(0, exports.MAX_VARIABLE_VALUE_CHARS).join('') : text;
}
/**
 * Fills the variables of a text with what the device has, or with the fallback when it has nothing. The result is still raw text: the caller escapes it,
 * so a value can never become markup. A variable with neither a value nor a usable fallback fails the render (`variable_unresolved`), because the
 * message would otherwise read "Hello {{name}}" (IAM-05.3). A `{{` that is not a variable stays as it is.
 */
function substituteVariables(text, source, path = '') {
    if (!hasVariable(text))
        return text;
    let out = '';
    let at = 0;
    for (const token of scan(text)) {
        if (!token.variable)
            continue;
        out += text.slice(at, token.start);
        const found = lookup(token.variable.event ? source.event : source.values, token.variable.name);
        if (found !== null)
            out += found;
        else if (fallbackUsable(token.variable))
            out += token.variable.fallback;
        else
            throw new RenderInvalid('variable_unresolved', path);
        at = token.end;
    }
    return out + text.slice(at);
}
/** Refuses a variable where it can do harm: an id, a colour token, an enum value or an asset id (IAM-05.4). */
function assertNoVariable(value, path) {
    if (typeof value === 'string' && hasVariable(value))
        throw new RenderInvalid('variable_not_allowed', path);
}
// ---- The policy of the sandbox (IAM-14.2) ----
const NONCE = /^[A-Za-z0-9_-]{16,64}$/;
const NONCE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
function assertNonce(nonce) {
    if (typeof nonce !== 'string' || !NONCE.test(nonce))
        throw new RenderInvalid('nonce_invalid', 'nonce');
}
/** A new 24-character nonce from `random` (a number in [0, 1)). The web host feeds it from `crypto.getRandomValues`; one nonce is made per frame. */
function newNonce(random) {
    let out = '';
    for (let i = 0; i < 24; i++)
        out += NONCE_ALPHABET[Math.min(63, Math.floor(random() * 64))];
    return out;
}
/** The Content-Security-Policy of a frame: nothing loads, images only as `data:`, styles inline, one script with the nonce of the instance. */
function buildCsp(nonce) {
    assertNonce(nonce);
    return "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-" + nonce + "'";
}
// ---- Images as data: addresses (IAM-14.2) ----
const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const IMAGE_DATA_URI = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
function bytesToBase64(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i];
        const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
        const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
        const n = (a << 16) | (b << 8) | c;
        out += BASE64[(n >> 18) & 63] + BASE64[(n >> 12) & 63] + (i + 1 < bytes.length ? BASE64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? BASE64[n & 63] : '=');
    }
    return out;
}
/** The `data:` address of an image the host already holds (the only form of image the frame accepts). */
function imageDataUri(mime, bytes) {
    if (IMAGE_MIMES.indexOf(mime) < 0)
        throw new RenderInvalid('image_type_not_allowed', 'image');
    if (bytes.length === 0)
        throw new RenderInvalid('image_empty', 'image');
    return 'data:' + mime + ';base64,' + bytesToBase64(bytes);
}
/** A `src` that is anything but an image `data:` address is refused: the frame has no network and the host never hands it a URL. */
function assertImageDataUri(uri, path) {
    if (typeof uri !== 'string' || !IMAGE_DATA_URI.test(uri))
        throw new RenderInvalid('image_not_data_uri', path);
    return uri;
}
