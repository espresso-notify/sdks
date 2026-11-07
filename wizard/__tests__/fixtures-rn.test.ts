import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { RN_FIXTURES, RN_VERSIONS, rnFixture } from './helpers/rn';

interface Entry {
  line: string;
  version: string;
  integrity: string;
  bytes: number;
  treeSha256: string;
}
const lock = JSON.parse(readFileSync(path.join(RN_FIXTURES, 'lock.json'), 'utf8')) as { templates: Entry[] };

const filesOf = (version: string): string[] => {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(path.join(dir, entry.name));
      else out.push(path.relative(path.join(RN_FIXTURES, version), path.join(dir, entry.name)).split(path.sep).join('/'));
    }
  };
  walk(path.join(RN_FIXTURES, version));
  return out;
};

describe('the React Native template fixtures (SW2-11.2)', () => {
  it('lock.json pins the version and the npm integrity of the five templates', () => {
    expect(lock.templates.map((entry) => entry.version)).toEqual([...RN_VERSIONS]);
    expect(lock.templates.map((entry) => entry.line)).toEqual(['0.76', '0.79', '0.80', '0.87', '0.88']);
    for (const entry of lock.templates) {
      expect(entry.version.startsWith(`${entry.line}.`)).toBe(true);
      expect(entry.integrity).toMatch(/^sha512-[A-Za-z0-9+/]{86}==$/);
      expect(entry.treeSha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('the folders are exactly what lock.json records (generate.mjs --check, offline)', () => {
    expect(() => execFileSync(process.execPath, [path.join(RN_FIXTURES, 'generate.mjs'), '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('holds less than 1.5 MB in all, with only text: no node_modules, binary or keystore', () => {
    expect(lock.templates.reduce((sum, entry) => sum + entry.bytes, 0)).toBeLessThan(1.5 * 1024 * 1024);
    for (const version of RN_VERSIONS) {
      for (const file of filesOf(version)) {
        expect(file.split('/')).not.toContain('node_modules');
        expect(file).toMatch(/\.(swift|mm?|h|plist|pbxproj|gradle|xml|kt|json|js|tsx)$|\/Podfile$/);
        const bytes = readFileSync(path.join(RN_FIXTURES, version, file));
        expect(bytes.includes(0)).toBe(false);
        expect(() => new TextDecoder('utf-8', { fatal: true }).decode(bytes)).not.toThrow();
      }
    }
  });

  describe('the shapes that were measured on the real templates', () => {
    it.each(['0.79.7', '0.80.3', '0.87.1'] as const)('%s: AppDelegate.swift has a block body that ends with return true', (version) => {
      const swift = rnFixture(version, 'ios/HelloWorld/AppDelegate.swift');
      expect(swift).toMatch(/didFinishLaunchingWithOptions[\s\S]*\n {4}return true\n/);
      expect(filesOf(version)).not.toContain('ios/HelloWorld/SceneDelegate.swift');
    });

    it('0.88.0: AppDelegate.swift has a one-expression body (true, no return) and the SceneDelegate.swift exists', () => {
      const swift = rnFixture('0.88.0', 'ios/HelloWorld/AppDelegate.swift');
      expect(swift).toMatch(/\) -> Bool \{\n {4}true\n {2}\}/);
      expect(swift).not.toContain('return true');
      expect(rnFixture('0.88.0', 'ios/HelloWorld/SceneDelegate.swift')).toContain('UIWindowSceneDelegate');
    });

    it('0.76.9: the app delegate is Objective-C++ (AppDelegate.mm), not Swift', () => {
      expect(filesOf('0.76.9')).toEqual(expect.arrayContaining(['ios/HelloWorld/AppDelegate.mm', 'ios/HelloWorld/AppDelegate.h']));
      expect(filesOf('0.76.9')).not.toContain('ios/HelloWorld/AppDelegate.swift');
      expect(rnFixture('0.76.9', 'ios/HelloWorld/AppDelegate.mm')).toContain('didFinishLaunchingWithOptions');
    });

    it.each(RN_VERSIONS)('%s: the Podfile calls prepare_react_native_project! and use_react_native!', (version) => {
      const podfile = rnFixture(version, 'ios/Podfile');
      expect(podfile).toContain('prepare_react_native_project!');
      expect(podfile).toContain('use_react_native!');
    });

    it.each(RN_VERSIONS)('%s: the Gradle files are Groovy and apply plugins with "apply plugin:"', (version) => {
      expect(filesOf(version)).not.toContain('android/build.gradle.kts');
      expect(rnFixture(version, 'android/build.gradle')).toMatch(/^apply plugin: "com\.facebook\.react\.rootproject"$/m);
      expect(rnFixture(version, 'android/app/build.gradle')).toMatch(/^apply plugin: "com\.android\.application"$/m);
    });

    it.each(RN_VERSIONS)('%s: Info.plist is indented with tabs', (version) => {
      const plist = rnFixture(version, 'ios/HelloWorld/Info.plist');
      expect(plist).toMatch(/^\t<key>/m);
      expect(plist).not.toMatch(/^ +</m);
      expect(plist).toContain('<key>UIRequiredDeviceCapabilities</key>');
    });

    it.each(RN_VERSIONS)('%s: the Xcode project and the manifest are there', (version) => {
      expect(rnFixture(version, 'ios/HelloWorld.xcodeproj/project.pbxproj').startsWith('// !$*UTF8*$!\n')).toBe(true);
      expect(rnFixture(version, 'android/app/src/main/AndroidManifest.xml')).toContain('<application');
    });
  });
});
