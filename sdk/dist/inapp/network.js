"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.apiFetch = apiFetch;
exports.resourceFetch = resourceFetch;
const http_1 = require("../core/http");
const ports_1 = require("../core/ports");
const errors_1 = require("../errors");
const etag_1 = require("./etag");
function apiFetch(transport, baseUrl) {
    return (url, init) => __awaiter(this, void 0, void 0, function* () {
        const path = url.indexOf(baseUrl) === 0 ? url.slice(baseUrl.length) : url;
        try {
            const body = yield transport.request(path, { method: init && init.method, headers: init && init.headers, body: init && init.body });
            const etag = (0, etag_1.takeEtag)(body);
            const response = {
                status: 200,
                headers: { get: (name) => (name.toLowerCase() === 'etag' ? etag : null) },
                text: () => __awaiter(this, void 0, void 0, function* () { return (body === null || body === undefined ? '' : JSON.stringify(body)); }),
            };
            return response;
        }
        catch (error) {
            if (error instanceof errors_1.EspressoNotifyHttpError) {
                const failure = {
                    status: error.status,
                    headers: { get: (name) => (name.toLowerCase() === 'retry-after' && error.retryAfter !== undefined ? String(error.retryAfter) : null) },
                    text: () => __awaiter(this, void 0, void 0, function* () { return JSON.stringify(error.code ? { code: error.code } : {}); }),
                };
                return failure;
            }
            // No answer, a closed consent gate, a transport that cannot send: the core counts it as the network being down.
            throw new http_1.CoreError('network_error', 0);
        }
    });
}
function resourceFetch() {
    const fetchResource = (0, ports_1.defaultPorts)().fetch;
    return (url) => __awaiter(this, void 0, void 0, function* () {
        const res = (yield fetchResource(url, {}));
        const bytes = new Uint8Array(typeof res.arrayBuffer === 'function' ? yield res.arrayBuffer() : new ArrayBuffer(0));
        return { status: res.status, contentType: res.headers.get('Content-Type'), bytes };
    });
}
