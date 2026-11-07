import type { InAppControl } from "../core/inapp/controller";

/**
 * What the page tells the in-app messages without the app calling anything (IAM-18.4, IAM-18.6): the address of the page when a single-page app changes
 * it (`pushState`, `replaceState`, `popstate`), the push the service worker hands over while a page is open, and the click on a notification.
 *
 * The history is wrapped, not replaced: the original method runs first and its result is returned, so a router that calls it is not affected. The
 * wrapper is taken off when the messages are cleared, unless another script wrapped it again meanwhile; then it only stops reporting.
 */
export interface WebWiringOptions {
  win: Window;
  control: Pick<InAppControl, "urlChanged" | "pushReceived" | "pushOpened">;
}

type HistoryMethod = "pushState" | "replaceState";

export function attachWebWiring(options: WebWiringOptions): () => void {
  const { win, control } = options;
  let active = true;
  let lastUrl: string | undefined;
  const undo: Array<() => void> = [];

  const report = (): void => {
    if (!active) return;
    let url: string;
    try {
      url = win.location.href;
    } catch {
      return;
    }
    // A router often calls replaceState with the address the page already has: the triggers do not fire again for it.
    if (url === lastUrl) return;
    lastUrl = url;
    control.urlChanged(url);
  };
  try {
    lastUrl = win.location.href;
  } catch {
    lastUrl = undefined;
  }

  const history = win.history;
  if (history) {
    for (const name of ["pushState", "replaceState"] as HistoryMethod[]) {
      const original = history[name];
      if (typeof original !== "function") continue;
      const wrapped = function (this: History, ...args: unknown[]): unknown {
        const result = (original as (...a: unknown[]) => unknown).apply(this, args);
        report();
        return result;
      };
      history[name] = wrapped as History[HistoryMethod];
      undo.push(() => {
        if (history[name] === wrapped) history[name] = original;
      });
    }
  }
  const onPop = (): void => report();
  win.addEventListener("popstate", onPop);
  undo.push(() => win.removeEventListener("popstate", onPop));

  const worker = win.navigator && win.navigator.serviceWorker;
  if (worker && typeof worker.addEventListener === "function") {
    const onMessage = (event: MessageEvent): void => {
      if (!active) return;
      const data = event.data as { type?: unknown; category?: unknown } | null;
      if (!data || typeof data !== "object") return;
      if (data.type === "espresso:push") control.pushReceived();
      else if (data.type === "espresso:open") control.pushOpened(typeof data.category === "string" && data.category ? data.category : undefined);
    };
    worker.addEventListener("message", onMessage);
    undo.push(() => worker.removeEventListener("message", onMessage));
  }

  return () => {
    active = false;
    for (const fn of undo.splice(0)) fn();
  };
}
