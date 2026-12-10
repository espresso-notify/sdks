"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.safeLink = safeLink;
exports.safeImage = safeImage;
const SCHEME = /^([a-z][a-z0-9+.-]*):/i;
const LINK_SCHEMES = ['http', 'https', 'mailto', 'tel'];
/** Removes what a URL parser ignores inside a URL (tabs, newlines, control characters), so `java\nscript:` cannot hide a scheme. */
const clean = (raw) => raw.replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, '');
/**
 * The URL a message may open, or null. A link is opened only when it is absolute and its scheme is on the list (`http`, `https`, `mailto`,
 * `tel`): `javascript:`, `data:`, `file:`, `blob:` and every other scheme are refused (INB-22.6).
 */
function safeLink(raw) {
    if (!raw)
        return null;
    const url = raw.trim();
    if (!url)
        return null;
    const probe = clean(url);
    const scheme = SCHEME.exec(probe);
    // The cleaned form is what is returned: a scheme hidden behind a control character is not opened by a looser parser further down.
    if (scheme)
        return LINK_SCHEMES.indexOf(scheme[1].toLowerCase()) >= 0 ? probe : null;
    // Nothing resolves a relative path in an app: only an absolute link with a scheme on the list is opened.
    return null;
}
/** The URL of an image: http or https only (an `https` image is the norm). */
function safeImage(raw) {
    const url = safeLink(raw);
    if (!url)
        return null;
    const scheme = SCHEME.exec(clean(url));
    return scheme && ['http', 'https'].indexOf(scheme[1].toLowerCase()) < 0 ? null : url;
}
