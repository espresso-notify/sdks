import { EventEmitter } from 'node:events';
import { allInstalled, bareInstallStep, planBareInstall, type BareInstallIo, type BareInstallPlan } from '../../src/bare/install';
import { BARE_PACKAGES, firebaseMajorFor } from '../../src/bare/versions';
import type { Manager } from '../../src/args';
import type { ChildLike, SpawnFn } from '../../src/spawn';
import { rig } from '../helpers/io';

const ROOT = '/work/app';
const SDK = '@espresso-notify/react-native';
const APP = '@react-native-firebase/app';
const MSG = '@react-native-firebase/messaging';
const KIT = 'react-native-notify-kit';
const rn = (major: number, minor: number) => ({ major, minor, version: `${major}.${minor}.0` });

function plan(manager: Manager, deps: Record<string, string> = {}, files: Record<string, string> = {}, version = rn(0, 87)): BareInstallPlan {
  const r = rig({ files });
  const result = planBareInstall({ io: r.io, root: ROOT, manager, reactNative: version, deps });
  if ('unsupported' in result) throw new Error(result.unsupported);
  return result;
}

describe('the command per package manager (SW2-05.1)', () => {
  it.each([
    ['npm', ['install', '--', SDK, `${APP}@26`, `${MSG}@26`, KIT]],
    ['yarn', ['add', SDK, `${APP}@26`, `${MSG}@26`, KIT]],
    ['pnpm', ['add', SDK, `${APP}@26`, `${MSG}@26`, KIT]],
    ['bun', ['add', SDK, `${APP}@26`, `${MSG}@26`, KIT]],
  ] as const)('%s: the exact arguments, and the command the person reads', (manager, args) => {
    const p = plan(manager);
    expect(p.tool).toBe(manager);
    expect(p.args).toEqual(args);
    expect(p.command).toBe(`${manager} ${args.join(' ')}`);
  });

  it('packages that are in package.json already are skipped', () => {
    const p = plan('yarn', { [SDK]: '^0.2.0', [KIT]: '^9.0.0' });
    expect(p.args).toEqual(['add', `${APP}@26`, `${MSG}@26`]);
    expect(p.install).toEqual([APP, MSG]);
  });

  it('with everything installed there is no command and no step', () => {
    const deps = Object.fromEntries(BARE_PACKAGES.map((name) => [name, name.startsWith('@react-native-firebase') ? '^26.0.0' : '^1.0.0']));
    const p = plan('npm', deps);
    expect(p.command).toBeNull();
    expect(allInstalled(deps)).toBe(true);
    expect(bareInstallStep(rig().io, ROOT, p)).toBeNull();
  });
});

describe('the shape of the workspace (SW2-05.1)', () => {
  const MONO = JSON.stringify({ name: 'mono', private: true, workspaces: ['apps/*'] });
  it('an app inside a workspace gets the plain command, run in its own folder', () => {
    const r = rig({ files: { '/work/package.json': MONO, '/work/pnpm-workspace.yaml': 'packages:\n  - apps/*\n', '/work/app/package.json': '{"name":"app"}' } });
    const p = planBareInstall({ io: r.io, root: ROOT, manager: 'pnpm', reactNative: rn(0, 87), deps: {} }) as BareInstallPlan;
    expect(p.args[0]).toBe('add');
    expect(p.args).not.toContain('-w');
  });
  it('pnpm: an app that is the root of its workspace needs -w', () => {
    const p = plan('pnpm', {}, { '/work/app/package.json': '{"name":"app"}', '/work/app/pnpm-workspace.yaml': 'packages:\n  - packages/*\n' });
    expect(p.args).toEqual(['add', '-w', SDK, `${APP}@26`, `${MSG}@26`, KIT]);
  });
  it('yarn 1: an app that is the root of its workspace needs -W', () => {
    const p = plan('yarn', {}, { '/work/app/package.json': MONO, '/work/app/yarn.lock': '# yarn lockfile v1\n\n' });
    expect(p.args).toEqual(['add', '-W', SDK, `${APP}@26`, `${MSG}@26`, KIT]);
  });
  it('yarn Berry: no flag, the root of the workspace is fine', () => {
    const p = plan('yarn', {}, { '/work/app/package.json': MONO, '/work/app/yarn.lock': '__metadata:\n  version: 8\n' });
    expect(p.args[1]).toBe(SDK);
  });
  it('npm and bun: no flag in a workspace root', () => {
    for (const manager of ['npm', 'bun'] as const) {
      const p = plan(manager, {}, { '/work/app/package.json': MONO });
      expect(p.args.filter((a) => a.startsWith('-') && a !== '--')).toEqual([]);
    }
  });
});

describe('the major of React Native Firebase (SW2-05.1)', () => {
  it.each([[rn(0, 79), 25], [rn(0, 80), 26], [rn(0, 87), 26], [rn(0, 88), 26], [rn(1, 0), 26]])('React Native %j installs major %i', (version, major) => {
    expect(firebaseMajorFor(version)).toBe(major);
    const p = plan('npm', {}, {}, version);
    expect(p.firebaseMajor).toBe(major);
    expect(p.specs).toContain(`${APP}@${major}`);
    expect(p.specs).toContain(`${MSG}@${major}`);
  });

  it('React Native below 0.79 is refused with the way up', () => {
    const r = rig();
    const result = planBareInstall({ io: r.io, root: ROOT, manager: 'npm', reactNative: rn(0, 76), deps: {} });
    expect(result).toEqual({ unsupported: expect.stringContaining('needs React Native 0.79 or newer') });
  });

  it('app and messaging on different majors are not changed: a step with the command that aligns them', () => {
    const p = plan('yarn', { [APP]: '^25.1.0', [MSG]: '^26.0.0' });
    expect(p.install).toEqual([SDK, KIT]);
    expect(p.args).toEqual(['add', SDK, KIT]);
    expect(p.manual).toHaveLength(1);
    expect(p.manual[0].id).toBe('firebase-majors');
    expect(p.manual[0].line).toContain(`Run: yarn add ${APP}@26 ${MSG}@26`);
  });

  it('one Firebase package on 25 with React Native 0.87 and the other missing: the wizard does not install the other on 26', () => {
    const p = plan('npm', { [APP]: '^25.0.0' });
    expect(p.install).not.toContain(MSG);
    expect(p.manual[0].line).toContain(`${MSG} is not installed`);
    expect(p.manual[0].line).toContain(`Run: npm install -- ${APP}@26 ${MSG}@26`);
  });

  it('both on 25 with React Native 0.87: left as they are, with a line to check', () => {
    const p = plan('npm', { [APP]: '^25.0.0', [MSG]: '^25.0.0' });
    expect(p.manual).toEqual([]);
    expect(p.checks).toHaveLength(2);
    expect(p.checks[0]).toContain('works with major 26');
    expect(p.install).toEqual([SDK, KIT]);
  });

  it('the installed version wins over the range of package.json', () => {
    const p = plan('npm', { [APP]: '^25.0.0', [MSG]: '^25.0.0' }, {
      '/work/app/node_modules/@react-native-firebase/app/package.json': '{"version":"26.1.0"}',
      '/work/app/node_modules/@react-native-firebase/messaging/package.json': '{"version":"26.1.0"}',
    });
    expect(p.checks).toEqual([]);
    expect(p.manual).toEqual([]);
  });
});

describe('running the install (SW2-05.1)', () => {
  interface Call { file: string; args: string[]; cwd?: string; shell: boolean }
  function runner(code: number | 'error', lines: string[] = []): { io: BareInstallIo; calls: Call[]; out: string[]; err: string[] } {
    const r = rig({ platform: 'linux' });
    return harness(r, code, lines);
  }
  function harness(r: ReturnType<typeof rig>, code: number | 'error', lines: string[]) {
    const calls: Call[] = [];
    const spawn: SpawnFn = (file, args, options) => {
      calls.push({ file, args, cwd: options.cwd, shell: options.shell });
      const child = new EventEmitter() as EventEmitter & ChildLike;
      const stdout = new EventEmitter();
      (child as { stdout: unknown }).stdout = stdout;
      (child as { stderr: unknown }).stderr = new EventEmitter();
      setImmediate(() => {
        if (code === 'error') child.emit('error', new Error('spawn npm ENOENT'));
        else {
          for (const line of lines) stdout.emit('data', Buffer.from(`${line}\n`));
          child.emit('close', code);
        }
      });
      return child;
    };
    return { io: { ...r.io, spawn }, calls, out: r.out, err: r.err };
  }

  it('runs the exact command in the folder of the app, without a shell, and reports nothing to do after', async () => {
    const h = runner(0);
    const p = plan('npm');
    const step = bareInstallStep(h.io, ROOT, p)!;
    expect(step.command).toBe(p.command);
    const outcome = await step.run();
    expect(outcome.stop).toBeUndefined();
    expect(h.calls).toEqual([{ file: 'npm', args: p.args, cwd: ROOT, shell: false }]);
  });

  it('a failed install is a stop (exit 2) with the last lines of its output and the command to run by hand', async () => {
    const h = runner(1, ['npm ERR! code ERESOLVE', 'npm ERR! peer react@"^19" from x']);
    const p = plan('npm');
    const outcome = await bareInstallStep(h.io, ROOT, p)!.run();
    expect(outcome.stop).toContain('The install did not finish');
    expect(outcome.stop).toContain(p.command!);
    const err = h.err.join('');
    expect(err).toContain('failed with exit code 1');
    expect(err).toContain('npm ERR! code ERESOLVE');
    expect(err).toContain('npm ERR! peer react@"^19" from x');
  });

  it('a program that cannot start is a stop too', async () => {
    const h = runner('error');
    const outcome = await bareInstallStep(h.io, ROOT, plan('pnpm'))!.run();
    expect(outcome.stop).toContain('The install did not finish');
    expect(h.err.join('')).toContain('could not start: spawn npm ENOENT');
  });

  it('on Windows the command goes through cmd.exe /d /s /c with constant arguments', async () => {
    const r = rig({ platform: 'win32', env: { ComSpec: 'C:\\Windows\\System32\\cmd.exe' } });
    const h = harness(r, 0, []);
    const p = plan('yarn');
    await bareInstallStep(h.io, ROOT, p)!.run();
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0].file).toBe('C:\\Windows\\System32\\cmd.exe');
    expect(h.calls[0].args).toEqual(['/d', '/s', '/c', 'yarn', ...p.args]);
    expect(h.calls[0].shell).toBe(false);
  });
});
