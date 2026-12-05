import { CoreError } from '../http';
/** Every failure of the inbox: a machine-readable `code`, the HTTP `status` (0 for the network) and never a text for the user (INB-17.7). */
export class InboxError extends CoreError {
    constructor(code, status, retryAfterSeconds) {
        super(code, status, retryAfterSeconds);
        this.name = 'InboxError';
    }
}
