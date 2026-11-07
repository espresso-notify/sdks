/**
 * The browser entry of Remix 2 and of React Router 7 in framework mode (SWF-06): `app/entry.client.tsx`, which runs in the
 * browser only (the server has `entry.server`, which is never touched). The file is optional in both frameworks. When it is
 * there the `import` goes in a `web-import` block after its last `import`; when it is not, the wizard creates it with the
 * content the framework documents as its default, with the header of a file the wizard wrote and the block, so that the
 * hydration the app had does not change and `--undo` deletes the file it made.
 */
import { parse } from '@babel/parser';
import { allDependencies, isFile, listDir, readPackage, type FsIo } from '../detect/fsutil';
import { createdHeader } from '../engine/marks';
import { applySplices } from '../engine/splice';
import { isUnsafe, type Source } from '../js/root-component';
import type { Language } from './client-module';
import { importPathFrom } from './client-module';
import type { WebDetection } from './detect';
import { manual, planImportIn, siblings, type EntryPlan } from './entry';
import { loadInside } from './safe-path';

/** What `npx remix reveal` writes: the Remix 2 default. */
export const REMIX_ENTRY_CLIENT = `import { RemixBrowser } from '@remix-run/react';
import { startTransition, StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <RemixBrowser />
    </StrictMode>
  );
});
`;

/** What `npx react-router reveal` writes: the React Router 7 default (`HydratedRouter` comes from `react-router/dom`). */
export const REACT_ROUTER_ENTRY_CLIENT = `import { startTransition, StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { HydratedRouter } from 'react-router/dom';

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>
  );
});
`;

const SDK_IMPORT = /(?:^|\n)\s*import\s+(?:[^'"\n]*\bfrom\s+)?['"]@espresso-notify\/web(?:\/[^'"]*)?['"]/;

/** The `entry.client` the wizard writes for a framework that has none: its documented default, then the block. */
export function createdEntryClient(framework: 'remix' | 'react-router'): string {
  return framework === 'remix' ? REMIX_ENTRY_CLIENT : REACT_ROUTER_ENTRY_CLIENT;
}

export function planReactEntry(io: FsIo, root: string, web: Pick<WebDetection, 'framework' | 'entry' | 'label'>, clientFile: string, language: Language): EntryPlan {
  const guess = io.path.join(root, 'app', 'entry.client');
  const fallback = importPathFrom(io, guess, clientFile);
  const pkg = readPackage(io, root);
  if (web.framework !== 'remix' && web.framework !== 'react-router') return manual(null, 'app/entry.client.tsx', `${web.label} has no browser entry the wizard knows`, fallback);
  if (web.framework === 'react-router' && !(pkg && allDependencies(pkg)['@react-router/dev'] !== undefined)) {
    return manual(null, 'app/entry.client.tsx', 'React Router is not in framework mode (`@react-router/dev` is not a dependency)', fallback);
  }

  if (web.entry !== null) {
    const file = io.path.join(root, ...web.entry.split('/'));
    const path = importPathFrom(io, file, clientFile);
    const found = siblings(io, file);
    if (found.length > 1) return manual(file, web.entry, `more than one file could be the entry (${found.join(', ')})`, path);
    const source = loadInside(io, root, file);
    if (isUnsafe(source)) return manual(file, web.entry, source.why, path);
    if (SDK_IMPORT.test(source.text)) {
      return { file, rel: web.entry, create: false, dirNew: false, result: { kind: 'already', why: `${web.entry} already imports the client of Espresso Notify.` } };
    }
    return planImportIn(source, path);
  }

  const appName = listDir(io, root).find((entry) => entry.directory && entry.name.toLowerCase() === 'app')?.name;
  const extension = language === 'ts' ? 'tsx' : 'jsx';
  const rel = `${appName ?? 'app'}/entry.client.${extension}`;
  if (!appName) return manual(null, rel, 'the app has no app folder', fallback);
  const file = io.path.join(root, appName, `entry.client.${extension}`);
  const path = importPathFrom(io, file, clientFile);
  if (isFile(io, file)) return manual(file, rel, `${rel} exists and is not the entry the wizard found`, path);

  const base = createdEntryClient(web.framework);
  const source: Source = { file, rel, text: base, ast: parse(base, { sourceType: 'module', plugins: ['typescript', 'jsx'] }) };
  const merged = planImportIn(source, path);
  if (merged.result.kind !== 'edit') return { ...merged, file, rel, create: true };
  const body = applySplices(Buffer.from(base), merged.result.splices).toString('utf8');
  const text = `${createdHeader('//', body, false)}\n${body}`;
  return {
    file,
    rel,
    create: true,
    dirNew: false,
    result: { kind: 'edit', splices: [{ start: 0, end: 0, text, why: `create the browser entry of ${web.label} with its default content and the client import` }] },
  };
}
