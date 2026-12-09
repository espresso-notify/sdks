// The erase of the stored inbox for a call that changes the identified user, also in a page that never used `push.inbox`. It loads with the call;
// src/inbox.ts says who stays.
import { eraseDeviceInbox } from "./core/inbox/erase";

export function eraseKept(projectId: string, keep: Array<string | undefined>): Promise<void> {
  return eraseDeviceInbox(window.localStorage, projectId, keep);
}
