import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { nodeEngineIo } from '../../src/engine/io';
import { markHash } from '../../src/engine/marks';
import { applySplices } from '../../src/engine/splice';
import { stripOldMarks } from '../../src/engine/strip-plan';
import type { Plan } from '../../src/plan';

const hook = '  usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });';
const marked = `function App() {\n  // @espresso-notify begin root-hook sha:${markHash(hook)}\n${hook}\n  // @espresso-notify end root-hook\n  return null;\n}\n`;
const clean = `function App() {\n${hook}\n  return null;\n}\n`;

// feature: platform.installer
describe('the marks of 0.2.0 in a new plan (WNM-15, WNM-16, WNM-19)', () => {
  let dir: string;
  beforeEach(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), 'strip-plan-')));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const io = nodeEngineIo();
  const result = (plan: Plan, id: string): string => {
    const item = plan.items.find((i) => i.id === id)!;
    if (item.result.kind !== 'edit') throw new Error(item.result.kind);
    return applySplices(readFileSync(item.file), item.result.splices).toString('utf8');
  };

  it('turns an item that is already done into the removal of its mark lines, the code kept', () => {
    writeFileSync(join(dir, 'App.tsx'), marked);
    const plan = stripOldMarks(io, dir, { items: [{ id: 'root-hook', file: join(dir, 'App.tsx'), result: { kind: 'already', why: 'done' } }], manual: [] });
    expect(result(plan, 'root-hook')).toBe(clean);
  });

  it('adds the removal to an edit of the same file, and to the code config the plan left out', () => {
    writeFileSync(join(dir, 'App.tsx'), marked);
    const at = Buffer.byteLength(marked);
    writeFileSync(join(dir, 'app.config.ts'), `export default {\n  plugins: [\n    // @espresso-notify begin config-plugin sha:${markHash('    "@espresso-notify/react-native",')}\n    "@espresso-notify/react-native",\n    // @espresso-notify end config-plugin\n  ],\n};\n`);
    const plan = stripOldMarks(io, dir, { items: [{ id: 'x', file: join(dir, 'App.tsx'), result: { kind: 'edit', splices: [{ start: at, end: at, text: '// end\n', why: 'w' }] } }], manual: [] });
    expect(result(plan, 'x')).toBe(`${clean}// end\n`);
    expect(result(plan, 'old-marks:app.config.ts')).toBe('export default {\n  plugins: [\n    "@espresso-notify/react-native",\n  ],\n};\n');
  });

  it('keeps a mark line that is not well formed and asks the person to check it', () => {
    writeFileSync(join(dir, 'App.tsx'), 'a\n// @espresso-notify begin root-hook sha:zz\nb\n');
    const plan = stripOldMarks(io, dir, { items: [{ id: 'root-hook', file: join(dir, 'App.tsx'), label: 'App.tsx', result: { kind: 'already', why: 'done' } }], manual: [] });
    expect(plan.items[0].result.kind).toBe('already');
    expect(plan.checks).toEqual([expect.stringMatching(/^Check App\.tsx, line 2: /)]);
  });

  it('never reads a file through a link, and leaves a plan with no marks as it was', () => {
    const outside = realpathSync(mkdtempSync(join(tmpdir(), 'strip-out-')));
    try {
      writeFileSync(join(outside, 'App.tsx'), marked);
      symlinkSync(join(outside, 'App.tsx'), join(dir, 'App.tsx'));
      mkdirSync(join(dir, 'src'));
      writeFileSync(join(dir, 'src', 'b.ts'), clean);
      const plan: Plan = { items: [{ id: 'a', file: join(dir, 'App.tsx'), result: { kind: 'already', why: 'done' } }, { id: 'b', file: join(dir, 'src', 'b.ts'), result: { kind: 'already', why: 'done' } }], manual: [] };
      stripOldMarks(io, dir, plan);
      expect(plan.items.map((i) => i.result.kind)).toEqual(['already', 'already']);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});
