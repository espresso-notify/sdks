"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.allowedUrl = void 0;
exports.urlProblem = urlProblem;
/**
 * Addresses an `open_url` action may open (IAM-01.8, IAM-14.6). Mirror of `URLProblem` in backend/internal/pkg/inappschema/urls.go: both run the
 * samples of `testdata/urls.json`. The core checks the address again just before it opens it, whatever the server accepted.
 */
const REFUSED_SCHEMES = {
    http: 'scheme_http',
    javascript: 'scheme_javascript',
    data: 'scheme_data',
    file: 'scheme_file',
    intent: 'scheme_intent',
    vbscript: 'scheme_not_allowed',
    blob: 'scheme_not_allowed',
    about: 'scheme_not_allowed',
    ftp: 'scheme_not_allowed',
};
function isUnicodeSpace(code) {
    return ((code >= 0x09 && code <= 0x0d) ||
        code === 0x20 ||
        code === 0x85 ||
        code === 0xa0 ||
        code === 0x1680 ||
        (code >= 0x2000 && code <= 0x200a) ||
        code === 0x2028 ||
        code === 0x2029 ||
        code === 0x202f ||
        code === 0x205f ||
        code === 0x3000);
}
function validSchemeChars(s) {
    if (s.length === 0)
        return false;
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        const letter = (c >= 97 && c <= 122) || (c >= 65 && c <= 90);
        if (i === 0 && !letter)
            return false;
        if (!(letter || (c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46))
            return false;
    }
    return true;
}
/** The reason `url` is refused, or '' when it is allowed. `web` is true for the web SDK, where a path with one leading slash is allowed. */
function urlProblem(url, kit, web) {
    if (url === '')
        return 'empty';
    for (const ch of url) {
        const code = ch.codePointAt(0);
        if (code < 0x20 || code === 0x7f || (code >= 0x80 && code <= 0x9f))
            return 'control_char';
        if (isUnicodeSpace(code))
            return 'space';
        if (ch === '\\')
            return 'backslash';
    }
    if (url.startsWith('//'))
        return 'protocol_relative';
    if (url.startsWith('/'))
        return web ? '' : 'relative_not_allowed';
    const colon = url.indexOf(':');
    if (colon <= 0 || !validSchemeChars(url.slice(0, colon)))
        return 'scheme_missing';
    const scheme = url.slice(0, colon);
    if (scheme !== scheme.toLowerCase())
        return 'scheme_uppercase';
    if (Object.prototype.hasOwnProperty.call(REFUSED_SCHEMES, scheme))
        return REFUSED_SCHEMES[scheme];
    const rest = url.slice(colon + 1);
    if (scheme === 'https') {
        if (!rest.startsWith('//'))
            return 'host_missing';
        const after = rest.slice(2);
        const end = after.search(/[/?#]/);
        const host = end >= 0 ? after.slice(0, end) : after;
        return host === '' ? 'host_missing' : '';
    }
    if ((kit.linkSchemes || []).includes(scheme))
        return rest === '' || rest === '//' ? 'deep_link_empty' : '';
    return 'scheme_not_allowed';
}
const allowedUrl = (url, kit, web) => urlProblem(url, kit, web) === '';
exports.allowedUrl = allowedUrl;
