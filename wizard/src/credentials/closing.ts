/**
 * The closing of a run (SW2-08): what the wizard did, then the credentials the person still has to provide, the checks the
 * wizard could make on the Firebase files, and the lines that are only a hint. The wizard cannot give push to an app by
 * itself (the Apple key and the Google account are the person's), so the closing never says the project is ready: it says it
 * is connected and that it only receives push after the credentials listed.
 *
 * Credentials are not steps: they never change the exit code. Only a step the wizard owed and did not do does (`summarize`).
 */
import { summarize, type Step } from '../args';

const IOS_FILE = 'GoogleService-Info.plist';
const EAS_INIT_COMMAND = 'npx eas-cli@latest init';

export type Kind = 'expo' | 'bare' | 'web';

/** What the server said, at the exchange of the session, the project already has in the dashboard. */
export interface PanelIndicators {
  fcm: boolean;
  apns: boolean;
  expo: boolean;
}

export type FileState = 'found' | 'missing' | 'mismatch';

export interface FileFact {
  state: FileState;
  /** Where the file is, or where it goes. */
  where: string;
  /** For a mismatch: the identifier in the file and the one of the app. */
  inFile?: string;
  inApp?: string;
}

/** What the closing of the web flow reads of the app. */
export interface WebFacts {
  /** The button the person adds, in the form of the framework. */
  button: string;
  /** The port the development server listens on, which is the site the wizard offered. */
  devPort: number;
  /** The app is served as one page, or a file of a host that rewrites routes is in the folder. */
  rewrites: boolean;
  /** What the person should know about this framework (Vue CLI is in maintenance; Astro loads the client from one layout). */
  notes?: string[];
}

export interface Facts {
  /** `null` when the app has no such platform (a bare app without an `android/` folder). */
  android: FileFact | null;
  ios: FileFact | null;
  /** Expo only: `extra.eas.projectId`. `null` for bare, `'unknown'` when the config is code. */
  eas: 'found' | 'missing' | 'unknown' | null;
  /** Web only. */
  web?: WebFacts;
  /** Expo only: the app also targets the web (`web` in `platforms`, or `react-native-web`). */
  expoWeb?: boolean;
}

export interface ClosingState {
  kind: Kind;
  steps: readonly Step[];
  checks?: readonly string[];
  facts: Facts;
  /** From the exchange; `undefined` when the key did not come from the browser (`--key`, the variable, a paste). */
  panel?: PanelIndicators;
  /** Web only, from the exchange: whether the project has Web Push keys. `undefined` when the key did not come from the browser or the server did not say. */
  webPush?: boolean;
}

export interface Item {
  title: string;
  why: string;
  where: string;
}

export const CONNECTED = 'The project is connected; it only receives push after these credentials.';
export const SETTINGS_PAGE = 'settings/native-push';
const DOCS = 'https://docs.espressonotify.com/docs/react-native';

export const EXPO_BUILD = 'Expo Go does not receive remote push. Make a development build: `npx expo run:ios`, `npx expo run:android` or EAS Build. The wizard does not run it.';
export const BARE_BUILD = 'Build and run the app yourself: `npx react-native run-ios` and `npx react-native run-android`. The wizard does not run it.';

function fileItem(label: string, fact: FileFact, why: string, where: string): Item | null {
  if (fact.state === 'found') return null;
  if (fact.state === 'missing') return { title: label, why, where };
  return { title: `${label} (it does not match this app)`, why: `${fact.where} has ${fact.inFile}, and the app has ${fact.inApp}. The wizard did not change the file`, where };
}

/** The credentials that are still missing or different, one item each, with the reason and the address. */
export function itemsOf(state: ClosingState): Item[] {
  const { kind, facts, panel } = state;
  const items: Item[] = [];
  const add = (item: Item | null): void => {
    if (item) items.push(item);
  };
  if (kind === 'expo') {
    if (facts.eas !== 'found') {
      items.push({ title: 'Expo account and EAS project', why: 'the Expo push token needs extra.eas.projectId (without it the app cannot get a token)', where: `run \`${EAS_INIT_COMMAND}\`; it signs you in to Expo yourself` });
    }
    items.push({ title: 'Apple push key (APNs)', why: 'iOS notifications go through Apple; EAS keeps the key with your Apple Developer account', where: 'run `npx eas-cli@latest credentials`, iOS, Push Notifications (https://docs.expo.dev/app-signing/app-credentials/)' });
    items.push({ title: 'Google service account (FCM V1)', why: 'Android notifications go through Firebase Cloud Messaging, and EAS needs the service account to send them', where: 'Firebase console, Project settings, Service accounts, Generate new private key; then `npx eas-cli@latest credentials`, Android, Google Service Account' });
    if (facts.android) add(fileItem('google-services.json', facts.android, 'the Android build needs it', `Firebase console, Project settings, Your apps, Android app, Download google-services.json; put it in ${facts.android.where}`));
    if (facts.ios && facts.ios.state === 'mismatch') add(fileItem(IOS_FILE, facts.ios, 'it must belong to this app', 'Firebase console, Project settings, Your apps, iOS app'));
    if (panel && !panel.expo) items.push({ title: 'Expo access token in the dashboard', why: 'the dashboard has no Expo credentials for this project', where: `the project page ${SETTINGS_PAGE} (Settings, Native Push)` });
    return items;
  }
  items.push({ title: 'Firebase project', why: 'React Native Firebase needs a project with your Android and iOS apps registered', where: 'https://console.firebase.google.com' });
  if (facts.android) add(fileItem('google-services.json', facts.android, 'the Android build needs it; the Gradle plugin the wizard added reads it', `Firebase console, Project settings, Your apps, Android app, Download google-services.json; put it in ${facts.android.where}`));
  if (facts.ios) add(fileItem(IOS_FILE, facts.ios, 'FirebaseApp.configure() needs it; until it is in the app the wizard keeps that call off', `Firebase console, Project settings, Your apps, iOS app, Download GoogleService-Info.plist; put it in ${facts.ios.where} and run the wizard again to link it to the Xcode target`));
  if (facts.ios) items.push({ title: 'Apple push key (.p8)', why: 'Firebase sends to iOS through APNs and needs your key', where: 'Apple Developer, Keys, create an APNs key; upload the .p8 in the Firebase console, Project settings, Cloud Messaging' });
  if (!panel || !panel.fcm) {
    items.push({
      title: 'Firebase service account in the dashboard',
      why: panel ? 'the dashboard has no push credentials for this project, so it cannot send through FCM' : 'the dashboard needs it to send through FCM',
      where: `the project page ${SETTINGS_PAGE} (Settings, Native Push); the file is in the Firebase console, Project settings, Service accounts, Generate new private key (it is not the google-services.json of the app)`,
    });
  }
  return items;
}

function foundLines(state: ClosingState): string[] {
  const lines: string[] = [];
  const { facts } = state;
  if (facts.eas === 'found') lines.push('extra.eas.projectId: found');
  if (facts.android?.state === 'found') lines.push(`${facts.android.where}: found, its package_name matches the app`);
  if (facts.ios?.state === 'found') lines.push(`${facts.ios.where}: found, its BUNDLE_ID matches the app`);
  if (state.panel) {
    const have = [state.panel.fcm && 'FCM', state.panel.apns && 'APNs', state.panel.expo && 'Expo'].filter(Boolean);
    if (have.length > 0) lines.push(`the dashboard already has the ${have.join(', ')} credentials of this project`);
  }
  return lines;
}

export const HTTPS_CHECK = 'The site has to be served over HTTPS, or from http://localhost over plain http. An address of the local network over http is not a secure context, so the browser will not subscribe there.';
export const IPHONE_CHECK = 'On iPhone and iPad the page has to be added to the Home Screen first, and the web app needs a manifest.';
export const REWRITE_CHECK = 'If your host sends unknown routes to index.html, add an exception for /push/espressonotify/ so the worker is served as the file it is.';
export const KEYS_CHECK = 'Web Push keys: generate them under the Web Push tab of your project if it has none.';

/** The lines that ask the person to check something on a site. None of them is a step: they never change the exit code. */
export function webChecks(state: Pick<ClosingState, 'facts' | 'webPush'>): string[] {
  const web = state.facts.web;
  const lines = [...(web?.notes ?? []).flatMap((note) => ['', `Note: ${note}`]), '', 'To check:', `  - ${HTTPS_CHECK}`, `  - ${IPHONE_CHECK}`];
  if (web?.rewrites === true) lines.push(`  - ${REWRITE_CHECK}`);
  if (state.webPush !== true) {
    lines.push(
      state.webPush === false
        ? '  - Web Push keys: the project has none yet. Generate them under the Web Push tab of your project, or the subscription fails.'
        : `  - ${KEYS_CHECK} This run did not ask the dashboard, so the wizard cannot tell.`,
    );
  }
  if (web) lines.push(`  - The development address is http://localhost:${web.devPort}. Another port is another site: add it under Allowed web origins as well.`);
  lines.push(`  - To try it, add a button that calls enableNotifications() from a click${web ? `, for example ${web.button}` : ''}; open the site, click it, and look for the subscription under the Web Push tab of your project.`);
  return lines;
}

/** The whole closing: the summary of the steps, then the credentials, then the hints. The code comes from the steps only. */
export function closing(state: ClosingState): { lines: string[]; code: 0 | 2 } {
  const { lines: head, code } = summarize(state.steps, state.checks ?? []);
  // The closing of the web flow lists what to check on a site; it has no push credentials to ask for.
  if (state.kind === 'web') return { lines: [...head, ...webChecks(state)], code };
  const lines = [...head, '', CONNECTED];
  if (state.panel && !state.panel.fcm && !state.panel.apns && !state.panel.expo) {
    lines.push(`The dashboard has no push credentials for this project yet: open the project page ${SETTINGS_PAGE} (Settings, Native Push).`);
  } else if (!state.panel) {
    lines.push(`Check what the dashboard has on the project page ${SETTINGS_PAGE} (Settings, Native Push): this run did not ask the dashboard.`);
  }
  lines.push('', 'Credentials you provide:');
  for (const item of itemsOf(state)) lines.push(`  - ${item.title}: ${item.why}. ${item.where}.`);
  const found = foundLines(state);
  if (found.length > 0) lines.push('', 'Checked, found:', ...found.map((line) => `  - ${line}`));
  lines.push('', state.kind === 'expo' ? EXPO_BUILD : BARE_BUILD);
  lines.push(`Optional, not a step: to link a device to your own user call \`identify\` with the \`externalId\` of the user; a project that requires proof of identity also needs \`identityToken\` or \`identityTokenProvider\` (${DOCS}/identify-users).`);
  lines.push('Optional, not a step: `setNotificationHandler` decides how a notification shows while the app is open.');
  lines.push('Optional, not a step: install `@react-native-async-storage/async-storage` if you want the queue of events to survive when the app closes; without it the queue lives in memory.');
  if (state.kind === 'expo' && state.facts.expoWeb) lines.push('Optional, not a step: for the web build, run npx @espresso-notify/wizard -i web');
  return { lines, code };
}
