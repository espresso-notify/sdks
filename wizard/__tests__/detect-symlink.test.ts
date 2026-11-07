import path from 'path';
import { parseArgs } from '../src/args';
import type { Options } from '../src/args';
import { detectProject, type DetectIo } from '../src/detect';
import { memfs } from './helpers/memfs';

// feature: setup-wizard-security (SWS-18, audit 2 A2-7): a workspace app that is a link to a folder outside the command's folder is not used.

function setup(argv: string[]) {
  const files = {
    '/mono/package.json': JSON.stringify({ name: 'mono', workspaces: ['apps/web', 'apps/mobile'] }),
    '/mono/apps/web/package.json': JSON.stringify({ name: 'web', dependencies: { expo: '~53.0.0' } }),
    '/mono/apps/mobile/package.json': JSON.stringify({ name: 'mobile', dependencies: { expo: '~53.0.0' } }),
  };
  const fs = memfs(files);
  const real = fs.realpathSync.bind(fs);
  // apps/web is a symbolic link to a folder of somebody else
  (fs as { realpathSync: unknown }).realpathSync = (file: string) => (file.startsWith('/mono/apps/web') ? file.replace('/mono/apps/web', '/elsewhere/other-app') : real(file));
  const out: string[] = [];
  const err: string[] = [];
  const io: DetectIo = {
    fs, path: path.posix, cwd: '/mono', isTTY: false, env: {}, out: (t) => void out.push(t), err: (t) => void err.push(t), ask: async () => '',
  };
  return { run: () => detectProject(io, parseArgs(argv) as Options), out, err };
}

describe('a link to a folder outside the command folder is outside (A2-7)', () => {
  it('the workspace app behind the link is not a candidate', async () => {
    const h = setup([]);
    const found = await h.run();
    expect(found.ok && found.detection.root).toBe('/mono/apps/mobile');
    expect(h.out.join('')).toContain('Using the only app in it: apps/mobile');
  });

  it('--app pointing at the link is refused', async () => {
    const h = setup(['--app', 'apps/web']);
    const found = await h.run();
    expect(found.ok).toBe(false);
    expect(h.err.join('')).toContain('must be a folder inside the current folder');
  });
});
