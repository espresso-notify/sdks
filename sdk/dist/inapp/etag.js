"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.noteEtag = noteEtag;
exports.takeEtag = takeEtag;
/**
 * The `ETag` of an answer, for the transport that can read it. The transports of the SDK return the parsed body only, so the one that reads headers
 * (the `fetch` one) notes the validator against the body object it returns, and the in-app bundle client takes it from there to send `If-None-Match`
 * on its next call. A transport that cannot read headers (the native module) notes nothing: every sync then answers 200 with the whole set.
 * @internal
 */
const etags = new WeakMap();
function noteEtag(body, etag) {
    if (body !== null && typeof body === 'object' && typeof etag === 'string' && etag)
        etags.set(body, etag);
    return body;
}
function takeEtag(body) {
    var _a;
    return body !== null && typeof body === 'object' ? (_a = etags.get(body)) !== null && _a !== void 0 ? _a : null : null;
}
