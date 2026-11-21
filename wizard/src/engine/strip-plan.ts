/**
 * An app set up by the wizard of 0.2.0 carries its marks (`// @espresso-notify begin root-hook sha:...`). This version writes
 * none and finds its edits from the code, so a new run drops those mark lines and keeps every byte between them, in the same
 * plan as its other edits: the diff shows it, the one question covers it, and a dry run writes nothing. A line that starts a
 * mark but is not well formed stays, and the closing asks the person to check it.
 */
import type { Plan, PlanItem } from '../plan';
import { resolveWithin } from './contain';
import type { EngineIo } from './io';
import { stripMarkLines } from './marks';
import { applySplices, SpliceError, type Splice } from './splice';

/** The configs written as code: the plan may leave them out when the plugin is already there. */
const CODE_CONFIGS = ['app.config.js', 'app.config.ts', 'app.config.mjs', 'app.config.cjs'];
const MAX_BYTES = 1024 * 1024;

type StripIo = Pick<EngineIo, 'fs' | 'path'>;

/** The text of `file` when it is a regular file inside the app (no link on the way), strict UTF-8 and under the cap. */
function read(io: StripIo, root: string, file: string): string | null {
  if (!resolveWithin(io, root, file).ok) return null;
  try {
    const stat = io.fs.statSync(file);
    if (!stat.isFile() || stat.size > MAX_BYTES) return null;
    const bytes = io.fs.readFileSync(file);
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    return text;
  } catch {
    return null;
  }
}

const done = (rel: string): string => `      Dropped the comment lines the previous version of the wizard left in ${rel}; the code between them stays.`;

/** `plan` with the mark lines of 0.2.0 dropped from every file it reads (and the code config of an Expo app). */
export function stripOldMarks(io: StripIo, root: string, plan: Plan): Plan {
  const rel = (file: string): string => io.path.relative(root, file).split(io.path.sep).join('/') || file;
  const files: string[] = [];
  const seen = new Set<string>();
  const add = (file: string): void => {
    const key = io.path.resolve(file);
    if (seen.has(key)) return;
    seen.add(key);
    files.push(file);
  };
  for (const item of plan.items) if (!item.create) add(item.file);
  for (const name of CODE_CONFIGS) add(io.path.join(root, name));

  for (const file of files) {
    const text = read(io, root, file);
    if (text === null || !text.includes('@espresso-notify ')) continue;
    const { splices, bad } = stripMarkLines(text);
    const label = plan.items.find((item) => io.path.resolve(item.file) === io.path.resolve(file))?.label ?? rel(file);
    for (const line of bad) (plan.checks ??= []).push(`Check ${label}, line ${line}: it starts a comment of the previous version of the wizard that is not written the way the wizard wrote it, so it was left as it is.`);
    if (splices.length === 0) continue;
    const strip: Splice[] = splices.map((s) => ({ ...s }));
    const own = plan.items.filter((item) => !item.create && io.path.resolve(item.file) === io.path.resolve(file));
    const edit = own.find((item) => item.result.kind === 'edit');
    if (edit && edit.result.kind === 'edit') {
      const merged = [...edit.result.splices, ...strip];
      try {
        applySplices(Buffer.from(text, 'utf8'), merged);
      } catch (error) {
        if (!(error instanceof SpliceError)) throw error;
        (plan.checks ??= []).push(`Check ${label}: it still has comment lines of the previous version of the wizard, which this run could not drop next to its own change. Run the wizard again to drop them.`);
        continue;
      }
      edit.result = { kind: 'edit', splices: merged };
      edit.done = [edit.done, done(label)].filter(Boolean).join('\n');
      continue;
    }
    const already = own.find((item) => item.result.kind === 'already');
    if (already) {
      already.result = { kind: 'edit', splices: strip };
      already.done = done(label);
      already.would = `      Would drop the comment lines the previous version of the wizard left in ${label}.`;
      continue;
    }
    const item: PlanItem = { id: `old-marks:${rel(file)}`, file, label, result: { kind: 'edit', splices: strip }, done: done(label), would: `      Would drop the comment lines the previous version of the wizard left in ${label}.` };
    plan.items.push(item);
  }
  return plan;
}
