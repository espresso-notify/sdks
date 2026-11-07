/**
 * @jest-environment node
 */
// feature: inbox.api
//
// Rendering on the server (INB-20.6): importing the client and reading `push.inbox` touch no browser global, and a call without a person rejects.
import { WebPushClient } from "../src/index";

it("reads push.inbox without a window, and a call rejects with inbox_not_identified", async () => {
  expect(typeof window).toBe("undefined");
  const client = new WebPushClient({ projectId: "pk_live_test" });
  const snapshot = client.inbox.getSnapshot();
  expect(snapshot.unread).toBe(0);
  expect(snapshot.status).toBe("idle");
  await expect(client.inbox.refresh()).rejects.toMatchObject({ code: "inbox_not_identified", status: 0 });
});
