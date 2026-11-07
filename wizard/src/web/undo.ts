/**
 * `--undo` for the web flow (SWW-05.1, .2). The engine already removes the blocks the wizard marked (`web-import`,
 * `web-component`), deletes the files it created while their hash still matches (asking first when the person edited one, and
 * leaving it as a step by hand when nobody can answer), removes the folder of a file whose header says `dir:new` when it is
 * empty, never the folder of `dir:existing`, and prints the command that takes the package out with the manager the app uses,
 * without running it. What this module adds is the `push` folder that held only the worker folder.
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
