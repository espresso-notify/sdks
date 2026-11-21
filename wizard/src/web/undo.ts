/**
 * `--undo` for the web flow (SWW-05.1, .2). The engine finds what the web flow wrote from the code itself, with the recognisers
 * and created-file templates of `owned.ts` (no marker comment is written): it shows the import of the client module, the
 * component of a Next.js layout and the script of an Astro layout and removes them after the yes (or with `--yes`), deletes the
 * files the flow created when they hold exactly its template (asking first, default no, when the person edited one), lists an
 * import or a component in another form as a line to remove by hand, removes only the flow's own folders when they are left
 * empty, still reads the blocks and headers of 0.2.0, and prints the command that takes the package out with the manager the
 * app uses, without running it. What this module adds is the `push` folder that held only the worker folder.
 */
import { registerUndoHandler, type UndoHandler, type UndoIo } from '../engine/undo';
import { SW_SCOPE } from './service-worker';

const SCOPE = SW_SCOPE.split('/').filter(Boolean);

export const webUndoHandler: UndoHandler = {
  name: 'web',
  async collect() {
    return [];
  },
  async cleanup(io: UndoIo, root: string, done) {
    const removed: string[] = [];
    for (const folder of done.folders) {
      const parts = folder.split(/[\\/]/);
      if (parts.length <= SCOPE.length || parts.slice(-SCOPE.length).join('/') !== SCOPE.join('/')) continue;
      // The worker folder the wizard made is gone; its parent (`push`) goes too, but only if it is empty now.
      const parent = parts.slice(0, -1);
      try {
        io.fs.rmdirSync(io.path.join(root, ...parent));
        removed.push(parent.join('/'));
      } catch {
        // not empty: it holds something else
      }
    }
    return removed;
  },
};

registerUndoHandler(webUndoHandler);
