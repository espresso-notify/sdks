import { EventEmitter } from 'node:events';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { planBare } from '../../src/bare';
import { run, type RunDeps } from '../../src/run';
import { nodeIo, type ChildLike, type SpawnFn } from '../../src/spawn';
import { RN_FIXTURES } from '../helpers/rn';

let scratch: string;
beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'wizard-terminal-'));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const HOSTILE = ['evil\u001b[2Kdir\u0007', 'osc\u001b]52;c;ZWNobyBoaQ==\u0007dir', 'csi\u009b2Jdir'];

function project(folder: string, mutate?: (dir: string) => void) {
  const dir = path.join(scratch, folder);
  mkdirSync(dir, { recursive: true });
  cpSync(path.join(RN_FIXTURES, '0.87.1'), dir, { recursive: true });
  mutate?.(dir);
  const out: string[] = [];
  const err: string[] = [];
  const spawn: SpawnFn = () => {
    const child = new EventEmitter() as EventEmitter & ChildLike;
    (child as { stdout: unknown }).stdout = new EventEmitter();
    (child as { stderr: unknown }).stderr = new EventEmitter();
    setImmediate(() => child.emit('close', 0));
    return child;
  };
  const io = nodeIo({ cwd: dir, isTTY: false, env: {}, platform: 'linux', tmpdir: () => scratch, out: (t) => void out.push(t), err: (t) => void err.push(t), spawn });
  const deps: RunDeps = {
    endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' },
    planner: planBare,
    login: async () => ({ ok: true, result: { key: 'pk_live_real1234', source: 'flag' } }),
  };
  return { dir, go: (argv: string[]) => run(argv, io, deps), shown: () => out.join('') + err.join('') };
}

// eslint-disable-next-line no-control-regex
const MOVES_TERMINAL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;

describe.each(HOSTILE)('a folder named %j (SW2-07)', (folder) => {
  it.each([
    ['a dry run', ['--yes', '--dry-run']],
    ['the run', ['--yes']],
    ['the second run', ['--yes']],
    ['--undo', ['--yes', '--undo']],
  ])('%s: no control character reaches the terminal', async (_name, argv) => {
    const p = project(folder);
    if (_name !== 'a dry run') await p.go(['--yes']);
    await p.go(argv);
    expect(p.shown()).not.toMatch(MOVES_TERMINAL);
    expect(p.shown().length).toBeGreaterThan(0);
  });
});

describe('a version read from the project (SW2-07)', () => {
  it.each([
    ['the installed react-native with a suffix', (dir: string) => {
      mkdirSync(path.join(dir, 'node_modules/react-native'), { recursive: true });
      writeFileSync(path.join(dir, 'node_modules/react-native/package.json'), JSON.stringify({ version: '0.87.1-\u001b]52;c;eA==\u0007' }));
    }],
    ['the installed version of a Firebase package', (dir: string) => {
      const pkg = JSON.parse(JSON.stringify({ name: 'a', dependencies: { 'react-native': '0.87.1', '@react-native-firebase/app': '^25.0.0\u001b[2K\u0007', '@react-native-firebase/messaging': '^25.0.0' } }));
      writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg));
    }],
  ])('%s: no control character reaches the terminal', async (_name, mutate) => {
    const p = project('plain', mutate);
    await p.go(['--yes']);
    expect(p.shown()).not.toMatch(MOVES_TERMINAL);
    await p.go(['--yes', '--dry-run']);
    expect(p.shown()).not.toMatch(MOVES_TERMINAL);
  });
});
