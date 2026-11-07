import { exitCodeOf, HELP_TEXT, keyProblem, parseArgs, summarize, type Step, type StepStatus } from '../src/args';

describe('parseArgs (SW2-07.9)', () => {
  it.each([
    [['--dry-run'], { dryRun: true }],
    [['--yes'], { yes: true }],
    [['-y'], { yes: true }],
    [['--pods'], { pods: true }],
    [['--help'], { help: true }],
    [['-h'], { help: true }],
    [['--undo'], { undo: true }],
    [['--skip-connect'], { skipConnect: true }],
    [['--skip-code'], { skipCode: true }],
    [['--skip-native'], { skipNative: true }],
    [['--allow-dirty'], { allowDirty: true }],
    [['--allow-other-push'], { allowOtherPush: true }],
    [['--debug'], { debug: true }],
    [['--key', 'pk_live_abcd1234'], { key: 'pk_live_abcd1234' }],
    [['--key=pk_live_abcd1234'], { key: 'pk_live_abcd1234' }],
    [['--app', 'apps/mobile'], { app: 'apps/mobile' }],
    [['--mode', 'bare'], { mode: 'bare' }],
    [['--mode=expo'], { mode: 'expo' }],
    [['--pm', 'pnpm'], { pm: 'pnpm' }],
    [['--panel-url', 'https://x.example'], { panelUrl: 'https://x.example' }],
    [['--api-url=https://api.example'], { apiUrl: 'https://api.example' }],
    [['-i', 'expo'], { integration: 'expo' }],
    [['--integration', 'react-native'], { integration: 'react-native' }],
    [['--integration=expo'], { integration: 'expo' }],
  ])('reads %j', (argv, expected) => {
    const options = parseArgs(argv);
    expect(options).toMatchObject(expected);
    expect(options.error).toBeUndefined();
  });

  it('ignores a first argument "setup" and nothing else called setup', () => {
    expect(parseArgs(['setup', '--yes'])).toMatchObject({ yes: true });
    expect(parseArgs(['setup', '--yes']).error).toBeUndefined();
    expect(parseArgs(['--yes', 'setup']).error).toBe('Unknown option: setup');
  });

  it.each([
    [['--nope'], 'Unknown option: --nope'],
    [['--dry-run=1'], 'Unknown option: --dry-run=1'],
    [['--key'], '`--key` needs a value after it.'],
    [['--key', '--yes'], '`--key` needs a value after it.'],
    [['-i'], '`-i` needs a value after it.'],
    [['--mode', 'web'], '`--mode` is `expo` or `bare`.'],
    [['--pm', 'pip'], '`--pm` is `npm`, `yarn`, `pnpm` or `bun`.'],
  ])('refuses %j with a message', (argv, message) => {
    expect(parseArgs(argv).error).toBe(message);
  });

  it('lists every option and the three exit codes in --help', () => {
    const help = HELP_TEXT('0.2.0');
    for (const flag of [
      '--dry-run', '--yes', '-y', '--key', '--pods', '--help', '-h', '--undo', '--skip-connect', '--skip-code', '--skip-native',
      '--allow-dirty', '--allow-other-push', '--app', '--mode', '--pm', '--panel-url', '--api-url', '--debug', '-i, --integration',
    ]) {
      expect(help).toContain(flag);
    }
    expect(help).toMatch(/\n {2}0 {2}/);
    expect(help).toMatch(/\n {2}1 {2}/);
    expect(help).toMatch(/\n {2}2 {2}/);
  });
});

describe('keyProblem (SW2-02.11, SW2-07.7)', () => {
  it('accepts a public key', () => {
    expect(keyProblem('pk_live_xxxxxxxxxxxx')).toBeNull();
    expect(keyProblem('pk_test_abc123')).toBeNull();
  });
  it('refuses a secret key and a bad format without repeating the key', () => {
    const secret = 'sk_live_SUPERSECRETVALUE123';
    expect(keyProblem(secret)).toContain('SECRET key');
    expect(keyProblem(secret)).not.toContain('SUPERSECRETVALUE');
    const bad = 'nope_12345';
    expect(keyProblem(bad)).toBe('That is not a public key. A public key starts with pk_live_ or pk_test_.');
    expect(keyProblem(bad)).not.toContain(bad);
    expect(keyProblem('')).toBe('The key is empty.');
    expect(keyProblem(undefined)).toBe('The key is empty.');
  });
  it('is English only', () => {
    for (const text of [keyProblem('sk_x'), keyProblem('x'), HELP_TEXT('0.2.0')]) expect(text).toMatch(/^[\x00-\x7F\n]*$/);
  });
});

// A small deterministic generator, so a failure repeats.
function lcg(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}
const STATUSES: StepStatus[] = ['done', 'already', 'manual', 'failed', 'skipped'];

describe('exitCodeOf and summarize (SW2-07.1, SW2-07.2)', () => {
  it('property: any manual or failed step gives code 2, "N manual step(s) left" last, and none of the claims of success', () => {
    const random = lcg(42);
    for (let round = 0; round < 500; round += 1) {
      const steps: Step[] = Array.from({ length: 1 + Math.floor(random() * 8) }, (_, i) => ({
        id: `s${i}`,
        label: `step ${i}`,
        status: STATUSES[Math.floor(random() * STATUSES.length)],
        line: 'do this',
      }));
      const left = steps.filter((s) => s.status === 'manual' || s.status === 'failed').length;
      const { lines, code } = summarize(steps);
      const text = lines.join('\n');
      expect(code).toBe(exitCodeOf(steps));
      if (left > 0) {
        expect(code).toBe(2);
        expect(lines[lines.length - 1]).toBe(`${left} manual step(s) left`);
        expect(text).not.toMatch(/Done|Nothing to change|already set up/i);
      } else {
        expect(code).toBe(0);
        expect(text).toMatch(/^(Done\.|Nothing to change\.)$/);
      }
    }
  });

  it('says "Nothing to change" only when no step did anything, and "Done." otherwise', () => {
    expect(summarize([{ id: 'a', label: 'a', status: 'already' }, { id: 'b', label: 'b', status: 'skipped' }]).lines).toEqual(['Nothing to change.']);
    expect(summarize([{ id: 'a', label: 'a', status: 'done' }, { id: 'b', label: 'b', status: 'already' }]).lines).toEqual(['Done.']);
  });

  it('lists the exact line of each step left', () => {
    const { lines } = summarize([{ id: 'a', label: 'Podfile', status: 'manual', line: 'add use_frameworks!' }]);
    expect(lines).toEqual(['- Podfile: add use_frameworks!', '1 manual step(s) left']);
  });
});
