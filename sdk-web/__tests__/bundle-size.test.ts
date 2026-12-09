/**
 * @jest-environment node
 */
// feature: inapp.api
//
// The size budget of the web SDK (IAM-18.7). The package has no dependency and the in-app messages came with it, so the page that imports the client
// carries the engine and the host. This test compiles every file of `src` that the client reaches (the service worker and the command line are
// separate files a page does not load) with the compiler options of the build, compresses the result the way a server does, and fails when the total
// grows past the ceiling below. A change that needs more raises the ceiling here, in the same commit, and says why.
import { readdirSync, readFileSync } from "fs";
import { join, relative, sep } from "path";
import { gzipSync } from "zlib";
import * as ts from "typescript";

const SRC = join(__dirname, "..", "src");
const NOT_LOADED_BY_A_PAGE = new Set(["sw.ts", "cli.ts"]);
/** The inbox of the core and the modules only it uses, loaded when first needed: `push.inbox` at its first use, the erase of its stored copy with a call that changes the user. */
const LAZY = ["inbox-impl.ts", "inbox-erase.ts", join("core", "inbox") + sep, join("core", "sync.ts"), join("core", "transport.ts"), join("core", "session-user.ts"), join("core", "storage-scoped.ts")];

/** Gzip bytes of the client files, and of the in-app part of them, as the build writes them (readable, not minified). */
// 91_000 (was 90_000): the image integrity check of the in-app store hashes the downloaded bytes in the core (sha256 of bytes, base64 decode), ~0.1 KB gzip.
// 91_500 (was 91_000): `push.inbox` (src/inbox.ts, with its comments) is the part of the inbox a page always carries; the inbox code itself (src/inbox-impl.ts and the
// core, see LAZY) loads at the first use, so a page that never uses the inbox grows by that file only (inbox-size.test.ts holds that growth under 1 KB gzip).
// 92_500 (was 91_500): `setLanguage` with the validation of the tag, the `locale` and `language` the subscription calls carry, and `fallbackTitle` for the service worker
// (~0.55 KB gzip together, with their comments).
// 93_000 (was 92_500): the user a visitor identified before the browser had a push subscription is held in the page until the subscription exists
// (`identify`, `subscribe`, `trySubscribe`, `unsubscribe` and `forgetDevice`), so the inbox serves visitors who never accepted push (~0.45 KB gzip with the comments).
// 95_000 (was 93_000): the brand and the model of the browser, read from the UA Client Hints (src/device.ts, with its comments) (~1.8 KB gzip).
// 98_000 (was 95_000): a switch of user that fails signs the previous user out (the hash of the linked user, the mark of a delete still owed, its
// retry, and the wait for the events of the previous user), with the comments (~2.5 KB gzip).
// 99_000 (was 98_000): the erase of the stored inbox when its code does not load (src/inbox.ts) and the erase of the in-app messages by a
// `forgetDevice` of a browser with no subscription, with their comments (~0.5 KB gzip).
export const CEILING_GZIP_BYTES = 99_000;
// 64_500 of in-app (was 64_000): a switch of user after a reload erases the cache of every other person, so the store reads and merges what an earlier
// page left before it erases (~0.15 KB gzip).
export const CEILING_INAPP_GZIP_BYTES = 64_500;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
}

function sizes(): { total: number; inapp: number; files: number } {
  let total = 0;
  let inapp = 0;
  let files = 0;
  for (const file of walk(SRC).filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"))) {
    const rel = relative(SRC, file);
    if (NOT_LOADED_BY_A_PAGE.has(rel) || LAZY.some((part) => rel.startsWith(part))) continue;
    const out = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS } }).outputText;
    const gz = gzipSync(Buffer.from(out)).length;
    total += gz;
    files += 1;
    if (rel.startsWith("core" + sep + "inapp") || rel.startsWith("inapp" + sep) || rel.startsWith("core" + sep + "http") || rel.startsWith("core" + sep + "session") || rel.startsWith("core" + sep + "batch")) inapp += gz;
  }
  return { total, inapp, files };
}

describe("the size of the web client", () => {
  it("stays within the budget, in-app messages included", () => {
    const { total, inapp, files } = sizes();
    expect(files).toBeGreaterThan(30);
    expect(inapp).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(CEILING_GZIP_BYTES);
    expect(inapp).toBeLessThanOrEqual(CEILING_INAPP_GZIP_BYTES);
  });
});
