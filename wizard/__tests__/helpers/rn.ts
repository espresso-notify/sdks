import { readFileSync } from 'node:fs';
import path from 'node:path';

/** The folder of the text copies of the React Native CLI template. */
export const RN_FIXTURES = path.resolve(__dirname, '..', '..', 'fixtures', 'rn');

/** The versions of the template the tests edit, newest last. */
export const RN_VERSIONS = ['0.76.9', '0.79.7', '0.80.3', '0.87.1', '0.88.0'] as const;
export type RnVersion = (typeof RN_VERSIONS)[number];

/** The four templates whose `project.pbxproj`, `Info.plist` and `Podfile` the iOS edits are tested on (E3 of the design). */
export const RN_IOS_FOUR = ['0.79.7', '0.80.3', '0.87.1', '0.88.0'] as const;

/** The text of `rel` (for example `ios/Podfile`) in the template `version`. */
export function rnFixture(version: RnVersion, rel: string): string {
  return readFileSync(path.join(RN_FIXTURES, version, rel), 'utf8');
}

/** The name `init` gives the app in these fixtures: the placeholder of the template. */
export const RN_APP = 'HelloWorld';

/** True when `after` holds every line of `before` in the same order (an edit that only adds lines). */
export function onlyAddsLines(before: string, after: string): boolean {
  const oldLines = before.split(/\r?\n/);
  let next = 0;
  for (const line of after.split(/\r?\n/)) if (next < oldLines.length && line === oldLines[next]) next += 1;
  return next === oldLines.length;
}

/** The lines of `after` that are not in `before` (in order), assuming `onlyAddsLines`. */
export function addedLines(before: string, after: string): string[] {
  const oldLines = before.split(/\r?\n/);
  const added: string[] = [];
  let next = 0;
  for (const line of after.split(/\r?\n/)) {
    if (next < oldLines.length && line === oldLines[next]) next += 1;
    else added.push(line);
  }
  return added;
}
