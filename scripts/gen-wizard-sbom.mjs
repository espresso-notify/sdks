#!/usr/bin/env node
/**
 * gen-wizard-sbom: write the CycloneDX 1.5 software bill of materials of `@espresso-notify/wizard`.
 *
 * The wizard has no runtime dependency. It ships one file, `dist/wizard.js`, with one library bundled into it
 * (`@babel/parser`, with its license notice at the end of the file). The bill lists the package itself and that
 * library, each with name, version, license and the hash the lock file records, so a reader can compare it with
 * the lock and with the bundle. Tools that only build or test the package never reach the user and are not listed.
 *
 *   node ../scripts/gen-wizard-sbom.mjs <package dir> [--out <file>]     write the bill (standard output without --out)
 *   node ../scripts/gen-wizard-sbom.mjs --check <package dir> [--sbom <file>]
 *
 * The output is deterministic: no clock, no path, no host name. The serial number is made from the hash of the lock.
 * `--check` rebuilds the expected bill from `package.json` and `package-lock.json` and exits 1 when the lock does not
 * hold a bundled library with the version `package.json` pins, or (with `--sbom`) when the components of that file
 * differ from the lock. Only Node modules; the script has no dependency.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The libraries that `build.mjs` bundles into `dist/wizard.js` (keep in step with the notice that script appends). */
export const BUNDLED = ['@babel/parser'];

const purl = (name, version) => `pkg:npm/${name.replace('@', '%40')}@${version}`;

/** The expected bill, or throws an Error that says why the lock cannot back it. */
export function buildSbom(pkgDir) {
  const read = (name) => readFileSync(path.join(pkgDir, name));
  const pkg = JSON.parse(read('package.json').toString('utf8'));
  const lockRaw = read('package-lock.json');
  const lock = JSON.parse(lockRaw.toString('utf8'));
  const declared = { ...pkg.dependencies, ...pkg.devDependencies };
  const lockSha = createHash('sha256').update(lockRaw).digest('hex');

  const components = BUNDLED.map((name) => {
    const entry = lock.packages?.[`node_modules/${name}`];
    if (!entry) throw new Error(`${name} is bundled into the wizard but package-lock.json has no entry for it`);
    if (declared[name] !== entry.version) {
      throw new Error(`${name} is ${declared[name] ?? 'not declared'} in package.json but ${entry.version} in package-lock.json`);
    }
    const match = /^sha512-(.+)$/.exec(entry.integrity ?? '');
    if (!match) throw new Error(`${name} has no sha512 integrity in package-lock.json`);
    if (!entry.license) throw new Error(`${name} has no license in package-lock.json`);
    return {
      type: 'library',
      'bom-ref': purl(name, entry.version),
      name,
      version: entry.version,
      scope: 'required',
      licenses: [{ license: { id: entry.license } }],
      hashes: [{ alg: 'SHA-512', content: Buffer.from(match[1], 'base64').toString('hex') }],
      purl: purl(name, entry.version),
    };
  }).sort((a, b) => (a.name < b.name ? -1 : 1));

  const self = {
    type: 'application',
    'bom-ref': purl(pkg.name, pkg.version),
    name: pkg.name,
    version: pkg.version,
    licenses: [{ license: { id: pkg.license } }],
    purl: purl(pkg.name, pkg.version),
  };
  const h = lockSha;
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`,
    version: 1,
    metadata: {
      component: self,
      properties: [{ name: 'package-lock.json:sha256', value: lockSha }],
    },
    components,
    dependencies: [{ ref: self['bom-ref'], dependsOn: components.map((c) => c['bom-ref']) }],
  };
}

export const render = (sbom) => JSON.stringify(sbom, null, 2) + '\n';

/** The problems of a given bill against the expected one, as messages (empty when they agree). */
export function compareComponents(expected, actual) {
  const key = (c) => `${c.name}@${c.version}|${(c.hashes ?? []).map((x) => `${x.alg}:${x.content}`).join(',')}|${(c.licenses ?? []).map((l) => l.license?.id).join(',')}`;
  const want = new Set((expected.components ?? []).map(key));
  const got = new Set((actual.components ?? []).map(key));
  const problems = [];
  for (const k of want) if (!got.has(k)) problems.push(`missing from the bill or different from the lock: ${k.split('|')[0]}`);
  for (const k of got) if (!want.has(k)) problems.push(`in the bill but not backed by the lock: ${k.split('|')[0]}`);
  return problems;
}

export function main(argv) {
  const args = argv.slice();
  const take = (flag) => {
    const i = args.indexOf(flag);
    if (i < 0) return undefined;
    const [, value] = args.splice(i, 2);
    return value;
  };
  const check = args.includes('--check');
  if (check) args.splice(args.indexOf('--check'), 1);
  const out = take('--out');
  const sbomFile = take('--sbom');
  const dir = path.resolve(args[0] ?? '.');
  let expected;
  try {
    expected = buildSbom(dir);
  } catch (e) {
    console.error(`[sbom] FAIL: ${e.message}`);
    return 1;
  }
  if (!check) {
    if (out) writeFileSync(out, render(expected));
    else process.stdout.write(render(expected));
    return 0;
  }
  let problems = [];
  if (sbomFile) {
    try {
      const actual = JSON.parse(readFileSync(sbomFile, 'utf8'));
      problems = compareComponents(expected, actual);
    } catch (e) {
      problems = [`cannot read the bill ${sbomFile}: ${e.message}`];
    }
  }
  if (problems.length) {
    for (const p of problems) console.error(`[sbom] FAIL: ${p}`);
    return 1;
  }
  console.info(`[sbom] OK: ${expected.components.length} bundled component(s) match package-lock.json`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
