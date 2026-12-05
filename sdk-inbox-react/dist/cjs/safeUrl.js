"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.safeLink = safeLink;
exports.safeImage = safeImage;
const SCHEME = /^([a-z][a-z0-9+.-]*):/i;
const LINK_SCHEMES = ['http', 'https', 'mailto', 'tel'];
/** Removes what a browser ignores inside a URL (tabs, newlines, control characters), so `java\nscript:` cannot hide a scheme. */
const clean = (raw) => raw.replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, '');
/**
 * The URL a message may open, or null. A link is opened only when it is relative or its scheme is on the list (`http`, `https`, `mailto`,
 * `tel`): `javascript:`, `data:`, `file:`, `blob:` and every other scheme are refused (INB-21.6).
 */
function safeLink(raw) {
    if (!raw)
        return null;
    const url = raw.trim();
    if (!url)
        return null;
    const probe = clean(url);
    const scheme = SCHEME.exec(probe);
    if (scheme)
        return LINK_SCHEMES.indexOf(scheme[1].toLowerCase()) >= 0 ? url : null;
    // A backslash right after the first slash is read as a second slash by browsers: `/\evil.com` is protocol-relative.
    return /^[\\/]{2}/.test(probe) && !/^\/\//.test(probe) ? null : url;
}
/** The URL of an image: http or https only (an `https` image is the norm; relative paths are allowed for assets the site serves). */
function safeImage(raw) {
    const url = safeLink(raw);
    if (!url)
        return null;
    const scheme = SCHEME.exec(clean(url));
    return scheme && ['http', 'https'].indexOf(scheme[1].toLowerCase()) < 0 ? null : url;
}
