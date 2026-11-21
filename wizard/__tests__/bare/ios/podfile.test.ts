import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { offerPodInstall, planPodfile, podCommand, type PodsIo } from '../../../src/bare/ios/podfile';
import { nodeEngineIo } from '../../../src/engine/io';
import { MARK_TEXT } from '../../../src/engine/insert';
import { markHash, stripMarkLines } from '../../../src/engine/marks';
import { ownedIn, undoOwned } from '../../helpers/owned';
import { applySplices, diffFromSplices, type EditResult } from '../../../src/engine/splice';
import { undo, type UndoIo } from '../../../src/engine/undo';
import type { ChildLike, SpawnFn, SpawnOptions } from '../../../src/spawn';
import { memfs } from '../../helpers/memfs';
import { RN_IOS_FOUR, RN_VERSIONS, addedLines, onlyAddsLines, rnFixture } from '../../helpers/rn';
import { VARIANT_NAMES, variantOf } from '../../helpers/variants';

const FILE = 'ios/Podfile';
const LINE = 'use_frameworks! :linkage => :dynamic';

function edit(result: EditResult, before: string): string {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind} ${'why' in result ? result.why : ''}`);
  return applySplices(Buffer.from(before), result.splices).toString('utf8');
}

/** A small Podfile of the template form, with the stock block replaced by `middle`. */
const podfileWith = (middle: string, target = "target 'MyApp' do"): string => `platform :ios, min_ios_version_supported
prepare_react_native_project!

${middle}${target}
  config = use_native_modules!

  use_react_native!(
    :path => config[:reactNativePath]
  )
end
`;

describe.each(RN_VERSIONS)('Podfile of the template %s (SW2-05.5, SW2-06.1)', (version) => {
  const before = rnFixture(version, FILE);

  it('with React Native Firebase 26 the line goes inside the app target, before use_react_native!, after the stock block, with no marker comment', () => {
    const after = edit(planPodfile(before, FILE, 26), before);
    const added = addedLines(before, after);
    expect(added).toEqual([`  ${LINE}`]);
    expect(MARK_TEXT.test(after)).toBe(false);
    const lines = after.split('\n');
    const target = lines.findIndex((line) => /^target 'HelloWorld' do$/.test(line));
    const at = lines.indexOf(`  ${LINE}`);
    expect(at).toBeGreaterThan(target);
    expect(lines[at + 1]).toBe('  use_react_native!(');
    expect(lines.findIndex((line) => line.includes("linkage = ENV['USE_FRAMEWORKS']"))).toBeLessThan(target);
    expect(after).toContain("use_frameworks! :linkage => linkage.to_sym"); // the stock block is as it was
  });

  it('the diff only adds lines', () => {
    const result = planPodfile(before, FILE, 26);
    if (result.kind !== 'edit') throw new Error('expected an edit');
    const changed = diffFromSplices(FILE, Buffer.from(before), result.splices).split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
    expect(changed).toHaveLength(1);
    expect(changed.every((l) => l.startsWith('+'))).toBe(true);
    expect(onlyAddsLines(before, edit(result, before))).toBe(true);
  });

  it('with React Native Firebase 25 there is no edit', () => {
    const result = planPodfile(before, FILE, 25);
    expect(result.kind).toBe('already');
    expect('splices' in result).toBe(false);
  });

  it('a second run is "already"', () => {
    const after = edit(planPodfile(before, FILE, 26), before);
    expect(planPodfile(after, FILE, 26)).toMatchObject({ kind: 'already' });
  });

  it.each(['plain', ...VARIANT_NAMES] as const)('undo, variant %s: the line, recognised from the code (generic), comes out and gives back the bytes of the Podfile', (name) => {
    const text = variantOf(before, name);
    const after = edit(planPodfile(text, FILE, 26), text);
    expect(ownedIn(FILE, after).map((o) => `${o.id}:${o.class}`)).toEqual(['podfile-frameworks:generic']);
    expect(Buffer.from(undoOwned(after, FILE)).equals(Buffer.from(text))).toBe(true);
    if (name === 'crlf') expect(after.replace(/\r\n/g, '')).not.toContain('\n');
  });
});

describe('a Podfile of 0.2.0 (WNM-15)', () => {
  it('reads the line between the marks as done; only the mark lines go', () => {
    const body = `  ${LINE}`;
    const old = podfileWith('').replace('  use_react_native!(', `  # @espresso-notify begin podfile-frameworks sha:${markHash(body)}\n${body}\n  # @espresso-notify end podfile-frameworks\n  use_react_native!(`);
    expect(planPodfile(old, FILE, 26).kind).toBe('already');
    expect(applySplices(Buffer.from(old), stripMarkLines(old).splices).toString('utf8')).toBe(podfileWith('').replace('  use_react_native!(', `${body}\n  use_react_native!(`));
  });
});

describe('what a Podfile may already have (SW2-05.5, .8)', () => {
  it.each([
    ['bare use_frameworks!', 'use_frameworks!\n'],
    ['use_frameworks! :linkage => :dynamic', `${LINE}\n`],
    ['use_frameworks! linkage: :dynamic', 'use_frameworks! linkage: :dynamic\n'],
    ['use_frameworks! with a quoted dynamic', "use_frameworks! :linkage => 'dynamic'\n"],
    ['dynamic frameworks inside the target', ''],
  ])('%s counts as "already"', (_name, middle) => {
    const text = _name.includes('inside') ? podfileWith('', "target 'MyApp' do\n  use_frameworks! :linkage => :dynamic") : podfileWith(middle);
    expect(planPodfile(text, FILE, 26).kind).toBe('already');
  });

  it('a use_frameworks! that is commented out does not count', () => {
    expect(planPodfile(podfileWith(`# ${LINE}\n`), FILE, 26).kind).toBe('edit');
  });

  it.each([
    ['static linkage', 'use_frameworks! :linkage => :static\n', /static linkage/],
    ['a linkage that is not a literal', 'use_frameworks! :linkage => ENV_LINKAGE\n', /linkage the wizard cannot read/],
    ['ENV[USE_FRAMEWORKS] used another way', "use_frameworks! if ENV['USE_FRAMEWORKS'] == 'static'\n", /USE_FRAMEWORKS/],
  ])('%s is a step for the person with the exact line, and no bytes', (_name, middle, why) => {
    const result = planPodfile(podfileWith(middle), FILE, 26);
    expect(result.kind).toBe('manual');
    if (result.kind === 'manual') {
      expect(result.why).toMatch(why);
      expect(result.snippet).toBe(LINE);
      expect(result.file).toBe(FILE);
    }
  });

  it.each([
    ['no target', 'platform :ios, 1\nuse_react_native!\n'],
    ['two top-level targets', `${podfileWith('')}\ntarget 'Other' do\n  use_react_native!\nend\n`],
    ['no use_react_native! in the target', "target 'MyApp' do\n  pod 'X'\nend\n"],
  ])('%s is a step for the person', (_name, text) => {
    const result = planPodfile(text, FILE, 26);
    expect(result.kind).toBe('manual');
    if (result.kind === 'manual') expect(result.snippet).toBe(LINE);
  });

  it('a nested test target (the template of 0.76) is not a second app target', () => {
    const text = rnFixture('0.76.9', FILE);
    expect(text).toContain("target 'HelloWorldTests' do");
    expect(planPodfile(text, FILE, 26).kind).toBe('edit');
  });

  it('a block of the wizard that the person changed to static is a step for the person, and nothing is rewritten', () => {
    const before = rnFixture('0.79.7', FILE);
    const after = edit(planPodfile(before, FILE, 26), before).replace(LINE, 'use_frameworks! :linkage => :static');
    const result = planPodfile(after, FILE, 26);
    expect(result.kind).toBe('manual');
    expect('splices' in result).toBe(false);
  });
});

describe('pod install (SW2-05.5, .12)', () => {
  interface Call {
    file: string;
    args: string[];
    options: SpawnOptions;
  }
  function rig(opts: { platform?: string; gemfile?: boolean; env?: Record<string, string>; exit?: number | Error; tty?: boolean; answer?: 'yes' | 'no' | 'all' } = {}) {
    const calls: Call[] = [];
    const out: string[] = [];
    const err: string[] = [];
    const asked: string[] = [];
    const spawn: SpawnFn = (file, args, options) => {
      calls.push({ file, args, options });
      const child = new EventEmitter() as EventEmitter & ChildLike;
      setImmediate(() => {
        if (opts.exit instanceof Error) child.emit('error', opts.exit);
        else child.emit('close', opts.exit ?? 0);
      });
      return child;
    };
    const io: PodsIo = {
      fs: memfs({ '/work/app/package.json': '{}', ...(opts.gemfile ? { '/work/app/Gemfile': "source 'https://rubygems.org'\n" } : {}) }),
      path: path.posix,
      platform: opts.platform ?? 'darwin',
      env: opts.env ?? {},
      spawn,
      out: (t) => void out.push(t),
      err: (t) => void err.push(t),
      isTTY: opts.tty ?? false,
      confirm: async (question) => {
        asked.push(question);
        return opts.answer ?? 'yes';
      },
    };
    return { io, calls, out, err, asked };
  }
  const input = { root: '/work/app', pods: false, yes: false };

  it('on macOS with --yes runs pod install in the ios folder, without a shell, with the terminal of the person, and asks nothing', async () => {
    const r = rig({ tty: true });
    expect(await offerPodInstall(r.io, { ...input, yes: true })).toEqual({ status: 'ran' });
    expect(r.calls).toHaveLength(1);
    expect(r.calls[0]).toMatchObject({ file: 'pod', args: ['install'], options: { cwd: '/work/app/ios', shell: false, stdio: 'inherit' } });
    expect(r.asked).toEqual([]);
  });

  it('with a Gemfile it runs bundle exec pod install', async () => {
    const r = rig({ gemfile: true });
    expect(podCommand(r.io, '/work/app').text).toBe('bundle exec pod install');
    await offerPodInstall(r.io, { ...input, pods: true });
    expect(r.calls[0]).toMatchObject({ file: 'bundle', args: ['exec', 'pod', 'install'], options: { cwd: '/work/app/ios', shell: false } });
  });

  it('--pods runs without asking even with a terminal', async () => {
    const r = rig({ tty: true });
    expect((await offerPodInstall(r.io, { ...input, pods: true })).status).toBe('ran');
    expect(r.asked).toEqual([]);
  });

  it('with a terminal and neither flag it asks (the default is yes) and runs on yes, and not on no', async () => {
    const yes = rig({ tty: true, answer: 'yes' });
    expect((await offerPodInstall(yes.io, input)).status).toBe('ran');
    expect(yes.asked).toHaveLength(1);
    expect(yes.asked[0]).toContain('pod install');
    const no = rig({ tty: true, answer: 'no' });
    expect(await offerPodInstall(no.io, input)).toEqual({ status: 'declined' });
    expect(no.calls).toEqual([]);
    expect(no.out.join('')).toContain('run in ios/: pod install');
  });

  it('without a terminal and without a flag it does not run and says the command; no step is counted', async () => {
    const r = rig();
    expect(await offerPodInstall(r.io, input)).toEqual({ status: 'declined' });
    expect(r.calls).toEqual([]);
  });

  it('a pod install that fails, or cannot start, is a manual step with the command', async () => {
    for (const exit of [1, new Error('spawn pod ENOENT')]) {
      const r = rig({ exit });
      const outcome = await offerPodInstall(r.io, { ...input, pods: true });
      expect(outcome.status).toBe('failed');
      expect(outcome.manual).toEqual({ id: 'pod-install', label: 'ios/Podfile.lock', line: 'Run in ios/: pod install' });
      expect(r.err.join('')).toContain('did not finish');
    }
  });

  it.each(['linux', 'win32', 'freebsd'])('on %s it only prints the command and counts nothing', async (platform) => {
    const r = rig({ platform });
    const outcome = await offerPodInstall(r.io, { ...input, pods: true, yes: true });
    expect(outcome).toEqual({ status: 'not-macos' });
    expect(outcome.manual).toBeUndefined();
    expect(r.calls).toEqual([]);
    expect(r.out.join('')).toContain('On a Mac, run in ios/: pod install');
  });

  it.each(['static', 'STATIC', ' static '])('USE_FRAMEWORKS=%s in the environment stops the run, says why and counts a manual step (SW2-05.12)', async (value) => {
    const r = rig({ env: { USE_FRAMEWORKS: value }, gemfile: true });
    const outcome = await offerPodInstall(r.io, { ...input, pods: true });
    expect(outcome.status).toBe('blocked');
    expect(outcome.manual?.line).toBe('Unset USE_FRAMEWORKS, then run in ios/: bundle exec pod install');
    expect(r.calls).toEqual([]);
    expect(r.err.join('')).toContain('React Native Firebase needs dynamic frameworks');
  });

  it('USE_FRAMEWORKS=dynamic does not stop it', async () => {
    const r = rig({ env: { USE_FRAMEWORKS: 'dynamic' } });
    expect((await offerPodInstall(r.io, { ...input, pods: true })).status).toBe('ran');
  });
});

describe('undo leaves Podfile.lock and Pods alone (SW2-06.7)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'wizard-podfile-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it.each(RN_IOS_FOUR)('%s: the Podfile is back as it was (on a yes), and the lock file and the Pods folder keep their bytes', async (version) => {
    const before = rnFixture(version, FILE);
    mkdirSync(path.join(dir, 'ios', 'Pods'), { recursive: true });
    writeFileSync(path.join(dir, 'ios', 'Podfile'), edit(planPodfile(before, FILE, 26), before));
    writeFileSync(path.join(dir, 'ios', 'Podfile.lock'), 'PODS:\n  - Firebase (11.0.0)\n# espresso-notify nothing\n');
    writeFileSync(path.join(dir, 'ios', 'Pods', 'Manifest.lock'), '# @espresso-notify begin pods-x sha:000000000000\nx\n# @espresso-notify end pods-x\n');
    // The line is generic (a person writes it too): it goes on a yes to its question (NEEDS_OWNER-1, option B).
    const io: UndoIo = { ...nodeEngineIo(), cwd: dir, isTTY: true, out: () => undefined, err: () => undefined, confirm: async () => 'yes' };
    expect(await undo(io, { yes: false, dryRun: false })).toBe(0);
    expect(readFileSync(path.join(dir, 'ios', 'Podfile'), 'utf8')).toBe(before);
    expect(readFileSync(path.join(dir, 'ios', 'Podfile.lock'), 'utf8')).toBe('PODS:\n  - Firebase (11.0.0)\n# espresso-notify nothing\n');
    expect(readFileSync(path.join(dir, 'ios', 'Pods', 'Manifest.lock'), 'utf8')).toContain('begin pods-x');
  });
});

describe('the Podfile line at --undo --yes (WNM-10, NEEDS_OWNER-1 option B)', () => {
  it('is generic: left, listed with the line to remove by hand, exit 2', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'wizard-podfile-yes-'));
    try {
      const before = rnFixture('0.87.1', FILE);
      mkdirSync(path.join(dir, 'ios'), { recursive: true });
      const after = edit(planPodfile(before, FILE, 26), before);
      writeFileSync(path.join(dir, 'ios', 'Podfile'), after);
      const out: string[] = [];
      const io: UndoIo = { ...nodeEngineIo(), cwd: dir, isTTY: false, out: (t) => void out.push(t), err: (t) => void out.push(t), confirm: async () => 'no' };
      expect(await undo(io, { yes: true, dryRun: false })).toBe(2);
      expect(readFileSync(path.join(dir, 'ios', 'Podfile'), 'utf8')).toBe(after);
      expect(out.join('')).toContain(`remove this line by hand: ${LINE}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
