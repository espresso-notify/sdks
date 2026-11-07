import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { EXPO_FIXTURES, EXPO_SDKS, EXPO_TEMPLATES, expoFixture, VARIANT_NAMES, VARIANTS, variantOf } from './helpers/variants';

const lock = JSON.parse(readFileSync(path.join(EXPO_FIXTURES, 'lock.json'), 'utf8')) as {
  templates: { sdk: number; template: string; version: string; integrity: string; bytes: number; treeSha256: string }[];
};

describe('the Expo template fixtures (SW2-11.1)', () => {
  it('lock.json pins the version and the npm integrity of the six templates', () => {
    expect(lock.templates.map((entry) => `${entry.sdk}/${entry.template}`).sort()).toEqual(
      EXPO_SDKS.flatMap((sdk) => EXPO_TEMPLATES.map((template) => `${sdk}/${template}`)).sort(),
    );
    for (const entry of lock.templates) {
      expect(entry.version.startsWith(`${entry.sdk}.`)).toBe(true);
      expect(entry.integrity).toMatch(/^sha512-[A-Za-z0-9+/]{86}==$/);
    }
  });

  it('the folders are exactly what lock.json records (generate.mjs --check, offline)', () => {
    expect(() => execFileSync(process.execPath, [path.join(EXPO_FIXTURES, 'generate.mjs'), '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('holds at most 2 MB in all, with no node_modules and no binary', () => {
    expect(lock.templates.reduce((sum, entry) => sum + entry.bytes, 0)).toBeLessThanOrEqual(2 * 1024 * 1024);
    for (const sdk of EXPO_SDKS) {
      for (const template of EXPO_TEMPLATES) {
        for (const [file, text] of Object.entries(expoFixture(sdk, template))) {
          expect(file.split('/')).not.toContain('node_modules');
          expect(text.includes('\0')).toBe(false);
          expect(text.includes('�')).toBe(false);
          expect(file).toMatch(/\.(tsx?|jsx?|mjs|cjs|json|md)$|\.gitignore$/);
        }
      }
    }
  });

  it('has the files the flows look for: the layout of Expo Router, App.js or App.tsx, and tsconfig.json', () => {
    expect(Object.keys(expoFixture(54, 'default'))).toEqual(expect.arrayContaining(['app/_layout.tsx', 'app.json', 'tsconfig.json']));
    expect(Object.keys(expoFixture(57, 'default'))).toEqual(expect.arrayContaining(['src/app/_layout.tsx', 'app.json', 'tsconfig.json']));
    for (const sdk of EXPO_SDKS) {
      expect(Object.keys(expoFixture(sdk, 'blank'))).toEqual(expect.arrayContaining(['App.js', 'index.js', 'app.json']));
      expect(Object.keys(expoFixture(sdk, 'blank-typescript'))).toEqual(expect.arrayContaining(['App.tsx', 'index.ts', 'tsconfig.json', 'app.json']));
      expect(Object.keys(expoFixture(sdk, 'blank'))).not.toContain('tsconfig.json');
    }
  });

  describe('the helper of mechanical variants', () => {
    const sample = expoFixture(54, 'default')['app/_layout.tsx'];

    it('gives each variant its own shape', () => {
      expect(variantOf(sample, 'crlf')).toContain('\r\n');
      expect(variantOf(sample, 'crlf').replace(/\r\n/g, '')).not.toContain('\n');
      expect(variantOf(sample, 'bom').startsWith('﻿')).toBe(true);
      expect(variantOf(sample, 'tabs')).toMatch(/^\t/m);
      expect(variantOf(sample, 'tabs')).not.toMatch(/^ /m);
      expect(sample.endsWith('\n')).toBe(true);
      expect(variantOf(sample, 'no-final-newline').endsWith('\n')).toBe(false);
      expect(variantOf(sample, 'plain')).toBe(sample);
    });

    it.each(VARIANT_NAMES)('%s changes nothing but its own aspect, in every file of every fixture', (name) => {
      for (const sdk of EXPO_SDKS) {
        for (const template of EXPO_TEMPLATES) {
          for (const text of Object.values(expoFixture(sdk, template))) {
            if (name === 'crlf' && text.includes('\r')) continue;
            if (name === 'no-final-newline' && !text.endsWith('\n')) continue; // already without it
            expect(VARIANTS[name].back(VARIANTS[name].make(text))).toBe(text);
          }
        }
      }
    });
  });
});
