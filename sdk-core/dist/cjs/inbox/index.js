"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxError = exports.eraseInboxStorage = exports.createInboxClient = void 0;
var client_1 = require("./client");
Object.defineProperty(exports, "createInboxClient", { enumerable: true, get: function () { return client_1.createInboxClient; } });
var erase_1 = require("./erase");
Object.defineProperty(exports, "eraseInboxStorage", { enumerable: true, get: function () { return erase_1.eraseInboxStorage; } });
var types_1 = require("./types");
Object.defineProperty(exports, "InboxError", { enumerable: true, get: function () { return types_1.InboxError; } });
