# Security policy

## Reporting a vulnerability

Do not open a public issue for a vulnerability. Report it privately through the **Report a vulnerability** button of the Security tab of this repository (a private security advisory), or write to the maintainers (CaffeeeLabs) through the contact on https://espressonotify.com. Say which package and version you tested, what you did and what happened. We answer as soon as we can; this policy makes no promise about the time of an answer.

## What is in this repository

This repository is a one-way mirror of the two SDKs of Espresso Notify, `@espresso-notify/react-native` (`sdk/`) and `@espresso-notify/web` (`sdk-web/`), and of the setup wizard, `@espresso-notify/wizard` (`wizard/`). The service itself (API, dashboard, workers) is not here. The project key (`pk_`) is public by design and a secret key (`sk_`) is refused by both clients; nothing in the SDKs is secret. The wizard runs on your machine and edits files in your project, so it has a page of its own about what it contains and what it can reach: [`wizard/SECURITY.md`](wizard/SECURITY.md).

## Verify a package

Each version is published by the workflow [`publish-sdk.yml`](.github/workflows/publish-sdk.yml) of this repository, from a tag (`react-native-v<version>`, `web-v<version>` or `wizard-v<version>`) on a commit of `main`, with `npm stage publish --provenance` and no token on a developer machine. The workflow only stages a version: a maintainer approves it on npmjs.com with two-factor authentication, and only then is it public. The first version of a package is the one exception: staging needs the package to exist on npm, so the same workflow publishes that version once, directly, from its tag and with the same provenance. Every later version is staged and approved as described.

1. In your app, `npm audit signatures` checks the registry signature and the provenance attestation of every installed package (npm 9.5 or newer). The npm page of a version shows "Built and signed on GitHub Actions" and links to the commit and the run. If the attestation names another repository, another workflow or a commit that is not on `main`, do not use that version.
2. Check out the tag, then `cd sdk && npm ci --ignore-scripts && npm run verify:dist` (or `cd sdk-web && ...`, or `cd wizard && npm ci --ignore-scripts && npm run verify:dist`). The check rebuilds `dist` in a temporary copy and fails if any file differs, is missing or is extra.
3. The same rebuild of the three packages runs on every push and pull request (job `dist-reproducible` of [`ci.yml`](.github/workflows/ci.yml)), next to the test suites of the three (jobs `sdk-jest`, `sdk-web-jest` and `wizard-jest`), and again before every publish.
4. A publish has two jobs: `build` runs the code of the package and cannot sign, and `publish` checks out the commit, packs its own tarball from the committed files (the tarball `build` makes is only a test input and is never signed) and runs none of the package code. Read both in [`publish-sdk.yml`](.github/workflows/publish-sdk.yml).

More detail is in `sdk/SECURITY.md`, `sdk-web/SECURITY.md` and `wizard/SECURITY.md`.
