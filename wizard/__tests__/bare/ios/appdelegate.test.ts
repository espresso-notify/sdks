import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { languageOf, mask, planAppDelegate } from '../../../src/bare/ios/appdelegate';
import { nodeEngineIo } from '../../../src/engine/io';
import { findBlocks } from '../../../src/engine/marks';
import { removeBlocks } from '../../../src/engine/markers';
import { applySplices, diffFromSplices, type EditResult } from '../../../src/engine/splice';
import { undo, type UndoIo } from '../../../src/engine/undo';
import { RN_APP, addedLines, onlyAddsLines, rnFixture, type RnVersion } from '../../helpers/rn';
import { VARIANT_NAMES, variantOf } from '../../helpers/variants';

const GUARD = '    if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {';
const onMac = process.platform === 'darwin';
const swiftFile = `ios/${RN_APP}/AppDelegate.swift`;
const mmFile = `ios/${RN_APP}/AppDelegate.mm`;

function edit(result: EditResult, before: string): string {
  if (result.kind !== 'edit') throw new Error(`not an edit: ${result.kind} ${'why' in result ? result.why : ''}`);
  return applySplices(Buffer.from(before), result.splices).toString('utf8');
}

function swiftParses(text: string): void {
  const dir = mkdtempSync(path.join(tmpdir(), 'wizard-swift-'));
  try {
    const file = path.join(dir, 'AppDelegate.swift');
    writeFileSync(file, text);
    execFileSync('swiftc', ['-parse', file], { stdio: 'pipe' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const shape = (versions: RnVersion[], file: string): [RnVersion, string][] => versions.map((v) => [v, rnFixture(v, `ios/${RN_APP}/${path.basename(file)}`)]);

describe('form A: a Swift block body that ends with return true (0.79.7, 0.80.3, 0.87.1) (SW2-05.6)', () => {
  describe.each(shape(['0.79.7', '0.80.3', '0.87.1'], swiftFile))('template %s', (_version, before) => {
    it('imports FirebaseCore after the last import and starts Firebase, guarded, as the first statement of didFinishLaunchingWithOptions', () => {
      const after = edit(planAppDelegate(before, swiftFile), before);
      const added = addedLines(before, after);
      expect(added).toHaveLength(8);
      expect(added[0]).toMatch(/^\/\/ @espresso-notify begin appdelegate-import sha:[0-9a-f]{12}$/);
      expect(added.slice(1, 3)).toEqual(['import FirebaseCore', '// @espresso-notify end appdelegate-import']);
      expect(added[3]).toMatch(/^ {4}\/\/ @espresso-notify begin appdelegate-firebase sha:[0-9a-f]{12}$/);
      expect(added.slice(4)).toEqual([GUARD.slice(0), '      FirebaseApp.configure()', '    }', '    // @espresso-notify end appdelegate-firebase']);
      const lines = after.split('\n');
      expect(lines[lines.indexOf('import ReactAppDependencyProvider') + 1]).toContain('begin appdelegate-import');
      const end = lines.findIndex((line) => line.includes('end appdelegate-firebase'));
      expect(lines[end + 1]).toBe('    let delegate = ReactNativeDelegate()');
      expect(lines[end - 4]).toMatch(/begin appdelegate-firebase/);
      expect(lines[end - 5]).toContain(') -> Bool {');
    });

    it('the diff has only added lines', () => {
      const result = planAppDelegate(before, swiftFile);
      if (result.kind !== 'edit') throw new Error('expected an edit');
      const changed = diffFromSplices(swiftFile, Buffer.from(before), result.splices).split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
      expect(changed).toHaveLength(8);
      expect(changed.every((l) => l.startsWith('+'))).toBe(true);
      expect(onlyAddsLines(before, edit(result, before))).toBe(true);
    });

    it('a second run is "already"', () => {
      expect(planAppDelegate(edit(planAppDelegate(before, swiftFile), before), swiftFile)).toEqual({ kind: 'already', why: expect.stringContaining('already starts Firebase') });
    });

    (onMac ? it : it.skip)('on macOS swiftc -parse reads the result', () => {
      swiftParses(before);
      swiftParses(edit(planAppDelegate(before, swiftFile), before));
    });
  });
});

describe('form B: a Swift body of one expression with no return (0.88.0) (SW2-05.6)', () => {
  const before = rnFixture('0.88.0', `ios/${RN_APP}/AppDelegate.swift`);

  it('adds a method application(_:willFinishLaunchingWithOptions:) with the guard and leaves the line "true" as it is', () => {
    const after = edit(planAppDelegate(before, swiftFile), before);
    expect(onlyAddsLines(before, after)).toBe(true);
    expect(after).toContain(') -> Bool {\n    true\n  }');
    const lines = after.split('\n');
    const begin = lines.findIndex((line) => line.includes('begin appdelegate-firebase'));
    expect(lines.slice(begin, begin + 14)).toEqual([
      expect.stringMatching(/^ {2}\/\/ @espresso-notify begin appdelegate-firebase sha:[0-9a-f]{12}$/),
      '',
      '  var window: UIWindow?',
      '',
      '  func application(',
      '    _ application: UIApplication,',
      '    willFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil',
      '  ) -> Bool {',
      '    if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {',
      '      FirebaseApp.configure()',
      '    }',
      '    return true',
      '  }',
      '  // @espresso-notify end appdelegate-firebase',
    ]);
    expect(lines[lines.indexOf('import UIKit') + 1]).toContain('begin appdelegate-import');
    expect(lines[lines.length - 3]).toBe('  // @espresso-notify end appdelegate-firebase');
  });

  it('a second run is "already"', () => {
    expect(planAppDelegate(edit(planAppDelegate(before, swiftFile), before), swiftFile).kind).toBe('already');
  });

  it('a delegate that already has a window property keeps it and gets no second one', () => {
    const withWindow = before.replace('class AppDelegate: UIResponder, UIApplicationDelegate {\n', 'class AppDelegate: UIResponder, UIApplicationDelegate {\n  var window: UIWindow?\n\n');
    expect(withWindow).not.toBe(before);
    const after = edit(planAppDelegate(withWindow, swiftFile), withWindow);
    expect(after.match(/var window: UIWindow\?/g)).toHaveLength(1);
    expect(after).toContain('willFinishLaunchingWithOptions');
  });

  it('--undo takes out the window property with the rest of the block', () => {
    const after = edit(planAppDelegate(before, swiftFile), before);
    expect(after).toContain('var window: UIWindow?');
    const { blocks } = findBlocks(after, '//');
    expect(applySplices(Buffer.from(after), removeBlocks(after, blocks).splices).equals(Buffer.from(before))).toBe(true);
  });

  (onMac ? it : it.skip)('on macOS swiftc -parse reads the result', () => {
    swiftParses(edit(planAppDelegate(before, swiftFile), before));
  });
});

describe('Objective-C++ (0.76.9) (SW2-05.6)', () => {
  const before = rnFixture('0.76.9', `ios/${RN_APP}/AppDelegate.mm`);

  it('imports Firebase after the last #import and starts it, guarded, before the first statement of the method', () => {
    const after = edit(planAppDelegate(before, mmFile), before);
    const added = addedLines(before, after);
    expect(added.map((line) => line.replace(/ sha:[0-9a-f]{12}/, ''))).toEqual([
      '// @espresso-notify begin appdelegate-import',
      '#import <Firebase.h>',
      '// @espresso-notify end appdelegate-import',
      '  // @espresso-notify begin appdelegate-firebase',
      '  if ([[NSBundle mainBundle] pathForResource:@"GoogleService-Info" ofType:@"plist"]) {',
      '    [FIRApp configure];',
      '  }',
      '  // @espresso-notify end appdelegate-firebase',
    ]);
    const lines = after.split('\n');
    expect(lines[lines.indexOf('#import <React/RCTBundleURLProvider.h>') + 1]).toContain('begin appdelegate-import');
    const end = lines.findIndex((line) => line.includes('end appdelegate-firebase'));
    expect(lines[end + 1]).toBe('  self.moduleName = @"HelloWorld";');
    expect(lines[end - 5]).toBe('{');
    expect(onlyAddsLines(before, after)).toBe(true);
  });

  it('a second run is "already"', () => {
    expect(planAppDelegate(edit(planAppDelegate(before, mmFile), before), mmFile).kind).toBe('already');
  });

  it('an import of Firebase that is there (in any of its forms) is not added again', () => {
    for (const present of ['#import <Firebase.h>', '#import "Firebase.h"', '#import <FirebaseCore/FirebaseCore.h>', '@import Firebase;']) {
      const text = before.replace('#import "AppDelegate.h"', `#import "AppDelegate.h"\n${present}`);
      const after = edit(planAppDelegate(text, mmFile), text);
      expect(after).not.toContain('begin appdelegate-import');
      expect(after).toContain('begin appdelegate-firebase');
    }
  });
});

describe('what the file already has, and what it is not (SW2-05.6, .8)', () => {
  const swift = rnFixture('0.79.7', `ios/${RN_APP}/AppDelegate.swift`);

  it('a configure call that is there counts as done, and one without the guard says why that is a risk', () => {
    const plain = swift.replace('    let delegate = ReactNativeDelegate()', '    FirebaseApp.configure()\n    let delegate = ReactNativeDelegate()');
    const result = planAppDelegate(plain, swiftFile);
    expect(result.kind).toBe('already');
    if (result.kind === 'already') expect(result.why).toContain('without checking that GoogleService-Info.plist is in the app');
    const guarded = swift.replace('    let delegate = ReactNativeDelegate()', '    if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {\n      FirebaseApp.configure()\n    }\n    let delegate = ReactNativeDelegate()');
    const ok = planAppDelegate(guarded, swiftFile);
    expect(ok.kind === 'already' && ok.why).not.toContain('without checking');
  });

  it('a configure call inside a comment or a string is not a call', () => {
    const text = swift.replace('    let delegate = ReactNativeDelegate()', '    // FirebaseApp.configure()\n    /* FirebaseApp.configure() */\n    let note = "FirebaseApp.configure()"\n    let delegate = ReactNativeDelegate()');
    expect(planAppDelegate(text, swiftFile).kind).toBe('edit');
  });

  it('a block of the wizard that the person changed is not touched: a changed guard still counts as the call', () => {
    const after = edit(planAppDelegate(swift, swiftFile), swift).replace('FirebaseApp.configure()', 'FirebaseApp.configure() // mine');
    expect(planAppDelegate(after, swiftFile)).toEqual({ kind: 'already', why: expect.any(String) });
  });

  it('an import block the person changed is a step for the person, and nothing is rewritten', () => {
    const after = edit(planAppDelegate(swift, swiftFile), swift);
    const { blocks } = findBlocks(after, '//');
    const withoutGuard = applySplices(Buffer.from(after), removeBlocks(after, blocks.filter((block) => block.tag === 'appdelegate-firebase')).splices).toString('utf8');
    const changed = withoutGuard.replace('import FirebaseCore', 'import SomethingElse');
    const again = planAppDelegate(changed, swiftFile);
    expect(again.kind).toBe('manual');
    if (again.kind === 'manual') {
      expect(again.why).toContain('was edited after the wizard wrote it');
      expect(again.snippet).toContain('FirebaseApp.configure()');
    }
    expect('splices' in again).toBe(false);
  });

  it.each([
    ['no didFinishLaunchingWithOptions', swift.replace(/didFinishLaunchingWithOptions/g, 'didFinishSomething')],
    ['the method only in a comment', swift.replace(/\n {2}func application\([\s\S]*?\n {2}}\n/, '\n  // func application(didFinishLaunchingWithOptions)\n')],
    ['code on the line of the brace', swift.replace(') -> Bool {\n', ') -> Bool { let x = 1\n')],
    ['an empty body', swift.replace(/\) -> Bool \{[\s\S]*?\n {2}}\n/, ') -> Bool {\n  }\n')],
    ['a body with several lines and no return', swift.replace('    return true\n', '    print("x")\n')],
    ['braces that do not pair up', swift.slice(0, swift.indexOf('    return true'))],
    ['no import', swift.replace(/^import .*\n/gm, '')],
  ])('%s is a step for the person with the lines to add, and no bytes', (_name, text) => {
    const result = planAppDelegate(text, swiftFile);
    expect(result.kind).toBe('manual');
    if (result.kind === 'manual') {
      expect(result.file).toBe(swiftFile);
      expect(result.snippet).toContain('FirebaseApp.configure()');
      expect(result.snippet).toContain('import FirebaseCore');
    }
    expect('splices' in result).toBe(false);
  });

  it('an Objective-C++ file with no method is a step with the Objective-C lines', () => {
    const result = planAppDelegate('#import "AppDelegate.h"\n@implementation AppDelegate\n@end\n', mmFile);
    expect(result.kind).toBe('manual');
    if (result.kind === 'manual') expect(result.snippet).toContain('[FIRApp configure];');
  });

  it('a file that is not Swift or Objective-C is a step for the person', () => {
    expect(planAppDelegate('anything', 'ios/App/AppDelegate.kt').kind).toBe('manual');
    expect(languageOf('AppDelegate.swift')).toBe('swift');
    expect(languageOf('AppDelegate.mm')).toBe('objc');
    expect(languageOf('AppDelegate.m')).toBe('objc');
    expect(languageOf('AppDelegate.h')).toBeNull();
  });

  it('mask() blanks comments, strings and characters and keeps the length and the line breaks', () => {
    const swiftText = 'let a = "x { y" // } c\n/* { /* nested { */ } */ let b = """\n{\n"""\nlet c = 1\n';
    const masked = mask(swiftText, 'swift');
    expect(masked).toHaveLength(swiftText.length);
    expect(masked.split('\n')).toHaveLength(swiftText.split('\n').length);
    expect(masked).not.toMatch(/[{}]/);
    expect(masked).toContain('let c = 1');
    const objc = mask("char c = '{'; NSString *s = @\"}\"; // {\n", 'objc');
    expect(objc).not.toMatch(/[{}]/);
  });
});

describe.each([
  ['0.79.7', swiftFile],
  ['0.80.3', swiftFile],
  ['0.87.1', swiftFile],
  ['0.88.0', swiftFile],
  ['0.76.9', mmFile],
] as const)('undo and variants on %s', (version, file) => {
  const before = rnFixture(version, `ios/${RN_APP}/${path.basename(file)}`);

  it.each(['plain', ...VARIANT_NAMES] as const)('variant %s: removeBlocks gives back the bytes of the app delegate', (name) => {
    const text = variantOf(before, name);
    const after = edit(planAppDelegate(text, file), text);
    const { blocks, malformed } = findBlocks(after, '//');
    expect(malformed).toEqual([]);
    expect(blocks.map((block) => block.tag).sort()).toEqual(['appdelegate-firebase', 'appdelegate-import']);
    expect(applySplices(Buffer.from(after), removeBlocks(after, blocks).splices).equals(Buffer.from(text))).toBe(true);
    if (name === 'crlf') expect(after.replace(/\r\n/g, '')).not.toContain('\n');
    expect(planAppDelegate(after, file).kind).toBe('already');
  });

  describe('through undo()', () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(path.join(tmpdir(), 'wizard-appdelegate-'));
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it('the file is back byte for byte', async () => {
      const target = path.join(dir, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, edit(planAppDelegate(before, file), before));
      const io: UndoIo = { ...nodeEngineIo(), cwd: dir, isTTY: false, out: () => undefined, err: () => undefined, confirm: async () => 'no' };
      expect(await undo(io, { yes: true, dryRun: false })).toBe(0);
      expect(readFileSync(target, 'utf8')).toBe(before);
    });
  });
});
