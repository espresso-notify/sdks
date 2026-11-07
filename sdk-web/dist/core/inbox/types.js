"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxError = void 0;
const http_1 = require("../http");
/** Every failure of the inbox: a machine-readable `code`, the HTTP `status` (0 for the network) and never a text for the user (INB-17.7). */
class InboxError extends http_1.CoreError {
    constructor(code, status, retryAfterSeconds) {
        super(code, status, retryAfterSeconds);
        this.name = 'InboxError';
    }
}
exports.InboxError = InboxError;
