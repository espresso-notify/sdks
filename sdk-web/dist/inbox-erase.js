"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.eraseKept = eraseKept;
// The erase of the stored inbox for a call that changes the identified user, also in a page that never used `push.inbox`. It loads with the call;
// src/inbox.ts says who stays.
const erase_1 = require("./core/inbox/erase");
function eraseKept(projectId, keep) {
    return (0, erase_1.eraseDeviceInbox)(window.localStorage, projectId, keep);
}
