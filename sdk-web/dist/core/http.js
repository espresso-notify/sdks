"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CoreError = void 0;
exports.createHttp = createHttp;
const identity_1 = require("./identity");
/** An error that carries the machine-readable `code` and the HTTP `status` (0 for the network) and never a user-facing text. */
class CoreError extends Error {
    constructor(code, status, retryAfterSeconds) {
        super(code);
        this.name = 'CoreError';
        this.code = code;
        this.status = status;
        this.retryAfterSeconds = retryAfterSeconds;
    }
}
exports.CoreError = CoreError;
function parseRetryAfter(value) {
    if (!value)
        return undefined;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
}
function encodeQuery(query) {
    if (!query)
        return '';
    const parts = [];
    for (const key of Object.keys(query))
        parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(query[key]));
    return parts.length ? '?' + parts.join('&') : '';
}
function createHttp(options) {
    const { ports, tokenSource } = options;
    let inflight = null;
    let renewed = null;
    // One renewal serves every request that failed with the same expired token (INB-17.6, IAM-12.7).
    function renewShared(expired) {
        if (renewed && renewed.from === expired)
            return Promise.resolve(renewed.to);
        if (inflight)
            return inflight;
        if (!tokenSource || !tokenSource.renew)
            return Promise.reject(new CoreError(identity_1.IDENTITY_TOKEN_EXPIRED, 401));
        inflight = tokenSource.renew().then((fresh) => {
            inflight = null;
            renewed = { from: expired, to: fresh };
            return fresh;
        }, () => {
            inflight = null;
            throw new CoreError(identity_1.IDENTITY_TOKEN_EXPIRED, 401);
        });
        return inflight;
    }
    async function send(req, token) {
        const base = options.headers ? await options.headers() : {};
        const headers = Object.assign(Object.assign({}, base), (req.headers || {}));
        if (token)
            headers['X-Identity-Token'] = token;
        let body;
        if (req.body !== undefined) {
            body = JSON.stringify(req.body);
            headers['Content-Type'] = 'application/json';
        }
        let res;
        try {
            res = await ports.fetch(options.baseUrl + req.path + encodeQuery(req.query), { method: req.method, headers, body });
        }
        catch (_a) {
            throw new CoreError('network_error', 0);
        }
        if (res.status === 304)
            return { status: 304, headers: res.headers, body: null };
        let parsed = null;
        try {
            const text = await res.text();
            parsed = text ? JSON.parse(text) : null;
        }
        catch (_b) {
            parsed = null;
        }
        if (res.status >= 200 && res.status < 300)
            return { status: res.status, headers: res.headers, body: parsed };
        const code = parsed && typeof parsed.code === 'string' ? parsed.code : 'http_' + res.status;
        throw new CoreError(code, res.status, parseRetryAfter(res.headers.get('Retry-After')));
    }
    return {
        async request(req) {
            const token = tokenSource ? (await tokenSource.get()) || null : null;
            try {
                return await send(req, token);
            }
            catch (err) {
                // Only the expired-token code is renewed; any other 401 is the caller's to handle (IAM-12.7). The retry happens once.
                if (token && err instanceof CoreError && err.status === 401 && err.code === identity_1.IDENTITY_TOKEN_EXPIRED) {
                    const fresh = await renewShared(token);
                    return send(req, fresh);
                }
                throw err;
            }
        },
    };
}
