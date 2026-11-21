import { run, type RunDeps } from '../src/run';
import { rig } from './helpers/io';

// feature: wizard-no-markers-appconfig-2026-11 (WNM-15, WNM-16, WNM-19)
// An app set up by the wizard 0.2.0 carries its comment lines. A run of this version, through the whole command and not only
// the planner, drops those lines, keeps every byte between them, and writes nothing in a dry run. The 0.2.0 text below is
// what 0.2.0 wrote into a fresh `create-expo-app` app (proof T29 of the feature).

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const KEY = 'pk_test_PROOFKEY0123456789';

const APP_020 = `import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
// @espresso-notify begin root-import sha:759f8038a0c8
import { usePushNotifications } from '@espresso-notify/react-native/hooks';
import { ESPRESSO_PUBLIC_KEY } from './config/espresso-notify';
// @espresso-notify end root-import

export default function App() {
  // @espresso-notify begin root-hook sha:986e6158320d
  usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });
  // @espresso-notify end root-hook
  return (
    <View>
      <Text>Hello</Text>
      <StatusBar style="auto" />
    </View>
  );
}
`;

const APP_CLEAN = `import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { usePushNotifications } from '@espresso-notify/react-native/hooks';
import { ESPRESSO_PUBLIC_KEY } from './config/espresso-notify';

export default function App() {
  usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });
  return (
    <View>
      <Text>Hello</Text>
      <StatusBar style="auto" />
    </View>
  );
}
`;

const KEY_FILE_BODY = `// The public key of your Espresso Notify project. It is public: it ships inside the app.
// The secret key (sk_...) never goes into an app.
export const ESPRESSO_PUBLIC_KEY = '${KEY}';
`;

const SET_UP_BY_020 = (): Record<string, string> => ({
  '/work/app/package.json': JSON.stringify({
    name: 'a',
    dependencies: {
      expo: '~53.0.0',
      'react-native': '0.79.0',
      '@espresso-notify/react-native': '^0.2.0',
      'expo-notifications': '~0.31.0',
      'expo-constants': '~17.1.0',
      'expo-device': '~7.1.0',
      'expo-application': '~6.1.0',
      'expo-localization': '~16.1.0',
      'expo-secure-store': '~14.2.0',
    },
  }),
  '/work/app/app.json': JSON.stringify(
    {
      expo: {
        name: 'A',
        slug: 'a',
        ios: { bundleIdentifier: 'com.example.app' },
        android: { package: 'com.example.app' },
        extra: { eas: { projectId: 'p' } },
        plugins: ['expo-localization', 'expo-secure-store', '@espresso-notify/react-native'],
      },
    },
    null,
    2,
  ),
  '/work/app/App.tsx': APP_020,
  '/work/app/config/espresso-notify.ts': `// @espresso-notify created sha:19d5b3ebcc97 dir:new\n${KEY_FILE_BODY}`,
});

const markLines = (text: string): string[] => text.split('\n').filter((line) => /@espresso-notify (begin|end|created)/.test(line));

function setUp(files: Record<string, string>) {
  const r = rig({ files, tty: true, git: '' });
  r.io.fetch = (async () => {
    throw new Error('the network must not be used');
  }) as unknown as typeof fetch;
  r.io.openBrowser = async () => true;
  const deps: RunDeps = { endpoints: ENDPOINTS };
  return { r, deps };
}

const text = (r: ReturnType<typeof rig>, file: string): string => r.fs.files.get(file)!.toString('utf8');

describe('a run of this version on an app set up by 0.2.0', () => {
  it('is not "Nothing to change": it shows the dropped comment lines, asks once, drops them and keeps the code', async () => {
    const { r, deps } = setUp(SET_UP_BY_020());
    r.answers.push('y');
    const code = await run(['--key', KEY, '--allow-other-push'], r.io, deps);
    const out = r.out.join('');
    expect(out).not.toContain('Nothing to change');
    expect(out).toContain('-// @espresso-notify begin root-import sha:759f8038a0c8');
    expect(r.asked.length).toBe(1);
    expect(code).toBe(0);
    expect(text(r, '/work/app/App.tsx')).toBe(APP_CLEAN);
    expect(text(r, '/work/app/config/espresso-notify.ts')).toBe(KEY_FILE_BODY);
    for (const file of ['/work/app/App.tsx', '/work/app/config/espresso-notify.ts']) expect(markLines(text(r, file))).toEqual([]);
    expect(out).toContain('Dropped the comment lines the previous version of the wizard left in App.tsx; the code between them stays.');
  });

  it('a second run after that says "Nothing to change." and writes nothing', async () => {
    const first = setUp(SET_UP_BY_020());
    first.r.answers.push('y');
    await run(['--key', KEY, '--allow-other-push'], first.r.io, first.deps);
    const files = Object.fromEntries([...first.r.fs.files].map(([file, bytes]) => [file, bytes.toString('utf8')]));
    const second = setUp(files);
    const code = await run(['--key', KEY, '--allow-other-push'], second.r.io, second.deps);
    expect(code).toBe(0);
    expect(second.r.out.join('')).toContain('Nothing to change.');
    expect(second.r.projectWrites()).toEqual([]);
  });

  it('a dry run lists what it would drop and writes zero bytes (WNM-19)', async () => {
    const { r, deps } = setUp(SET_UP_BY_020());
    await run(['--key', KEY, '--allow-other-push', '--dry-run'], r.io, deps);
    const out = r.out.join('');
    expect(out).toContain('Would drop the comment lines the previous version of the wizard left in App.tsx.');
    expect(r.projectWrites()).toEqual([]);
    expect(text(r, '/work/app/App.tsx')).toBe(APP_020);
  });

  it('a mark line that is not well formed stays and the closing names the file and line (WNM-16)', async () => {
    const files = SET_UP_BY_020();
    files['/work/app/App.tsx'] = APP_CLEAN.replace("export default function App() {\n", "export default function App() {\n  // @espresso-notify begin root-hook\n");
    const { r, deps } = setUp(files);
    r.answers.push('y');
    await run(['--key', KEY, '--allow-other-push'], r.io, deps);
    expect(text(r, '/work/app/App.tsx')).toContain('  // @espresso-notify begin root-hook\n');
    expect(r.out.join('')).toMatch(/Check App\.tsx, line 7: it starts a comment of the previous version of the wizard/);
  });
});
