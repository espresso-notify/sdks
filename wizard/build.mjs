import { build } from 'esbuild';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The one build of the wizard: every source file and the one library it uses (@babel/parser, once a flow imports it)
// go into a single readable file, dist/wizard.js, so `npx` installs nothing else at run time (supply chain surface, D-7). The output is
// deterministic: the tools are pinned to exact versions, nothing is minified and no path outside the package is written
// into the file, so `npm run verify:dist` can rebuild it and compare it byte by byte.
//
//   ESPRESSO_API_URL=https://api.espressonotify.com npm run build
//   node build.mjs --out-dir <dir>          (tests and verify:dist build elsewhere)
//
// The API address comes from ESPRESSO_API_URL. The address of the dashboard (the page that signs the person in) is
// derived from it; a value this script does not know needs ESPRESSO_PANEL_URL, so a build never ships a wrong host.

/** The API address of production and the dashboard address that goes with it (owner decision D-13, 2026-10-22). */
export const PRODUCTION = { api: 'https://api.espressonotify.com', panel: 'https://espressonotify.com' };

const here = path.dirname(fileURLToPath(import.meta.url));

/** The two addresses for the build, or the reason there are none. */
export function resolveEndpoints(env) {
  const api = env.ESPRESSO_API_URL;
  if (!api) {
    return { error: 'ESPRESSO_API_URL is required. Example: ESPRESSO_API_URL=https://api.espressonotify.com npm run build' };
  }
  const panel = env.ESPRESSO_PANEL_URL || (api === PRODUCTION.api ? PRODUCTION.panel : '');
  if (!panel) {
    return {
      error:
        `ESPRESSO_API_URL "${api}" is not the production address, so the dashboard address cannot be derived from it. ` +
        'Set ESPRESSO_PANEL_URL as well (for example ESPRESSO_PANEL_URL=http://localhost:5173).',
    };
  }
  for (const [name, value] of [['ESPRESSO_API_URL', api], ['ESPRESSO_PANEL_URL', panel]]) {
    let url;
    try {
      url = new URL(value);
    } catch {
      return { error: `${name} "${value}" is not a valid address` };
    }
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
      return { error: `${name} "${value}" must use https (http only on a loopback host)` };
    }
  }
  return { api, panel };
}

/** The notice of the one bundled library, read from its own license file so it follows the pinned version. */
function thirdPartyNotice() {
  const license = readFileSync(path.join(here, 'node_modules', '@babel', 'parser', 'LICENSE'), 'utf8').trimEnd();
  const lines = license.split('\n').map((l) => (l ? ` * ${l}` : ' *'));
  return ['', '/*!', ' * Third-party notice: @babel/parser', ' *', ...lines, ' */', ''].join('\n');
}

export async function run(argv, env) {
  const outFlag = argv.indexOf('--out-dir');
  const outDir = path.resolve(outFlag >= 0 ? argv[outFlag + 1] : path.join(here, 'dist'));
  const endpoints = resolveEndpoints(env);
  if (endpoints.error) {
    console.error(`[build] ERROR: ${endpoints.error}`);
    return 1;
  }
  console.info(`[build] API ${endpoints.api}, dashboard ${endpoints.panel}`);

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const outfile = path.join(outDir, 'wizard.js');
  await build({
    absWorkingDir: here,
    entryPoints: ['src/index.ts'],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    minify: false,
    sourcemap: false,
    charset: 'utf8',
    legalComments: 'eof',
    preserveSymlinks: true,
    banner: { js: '#!/usr/bin/env node' },
    define: {
      __ESPRESSO_API_URL__: JSON.stringify(endpoints.api),
      __ESPRESSO_PANEL_URL__: JSON.stringify(endpoints.panel),
    },
    logLevel: 'warning',
  });
  const code = readFileSync(outfile, 'utf8');
  writeFileSync(outfile, code.trimEnd() + '\n' + thirdPartyNotice());
  console.info(`[build] Done: ${outfile}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await run(process.argv.slice(2), process.env));
}
