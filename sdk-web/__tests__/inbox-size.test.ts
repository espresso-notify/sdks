/**
 * @jest-environment node
 */
// feature: inbox.api
//
// The inbox costs the page about 1 KB gzip when it is not used (INB-20.6; the ceiling below says what raised it). The base import is what `index.ts` loads when the page starts: its own
// file and every file it requires at the top level of a module (a require inside a function, which is what a lazy import() compiles to, loads later). The
// test measures it twice, with `push.inbox` and with the lines that attach it cut out of `index.ts`, so the difference is what the inbox adds. The files
// are compiled with the options of the build, comments removed, and gzipped one by one, as a bundler would ship them.
import { existsSync, readFileSync } from "fs";
import { dirname, join, relative, sep } from "path";
import { gzipSync } from "zlib";
import * as ts from "typescript";

const SRC = join(__dirname, "..", "src");
const MARKER = "// `push.inbox` is attached after the class";
// 1_344 (was 1_024): a sign out must not lose the erase of the stored inbox when the code that carries it does not load (offline, a new release took
// the file away), so the small file also holds a copy of that erase, straight on `localStorage` (~0.35 KB gzip).
export const CEILING_GROWTH_GZIP_BYTES = 1344;

function compile(text: string): string {
  return ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS, removeComments: true } }).outputText;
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
  visit(ts.createSourceFile("out.js", output, ts.ScriptTarget.ES2017, true));
  return found.filter((spec) => spec.startsWith("."));
}

function resolve(from: string, spec: string): string {
  const base = join(dirname(from), spec);
  for (const candidate of [base + ".ts", join(base, "index.ts")]) if (existsSync(candidate)) return candidate;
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

const index = readFileSync(join(SRC, "index.ts"), "utf8");
const withoutInbox = index.slice(0, index.indexOf(MARKER));

describe("what the inbox adds to the base import of the web SDK (INB-20.6)", () => {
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

  it("grows by no more than the ceiling above", () => {
    expect(withInbox.bytes - without.bytes).toBeLessThanOrEqual(CEILING_GROWTH_GZIP_BYTES);
    expect(withInbox.bytes - without.bytes).toBeGreaterThan(0);
  });

  it("the measure sees a static import of the inbox code (a mutant that loads it at start is refused)", () => {
    const eager = baseImport("index.ts", index + '\nimport "./inbox-impl";\n');
    expect(eager.files).toContain("inbox-impl.ts");
    expect(eager.bytes - without.bytes).toBeGreaterThan(CEILING_GROWTH_GZIP_BYTES);
  });
});
