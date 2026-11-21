# Shapes of a config written as code

One folder per shape of `app.config.ts` / `.js` / `.mjs` / `.cjs` that the wizard edits (WAC-01..12 of
`.specs/features/wizard-no-markers-appconfig-2026-11/spec.md`). `expected.<file>` is the file after the wizard wrote
`@espresso-notify/react-native` and the plugins `expo install` adds for the Expo packages; `__tests__/js/app-config-shapes.test.ts`
checks the bytes, a second run (nothing written) and `--undo`. Regenerate the expected files with `UPDATE_SHAPES=1 npx jest
__tests__/js/app-config-shapes.test.ts` and review the diff.

| Folder | Shape | Where the plugins go |
| --- | --- | --- |
| `template-function-app-json` | the `create-expo-app` template as `({ config }) => ({ ...config, ... })`, with `app.json` | `app.json` (WAC-06) |
| `template-function` | the same function, no `app.json` | a `plugins` member that keeps `config.plugins` (WAC-07) |
| `template-object` | the template `app.json` as a typed object literal | a `plugins` member (WAC-01) |
| `define-config` | `defineConfig({...})` imported from another file | its list (WAC-03) |
| `expo-wrapper-satisfies` | `{ expo: {...} } satisfies ...` | the list inside `expo` (WAC-01) |
| `module-exports` | `module.exports = { expo: {...} }` | its list (WAC-01) |
| `async-function-mjs` | `export default async function` | the list it returns (WAC-02) |
| `function-cjs` | a function expression, tabs, no `plugins` | a `plugins` member (WAC-02, WAC-07) |
| `conditional-plugins` | `plugins: IS_DEV ? [...] : []` | `[...(EXPR ?? []), ...]` (WAC-05) |
| `plugins-variable` | `plugins` bound to a list in the file | that list (WAC-04) |
| `plugins-from-other-file` | `plugins: basePlugins(config)` from another file | `[...(EXPR ?? []), ...]` (WAC-05) |
| `gap-config-from-other-file` | `export default makeConfig({...})` from another file | none: one manual step (WAC-12, a gap) |
| `gap-require` | `module.exports = require('./...')` | none: one manual step (WAC-12, a gap) |
