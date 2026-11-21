import path from 'node:path';
import { readPackage } from '../../src/detect/fsutil';
import { recognise, removal } from '../../src/engine/owned';
import '../../src/web/owned';
import { applySplices } from '../../src/engine/splice';
import { planClientFile } from '../../src/web/client-module';
import { detectWeb, webLanguage, type WebDetection } from '../../src/web/detect';
import type { EntryPlan } from '../../src/web/entry';
import { memfs, type MemFs } from './memfs';
import { webApp, type WebFrameworkTemplate, type WebTemplate } from './web';

export const ROOT = '/work/app';
export const KEY = 'pk_live_abcdefghijkl';

/** A fixture (with `extra` files on top, `null` to remove one) on the in-memory file system, detected as the wizard would. */
export function setupApp(template: WebTemplate | WebFrameworkTemplate, extra: Record<string, string | null> = {}) {
  const files = webApp(template, ROOT);
  for (const [name, text] of Object.entries(extra)) {
    if (text === null) delete files[`${ROOT}/${name}`];
    else files[`${ROOT}/${name}`] = text;
  }
  const fs: MemFs = memfs(files);
  const io = { fs, path: path.posix };
  const web = detectWeb(io, ROOT, readPackage(io, ROOT), true) as WebDetection;
  const language = webLanguage(io, ROOT, web);
  const client = planClientFile(io, ROOT, { language, key: KEY });
  return { io, fs, web, language, client, files };
}

export const applyPlan = (original: string, plan: EntryPlan): string => {
  if (plan.result.kind !== 'edit') throw new Error(`not an edit: ${plan.result.kind}`);
  return applySplices(Buffer.from(original), plan.result.splices).toString('utf8');
};

/** `text` (a file at `rel`) with the edits of the wizard, as `--undo` recognises them from the code, taken out. */
export const undoBlocks = (text: string, rel = 'src/main.tsx'): string => applySplices(Buffer.from(text), removal(text, recognise(rel, text))).toString('utf8');
