import { entitlementsTemplate } from '../../src/bare/ios/plist';
import '../../src/bare/owned';
import { createdFile } from '../../src/engine/created';
import { keyOf } from '../../src/js/owned';
import { withImportAfterLastImport } from '../../src/web/owned';
import { MARK_TEXT } from '../../src/engine/insert';
import { configBody } from '../../src/js/config-file';
import { clientBody, componentBody, pluginBody } from '../../src/web/client-module';
import { REMIX_ENTRY_CLIENT } from '../../src/web/react-entry';

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { nodeEngineIo } from '../../src/engine/io';

const WORKER = Buffer.from('self.addEventListener("push", (e) => post("espresso:push"));\n');

// feature: platform.installer
describe('the files the wizard creates, by their template (WNM-03, WNM-07, WNM-11)', () => {
  it('the key file is the wizard\'s with any public key, and its folder is the wizard\'s', () => {
    expect(createdFile('config/espresso-notify.ts', configBody('pk_live_other'))).toEqual({ id: 'key-file', proven: true, folder: 'config' });
    expect(createdFile('src/configs/espresso-notify.js', configBody('pk_test_1'))).toEqual({ id: 'key-file', proven: true, folder: 'src/configs' });
    expect(keyOf(configBody('pk_live_abc'))).toBe('pk_live_abc');
  });

  it('a key file with an edited line is not proven (asked), and never holds a mark', () => {
    const edited = configBody('pk_live_x').replace('It is public', 'It is public, really');
    expect(createdFile('config/espresso-notify.ts', edited)).toEqual({ id: 'key-file', proven: false, folder: 'config' });
    expect(MARK_TEXT.test(configBody('pk_live_x'))).toBe(false);
  });

  it('the web client module, the Next.js component and the Nuxt plugin match their templates', () => {
    expect(createdFile('src/lib/espresso-notify.ts', clientBody('pk_live_q', 'ts'))).toMatchObject({ id: 'client-module', proven: true, folder: null });
    expect(createdFile('lib/espresso-notify.js', clientBody('pk_live_q', 'js'))).toMatchObject({ proven: true });
    expect(createdFile('lib/espresso-notify.js', clientBody('pk_live_q', 'ts'))).toMatchObject({ proven: false });
    expect(createdFile('src/lib/EspressoNotify.tsx', componentBody())).toMatchObject({ id: 'next-component', proven: true });
    expect(createdFile('app/plugins/espresso-notify.client.ts', pluginBody('../../lib/espresso-notify'))).toMatchObject({ id: 'nuxt-plugin', proven: true });
  });

  it('a framework entry the person may own is the wizard\'s only as an exact copy', () => {
    expect(createdFile('src/hooks.client.ts', "import '../lib/espresso-notify';\n")).toMatchObject({ id: 'hooks-client', proven: true });
    expect(createdFile('src/hooks.client.ts', "import '../lib/espresso-notify';\nexport const handleError = () => {};\n")).toBeNull();
    const entry = withImportAfterLastImport(REMIX_ENTRY_CLIENT, "import '../lib/espresso-notify';");
    expect(createdFile('app/entry.client.tsx', entry)).toMatchObject({ id: 'entry-client', proven: true });
    expect(createdFile('app/entry.client.tsx', REMIX_ENTRY_CLIENT)).toBeNull();
    expect(createdFile('ios/App/App.entitlements', entitlementsTemplate())).toMatchObject({ id: 'entitlements', proven: true });
  });

  it('the worker is the wizard\'s when it holds the bytes of the package; another tool\'s worker is nothing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'created-'));
    try {
      const pkg = join(dir, 'node_modules', '@espresso-notify', 'web');
      mkdirSync(pkg, { recursive: true });
      writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@espresso-notify/web', version: '1.0.0', exports: { './sw.js': './dist/sw.js' } }));
      mkdirSync(join(pkg, 'dist'));
      writeFileSync(join(pkg, 'dist', 'sw.js'), WORKER);
      const context = { io: nodeEngineIo(), root: dir };
      expect(createdFile('public/push/espressonotify/espresso-notify-sw.js', WORKER.toString(), context)).toEqual({ id: 'worker', proven: true, folder: 'public/push/espressonotify' });
      expect(createdFile('public/push/espressonotify/espresso-notify-sw.js', `${WORKER.toString()}// edit\n`, context)).toMatchObject({ proven: false });
      expect(createdFile('public/push/espressonotify/espresso-notify-sw.js', 'self.skipWaiting();\n', context)).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a path the wizard never creates is nothing', () => {
    expect(createdFile('src/other.ts', configBody('pk_live_x'))).toBeNull();
  });
});
