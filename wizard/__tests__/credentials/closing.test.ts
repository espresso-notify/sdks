import { inspectBare } from '../../src/bare/closing-facts';
import { podLockCheck } from '../../src/bare/ios/pod-lock';
import { closing, CONNECTED, type ClosingState, type Facts } from '../../src/credentials/closing';
import { inspectExpo } from '../../src/expo/closing-facts';
import type { Step } from '../../src/args';
import { memfs } from '../helpers/memfs';
import path from 'path';

// feature: setup-wizard-v2 (SW2-08, SW2-04.10, SW2-05.10, SW2-05.11, SW2-03.12)

const ROOT = '/work/app';
const io = (files: Record<string, string>) => ({ fs: memfs(files), path: path.posix });
const at = (name: string): string => `${ROOT}/${name}`;

const pending: Step = { id: 'x', label: 'App.tsx', status: 'manual', line: 'add the hook by hand' };
const done: Step = { id: 'y', label: 'app.json', status: 'done' };

const none: Facts = { android: null, ios: null, eas: null };
const expoFacts = (over: Partial<Facts> = {}): Facts => ({ android: { state: 'missing', where: 'google-services.json' }, ios: null, eas: 'missing', ...over });
const bareFacts = (over: Partial<Facts> = {}): Facts => ({
  android: { state: 'missing', where: 'android/app/google-services.json' },
  ios: { state: 'missing', where: 'ios/Hello/GoogleService-Info.plist' },
  eas: null,
  ...over,
});
const text = (state: ClosingState): string => closing(state).lines.join('\n');

describe('the closing says the project is connected and lists what is still the person\'s (SW2-08.1, .4)', () => {
  it('Expo, every credential missing, no manual step: exit 0, the sentence, one item per credential with reason and address', () => {
    const r = closing({ kind: 'expo', steps: [done], facts: expoFacts(), panel: { fcm: false, apns: false, expo: false } });
    expect(r.code).toBe(0);
    expect(r.lines).toEqual([
      'Done.',
      '',
      'The project is connected; it only receives push after these credentials.',
      'The dashboard has no push credentials for this project yet: open the project page settings/native-push (Settings, Native Push).',
      '',
      'Credentials you provide:',
      '  - Expo account and EAS project: the Expo push token needs extra.eas.projectId (without it the app cannot get a token). run `npx eas-cli@latest init`; it signs you in to Expo yourself.',
      '  - Apple push key (APNs): iOS notifications go through Apple; EAS keeps the key with your Apple Developer account. run `npx eas-cli@latest credentials`, iOS, Push Notifications (https://docs.expo.dev/app-signing/app-credentials/).',
      '  - Google service account (FCM V1): Android notifications go through Firebase Cloud Messaging, and EAS needs the service account to send them. Firebase console, Project settings, Service accounts, Generate new private key; then `npx eas-cli@latest credentials`, Android, Google Service Account.',
      '  - google-services.json: the Android build needs it. Firebase console, Project settings, Your apps, Android app, Download google-services.json; put it in google-services.json.',
      '  - Expo access token in the dashboard: the dashboard has no Expo credentials for this project. the project page settings/native-push (Settings, Native Push).',
      '',
      'Expo Go does not receive remote push. Make a development build: `npx expo run:ios`, `npx expo run:android` or EAS Build. The wizard does not run it.',
      'Optional, not a step: to link a device to your own user call `identify` with the `externalId` of the user; a project that requires proof of identity also needs `identityToken` or `identityTokenProvider` (https://docs.espressonotify.com/docs/react-native/identify-users).',
      'Optional, not a step: `setNotificationHandler` decides how a notification shows while the app is open.',
      'Optional, not a step: install `@react-native-async-storage/async-storage` if you want the queue of events to survive when the app closes; without it the queue lives in memory.',
    ]);
  });

  it('bare, every credential missing, no manual step: exit 0, the Firebase items, the Apple key to Firebase and the service account in the dashboard', () => {
    const r = closing({ kind: 'bare', steps: [done], facts: bareFacts(), panel: { fcm: false, apns: false, expo: false } });
    expect(r.code).toBe(0);
    expect(r.lines.slice(0, 4)).toEqual([
      'Done.',
      '',
      'The project is connected; it only receives push after these credentials.',
      'The dashboard has no push credentials for this project yet: open the project page settings/native-push (Settings, Native Push).',
    ]);
    const items = r.lines.filter((line) => line.startsWith('  - '));
    expect(items).toEqual([
      '  - Firebase project: React Native Firebase needs a project with your Android and iOS apps registered. https://console.firebase.google.com.',
      '  - google-services.json: the Android build needs it; the Gradle plugin the wizard added reads it. Firebase console, Project settings, Your apps, Android app, Download google-services.json; put it in android/app/google-services.json.',
      '  - GoogleService-Info.plist: FirebaseApp.configure() needs it; until it is in the app the wizard keeps that call off. Firebase console, Project settings, Your apps, iOS app, Download GoogleService-Info.plist; put it in ios/Hello/GoogleService-Info.plist and run the wizard again to link it to the Xcode target.',
      '  - Apple push key (.p8): Firebase sends to iOS through APNs and needs your key. Apple Developer, Keys, create an APNs key; upload the .p8 in the Firebase console, Project settings, Cloud Messaging.',
      '  - Firebase service account in the dashboard: the dashboard has no push credentials for this project, so it cannot send through FCM. the project page settings/native-push (Settings, Native Push); the file is in the Firebase console, Project settings, Service accounts, Generate new private key (it is not the google-services.json of the app).',
    ]);
    expect(r.lines).toContain('Build and run the app yourself: `npx react-native run-ios` and `npx react-native run-android`. The wizard does not run it.');
  });

  it.each(['expo', 'bare'] as const)('%s with a manual step left: exit 2, the step is listed with its count, and the credentials still come after', (kind) => {
    const r = closing({ kind, steps: [done, pending], facts: kind === 'expo' ? expoFacts() : bareFacts(), panel: { fcm: false, apns: false, expo: false } });
    expect(r.code).toBe(2);
    expect(r.lines.slice(0, 2)).toEqual(['- App.tsx: add the hook by hand', '1 manual step(s) left']);
    expect(r.lines).toContain(CONNECTED);
    expect(r.lines).toContain('Credentials you provide:');
  });

  it.each(['expo', 'bare'] as const)('%s: a missing credential never changes the exit code (SW2-07.1: only a step the wizard owed does)', (kind) => {
    const facts = kind === 'expo' ? expoFacts() : bareFacts();
    expect(closing({ kind, steps: [done], facts }).code).toBe(0);
    expect(closing({ kind, steps: [{ ...done, status: 'failed', line: 'could not write' }], facts }).code).toBe(2);
  });

  it('the sentence is exactly the one of the spec', () => {
    expect(CONNECTED).toBe('The project is connected; it only receives push after these credentials.');
  });
});

describe('the credential items carry the reason and the address of each (SW2-08.1)', () => {
  it('Expo names the account and eas init, eas credentials, the APNs key, the FCM V1 service account and google-services.json', () => {
    const all = text({ kind: 'expo', steps: [], facts: expoFacts() });
    expect(all).toContain('Expo account and EAS project: the Expo push token needs extra.eas.projectId');
    expect(all).toContain('run `npx eas-cli@latest init`');
    expect(all).toContain('run `npx eas-cli@latest credentials`, iOS, Push Notifications');
    expect(all).toContain('Apple push key (APNs): iOS notifications go through Apple; EAS keeps the key with your Apple Developer account');
    expect(all).toContain('Google service account (FCM V1): Android notifications go through Firebase Cloud Messaging, and EAS needs the service account');
    expect(all).toContain('Firebase console, Project settings, Your apps, Android app, Download google-services.json');
  });

  it('bare names the Firebase project, both files, the .p8 key to Firebase and the service account in the dashboard (Settings, Native Push)', () => {
    const all = text({ kind: 'bare', steps: [], facts: bareFacts() });
    expect(all).toContain('Firebase project: React Native Firebase needs a project');
    expect(all).toContain('put it in android/app/google-services.json');
    expect(all).toContain('put it in ios/Hello/GoogleService-Info.plist');
    expect(all).toContain('upload the .p8 in the Firebase console, Project settings, Cloud Messaging');
    expect(all).toContain('Firebase service account in the dashboard');
    expect(all).toContain('settings/native-push (Settings, Native Push)');
  });
});

describe('the indicators of the exchange choose what the dashboard line says (SW2-08.2)', () => {
  it('none of fcm, apns and expo: it says so and points to settings/native-push', () => {
    const all = text({ kind: 'bare', steps: [], facts: bareFacts(), panel: { fcm: false, apns: false, expo: false } });
    expect(all).toContain('The dashboard has no push credentials for this project yet: open the project page settings/native-push (Settings, Native Push).');
  });

  it('fcm true on bare: the service-account item leaves the list and the dashboard line says it already has it', () => {
    const r = closing({ kind: 'bare', steps: [], facts: bareFacts(), panel: { fcm: true, apns: false, expo: false } });
    expect(r.lines.filter((l) => l.startsWith('  - ')).some((l) => l.includes('Firebase service account in the dashboard'))).toBe(false);
    expect(r.lines).toContain('  - the dashboard already has the FCM credentials of this project');
    expect(r.lines.join('\n')).not.toContain('has no push credentials');
  });

  it('expo true on Expo: the dashboard token item leaves the list; false: it stays and points to the page', () => {
    const yes = closing({ kind: 'expo', steps: [], facts: expoFacts(), panel: { fcm: false, apns: false, expo: true } });
    expect(yes.lines.join('\n')).not.toContain('Expo access token in the dashboard');
    expect(yes.lines).toContain('  - the dashboard already has the Expo credentials of this project');
    const no = closing({ kind: 'expo', steps: [], facts: expoFacts(), panel: { fcm: true, apns: true, expo: false } });
    expect(no.lines.join('\n')).toContain('Expo access token in the dashboard: the dashboard has no Expo credentials for this project. the project page settings/native-push');
  });

  it('a key that did not come from the browser (no indicators): it asks to check the page and does not claim either way', () => {
    const all = text({ kind: 'bare', steps: [], facts: bareFacts() });
    expect(all).toContain('Check what the dashboard has on the project page settings/native-push (Settings, Native Push): this run did not ask the dashboard.');
    expect(all).not.toContain('already has');
    expect(all).not.toContain('has no push credentials for this project yet');
  });
});

describe('package_name and BUNDLE_ID: found is listed and is not a step; different is an item (SW2-08.3, SW2-04.6)', () => {
  it('both files found and matching: listed as "found", out of the credential items, exit 0', () => {
    const facts = bareFacts({ android: { state: 'found', where: 'android/app/google-services.json' }, ios: { state: 'found', where: 'ios/Hello/GoogleService-Info.plist' } });
    const r = closing({ kind: 'bare', steps: [done], facts, panel: { fcm: true, apns: false, expo: false } });
    expect(r.code).toBe(0);
    expect(r.lines).toContain('Checked, found:');
    expect(r.lines).toContain('  - android/app/google-services.json: found, its package_name matches the app');
    expect(r.lines).toContain('  - ios/Hello/GoogleService-Info.plist: found, its BUNDLE_ID matches the app');
    const from = r.lines.indexOf('Credentials you provide:') + 1;
    const items = r.lines.slice(from, r.lines.indexOf('', from));
    expect(items.map((l) => l.split(':')[0])).toEqual(['  - Firebase project', '  - Apple push key (.p8)']);
    expect(r.lines.join('\n')).not.toContain('manual step');
  });

  it('a different identifier is a credential item with both values, and the files are not touched', () => {
    const facts = bareFacts({
      android: { state: 'mismatch', where: 'android/app/google-services.json', inFile: 'com.other.app', inApp: 'com.example.app' },
      ios: { state: 'mismatch', where: 'ios/Hello/GoogleService-Info.plist', inFile: 'com.other.app', inApp: 'com.example.app' },
    });
    const all = text({ kind: 'bare', steps: [done], facts });
    expect(all).toContain('google-services.json (it does not match this app): android/app/google-services.json has com.other.app, and the app has com.example.app. The wizard did not change the file.');
    expect(all).toContain('GoogleService-Info.plist (it does not match this app): ios/Hello/GoogleService-Info.plist has com.other.app, and the app has com.example.app. The wizard did not change the file.');
    expect(all).not.toContain('Checked, found');
    expect(closing({ kind: 'bare', steps: [done], facts }).code).toBe(0);
  });

  it('inspectExpo reads package_name and BUNDLE_ID against android.package and ios.bundleIdentifier', () => {
    const app = (pkg: string, bundle: string) => ({
      [at('app.json')]: JSON.stringify({ expo: { android: { package: 'com.example.app' }, ios: { bundleIdentifier: 'com.example.app' }, extra: { eas: { projectId: 'p-1' } } } }),
      [at('google-services.json')]: JSON.stringify({ client: [{ client_info: { android_client_info: { package_name: pkg } } }] }),
      [at('GoogleService-Info.plist')]: `<plist><dict><key>BUNDLE_ID</key><string>${bundle}</string></dict></plist>`,
    });
    expect(inspectExpo(io(app('com.example.app', 'com.example.app')), ROOT)).toEqual({
      android: { state: 'found', where: 'google-services.json' },
      ios: { state: 'found', where: 'GoogleService-Info.plist' },
      eas: 'found',
    });
    expect(inspectExpo(io(app('com.other', 'com.other2')), ROOT)).toEqual({
      android: { state: 'mismatch', where: 'google-services.json', inFile: 'com.other', inApp: 'com.example.app' },
      ios: { state: 'mismatch', where: 'GoogleService-Info.plist', inFile: 'com.other2', inApp: 'com.example.app' },
      eas: 'found',
    });
  });

  it('inspectExpo: no files and no project id are "missing"; a config in code gives an unknown project id', () => {
    expect(inspectExpo(io({ [at('app.json')]: '{"expo":{}}' }), ROOT)).toEqual({ android: { state: 'missing', where: 'google-services.json' }, ios: null, eas: 'missing' });
    expect(inspectExpo(io({ [at('app.config.js')]: 'module.exports = {}' }), ROOT).eas).toBe('unknown');
  });

  it('inspectBare reads applicationId and PRODUCT_BUNDLE_IDENTIFIER, and says "missing" where the file is not in the app', () => {
    const files = {
      [at('android/app/build.gradle')]: 'android {\n  defaultConfig {\n    applicationId "com.example.app"\n  }\n}\n',
      [at('android/app/google-services.json')]: JSON.stringify({ client: [{ client_info: { android_client_info: { package_name: 'com.example.app' } } }] }),
      [at('ios/Hello.xcodeproj/project.pbxproj')]: 'PRODUCT_BUNDLE_IDENTIFIER = "com.example.app";\nPRODUCT_BUNDLE_IDENTIFIER = "$(inherited)";',
      [at('ios/Hello/GoogleService-Info.plist')]: '<plist><dict><key>BUNDLE_ID</key><string>com.example.app</string></dict></plist>',
    };
    expect(inspectBare(io(files), ROOT)).toEqual({
      android: { state: 'found', where: 'android/app/google-services.json' },
      ios: { state: 'found', where: 'ios/Hello/GoogleService-Info.plist' },
      eas: null,
    });
    const wrong = { ...files, [at('ios/Hello/GoogleService-Info.plist')]: '<plist><dict><key>BUNDLE_ID</key><string>com.other</string></dict></plist>' };
    expect(inspectBare(io(wrong), ROOT).ios).toEqual({ state: 'mismatch', where: 'ios/Hello/GoogleService-Info.plist', inFile: 'com.other', inApp: 'com.example.app' });
    const bare = { [at('android/app/build.gradle.kts')]: 'applicationId = "com.example.app"', [at('ios/Hello/AppDelegate.swift')]: '' };
    expect(inspectBare(io(bare), ROOT)).toEqual({
      android: { state: 'missing', where: 'android/app/google-services.json' },
      ios: { state: 'missing', where: 'ios/Hello/GoogleService-Info.plist' },
      eas: null,
    });
  });

  it('an app with no android/ and no ios/ folder has no platform items', () => {
    expect(inspectBare(io({ [at('package.json')]: '{}' }), ROOT)).toEqual(none);
  });
});

describe('no sentence claims the project works while a credential is missing (SW2-08.4, SW2-04.10, SW2-05.10)', () => {
  const claims = /is ready|100%|all set|all done|fully configured|you are done|everything is (?:set|in place|ready)|works now|ready to (?:receive|send)/i;
  const states: ClosingState[] = [];
  for (const kind of ['expo', 'bare'] as const) {
    for (const steps of [[done], [done, pending], []]) {
      for (const panel of [undefined, { fcm: false, apns: false, expo: false }, { fcm: true, apns: true, expo: true }]) {
        for (const facts of [kind === 'expo' ? expoFacts() : bareFacts(), kind === 'expo' ? expoFacts({ eas: 'found', android: { state: 'found', where: 'google-services.json' } }) : bareFacts({ android: { state: 'found', where: 'android/app/google-services.json' }, ios: { state: 'found', where: 'ios/Hello/GoogleService-Info.plist' } })]) {
          states.push({ kind, steps, facts, panel });
        }
      }
    }
  }

  it.each(states.map((s, i) => [i, s] as const))('state %i: the closing carries the sentence, and no other line claims it is ready', (_i, state) => {
    const all = text(state);
    expect(all).toContain(CONNECTED);
    const without = all.replace(CONNECTED, '');
    expect(without).not.toMatch(claims);
    // "receives push" appears only in the sentence of the spec and in the Expo Go warning, which denies it
    expect(without.replace(/Expo Go does not receive remote push\./, '')).not.toMatch(/recei(?:ve|ves) (?:remote )?push/i);
  });

  it('the identify line is there and is no step: externalId, identityToken, identityTokenProvider, the Identify users page; the old identityHash is gone', () => {
    const r = closing({ kind: 'expo', steps: [done], facts: expoFacts() });
    const line = r.lines.find((l) => l.includes('externalId'))!;
    expect(line).toContain('Optional, not a step');
    expect(line).toContain('identityToken');
    expect(line).toContain('identityTokenProvider');
    expect(line).toContain('react-native/identify-users');
    expect(r.lines.join('\n')).not.toContain('identityHash');
    expect(r.code).toBe(0);
  });

  it('setNotificationHandler and the async storage queue are optional hints, not steps; Expo says Expo Go gets no remote push', () => {
    const expo = closing({ kind: 'expo', steps: [done], facts: expoFacts() });
    expect(expo.lines).toContain('Optional, not a step: `setNotificationHandler` decides how a notification shows while the app is open.');
    expect(expo.lines.some((l) => l.startsWith('Optional, not a step: install `@react-native-async-storage/async-storage`'))).toBe(true);
    expect(expo.lines.some((l) => l.startsWith('Expo Go does not receive remote push.'))).toBe(true);
    expect(expo.code).toBe(0);
  });
});

describe('the pod of the native module after pod install (SW2-05.11)', () => {
  const sdk = (extra: Record<string, string> = {}) => ({
    [at('node_modules/@espresso-notify/react-native/ios/EspressoNotifyTransport.mm')]: '',
    ...extra,
  });

  it('reads Podfile.lock and says the module is listed, as a check', () => {
    const files = sdk({ [at('ios/Podfile.lock')]: 'PODS:\n  - EspressoNotifyTransport (0.2.0):\n    - React-Core\n' });
    expect(podLockCheck(io(files), ROOT)).toBe('Check ios/Podfile.lock: it lists EspressoNotifyTransport, the native module of the SDK. It links itself; nothing was added to your Podfile for it.');
  });

  it('says it is not listed when the lock does not have it', () => {
    const files = sdk({ [at('ios/Podfile.lock')]: 'PODS:\n  - React-Core (0.79.0)\n' });
    expect(podLockCheck(io(files), ROOT)).toBe('Check ios/Podfile.lock: it does not list EspressoNotifyTransport, the native module of the SDK. Run `pod install` again and look at its output.');
  });

  it('a SDK without native code, or no lock file after a pod install, asks for nothing or says so; nothing is written', () => {
    expect(podLockCheck(io({ [at('node_modules/@espresso-notify/react-native/package.json')]: '{}' }), ROOT)).toBeNull();
    const files = sdk();
    const fs = io(files);
    expect(podLockCheck(fs, ROOT)).toBe('Check ios/Podfile.lock: it was not found after `pod install`.');
    expect(fs.fs.writes).toEqual([]);
  });

  it('the check ends the run with exit 0: it is a check, never a manual step', () => {
    const r = closing({ kind: 'bare', steps: [done], checks: [podLockCheck(io(sdk({ [at('ios/Podfile.lock')]: 'PODS:\n  - React-Core (0.79.0)\n' })), ROOT)!], facts: bareFacts() });
    expect(r.code).toBe(0);
    expect(r.lines[0]).toMatch(/^Finished what the wizard can do\. Check ios\/Podfile\.lock: it does not list EspressoNotifyTransport/);
  });
});

describe('with a credential missing the code is 0 and the closing states what is connected (emenda 2026-11-04)', () => {
  it.each(['expo', 'bare'] as const)('%s: exit 0, the sentence opens the credentials block and no "everything done" line exists', (kind) => {
    const r = closing({ kind, steps: [done], facts: kind === 'expo' ? expoFacts() : bareFacts(), panel: { fcm: false, apns: false, expo: false } });
    expect(r.code).toBe(0);
    expect(r.lines[r.lines.indexOf(CONNECTED) + 1]).toMatch(/dashboard/);
    expect(r.lines.join('\n')).not.toMatch(/tudo pronto|everything is done|all done/i);
  });

  it('only a step the wizard owed and did not do ends with 2', () => {
    expect(closing({ kind: 'bare', steps: [{ ...done, status: 'failed', line: 'EPERM' }], facts: bareFacts() }).code).toBe(2);
    expect(closing({ kind: 'bare', steps: [{ ...done, status: 'skipped' }], facts: bareFacts() }).code).toBe(0);
  });
});
