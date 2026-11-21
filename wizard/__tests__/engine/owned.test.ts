import '../../src/js/owned';
import '../../src/web/owned';
import '../../src/bare/owned';
import { recognise, removal, type Owned } from '../../src/engine/owned';
import { applySplices } from '../../src/engine/splice';

const undo = (text: string, owned: Owned[]): string => applySplices(Buffer.from(text, 'utf8'), removal(text, owned)).toString('utf8');
const ids = (owned: Owned[]): string[] => owned.map((o) => `${o.id}:${o.class}`).sort();

// feature: platform.installer
describe('the recognisers of the wizard edits (WNM-06, WNM-08..10)', () => {
  describe('the root component', () => {
    const before = "import { Stack } from 'expo-router';\n\nexport default function RootLayout() {\n  return <Stack />;\n}\n";
    const after =
      "import { Stack } from 'expo-router';\nimport { usePushNotifications } from '@espresso-notify/react-native/hooks';\nimport { ESPRESSO_PUBLIC_KEY } from '../config/espresso-notify';\n\nexport default function RootLayout() {\n  usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });\n  return <Stack />;\n}\n";

    it('finds the two imports and the call, all distinctive, and their removal gives back the file', () => {
      const owned = recognise('app/_layout.tsx', after);
      expect(ids(owned)).toEqual(['root-hook:distinctive', 'root-import:distinctive', 'root-import:distinctive']);
      expect(undo(after, owned)).toBe(before);
    });

    it('ignores the same text in a comment or a string', () => {
      const text = "// usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });\nconst s = \"import { usePushNotifications } from '@espresso-notify/react-native/hooks';\";\n";
      expect(recognise('App.tsx', text)).toEqual([]);
    });

    it('keeps an import that other code of the file uses', () => {
      const text = "import { ESPRESSO_PUBLIC_KEY } from './config/espresso-notify';\nconsole.log(ESPRESSO_PUBLIC_KEY);\n";
      expect(recognise('App.tsx', text)).toEqual([]);
    });

    it('does not take a call with another key or more options', () => {
      const text = "function App() {\n  usePushNotifications({ projectId: 'pk_x', userId });\n}\n";
      expect(recognise('App.tsx', text)).toEqual([]);
    });
  });

  describe('the background handler of index.js', () => {
    const before = "import { AppRegistry } from 'react-native';\nimport App from './App';\n\nAppRegistry.registerComponent('a', () => App);\n";
    const after =
      "import { AppRegistry } from 'react-native';\nimport App from './App';\nimport notifyKit from 'react-native-notify-kit';\n\n// Must run before AppRegistry.registerComponent: it handles the notifications that reach the app in the background.\nnotifyKit.onBackgroundEvent(async () => {});\nAppRegistry.registerComponent('a', () => App);\n";

    it('finds the call with its comment and the import, and removes them', () => {
      const owned = recognise('index.js', after);
      expect(ids(owned)).toEqual(['bg-handler-import:distinctive', 'bg-handler:distinctive']);
      expect(undo(after, owned)).toBe(before);
    });

    it('leaves a handler that does something', () => {
      const text = "import notifyKit from 'react-native-notify-kit';\nnotifyKit.onBackgroundEvent(async () => { log(); });\n";
      expect(recognise('index.js', text)).toEqual([]);
    });
  });

  describe('the web flows', () => {
    it('finds the side-effect import of the client module', () => {
      const text = "import { createApp } from 'vue';\nimport './lib/espresso-notify';\n\ncreateApp(App);\n";
      const owned = recognise('src/main.ts', text);
      expect(ids(owned)).toEqual(['web-import:distinctive']);
      expect(undo(text, owned)).toBe("import { createApp } from 'vue';\n\ncreateApp(App);\n");
    });

    it('finds the component of a Next.js layout, inline after <body> and on its own line', () => {
      const inline = "import { EspressoNotify } from '../lib/EspressoNotify';\nexport default function L({ children }) {\n  return <html><body><EspressoNotify />{children}</body></html>;\n}\n";
      const owned = recognise('app/layout.tsx', inline);
      expect(ids(owned)).toEqual(['web-component:distinctive', 'web-import:distinctive']);
      expect(undo(inline, owned)).toBe('export default function L({ children }) {\n  return <html><body>{children}</body></html>;\n}\n');
      const lines = "export default function L({ children }) {\n  return (\n    <body>\n      <EspressoNotify />\n      {children}\n    </body>\n  );\n}\n";
      expect(undo(lines, recognise('app/layout.tsx', lines))).toBe('export default function L({ children }) {\n  return (\n    <body>\n      {children}\n    </body>\n  );\n}\n');
    });

    it('finds the Astro script that only loads the client, also at the end of a file with no final break', () => {
      const before = '---\nconst a = 1;\n---\n<html><body><slot /></body></html>';
      const after = `${before}\n<script>\n  import '../lib/espresso-notify';\n</script>`;
      const owned = recognise('src/layouts/Layout.astro', after);
      expect(ids(owned)).toEqual(['web-import:distinctive']);
      expect(undo(after, owned)).toBe(before);
    });
  });

  describe('the native files', () => {
    it('classes the Podfile line as generic and ignores it in a comment', () => {
      const text = "target 'A' do\n  # use_frameworks! :linkage => :dynamic\n  use_frameworks! :linkage => :dynamic\n  use_react_native!\nend\n";
      const owned = recognise('ios/Podfile', text);
      expect(ids(owned)).toEqual(['podfile-frameworks:generic']);
      expect(undo(text, owned)).toBe("target 'A' do\n  # use_frameworks! :linkage => :dynamic\n  use_react_native!\nend\n");
    });

    it('finds the guarded start of Firebase (distinctive) and its import (generic) in Swift, not in a comment', () => {
      const text =
        'import UIKit\nimport FirebaseCore\n\nclass AppDelegate {\n  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [String: Any]?) -> Bool {\n    if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {\n      FirebaseApp.configure()\n    }\n    return true\n  }\n}\n/*\nif Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {\n  FirebaseApp.configure()\n}\n*/\n';
      const owned = recognise('ios/App/AppDelegate.swift', text);
      expect(ids(owned)).toEqual(['appdelegate-firebase:distinctive', 'appdelegate-import:generic']);
    });

    it('finds the method of the 0.88 template with the window property as one distinctive edit', () => {
      const before = 'import FirebaseCore\nclass AppDelegate {\n  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: Any?) -> Bool {\n    start()\n  }\n}\n';
      const method = [
        '',
        '  var window: UIWindow?',
        '',
        '  func application(',
        '    _ application: UIApplication,',
        '    willFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil',
        '  ) -> Bool {',
        '    if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {',
        '      FirebaseApp.configure()',
        '    }',
        '    return true',
        '  }',
      ].join('\n');
      const at = before.indexOf('  }\n}\n') + 4;
      const after = `${before.slice(0, at)}${method}\n${before.slice(at)}`;
      const owned = recognise('ios/App/AppDelegate.swift', after).filter((o) => o.id === 'appdelegate-firebase');
      expect(owned).toHaveLength(1);
      expect(undo(after, owned)).toBe(before);
    });

    it('finds the background mode and the push key as generic, and gives back <dict/>', () => {
      const plist = '<plist version="1.0">\n<dict>\n\t<key>A</key>\n\t<string>b</string>\n\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>remote-notification</string>\n\t</array>\n</dict>\n</plist>\n';
      const owned = recognise('ios/App/Info.plist', plist);
      expect(ids(owned)).toEqual(['plist-bg-modes:generic']);
      expect(undo(plist, owned)).toBe('<plist version="1.0">\n<dict>\n\t<key>A</key>\n\t<string>b</string>\n</dict>\n</plist>\n');
      const ent = '<plist version="1.0">\n  <dict>\n    <key>aps-environment</key>\n    <string>development</string>\n  </dict>\n</plist>\n';
      const aps = recognise('ios/App/App.entitlements', ent);
      expect(ids(aps)).toEqual(['entitlements-aps:generic']);
      expect(undo(ent, aps)).toBe('<plist version="1.0">\n  <dict/>\n</plist>\n');
      expect(recognise('ios/App/App.entitlements', '<plist>\n<dict>\n<!-- <key>aps-environment</key> -->\n</dict>\n</plist>\n')).toEqual([]);
    });

    it('finds the Gradle lines: the classpath generic, the guarded apply distinctive; comments are nothing', () => {
      const root = 'buildscript {\n  dependencies {\n    classpath("com.google.gms:google-services:4.4.4")\n    // classpath("com.google.gms:google-services:4.4.4")\n  }\n}\n';
      expect(ids(recognise('android/build.gradle', root))).toEqual(['gradle-root:generic']);
      const app = "apply plugin: 'com.android.application'\nandroid {}\nif (file(\"google-services.json\").exists()) {\n    apply plugin: 'com.google.gms.google-services'\n}";
      const owned = recognise('android/app/build.gradle', app);
      expect(ids(owned)).toEqual(['gradle-app:distinctive']);
      expect(undo(app, owned)).toBe("apply plugin: 'com.android.application'\nandroid {}");
    });

    it('finds the permission of the manifest as generic, never inside a comment', () => {
      const text = '<manifest>\n    <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>\n    <!-- <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/> -->\n    <application/>\n</manifest>\n';
      const owned = recognise('android/app/src/main/AndroidManifest.xml', text);
      expect(ids(owned)).toEqual(['android-permission:generic']);
    });

    it('reads native files only under the ios/ and android/ folders of the app', () => {
      expect(recognise('node_lib/android/AndroidManifest.xml', '<manifest>\n<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>\n</manifest>\n')).toEqual([]);
    });
  });
});
