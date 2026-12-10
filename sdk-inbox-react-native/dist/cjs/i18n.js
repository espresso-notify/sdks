"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FALLBACK_LANGUAGE = void 0;
exports.resolveLanguage = resolveLanguage;
exports.directionOf = directionOf;
exports.createTranslator = createTranslator;
const dictionaries_1 = require("./dictionaries");
exports.FALLBACK_LANGUAGE = 'en-US';
/** The built-in language that matches a tag (`pt`, `pt-PT`, `es_MX`, `en-GB`), or the fallback. */
function resolveLanguage(tag) {
    if (!tag)
        return exports.FALLBACK_LANGUAGE;
    const clean = tag.replace('_', '-');
    if (dictionaries_1.DICTIONARIES[clean])
        return clean;
    const parts = clean.toLowerCase().split('-');
    const short = parts[0];
    if (short === 'zh')
        return chineseOf(parts);
    return dictionaries_1.LANGUAGE_BY_SHORT[short] || exports.FALLBACK_LANGUAGE;
}
/** `zh-Hant` for the traditional script or a region that writes it (TW, HK, MO); `zh-Hans` for the simplified script, any other region and a bare `zh`. */
function chineseOf(parts) {
    if (parts.indexOf('hant') >= 0)
        return 'zh-Hant';
    if (parts.indexOf('hans') >= 0)
        return 'zh-Hans';
    return parts.indexOf('tw') >= 0 || parts.indexOf('hk') >= 0 || parts.indexOf('mo') >= 0 ? 'zh-Hant' : 'zh-Hans';
}
function directionOf(tag) {
    return tag && dictionaries_1.RTL_SHORTS.indexOf(tag.split(/[-_]/)[0].toLowerCase()) >= 0 ? 'rtl' : 'ltr';
}
/**
 * The CLDR cardinal rules for the integers the screens count, for the languages built in. Any other language falls back to the heuristic
 * "exactly 1 is `one`, anything else is `other`", which is right for most of the written languages; `pick` falls to `other` when an entry lacks a form.
 *  - en: `one` for 1.
 *  - pt: `one` for 0 and 1 (CLDR i = 0..1); `many` for a multiple of a million; `other` otherwise.
 *  - es: `one` for 1; `many` for a multiple of a million; `other` otherwise.
 */
function fallbackPlurals(language) {
    const short = language.split('-')[0].toLowerCase();
    const million = (n) => n !== 0 && n % 1000000 === 0;
    if (short === 'pt')
        return { select: (n) => (n === 0 || n === 1 ? 'one' : million(n) ? 'many' : 'other') };
    if (short === 'es')
        return { select: (n) => (n === 1 ? 'one' : million(n) ? 'many' : 'other') };
    return { select: (n) => (n === 1 ? 'one' : 'other') };
}
/** The grouping separator of a language, for the number written without `Intl.NumberFormat`. */
function groupSeparator(language) {
    const short = language.split('-')[0].toLowerCase();
    return short === 'pt' || short === 'es' ? '.' : ',';
}
function groupDigits(n, separator) {
    if (!isFinite(n))
        return String(n);
    const sign = n < 0 ? '-' : '';
    const digits = String(Math.round(Math.abs(n)));
    if (/\D/.test(digits))
        return sign + digits;
    return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}
const two = (n) => (n < 10 ? '0' : '') + n;
/** `YYYY-MM-DD` in the device's time zone, the date written when `Intl.DateTimeFormat` is not there. */
function plainDate(at) {
    const d = new Date(at);
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
function plainDateTime(at) {
    const d = new Date(at);
    return `${plainDate(at)} ${two(d.getHours())}:${two(d.getMinutes())}`;
}
/** Builds a piece of `Intl`, or returns undefined when the engine lacks it or refuses the options. The inbox must never throw for a missing `Intl`. */
function safe(build) {
    try {
        return build();
    }
    catch {
        return undefined;
    }
}
function intl() {
    return typeof Intl === 'undefined' ? undefined : Intl;
}
function pick(entry, n, rules, format) {
    if (typeof entry === 'string')
        return n === undefined ? entry : entry.replace(/\{n\}/g, format(n));
    const count = n === undefined ? 1 : n;
    const form = (count === 0 && entry.zero) || entry[rules.select(count)] || entry.other;
    return form.replace(/\{n\}/g, format(count));
}
function createTranslator(options) {
    const language = resolveLanguage(options.language);
    const own = dictionaries_1.DICTIONARIES[language];
    const english = dictionaries_1.DICTIONARIES[exports.FALLBACK_LANGUAGE];
    const overrides = options.messages || {};
    // Latin digits whatever the language or the device would use (INB-23.4).
    const locale = `${language}-u-nu-latn`;
    // Every piece of `Intl` is optional: Hermes on some builds has NumberFormat and DateTimeFormat but not PluralRules or RelativeTimeFormat, and a
    // bare engine may have none. Each one falls back to plain code, and the screens never throw.
    const api = intl();
    const rules = (api && safe(() => new api.PluralRules(locale))) || fallbackPlurals(language);
    const numbers = api && safe(() => new api.NumberFormat(locale));
    const separator = groupSeparator(language);
    const format = (n) => (numbers && safe(() => numbers.format(n))) || groupDigits(n, separator);
    const date = api && (safe(() => new api.DateTimeFormat(locale, { dateStyle: 'medium' })) || safe(() => new api.DateTimeFormat(locale)));
    const full = api && (safe(() => new api.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })) || safe(() => new api.DateTimeFormat(locale)));
    const formatDate = (at) => (date && safe(() => date.format(at))) || plainDate(at);
    const formatDateTime = (at) => (full && safe(() => full.format(at))) || plainDateTime(at);
    const text = (key) => { var _a, _b; return (_b = (_a = overrides[key]) !== null && _a !== void 0 ? _a : own[key]) !== null && _b !== void 0 ? _b : english[key]; };
    // "5 min ago" from the dictionary: past moments only; a moment in the future is written as a date.
    const relative = api && safe(() => new api.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' }));
    const ago = (key, count) => pick(text(key), count, rules, format);
    return {
        language,
        dir: directionOf(options.language || language),
        t(key, n) {
            return pick(text(key), n, rules, format);
        },
        number: format,
        time(iso, now = Date.now()) {
            const at = Date.parse(iso);
            if (Number.isNaN(at))
                return '';
            const seconds = Math.round((at - now) / 1000);
            const abs = Math.abs(seconds);
            if (abs < 45)
                return pick(text('time.now'), undefined, rules, format);
            const unit = abs < 3600 ? 'minute' : abs < 86400 ? 'hour' : abs < 7 * 86400 ? 'day' : undefined;
            if (!unit)
                return formatDate(at);
            const count = Math.round(abs / (unit === 'minute' ? 60 : unit === 'hour' ? 3600 : 86400));
            const said = relative && safe(() => relative.format(seconds < 0 ? -count : count, unit));
            if (said)
                return said;
            return seconds < 0 ? ago(unit === 'minute' ? 'time.minutes' : unit === 'hour' ? 'time.hours' : 'time.days', count) : formatDate(at);
        },
        dateTime(iso) {
            const at = Date.parse(iso);
            return Number.isNaN(at) ? '' : formatDateTime(at);
        },
    };
}
