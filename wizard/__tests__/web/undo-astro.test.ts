// feature: platform.installer
// SWF-07, SWF-09.7: `--undo` takes the script of the Astro layout out with its tags and gives the file back byte for byte.
import { undo } from '../../src/engine/undo';
import { run, type RunDeps } from '../../src/run';
import { rig, type Rig } from '../helpers/io';
import { FAKE_WORKER, webApp, type WebFrameworkTemplate, type WebTemplate } from '../helpers/web';

const ROOT = '/work/app';
const PACKAGE = {
  [`${ROOT}/node_modules/@espresso-notify/web/package.json`]: JSON.stringify({ name: '@espresso-notify/web', version: '0.2.0', exports: { './sw.js': './dist/sw.js' } }),
  [`${ROOT}/node_modules/@espresso-notify/web/dist/sw.js`]: FAKE_WORKER,
};
const deps: RunDeps = {
  endpoints: { api: 'https://api.example.test', panel: 'https://panel.example.test' },
  login: async (_io, _options, _endpoints, _state, config) => ({
    ok: true,
    result: { key: 'pk_live_abcdefghijkl', source: 'browser', organization: 'Acme', project: 'Site', webPush: true, originsAdded: config?.web ? [...config.web.origins] : [] },
  }),
};

const snapshot = (r: Rig): Record<string, string> => Object.fromEntries([...r.fs.files].map(([file, bytes]) => [file, bytes.toString('utf8')]));

async function roundTrip(template: WebTemplate | WebFrameworkTemplate, extra: Record<string, string> = {}) {
  const r = rig({ files: { ...PACKAGE, ...webApp(template, ROOT, extra) }, git: '', tty: false });
  const before = snapshot(r);
  expect(await run(['-i', 'web', '--yes'], r.io, deps)).toBe(0);
  const after = snapshot(r);
  expect(await undo(r.io, { yes: true, dryRun: false })).toBe(0);
  return { before, after, restored: snapshot(r) };
}

describe('the script the wizard added to an Astro file goes away with its tags', () => {
  it.each(['astro', 'astro-layout', 'astro-island'] as const)('%s: the tree comes back byte for byte', async (template) => {
    const { before, after, restored } = await roundTrip(template);
    const edited = Object.keys(after).filter((file) => file.endsWith('.astro') && after[file] !== before[file]);
    expect(edited).toHaveLength(1);
    expect(after[edited[0]]).toMatch(/<script>\n {2}import '[^']*espresso-notify';\n<\/script>/);
    expect(after[edited[0]]).not.toMatch(/@espresso-notify (?:begin|end)/);
    expect(restored).toEqual(before);
  });

  it('a layout that has its own script keeps it, and a file with no final line break gets it back', async () => {
    const own = '<html>\n<body><slot /></body>\n</html>\n<script>\n  console.log("mine");\n</script>\n';
    const mine = await roundTrip('astro-layout', { 'src/layouts/Layout.astro': own });
    expect(mine.restored).toEqual(mine.before);
    const bare = await roundTrip('astro-layout', { 'src/layouts/Layout.astro': '<html><body><slot /></body></html>' });
    expect(bare.restored).toEqual(bare.before);
    const crlf = await roundTrip('astro-layout', { 'src/layouts/Layout.astro': '<html>\r\n<body><slot /></body>\r\n</html>\r\n' });
    expect(crlf.restored).toEqual(crlf.before);
  });
});
