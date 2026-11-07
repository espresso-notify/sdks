import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** The folder of the text copies of the Expo templates. */
export const EXPO_FIXTURES = path.resolve(__dirname, '..', '..', 'fixtures', 'expo');

export type ExpoTemplate = 'default' | 'blank' | 'blank-typescript';
export type ExpoSdk = 54 | 57;
export const EXPO_SDKS: ExpoSdk[] = [54, 57];
export const EXPO_TEMPLATES: ExpoTemplate[] = ['default', 'blank', 'blank-typescript'];

/** Every file of a template fixture: relative path (with `/`) to its text. */
export function expoFixture(sdk: ExpoSdk, template: ExpoTemplate): Record<string, string> {
  const root = path.join(EXPO_FIXTURES, `sdk-${sdk}`, template);
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else files[path.relative(root, full).split(path.sep).join('/')] = readFileSync(full, 'utf8');
    }
  };
  walk(root);
  return files;
}

export type VariantName = 'crlf' | 'bom' | 'tabs' | 'no-final-newline';

/** A mechanical change of a text that keeps its content: the shapes a file of a person may have. */
export const VARIANTS: Record<VariantName, { make(text: string): string; back(text: string): string }> = {
  crlf: { make: (text) => text.replace(/\r?\n/g, '\r\n'), back: (text) => text.replace(/\r\n/g, '\n') },
  bom: { make: (text) => `﻿${text}`, back: (text) => text.replace(/^﻿/, '') },
  tabs: {
    make: (text) => text.replace(/^((?: {2})+)/gm, (spaces) => '\t'.repeat(spaces.length / 2)),
    back: (text) => text.replace(/^(\t+)/gm, (tabs) => '  '.repeat(tabs.length)),
  },
  'no-final-newline': { make: (text) => text.replace(/\r?\n$/, ''), back: (text) => `${text}\n` },
};

export const VARIANT_NAMES = Object.keys(VARIANTS) as VariantName[];

/** `text` in a variant; `'plain'` keeps it as it is. */
export function variantOf(text: string, name: VariantName | 'plain'): string {
  return name === 'plain' ? text : VARIANTS[name].make(text);
}
