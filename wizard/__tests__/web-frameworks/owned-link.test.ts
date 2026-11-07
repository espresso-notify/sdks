// feature: platform.installer
// SWF-10.3: a file the wizard owns (the Next.js client component, the Nuxt plugin) that is a symbolic link to a file outside
// the app is never read, never written and never echoed: the wizard leaves it and prints the reason as a step by hand.
import { readFileSync } from 'node:fs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { nodeEngineIo } from '../../src/engine/io';
import { run } from '../../src/run';
import { rig, type Rig } from '../helpers/io';
import { FAKE_WORKER, webFixture, type WebTemplate } from '../helpers/web';

const ENDPOINTS = { api: 'https://api.example.test', panel: 'https://panel.example.test' };
const GOLD = path.join(__dirname, '..', 'fixtures', 'cli-auth');
const gold = (name: string): Record<string, unknown> => JSON.parse(readFileSync(path.join(GOLD, `${name}.json`), 'utf8'));
const KEY = 'pk_live_SENTINELKEY0123456789';
const PACKAGE_JSON = JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } });
const SENTINEL = 'const LEAKSENTINEL = 1;\n';

describe('SWF-10.3: an owned file that is a link to a file outside the app', () => {
  let dir: string;
  let outside: string;
  let locks: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swf-own-link-'));
    outside = fs.mkdtempSync(path.join(os.tmpdir(), 'swf-own-out-'));
    locks = fs.mkdtempSync(path.join(os.tmpdir(), 'swf-own-lock-'));
  });
  afterAll(() => {
    for (const folder of [dir, outside, locks]) fs.rmSync(folder, { recursive: true, force: true });
  });

  const realRig = (cwd: string): Rig => {
    const r = rig({ git: '', tty: false, cwd });
    r.io.fs = nodeEngineIo().fs;
    r.io.path = path;
    r.io.tmpdir = () => locks;
    r.io.fetch = (async (url: string) => {
      if (String(url).endsWith('/sessions')) return new Response(JSON.stringify({ ...gold('start_201'), session_id: 'ZsessionSENTINELZsessionSENTINELZsession1ab', user_code: 'QRST-VWXY' }), { status: 201 });
      return new Response(JSON.stringify({ ...gold('token_200_approved'), public_key: KEY }), { status: 200 });
    }) as unknown as typeof fetch;
    return r;
  };

  it.each<[WebTemplate, string, string]>([
    ['next-app', 'lib/EspressoNotify.tsx', 'EspressoNotify.tsx'],
    ['nuxt', 'plugins/espresso-notify.client.ts', 'espresso-notify.client.ts'],
  ])('%s: %s is never read nor written and ends in a step by hand with the reason', async (template, owned, name) => {
    const target = path.join(outside, name);
    fs.writeFileSync(target, SENTINEL);
    const app = path.join(dir, template);
    for (const [file, text] of Object.entries(webFixture(template))) {
      fs.mkdirSync(path.dirname(path.join(app, file)), { recursive: true });
      fs.writeFileSync(path.join(app, file), text);
    }
    fs.mkdirSync(path.join(app, 'node_modules', '@espresso-notify', 'web', 'dist'), { recursive: true });
    fs.writeFileSync(path.join(app, 'node_modules', '@espresso-notify', 'web', 'package.json'), PACKAGE_JSON);
    fs.writeFileSync(path.join(app, 'node_modules', '@espresso-notify', 'web', 'dist', 'sw.js'), FAKE_WORKER);
    const link = path.join(app, owned);
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(target, link);

    const r = realRig(app);
    const real = r.io.fs;
    const reads: string[] = [];
    r.io.fs = new Proxy(real, {
      get: (t, prop) => {
        const value = Reflect.get(t, prop) as unknown;
        if (prop !== 'readFileSync' || typeof value !== 'function') return value;
        return (file: string, ...rest: unknown[]) => {
          reads.push(String(file));
          return (value as (...a: unknown[]) => unknown).call(t, file, ...rest);
        };
      },
    });
    await run(['-i', 'web', '--yes', '--key', 'pk_live_abcdefghijkl'], r.io, { endpoints: ENDPOINTS });

    expect(reads.filter((file) => file.startsWith(outside) || file.endsWith(owned))).toEqual([]);
    expect(fs.readFileSync(target, 'utf8')).toBe(SENTINEL);
    expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
    const said = r.out.join('') + r.err.join('');
    expect(said).not.toContain('LEAKSENTINEL');
    expect(said).toContain(`${owned} `);
    expect(said).toMatch(/symbolic link|could not be read/);
  });
});
