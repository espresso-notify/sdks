# Security of the `@espresso-notify/wizard` package

The setup wizard runs on your machine, reads your project and edits files in it, so this page says what the package contains, what it can reach on the network, and how you check each statement yourself. Every statement below is followed by the test or the command that proves it.

## Status

**The package is published on npm** as `@espresso-notify/wizard`, from version `0.2.0`. The checks below apply to each published version, and the code can be read and rebuilt in the public mirror, https://github.com/espresso-notify/sdks, folder `wizard/`.

## What the package contains

- **No runtime dependency.** `package.json` has no `dependencies`, `peerDependencies` or `optionalDependencies`, so `npx @espresso-notify/wizard` installs nothing besides the package itself.
  Proof: `wizard/__tests__/package.test.ts` (the cases "the manifest declares no runtime dependency field" and "the bundle loads only Node modules"), run by the job `wizard-jest` of `.github/workflows/ci.yml`.
- **One readable file.** The command is `dist/wizard.js`, the plain output of the build: nothing is minified or obfuscated. The only library inside it is `@babel/parser`, bundled at an exact version, with its license notice at the end of the file. It loads nothing but Node modules.
  Proof: `cd wizard && npm ci --ignore-scripts && npm run verify:dist` rebuilds the file in a temporary copy and fails if a single byte differs, is missing or is extra. The same rebuild runs on every push (job `dist-reproducible` of `ci.yml`) and before every publish.
- **A bill of materials.** A CycloneDX file lists the package and the bundled library with its version, license and hash from `package-lock.json`.
  Proof: `node ../scripts/gen-wizard-sbom.mjs --check .` from the `wizard` folder fails when the lock does not back the bundled library; `wizard/__tests__/sbom.test.ts` covers the cases. The publish run writes the file next to the tarball.

## What it can reach on the network

- **One address.** The only network destination of the wizard itself is the Espresso Notify API address written into the build, and only the browser sign-in calls it. With `--key`, `--skip-connect` or `--dry-run` the wizard makes no request at all.
  Proof: `wizard/__tests__/privacy/privacy.test.ts` (every flow records each address it fetched and fails on any other) and `wizard/__tests__/package.test.ts` (the sources name no host besides the API, the documentation links it prints and `localhost`, import no Node network module, and call `fetch` in two places only: the sign-in and the wiring of the real function).
- **Only these commands, never through a shell.** Besides the sign-in, the wizard starts your package manager (`npm`, `yarn`, `pnpm` or `bun`), `npx expo install`, `npx eas-cli@latest init` after you confirm it, `pod install` and a read-only `git` look at the work tree. They run in your project, with an argument list and never through a shell, and they reach the network on their own account (the registry, Expo).
  Proof: `wizard/__tests__/privacy/privacy.test.ts` (an allowlist of processes for every flow, and "every spawn call passes shell: false").
- **No telemetry, no version check.** The wizard sends no analytics, crash reports or usage counts, writes no log file, and does not ask the registry whether a newer version exists. This follows from the points above: the sign-in is the only request it makes.
  Proof: `wizard/__tests__/privacy/privacy.test.ts` ("no telemetry host or client in the source or in dist/wizard.js", "no log, report or hidden folder").
- **No secret in the output.** The sign-in session, the verifier and the code are printed only where you compare them with the page, and the environment of a failing command is never printed.
  Proof: `wizard/__tests__/privacy/privacy.test.ts` ("no sentinel value in the output").

## How a version is built and published

Each version is staged by the workflow [`publish-sdk.yml`](.github/workflows/publish-sdk.yml) of the public mirror, from a tag `wizard-v<version>` on a commit of `main`, with `npm stage publish --provenance` and no token on a developer machine. A maintainer approves the staged version on npmjs.com with two-factor authentication, and only then is it public. The first version of a package is the one exception: staging needs the package to exist on npm, so the same workflow publishes that version once, directly, from its tag and with the same provenance. Every later version is staged and approved as described.

- **The job that runs the package code cannot sign.** The job `build` installs with `npm ci --ignore-scripts`, runs the tests, `verify:dist` and the bill of materials, packs a tarball with `npm pack --ignore-scripts` that is only a test input and is never signed. It has a read-only token, no `id-token` and no environment.
- **The job that signs runs none of it.** The job `publish` checks out the commit, installs nothing, refuses a manifest with an install script or bundled dependencies, packs the tarball itself from the committed files with `npm pack --ignore-scripts`, checks that the production API address is inside and that the placeholder the build leaves is not, and only then runs `npm stage publish <file>.tgz --provenance --ignore-scripts`. It never reads the tarball of `build`, so what is signed is exactly the commit.
  Proof: read the two jobs in `.github/workflows/publish-sdk.yml`.

## Verify a version you installed

1. `npm audit signatures` in your project checks the registry signature and the provenance attestation of every installed package (npm 9.5 or newer). The npm page of a version shows "Built and signed on GitHub Actions" and links to the commit and the run. If the attestation names another repository, another workflow or a commit that is not on `main`, do not use that version.
2. Check out the tag `wizard-v<version>` of the mirror and run `cd wizard && npm ci --ignore-scripts && npm run verify:dist`, then compare `dist/wizard.js` with the file in your `node_modules` (`diff`).
3. `node ../scripts/gen-wizard-sbom.mjs --check .` from the `wizard` folder checks the bill of materials against the lock.

## Report a vulnerability

Report it privately: use the "Report a vulnerability" button in the Security tab of the public mirror, or write to the maintainers (CaffeeeLabs) through the contact on https://espressonotify.com. Do not open a public issue for a vulnerability.
