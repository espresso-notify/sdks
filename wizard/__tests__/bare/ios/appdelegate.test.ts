import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { languageOf, mask, planAppDelegate } from '../../../src/bare/ios/appdelegate';
import { nodeEngineIo } from '../../../src/engine/io';
import { MARK_TEXT } from '../../../src/engine/insert';
import { markHash, stripMarkLines } from '../../../src/engine/marks';
import { ownedIn, undoOwned } from '../../helpers/owned';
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
      expect(added).toEqual(['import FirebaseCore', GUARD, '      FirebaseApp.configure()', '    }']);
      expect(MARK_TEXT.test(after)).toBe(false);
      const lines = after.split('\n');
      expect(lines[lines.indexOf('import ReactAppDependencyProvider') + 1]).toBe('import FirebaseCore');
      const start = lines.indexOf(GUARD);
      expect(lines[start + 3]).toBe('    let delegate = ReactNativeDelegate()');
      expect(lines[start - 1]).toContain(') -> Bool {');
    });

    it('the diff has only added lines', () => {
      const result = planAppDelegate(before, swiftFile);
      if (result.kind !== 'edit') throw new Error('expected an edit');
      const changed = diffFromSplices(swiftFile, Buffer.from(before), result.splices).split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
      expect(changed).toHaveLength(4);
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
    const begin = lines.indexOf('  var window: UIWindow?') - 1;
    expect(lines.slice(begin, begin + 12)).toEqual([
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
    ]);
    expect(lines[lines.indexOf('import UIKit') + 1]).toBe('import FirebaseCore');
    expect(MARK_TEXT.test(after)).toBe(false);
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

  it('--undo takes out the window property with the rest of the method (one distinctive edit) and the import (generic)', () => {
    const after = edit(planAppDelegate(before, swiftFile), before);
    expect(after).toContain('var window: UIWindow?');
    expect(ownedIn(swiftFile, after).map((o) => `${o.id}:${o.class}`).sort()).toEqual(['appdelegate-firebase:distinctive', 'appdelegate-import:generic']);
    expect(undoOwned(after, swiftFile)).toBe(before);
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
    expect(added).toEqual([
      '#import <Firebase.h>',
      '  if ([[NSBundle mainBundle] pathForResource:@"GoogleService-Info" ofType:@"plist"]) {',
      '    [FIRApp configure];',
      '  }',
    ]);
    const lines = after.split('\n');
    expect(lines[lines.indexOf('#import <React/RCTBundleURLProvider.h>') + 1]).toBe('#import <Firebase.h>');
    const end = lines.indexOf('    [FIRApp configure];') + 1;
    expect(lines[end + 1]).toBe('  self.moduleName = @"HelloWorld";');
    expect(lines[end - 3]).toBe('{');
    expect(onlyAddsLines(before, after)).toBe(true);
  });

  it('a second run is "already"', () => {
    expect(planAppDelegate(edit(planAppDelegate(before, mmFile), before), mmFile).kind).toBe('already');
  });

  it('an import of Firebase that is there (in any of its forms) is not added again', () => {
    for (const present of ['#import <Firebase.h>', '#import "Firebase.h"', '#import <FirebaseCore/FirebaseCore.h>', '@import Firebase;']) {
      const text = before.replace('#import "AppDelegate.h"', `#import "AppDelegate.h"\n${present}`);
      const after = edit(planAppDelegate(text, mmFile), text);
      expect(after.match(/^#import <Firebase\.h>$/gm)?.length ?? 0).toBe(present === '#import <Firebase.h>' ? 1 : 0);
      expect(after).toContain('[FIRApp configure];');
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

  it('a guard the person changed is not touched: it still counts as the call', () => {
    const after = edit(planAppDelegate(swift, swiftFile), swift).replace('FirebaseApp.configure()', 'FirebaseApp.configure() // mine');
    expect(planAppDelegate(after, swiftFile)).toEqual({ kind: 'already', why: expect.any(String) });
  });

  it('an app delegate of 0.2.0 (both blocks in marks) reads as done; only the mark lines go (WNM-15)', () => {
    const plain = edit(planAppDelegate(swift, swiftFile), swift);
    const imp = 'import FirebaseCore';
    const guard = [GUARD, '      FirebaseApp.configure()', '    }'].join('\n');
    const old = plain
      .replace(`${imp}\n`, `// @espresso-notify begin appdelegate-import sha:${markHash(imp)}\n${imp}\n// @espresso-notify end appdelegate-import\n`)
      .replace(`${guard}\n`, `    // @espresso-notify begin appdelegate-firebase sha:${markHash(guard)}\n${guard}\n    // @espresso-notify end appdelegate-firebase\n`);
    expect(old).not.toBe(plain);
    expect(planAppDelegate(old, swiftFile).kind).toBe('already');
    expect(applySplices(Buffer.from(old), stripMarkLines(old).splices).toString('utf8')).toBe(plain);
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

  it.each(['plain', ...VARIANT_NAMES] as const)('variant %s: the edits, recognised from the code, come out and give back the bytes of the app delegate', (name) => {
    const text = variantOf(before, name);
    const after = edit(planAppDelegate(text, file), text);
    expect(ownedIn(file, after).map((o) => o.id).sort()).toEqual(['appdelegate-firebase', 'appdelegate-import']);
    expect(Buffer.from(undoOwned(after, file)).equals(Buffer.from(text))).toBe(true);
    if (name === 'crlf') expect(after.replace(/\r\n/g, '')).not.toContain('\n');
    expect(planAppDelegate(after, file).kind).toBe('already');
  });

  describe('through undo()', () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(path.join(tmpdir(), 'wizard-appdelegate-'));
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it('the file is back byte for byte on a yes to the import question; with --yes only the guard goes (the import is generic)', async () => {
      const target = path.join(dir, file);
      mkdirSync(path.dirname(target), { recursive: true });
      const after = edit(planAppDelegate(before, file), before);
      writeFileSync(target, after);
      const io: UndoIo = { ...nodeEngineIo(), cwd: dir, isTTY: true, out: () => undefined, err: () => undefined, confirm: async () => 'yes' };
      expect(await undo(io, { yes: false, dryRun: false })).toBe(0);
      expect(readFileSync(target, 'utf8')).toBe(before);
      writeFileSync(target, after);
      const quiet: UndoIo = { ...io, isTTY: false, confirm: async () => 'no' };
      expect(await undo(quiet, { yes: true, dryRun: false })).toBe(2);
      const left = readFileSync(target, 'utf8');
      expect(left).not.toContain('configure');
      expect(left).toContain(file.endsWith('.mm') ? '#import <Firebase.h>' : 'import FirebaseCore');
    });
  });
});
