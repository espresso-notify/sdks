/**
 * @jest-environment node
 */
// feature: inbox.api
//
// The inbox costs the app at most 1 KB gzip when it is not used (INB-20.6). The base import is what `index.ts` loads when the app starts: its own
// file and every file it requires at the top level of a module (a require inside a function, which is what a lazy import() compiles to, loads later). The
// test measures it twice, with `client.inbox` and with the lines that attach it cut out of `index.ts`, so the difference is what the inbox adds. The files
// are compiled with the options of the build, comments removed, and gzipped one by one, as a bundler would ship them.
import { existsSync, readFileSync } from "fs";
import { dirname, join, relative, sep } from "path";
import { gzipSync } from "zlib";
import * as ts from "typescript";

const SRC = join(__dirname, "..", "src");
const MARKER = "// `client.inbox` (src/inbox.ts) is attached after the class";
const HOOKS_MARKER = "// The inbox of the signed-in person, for a screen";
export const CEILING_GROWTH_GZIP_BYTES = 1024;

function compile(text: string): string {
  return ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2016, module: ts.ModuleKind.CommonJS, removeComments: true } }).outputText;
}

/** The relative modules a compiled file requires before any function runs. */
function staticRequires(output: string): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isFunctionLike(node)) return;
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "require" && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0])) {
      found.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile("out.js", output, ts.ScriptTarget.ES2016, true));
  return found.filter((spec) => spec.startsWith("."));
}

function resolve(from: string, spec: string): string {
  const base = join(dirname(from), spec);
  for (const candidate of [base + ".ts", base + ".tsx", join(base, "index.ts")]) if (existsSync(candidate)) return candidate;
  throw new Error(`${relative(SRC, from)} requires ${spec}, which is not in src`);
}

/** The files `entry` loads at start, with their gzip bytes. `text` replaces the source of the entry file. */
function baseImport(entry: string, text?: string): { bytes: number; files: string[] } {
  const seen = new Map<string, number>();
  const pending: Array<[string, string | undefined]> = [[join(SRC, entry), text]];
  while (pending.length) {
    const [file, override] = pending.pop()!;
    if (seen.has(file)) continue;
    const output = compile(override ?? readFileSync(file, "utf8"));
    seen.set(file, gzipSync(Buffer.from(output)).length);
    for (const spec of staticRequires(output)) pending.push([resolve(file, spec), undefined]);
  }
  const files = [...seen.keys()].map((file) => relative(SRC, file).split(sep).join("/")).sort();
  return { bytes: [...seen.values()].reduce((a, b) => a + b, 0), files };
}

export const CEILING_HOOKS_GROWTH_GZIP_BYTES = 2048;
const index = readFileSync(join(SRC, "index.ts"), "utf8");
const hooks = readFileSync(join(SRC, "hooks.ts"), "utf8");
const withoutInbox = index.slice(0, index.indexOf(MARKER));

describe("what the inbox adds to the base import of the React Native SDK (INB-20.6)", () => {
  const withInbox = baseImport("index.ts");
  const without = baseImport("index.ts", withoutInbox);

  it("cuts the right lines: without them the base import has no inbox file", () => {
    expect(index.indexOf(MARKER)).toBeGreaterThan(0);
    expect(without.files.filter((f) => f.startsWith("inbox") || f.startsWith("core/inbox"))).toEqual([]);
    expect(withInbox.files).toContain("inbox.ts");
    expect(withInbox.files.length).toBe(without.files.length + 1);
  });

  it("never loads the inbox code at start: only the small file that attaches it is in the base import", () => {
    expect(withInbox.files.filter((f) => f !== "inbox.ts" && (f.startsWith("inbox") || f.startsWith("core/inbox") || f === "core/sync.ts" || f === "core/transport.ts" || f === "core/session-user.ts" || f === "core/storage-scoped.ts"))).toEqual([]);
  });

  it("grows by at most 1 KB gzip", () => {
    expect(withInbox.bytes - without.bytes).toBeLessThanOrEqual(CEILING_GROWTH_GZIP_BYTES);
    expect(withInbox.bytes - without.bytes).toBeGreaterThan(0);
  });

  it("the hooks entry, which an app that uses usePushNotifications loads, adds useInbox for at most 2 KB gzip, and still loads no inbox code", () => {
    const entry = baseImport("hooks.ts");
    const none = baseImport("hooks.ts", hooks.slice(0, hooks.indexOf(HOOKS_MARKER)));
    expect(hooks.indexOf(HOOKS_MARKER)).toBeGreaterThan(0);
    expect(entry.files).toContain("inbox-hook.ts");
    expect(entry.files.filter((f) => f === "inbox-impl.ts" || f.startsWith("core/inbox"))).toEqual([]);
    expect(entry.bytes - none.bytes).toBeLessThanOrEqual(CEILING_HOOKS_GROWTH_GZIP_BYTES);
  });

  it("the measure sees a static import of the inbox code (a mutant that loads it at start is refused)", () => {
    const eager = baseImport("index.ts", index + '\nimport "./inbox-impl";\n');
    expect(eager.files).toContain("inbox-impl.ts");
    expect(eager.bytes - without.bytes).toBeGreaterThan(CEILING_GROWTH_GZIP_BYTES);
  });
});
