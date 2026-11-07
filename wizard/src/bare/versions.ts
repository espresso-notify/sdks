/**
 * The version tables of the bare React Native flow. They are data, not logic.
 *
 * - `GOOGLE_SERVICES_VERSION`: the `com.google.gms:google-services` Gradle plugin the wizard writes. Checked against the
 *   Google Maven repository (`dl.google.com/dl/android/maven2/com/google/gms/google-services/maven-metadata.xml`) on
 *   2026-11-04, when it listed 4.5.0 as the release. A contract test fails if it stops being MAJOR.MINOR.PATCH.
 * - `firebaseMajorFor`: which major of React Native Firebase goes with which React Native. Measured: 26.4.0 does not compile
 *   on Android with React Native 0.79 and 25.1.0 does; 26 needs React Native 0.80.
 */
export const GOOGLE_SERVICES_VERSION = '4.5.0';

export const SDK_PACKAGE = '@espresso-notify/react-native';
export const FIREBASE_APP = '@react-native-firebase/app';
export const FIREBASE_MESSAGING = '@react-native-firebase/messaging';
export const NOTIFY_KIT = 'react-native-notify-kit';
export const BARE_PACKAGES = [SDK_PACKAGE, FIREBASE_APP, FIREBASE_MESSAGING, NOTIFY_KIT] as const;

/** The oldest React Native minor (0.<minor>) the SDK supports (`peerDependencies`). */
export const MIN_REACT_NATIVE_MINOR = 79;

/** Newest rule first: the first rule whose `minRN` (a minor of React Native 0.x) the project reaches decides. */
export const FIREBASE_RULES: readonly { minRN: number; major: number }[] = [
  { minRN: 80, major: 26 },
  { minRN: 79, major: 25 },
];

/** The major of `@react-native-firebase/app` and `messaging` for a React Native version, or `null` below the floor. */
export function firebaseMajorFor(reactNative: { major: number; minor: number }): number | null {
  const minor = reactNative.major > 0 ? Number.POSITIVE_INFINITY : reactNative.minor;
  const rule = FIREBASE_RULES.find((entry) => minor >= entry.minRN);
  return rule ? rule.major : null;
}
