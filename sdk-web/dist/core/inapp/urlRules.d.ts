import type { UrlRule } from './types';
/**
 * The URL rules of a `url_rule` trigger (IAM-06.4, IAM-06.5, IAM-06.8). This is the one matcher: the core runs it on the page and the dashboard runs
 * the same function for "testar com uma URL de exemplo", both against the table in `sdk-parity/fixtures/inapp-url-rules.json`.
 *
 * Parts: `url` (the whole address), `domain` (host without port or user, lower case), `path`, `hash` (without the `#`), `query` (the value of the
 * parameter named by `param`; a missing parameter never matches). Operators: `equals`, `starts_with`, `contains` and, for the path only, `pattern`
 * with `:token` (one non-empty segment) and `*` (zero or more segments). The path ignores one trailing slash. Only the domain ignores case.
 * Include rules combine by OR and an exclude rule wins over any include rule.
 */
export interface ParsedUrl {
    full: string;
    domain: string;
    path: string;
    hash: string;
    query: Record<string, string>;
}
export declare function parseUrl(input: string): ParsedUrl;
/** `pattern` is a path pattern such as `/products/:id` or `/docs/*`. */
export declare function matchPathPattern(pattern: string, path: string): boolean;
/** One rule against a parsed URL. */
export declare function matchSingleRule(rule: UrlRule, url: ParsedUrl): boolean;
/** The one matcher of the trigger: some include rule matches and no exclude rule does. */
export declare function matchUrlRule(rules: {
    include: UrlRule[];
    exclude?: UrlRule[];
}, url: string): boolean;
