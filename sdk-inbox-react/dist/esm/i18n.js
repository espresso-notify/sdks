import { DICTIONARIES, LANGUAGE_BY_SHORT, RTL_SHORTS } from './dictionaries';
export const FALLBACK_LANGUAGE = 'en-US';
/** The built-in language that matches a tag (`pt`, `pt-PT`, `es_MX`, `en-GB`), or the fallback. */
export function resolveLanguage(tag) {
    if (!tag)
        return FALLBACK_LANGUAGE;
    const clean = tag.replace('_', '-');
    if (DICTIONARIES[clean])
        return clean;
    const parts = clean.toLowerCase().split('-');
    const short = parts[0];
    if (short === 'zh')
        return chineseOf(parts);
    return LANGUAGE_BY_SHORT[short] || FALLBACK_LANGUAGE;
}
/** `zh-Hant` for the traditional script or a region that writes it (TW, HK, MO); `zh-Hans` for the simplified script, any other region and a bare `zh`. */
function chineseOf(parts) {
    if (parts.indexOf('hant') >= 0)
        return 'zh-Hant';
    if (parts.indexOf('hans') >= 0)
        return 'zh-Hans';
    return parts.indexOf('tw') >= 0 || parts.indexOf('hk') >= 0 || parts.indexOf('mo') >= 0 ? 'zh-Hant' : 'zh-Hans';
}
export function directionOf(tag) {
    return tag && RTL_SHORTS.indexOf(tag.split(/[-_]/)[0].toLowerCase()) >= 0 ? 'rtl' : 'ltr';
}
function pick(entry, n, rules, format) {
    if (typeof entry === 'string')
        return n === undefined ? entry : entry.replace(/\{n\}/g, format(n));
    const count = n === undefined ? 1 : n;
    const form = (count === 0 && entry.zero) || entry[rules.select(count)] || entry.other;
    return form.replace(/\{n\}/g, format(count));
}
export function createTranslator(options) {
    const language = resolveLanguage(options.language);
    const own = DICTIONARIES[language];
    const english = DICTIONARIES[FALLBACK_LANGUAGE];
    const overrides = options.messages || {};
    // Latin digits whatever the language or the device would use (INB-23.4).
    const locale = `${language}-u-nu-latn`;
    const rules = new Intl.PluralRules(locale);
    const numbers = new Intl.NumberFormat(locale);
    const format = (n) => numbers.format(n);
    const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
    const full = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
    return {
        language,
        dir: directionOf(options.language || language),
        t(key, n) {
            var _a, _b;
            const entry = (_b = (_a = overrides[key]) !== null && _a !== void 0 ? _a : own[key]) !== null && _b !== void 0 ? _b : english[key];
            return pick(entry, n, rules, format);
        },
        number: format,
        time(iso, now = Date.now()) {
            var _a, _b;
            const at = Date.parse(iso);
            if (Number.isNaN(at))
                return '';
            const seconds = Math.round((at - now) / 1000);
            const abs = Math.abs(seconds);
            if (abs < 45)
                return pick((_b = (_a = overrides['time.now']) !== null && _a !== void 0 ? _a : own['time.now']) !== null && _b !== void 0 ? _b : english['time.now'], undefined, rules, format);
            if (abs < 3600)
                return relative.format(Math.round(seconds / 60), 'minute');
            if (abs < 86400)
                return relative.format(Math.round(seconds / 3600), 'hour');
            if (abs < 7 * 86400)
                return relative.format(Math.round(seconds / 86400), 'day');
            return date.format(at);
        },
        dateTime(iso) {
            const at = Date.parse(iso);
            return Number.isNaN(at) ? '' : full.format(at);
        },
    };
}
