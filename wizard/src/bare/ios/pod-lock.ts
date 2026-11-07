/**
 * After a successful `pod install`, `ios/Podfile.lock` is read, only read, to see that the native module of the SDK is in it
 * (SW2-05.11). The module is autolinked: the wizard writes no line of Podfile, Gradle, `MainApplication` or `app.json` for it.
 * The answer is a "check" in the closing (exit 0), never a manual step.
 */
import { isDir, readText, type FsIo } from '../../detect/fsutil';

export const SDK_POD = 'EspressoNotifyTransport';
const SDK_FOLDER = ['node_modules', '@espresso-notify', 'react-native'];

/** The SDK installed in the app brings native code: an `ios` or an `android` folder in its package. */
export function sdkHasNativeCode(io: FsIo, root: string): boolean {
  const base = io.path.join(root, ...SDK_FOLDER);
  return isDir(io, io.path.join(base, 'ios')) || isDir(io, io.path.join(base, 'android'));
}

/** The line for the closing, or `null` when there is nothing to check (the SDK has no native code, or no lock file). */
export function podLockCheck(io: FsIo, root: string): string | null {
  if (!sdkHasNativeCode(io, root)) return null;
  const lock = readText(io, io.path.join(root, 'ios', 'Podfile.lock'));
  if (lock === null) return 'Check ios/Podfile.lock: it was not found after `pod install`.';
  const listed = new RegExp(`^\\s*-\\s+"?${SDK_POD}[\\s("/]`, 'm').test(lock);
  return listed
    ? `Check ios/Podfile.lock: it lists ${SDK_POD}, the native module of the SDK. It links itself; nothing was added to your Podfile for it.`
    : `Check ios/Podfile.lock: it does not list ${SDK_POD}, the native module of the SDK. Run \`pod install\` again and look at its output.`;
}
