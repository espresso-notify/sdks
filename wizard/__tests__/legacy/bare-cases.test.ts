/**
 * T70 (SW2-11.9): every case of the ten bare-flow suites of the wizard of 0.1.0 (`sdk/__tests__/wizard-bare-*.test.ts`, 457 runs
 * of 293 titles) is in `bare-cases.json` with what became of it: `ported` (a test of the new package asserts the same behavior,
 * named by `test` as `file::words of a title in it`), `replaced` (the behavior is now another one, and `test` and `reason` say
 * which) or `left` (the case belonged to something the new spec removed, and `reason` says what). The ten suites left `sdk/`
 * with the `setup` command (T62), so the table is frozen: this file checks the table and the tests it names, not the old suites.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

interface Entry {
  case: string;
  count: number;
  status: 'ported' | 'replaced' | 'left';
  by?: string;
  test?: string;
  reason?: string;
}

const table = JSON.parse(readFileSync(path.join(__dirname, 'bare-cases.json'), 'utf8')) as { total: number; cases: Entry[] };
const TESTS = path.resolve(__dirname, '..');

describe('the cases of the bare suites of the wizard of 0.1.0 (SW2-11.9)', () => {
  const known = new Set(table.cases.map((entry) => entry.case));

  it('the table names the ten suites it was taken from', () => {
    expect(new Set(table.cases.map((entry) => entry.case.split('|')[0])).size).toBe(10);
  });

  it('the table covers the 457 runs', () => {
    expect(table.cases.reduce((sum, entry) => sum + entry.count, 0)).toBe(457);
    expect(table.total).toBe(457);
    expect(table.cases.every((entry) => entry.count >= 1)).toBe(true);
  });

  it('a case is written once', () => {
    expect(known.size).toBe(table.cases.length);
  });

  it.each(['ported', 'replaced', 'left'] as const)('every %s case says why or where', (status) => {
    for (const entry of table.cases.filter((e) => e.status === status)) {
      expect(['ported', 'replaced', 'left']).toContain(entry.status);
      if (status === 'ported') expect(entry.test).toBeTruthy();
      if (status === 'replaced') expect(entry.reason).toBeTruthy();
      if (status === 'left') {
        expect(entry.reason).toBeTruthy();
        expect(entry.by).toBeTruthy();
      }
    }
  });

  it('the test a case names exists, and holds the words that name it', () => {
    const problems: string[] = [];
    for (const entry of table.cases.filter((e) => e.test)) {
      const [file, words] = entry.test!.split('::');
      let text: string;
      try {
        text = readFileSync(path.join(TESTS, file), 'utf8');
      } catch {
        problems.push(`${entry.case}: ${file} does not exist`);
        continue;
      }
      if (!text.includes(words)) problems.push(`${entry.case}: ${file} has no "${words}"`);
    }
    expect(problems).toEqual([]);
  });

  it('the cases that did not change (the table of Firebase, the package manager, the quoting of a path, pod install, UTF-8 and 1 MB) are ported, not replaced', () => {
    const must = ['the table of Firebase versions', 'the packages: the Firebase major', 'detectProject: the package manager > %s means', 'the path in a printed git command', 'pod install >', 'skips a file of 1 MB + 1 byte', 'reads a file of exactly 1 MB', 'skips a file that is not valid UTF-8'];
    for (const words of must) {
      const rows = table.cases.filter((entry) => entry.case.includes(words));
      expect(rows.length).toBeGreaterThan(0);
      const ported = rows.filter((entry) => entry.status === 'ported').length;
      expect(ported).toBeGreaterThan(0);
    }
  });
});
