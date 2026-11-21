// WSK-05, WSK-06, WSK-09, WSK-10: which questions of the wizard answer on one key, and the wiring of nodeIo to the terminal.
import { EventEmitter } from 'events';
import { parseArgs, type Options } from '../src/args';
import { detectProject } from '../src/detect';
import { planIdentity } from '../src/expo/app-identity';
import type { KeyChoice } from '../src/keypress';
import { obtainKey } from '../src/login/key-source';
import type { Plan } from '../src/plan';
import { run, type RunDeps } from '../src/run';
import { insertionAt } from '../src/engine/splice';
import { nodeIo } from '../src/spawn';
import { suggestOrigins } from '../src/web/origins';
import { APP_FILES, rig, type Rig } from './helpers/io';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };

/** Records the choice passed with each question, next to the question. */
function recordChoices(r: Rig): { question: string; choice?: KeyChoice }[] {
  const seen: { question: string; choice?: KeyChoice }[] = [];
  const ask = r.io.ask;
  r.io.ask = (question, choice) => {
    seen.push({ question, choice });
    return ask(question);
  };
  return seen;
}

const pkg = (deps: Record<string, string>) => JSON.stringify({ name: 'app', dependencies: deps });

describe('the choice questions pass their keys (WSK-10)', () => {
  it('the plan question answers on y, n or e, and Enter takes all', async () => {
    const r = rig({ files: APP_FILES, tty: true, git: '' });
    const seen = recordChoices(r);
    r.answers.push('y');
    const plan = (): Plan => {
      const text = r.fs.files.get('/work/app/App.tsx')!.toString();
      return { items: [{ id: 'app', file: '/work/app/App.tsx', result: { kind: 'edit', splices: [insertionAt(text, text.length, '// espresso: one', 'test')] } }], manual: [] };
    };
    const deps: RunDeps = { endpoints: ENDPOINTS, planner: async () => plan(), login: async () => ({ ok: true, result: { key: 'pk_live_real1234', source: 'flag' } }) };
    expect(await run(['--allow-other-push'], r.io, deps)).toBe(0);
    const question = seen.find((s) => s.question.includes('[Y = all, n = cancel, e = ask for each file]'));
    expect(question?.choice).toEqual({ keys: ['y', 'n', 'e'], enter: 'y' });
  });

  it('the new-link question answers on y or n, and Enter takes yes', async () => {
    const r = rig({ tty: true });
    const seen = recordChoices(r);
    r.answers.push('n');
    let started = 0;
    r.io.fetch = (async (url: string) => {
      if (url.endsWith('/sessions')) {
        started += 1;
        return new Response(JSON.stringify({ session_id: 'A'.repeat(43), user_code: 'CODE-1XXX', expires_in: 600, interval: 3 }), { status: 201 });
      }
      return new Response(JSON.stringify({ code: 'session_expired' }), { status: 410 });
    }) as unknown as typeof fetch;
    await obtainKey(r.io, parseArgs([]), ENDPOINTS);
    expect(started).toBe(1);
    expect(seen).toEqual([{ question: 'Generate a new link? (Y/n) ', choice: { keys: ['y', 'n'], enter: 'y' } }]);
  });

  it('a numbered list of up to 9 answers on its digits, and Enter skips', async () => {
    const files = {
      '/mono/package.json': JSON.stringify({ name: 'mono', workspaces: ['apps/*'] }),
      '/mono/apps/mobile/package.json': pkg({ expo: '~53.0.0' }),
      '/mono/apps/other/package.json': pkg({ 'react-native': '0.80.0' }),
    };
    const r = rig({ files, cwd: '/mono', tty: true });
    const seen = recordChoices(r);
    r.answers.push('2');
    const found = await detectProject(r.io, parseArgs([]) as Options);
    expect(found.ok && found.detection.root).toBe('/mono/apps/other');
    expect(seen).toEqual([{ question: 'App [1-2] ', choice: { keys: ['1', '2'], enter: '' } }]);
  });

  it('a numbered list of exactly 9 still answers on its digits', async () => {
    const files: Record<string, string> = { '/mono/package.json': JSON.stringify({ name: 'mono', workspaces: ['apps/*'] }) };
    for (let i = 0; i < 9; i += 1) files[`/mono/apps/a${i}/package.json`] = pkg({ expo: '~53.0.0' });
    const r = rig({ files, cwd: '/mono', tty: true });
    const seen = recordChoices(r);
    r.answers.push('9');
    const found = await detectProject(r.io, parseArgs([]) as Options);
    expect(found.ok && found.detection.root).toBe('/mono/apps/a8');
    expect(seen).toEqual([{ question: 'App [1-9] ', choice: { keys: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], enter: '' } }]);
  });

  it('a numbered list of 10 is read as a line, since two digits are not one key', async () => {
    const files: Record<string, string> = { '/mono/package.json': JSON.stringify({ name: 'mono', workspaces: ['apps/*'] }) };
    for (let i = 0; i < 10; i += 1) files[`/mono/apps/a${i}/package.json`] = pkg({ expo: '~53.0.0' });
    const r = rig({ files, cwd: '/mono', tty: true });
    const seen = recordChoices(r);
    r.answers.push('10');
    const found = await detectProject(r.io, parseArgs([]) as Options);
    expect(found.ok && found.detection.root).toBe('/mono/apps/a9');
    expect(seen).toEqual([{ question: 'App [1-10] ', choice: undefined }]);
  });
});

describe('the free-text questions keep a line with Enter (WSK-09)', () => {
  it('the public key pasted with --skip-connect', async () => {
    const r = rig({ tty: true });
    const seen = recordChoices(r);
    r.answers.push('pk_test_abcdefgh1234');
    await obtainKey(r.io, parseArgs(['--skip-connect']), ENDPOINTS);
    expect(seen).toHaveLength(1);
    expect(seen[0].question).toContain('Paste the public key of your project');
    expect(seen[0].choice).toBeUndefined();
  });

  it('the address of the site', async () => {
    const r = rig({ tty: true });
    const seen = recordChoices(r);
    r.answers.push('https://www.example.com');
    await suggestOrigins(r.io, parseArgs([]), { devPort: 5173 });
    expect(seen).toHaveLength(1);
    expect(seen[0].question).toContain('Address of your site');
    expect(seen[0].choice).toBeUndefined();
  });

  it('the bundle identifier and the application id', async () => {
    const config = `${JSON.stringify({ expo: { name: 'A', slug: 'a' } }, null, 2)}\n`;
    const r = rig({ files: { '/work/app/package.json': pkg({ expo: '~54.0.0' }), '/work/app/app.json': config }, tty: true });
    const seen = recordChoices(r);
    r.answers.push('com.example.app', 'com.example.app');
    await planIdentity({ io: r.io, root: '/work/app', json: { name: 'app.json', text: config }, dynamic: undefined, ask: true });
    expect(seen.length).toBeGreaterThanOrEqual(2);
    for (const asked of seen) expect(asked.choice).toBeUndefined();
  });
});

describe('nodeIo reads the terminal of the process', () => {
  const stdin = Object.getOwnPropertyDescriptor(process, 'stdin')!;
  let input: EventEmitter & { isTTY: boolean; setRawMode: jest.Mock; setEncoding: jest.Mock; pause: jest.Mock; resume: jest.Mock };
  let write: jest.SpyInstance;

  beforeEach(() => {
    input = Object.assign(new EventEmitter(), { isTTY: true, setRawMode: jest.fn(), setEncoding: jest.fn(), pause: jest.fn(), resume: jest.fn() });
    Object.defineProperty(process, 'stdin', { configurable: true, get: () => input });
    write = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    Object.defineProperty(process, 'stdin', stdin);
    write.mockRestore();
  });

  const tick = () => new Promise((resolve) => setImmediate(resolve));
  // A test that ends a run sets the exit code of the process; put it back so the test runner keeps its own.
  let exitCode: typeof process.exitCode;
  beforeEach(() => {
    exitCode = process.exitCode;
  });
  afterEach(() => {
    process.exitCode = exitCode;
  });

  it('confirm answers on one key, echoes it and leaves raw mode (WSK-01, WSK-02)', async () => {
    const io = nodeIo();
    const answer = io.confirm('Write App.tsx?', { defaultYes: true, allowAll: true });
    await tick();
    expect(input.setRawMode).toHaveBeenLastCalledWith(true);
    input.emit('data', 'a');
    await expect(answer).resolves.toBe('all');
    expect(input.setRawMode).toHaveBeenLastCalledWith(false);
    expect(write.mock.calls.map((c) => c[0])).toEqual(['Write App.tsx? [Y/n/a] ', 'a\n']);
  });

  it('Ctrl+C restores the terminal and exits with 130 when nobody listens for SIGINT (WSK-05)', async () => {
    const saved = process.listeners('SIGINT');
    process.removeAllListeners('SIGINT');
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    try {
      const io = nodeIo();
      void io.confirm('Continue anyway?', { defaultYes: false });
      await tick();
      input.emit('data', '\u0003');
      expect(input.setRawMode).toHaveBeenLastCalledWith(false);
      expect(exit).toHaveBeenCalledWith(130);
      expect(process.listenerCount('SIGINT')).toBe(0);
    } finally {
      exit.mockRestore();
      for (const listener of saved) process.on('SIGINT', listener);
    }
  });

  it('Ctrl+C is passed on as SIGINT when the run listens for it (WSK-05)', async () => {
    const heard = jest.fn();
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    process.on('SIGINT', heard);
    try {
      const io = nodeIo();
      void io.ask('Generate a new link? (Y/n) ', { keys: ['y', 'n'], enter: 'y' });
      await tick();
      input.emit('data', '\u0003');
      expect(heard).toHaveBeenCalledTimes(1);
      expect(exit).not.toHaveBeenCalled();
      expect(input.setRawMode).toHaveBeenLastCalledWith(false);
    } finally {
      process.off('SIGINT', heard);
      exit.mockRestore();
    }
  });

  it('Ctrl+C at a question that a listener hears without ending the run leaves 130 as the exit code (WSK-05)', async () => {
    const heard = jest.fn();
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    process.on('SIGINT', heard);
    process.exitCode = undefined;
    try {
      const io = nodeIo();
      void io.confirm('Continue without git?', { defaultYes: false });
      await tick();
      input.emit('data', '\u0003');
      expect(heard).toHaveBeenCalledTimes(1);
      expect(exit).not.toHaveBeenCalled();
      expect(process.exitCode).toBe(130);
    } finally {
      process.off('SIGINT', heard);
      exit.mockRestore();
    }
  });

  it('Ctrl+C keeps an exit code the run already set (WSK-05)', async () => {
    const heard = jest.fn();
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    process.on('SIGINT', heard);
    process.exitCode = 1;
    try {
      const io = nodeIo();
      void io.ask('Pick ', { keys: ['y'] });
      await tick();
      input.emit('data', '\u0003');
      expect(heard).toHaveBeenCalledTimes(1);
      expect(process.exitCode).toBe(1);
    } finally {
      process.off('SIGINT', heard);
      exit.mockRestore();
    }
  });

  it('turns raw mode off on exit and on SIGTERM while a choice is open, and stops listening after (WSK-06)', async () => {
    const exits = process.listenerCount('exit');
    const terms = process.listenerCount('SIGTERM');
    const other = jest.fn();
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    process.on('SIGTERM', other);
    try {
      const io = nodeIo();
      void io.ask('Pick ', { keys: ['y'] });
      await tick();
      expect(process.listenerCount('exit')).toBe(exits + 1);
      expect(process.listenerCount('SIGTERM')).toBe(terms + 2);
      process.emit('SIGTERM');
      expect(input.setRawMode).toHaveBeenLastCalledWith(false);
      // Another listener (the run) handles the stop, so the trap does not exit by itself.
      expect(exit).not.toHaveBeenCalled();
      expect(other).toHaveBeenCalledTimes(1);

      expect(process.listenerCount('exit')).toBe(exits);
      expect(process.listenerCount('SIGTERM')).toBe(terms + 1);

      // The exit listener itself (emitting 'exit' would reach the listeners of the test runner too).
      const before = process.listeners('exit');
      const second = nodeIo();
      void second.ask('Again ', { keys: ['y'] });
      await tick();
      const added = process.listeners('exit').filter((listener) => !before.includes(listener));
      expect(added).toHaveLength(1);
      expect(input.setRawMode).toHaveBeenLastCalledWith(true);
      (added[0] as (code: number) => void)(0);
      expect(input.setRawMode).toHaveBeenLastCalledWith(false);
      expect(process.listenerCount('exit')).toBe(exits);
    } finally {
      process.off('SIGTERM', other);
      exit.mockRestore();
    }
  });

  it('SIGTERM at an open choice with no other listener restores the terminal and exits 143 (WSK-06)', async () => {
    const saved = process.listeners('SIGTERM');
    process.removeAllListeners('SIGTERM');
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    try {
      const io = nodeIo();
      void io.ask('App [1-2] ', { keys: ['1', '2'], enter: '' });
      await tick();
      expect(input.setRawMode).toHaveBeenLastCalledWith(true);
      process.emit('SIGTERM');
      expect(input.setRawMode).toHaveBeenLastCalledWith(false);
      expect(exit).toHaveBeenCalledWith(143);
      expect(process.listenerCount('SIGTERM')).toBe(0);
    } finally {
      exit.mockRestore();
      process.removeAllListeners('SIGTERM');
      for (const listener of saved) process.on('SIGTERM', listener);
    }
  });

  it('an outside SIGINT at an open choice with no other listener exits 130 (WSK-06)', async () => {
    const saved = process.listeners('SIGINT');
    process.removeAllListeners('SIGINT');
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    try {
      const io = nodeIo();
      void io.confirm('Continue without git?', { defaultYes: false });
      await tick();
      process.emit('SIGINT');
      expect(input.setRawMode).toHaveBeenLastCalledWith(false);
      expect(exit).toHaveBeenCalledWith(130);
    } finally {
      exit.mockRestore();
      process.removeAllListeners('SIGINT');
      for (const listener of saved) process.on('SIGINT', listener);
    }
  });

  it('SIGTERM at an open choice that another listener hears drops the question, pauses the input and leaves 143 as the exit code (WSK-06)', async () => {
    const other = jest.fn();
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    process.on('SIGTERM', other);
    process.exitCode = undefined;
    try {
      const io = nodeIo();
      void io.confirm('Continue without git?', { defaultYes: false });
      await tick();
      input.pause.mockClear();
      process.emit('SIGTERM');
      expect(other).toHaveBeenCalledTimes(1);
      expect(exit).not.toHaveBeenCalled();
      expect(input.pause).toHaveBeenCalled();
      expect(process.exitCode).toBe(143);
    } finally {
      process.off('SIGTERM', other);
      exit.mockRestore();
    }
  });

  it('a stop signal keeps an exit code the run already set (WSK-06)', async () => {
    const other = jest.fn();
    const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    process.on('SIGTERM', other);
    process.exitCode = 1;
    try {
      const io = nodeIo();
      void io.ask('Pick ', { keys: ['y'] });
      await tick();
      process.emit('SIGTERM');
      expect(process.exitCode).toBe(1);
    } finally {
      process.off('SIGTERM', other);
      exit.mockRestore();
    }
  });

  it('without a terminal reads a line and never turns raw mode on (WSK-08)', async () => {
    input.isTTY = false;
    const io = nodeIo();
    const answer = io.confirm('Continue without git?', { defaultYes: false });
    input.emit('data', 'y\n');
    await expect(answer).resolves.toBe('yes');
    expect(input.setRawMode).not.toHaveBeenCalled();
  });
});
