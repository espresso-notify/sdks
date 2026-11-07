/** The push libraries an app may already have, and what the SDK does about each. */

/** Kept as they are: the SDK reads them and the wizard touches neither their plugin nor their options. */
export const COMPATIBLE_PUSH = ['expo-notifications', '@react-native-firebase/messaging'] as const;

/** Another push service owns the device token or the notification handlers, so two of them fight. */
export const CONFLICTING_PUSH = [
  'react-native-onesignal',
  'onesignal-expo-plugin',
  '@notifee/react-native',
  'react-native-push-notification',
  '@react-native-community/push-notification-ios',
  '@braze/react-native-sdk',
  'react-native-appboy-sdk',
  '@ua/react-native-airship',
  'urbanairship-react-native',
] as const;

export type Provider = 'expo-notifications' | '@react-native-firebase/messaging';

export interface PushLibraries {
  compatible: string[];
  conflicting: string[];
  /** The provider the SDK will pick: `expo-notifications` before Firebase (`resolvePushProvider`); `null` when neither is there. */
  provider: Provider | null;
}

export function pushLibraries(dependencies: Record<string, string>): PushLibraries {
  const names = Object.keys(dependencies);
  const compatible = COMPATIBLE_PUSH.filter((name) => names.includes(name));
  const conflicting = CONFLICTING_PUSH.filter((name) => names.includes(name));
  const provider = names.includes('expo-notifications') ? 'expo-notifications' : names.includes('@react-native-firebase/messaging') ? '@react-native-firebase/messaging' : null;
  return { compatible, conflicting, provider };
}
