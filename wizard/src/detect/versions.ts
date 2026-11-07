import { readText, type FsIo } from './fsutil';

export const EXPO_FLOOR = 53;
export const RN_FLOOR = { major: 0, minor: 79 };

/** The major of an `expo` range from package.json, or `null` when the range does not name one (`>=53`, `latest`, tags). */
export function majorFromRange(range: unknown): number | null {
  const match = /^[\^~=]?\s*v?(\d+)(?:\.(?:\d+|[xX*])){0,2}(?:-[\w.]+)?$/.exec(String(range ?? '').trim());
  return match ? parseInt(match[1], 10) : null;
}

export interface Version {
  major: number;
  minor: number;
  version: string;
  source: 'installed' | 'range';
}

/** React Native version a range names: `^0.79.7`, `0.87.1`, `~0.80.0`, `0.79.x`; `null` for `latest`, `>=0.79`, `file:` and tags. */
export function reactNativeFromRange(range: unknown): Version | null {
  const match = /^[\^~=]?\s*v?(\d+)\.(\d+)(?:\.(?:\d+|[xX*]))?(?:-[\w.]+)?$/.exec(String(range ?? '').trim());
  if (!match) return null;
  return { major: parseInt(match[1], 10), minor: parseInt(match[2], 10), version: String(range).trim(), source: 'range' };
}

/**
 * The installed version of `name`, found as Node finds it: in `node_modules` of the app folder, then of each folder above
 * (a hoisted workspace package lives in the root of the workspace).
 */
export function installedVersion(io: FsIo, appRoot: string, name: string): Version | null {
  let dir = io.path.resolve(appRoot);
  for (;;) {
    const text = readText(io, io.path.join(dir, 'node_modules', name, 'package.json'));
    if (text !== null) {
      try {
        const match = /^(\d+)\.(\d+)/.exec(String((JSON.parse(text) as { version?: unknown }).version));
        if (match) return { major: parseInt(match[1], 10), minor: parseInt(match[2], 10), version: String((JSON.parse(text) as { version: string }).version), source: 'installed' };
      } catch {
        // unreadable: keep looking above
      }
    }
    const parent = io.path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** The Expo SDK major: from the installed `expo`, else from the range; `null` when neither names one. */
export function expoSdkMajor(io: FsIo, appRoot: string, range: unknown): number | null {
  return installedVersion(io, appRoot, 'expo')?.major ?? majorFromRange(range);
}

export function reactNativeVersion(io: FsIo, appRoot: string, range: unknown): Version | null {
  return installedVersion(io, appRoot, 'react-native') ?? reactNativeFromRange(range);
}

export const belowReactNativeFloor = (version: Version): boolean =>
  version.major < RN_FLOOR.major || (version.major === RN_FLOOR.major && version.minor < RN_FLOOR.minor);
