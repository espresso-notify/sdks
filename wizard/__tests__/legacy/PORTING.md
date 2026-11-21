# Porting the legacy `setup` suites to the new wizard (T36)

Decision of the owner (2026-11-04): the legacy cases are **not** copied verbatim. Every legacy case whose behavior still holds
under the new spec became a new test that asserts the same behavior against the new flow (`wizard/src/run.ts`); the cases that
only encode the flow the new spec replaces are not ported and leave with the old command at T62. The originals stay in `sdk/`
and keep passing until then.

T62 removed the originals from `sdk/` (the names below are the names they had; `git log` of `sdk/__tests__/` holds them).

Files: `setup-wizard.test.ts` (from `sdk/__tests__/setup-wizard.test.ts`, 297 cases), `setup-wizard-expo-cli.test.ts` (from
`sdk/__tests__/setup-wizard-expo-cli.test.ts`, 23 cases, the REAL `npx expo install` of Expo 54 and 57, offline) and
`harness.ts` (the way a case reaches the new command). Both files carry `feature: platform.installer`.

Result: 273 + 14 cases ported (287) and 10 not ported in the first suite; 23 of 23 ported in the second.

## What the harness does (and why a ported case reads like the legacy one)

- `run(argv, cwd, opts)` takes the legacy argument list (`['setup', '--yes']`; the word `setup` is dropped) and runs `run()` of
  the new command on a project folder on disk, with a fake `spawn`. It adds `--allow-dirty` (a scratch folder is no git
  repository), `--skip-code` (the cases are about the Expo config; the code edit has its own suites) and `--key
  pk_live_xxxxxxxxxxxx` unless the case passes its own key or runs with `--dry-run`.
- The legacy fixtures had no bundle id, application id or EAS project id. The new command asks for them and, without a terminal,
  lists each as a manual step (SW2-04.3, SW2-04.4, asserted in `__tests__/expo/app-identity.test.ts`). A fixture written as an
  object gets the three added (`withIdentity`); a fixture written as text is kept byte for byte, and the harness takes those
  three steps out of what it returns: `out` has no line and no count for them (and the closing is `Done.` or `Nothing to change.`
  when they were the only steps), `manual` lists the other steps, `exit` is 0 when they were the only ones left. `code` and
  `raw` are what the command really returned. Cases that need the checks closing (`Finished what the wizard can do...`) use a
  fixture with the identity inside.
- The snippet that `--skip-code` prints names the SDK; it is taken out of `out` (it stays in `raw`).
- `1 manual step left` became `manual` of length 1 (the new closing says `N manual step(s) left` and lists the steps before the count).

## Cases whose assertion changed beyond those rules

| Ported case (same name unless stated) | What changed and why |
| --- | --- |
| the EAS project id: tells the user to run `eas init` | the text is `npx eas-cli@latest init` in the manual step (SW2-04.5); asserted on `full` because the harness hides identity steps |
| the public key: prints the snippet filled with a pk_ key, writes the key nowhere | the snippet is read from `raw` |
| the public key: does not ask anything with --yes / stops when the user declines | the answers come from `answers` of the harness instead of a piped stdin |
| app.config.*: does not ask for the step when the file already mentions the plugin | the closing is the check (`Check that app.config.ts lists ...`), not the word `mentions` |
| SSF-02.15 (code config that only names the package) | the fixtures export a call (`makeConfig(...)`), because a literal object is read and edited by T33 (`__tests__/js/app-config-plugin.test.ts`); the fallback path the legacy case covers is for exports the wizard cannot read as an object literal |
| SSF-02.16 (app.json lists the plugin next to app.config.*) | the wording is `app.json lists it and app.config.ts spreads "config"` in the check; the non-spread fixtures export a call, for the same reason |
| the same on every system: Windows backslash plugin present | the warning names `EAS Build (Linux or macOS)` and `needs "<plugin>" with "/"` |
| the same on every system: whole run under path.posix and path.win32 | the in-memory file system is `__tests__/helpers/memfs.ts` (with the `/` refusal on win32); the line `Expo SDK 53` is not printed any more, the exit code 0 proves the installed SDK was read instead of the range |
| Expo rewrites app.json during `expo install`: a file with comments | the manual step is found in `manual`, not by a `- add` line |
| Expo replaces a link or changes the permissions: read-only app.json and link to a read-only file | the write failure is `app.json is read-only` and the manual step does not list the plugin lines the legacy step listed (a gap of the new flow, reported as a follow-up) |
| Expo replaces a link: --dry-run on a read-only app.json | the dry-run closing is `Dry run: nothing is written.` |
| Expo replaces a link: when the link cannot be made again (EPERM) | the explanation is in the manual step, which now comes before the count |
| Expo replaces a link: when the permissions cannot be set again | the fixture has the identity inside (the checks closing is printed only when no step is left) and the fake `chmod` fails once, on the put-back, because the writer also changes the mode of the file it writes |
| second suite: app.config.ts that already lists the plugin | the closing is `Check that app.config.ts lists ...` (kept, the legacy expectation) |
| second suite: the manual steps | `manual` of the harness instead of the text `1 manual step left` |

## Cases reversed by the owner decision of 2026-11-16 (the wizard edits app.config.*)

The owner decided on 2026-11-16 that the wizard writes the plugins into a config written as code (WAC-01..17 of
`.specs/features/wizard-no-markers-appconfig-2026-11/spec.md`). The legacy cases that asserted "never edited, a manual step"
(SSF-02.3, SSF-02.4), the "check the file" closings of SSF-02.15 and SSF-02.16 and the "goes on to the manual step" of
SSF-02.2 with a code config now assert the opposite: the plugin is in the object Expo receives (or in `app.json` when the code
spreads it, WAC-06), exit 0 and no manual step; an export the wizard cannot reach is the manual step with the exact line
(WAC-12), and it still explains the precedence when `app.json` lists the plugin. The tables below keep the legacy names.

## The first suite, case by case (`sdk/__tests__/setup-wizard.test.ts`)

| Legacy case | Status | Ported as / reason |
| --- | --- | --- |
| detection and refusals (exit 1) refuses a folder without package.json | ported | same name |
| detection and refusals (exit 1) routes a project without expo and with react-native to the React Native CLI flow | ported, renamed: detection and refusals (exit 1) routes a project without expo and with react-native to the React Native flow, not to a refusal | the 0.1.0 bare flow ran `npm install` of its own; the project is routed to the React Native integration, which the next phases fill (T38 on) |
| detection and refusals (exit 1) refuses Expo SDK 52 (version read from node_modules) and says the floor | ported | same name |
| detection and refusals (exit 1) reads the Expo SDK from the range in package.json when expo is not installed yet | ported | same name |
| detection and refusals (exit 1) goes on, with a warning, when the Expo SDK cannot be read (for example "latest") | ported, renamed: detection and refusals (exit 1) goes on when the Expo SDK cannot be read (for example "latest"); the SW2 spec has no warning for it | the SW2 spec (SW2-02.2) refuses a known SDK below the floor and says nothing about an unreadable range; the going-on part is kept, the warning text is dropped |
| detection and refusals (exit 1) refuses an unknown flag with the usage | ported | same name |
| detection and refusals (exit 1) prints the usage with the exit codes for --help | ported | same name |
| the install step runs `npx expo install` with the exact argument list, no shell | ported | same name |
| the install step on Windows runs it through cmd.exe, because Node refuses to spawn a .cmd without a shell (EINVAL) | ported | same name |
| the install step on Windows names the command interpreter by the ComSpec variable, never by a bare file name | ported | same name |
| the install step on Windows falls back to the System32 cmd.exe when ComSpec is not set | ported | same name |
| the install step on Windows ignores a ComSpec that is not an absolute path ("cmd.exe") | ported | same name |
| the install step on Windows ignores a ComSpec that is not an absolute path ("..\\evil\\cmd.exe") | ported | same name |
| the install step on Windows ignores a ComSpec that is not an absolute path (".\\cmd.exe") | ported | same name |
| the install step on Windows ignores a ComSpec that is not an absolute path ("") | ported | same name |
| the install step on Windows ignores a ComSpec that is not an absolute path ("   ") | ported | same name |
| the install step linux ignores ComSpec | ported | same name |
| the install step darwin ignores ComSpec | ported | same name |
| the install step on linux still runs npx itself, with no cmd.exe in between | ported | same name |
| the install step on darwin still runs npx itself, with no cmd.exe in between | ported | same name |
| the install step skips it, and says so, when the seven packages are already in package.json | ported, renamed: the install step skips it when the seven packages are already in package.json | no process starts (kept); the message `already installed` is not in SW2-04, the plan shows no `Will run` line instead |
| the install step still runs it when only expo-secure-store is missing (an app set up before the wizard added it) | ported | same name |
| the install step exits 2 and prints the command to run by hand when the install fails | ported | same name |
| the install step exits 2 when npx cannot be started | ported | same name |
| the Expo flow makes no copy of a file (wizard-backup-folder WB-11) edits app.json and leaves no .bak, no backup folder and no .gitignore behind; the folder holds the same files plus the edit | ported | same name |
| app.json (exit 0) adds the plugin to expo.plugins and keeps everything else | ported | same name |
| app.json (exit 0) keeps the plugins that are there and the formatting (4 spaces, no trailing newline) | ported | same name |
| app.json (exit 0) works on a flat app.json (no "expo" wrapper) | ported | same name |
| app.json (exit 0) does not add the plugin again when it is already listed as a string | ported | same name |
| app.json (exit 0) does not add the plugin again when it is already listed as a [name, options] pair | ported | same name |
| app.json (exit 0) leaves an app.json that is not valid JSON alone and exits 2 | ported | same name |
| app.config.js / app.config.ts are never edited, and the plugin line is a manual step (SSF-02.3, SSF-02.4) app.config.js: prints the exact line, changes nothing, says "1 manual step left" and exits 2 | ported | same name |
| app.config.js / app.config.ts are never edited, and the plugin line is a manual step (SSF-02.3, SSF-02.4) app.config.ts: prints the exact line, changes nothing, says "1 manual step left" and exits 2 | ported | same name |
| app.config.js / app.config.ts are never edited, and the plugin line is a manual step (SSF-02.3, SSF-02.4) app.config.mjs: prints the exact line, changes nothing, says "1 manual step left" and exits 2 | ported | same name |
| app.config.js / app.config.ts are never edited, and the plugin line is a manual step (SSF-02.3, SSF-02.4) app.config.cjs: prints the exact line, changes nothing, says "1 manual step left" and exits 2 | ported | same name |
| app.config.js / app.config.ts are never edited, and the plugin line is a manual step (SSF-02.3, SSF-02.4) does not ask for the step when the file already mentions the plugin, and a second run exits 0 | ported | same name |
| app.config.js / app.config.ts are never edited, and the plugin line is a manual step (SSF-02.3, SSF-02.4) with --dry-run exits 0 and still prints the line | ported, renamed: app.config.js / app.config.ts are never edited, and the plugin line is a manual step (SSF-02.3, SSF-02.4) with --dry-run ends with the code of the real run (2, the manual step) and still prints the line (SW2-03.2) | SW2-03.2 makes the dry run end with the code of the real run; the real run ends with 2 for this config |
| app.config.js / app.config.ts are never edited, and the plugin line is a manual step (SSF-02.3, SSF-02.4) finds App.Config.TS written with other capitals | ported | same name |
| the EAS project id tells the user to run `eas init`, and does not run it, when extra.eas.projectId is missing | ported | same name |
| the EAS project id says nothing about `eas init` when the id is there | ported | same name |
| the public key refuses a secret key (sk_) with a security message, before anything runs, and never prints it | ported | same name |
| the public key refuses a value that is not a public key | ported | same name |
| the public key prints the usePushNotifications snippet filled with a pk_ key, and writes the key nowhere | ported | same name |
| the public key prints the snippet with a placeholder when no key is given | not ported | replaced by SW2-01.16: without `--key` the new command signs in through the browser (T28, T79); a sample key exists only for `--dry-run` |
| the public key asks for the key when interactive, and uses the answer | not ported | replaced by SW2-01 (login in the browser, key of ONE project); the new command does not ask for a typed key (`--skip-connect` pastes one: `key-source.test.ts`) |
| the public key refuses a secret key typed at the prompt | not ported | replaced by SW2-01.28 (`sk_` refused in `--key` and in `ESPRESSO_PUBLIC_KEY`: `key-source.test.ts`); a typed key does not exist in the new flow |
| the public key does not ask anything with --yes | ported | same name |
| the public key stops without changing anything when the user declines the confirmation | ported | same name |
| --dry-run prints what it would do and touches nothing: no process, no file | ported | same name |
| --dry-run still refuses what a real run refuses | not ported | replaced by SW2-01.16: `--dry-run` uses the sample key and ignores `--key` (the order is fixed in `key-source.ts`, asserted in `key-source.test.ts`) |
| a second run (idempotency) changes nothing and says so | ported | same name |
| a second run (idempotency) after a first run, the second run edits nothing (app.json is stable) | ported | same name |
| what the wizard leaves to you ends with the manual checklist | not ported | replaced by SW2-07 (the closing lists the steps left and the missing Apple/Google credentials, never `Expo Go` and `development build` advice) |
| what the wizard leaves to you prints the six steps in order | not ported | replaced by SW2-07 (no `[n/6]` narrative; the steps are the plan, the diff and the closing) |
| the package (ES-09 AC 1) declares one bin and ships it | not ported | replaced by SW2-12 (`wizard/__tests__/package.test.ts`: the manifest of `@espresso-notify/wizard`); the ES-09 case reads `sdk/bin/setup.js`, which T62 removes |
| the package (ES-09 AC 1) starts with a node shebang and is executable | not ported | replaced by SW2-12 (`wizard/__tests__/build.test.ts`, `verify-dist.test.ts`: the bundle starts with the shebang); the ES-09 case reads `sdk/bin/setup.js` |
| the package (ES-09 AC 1) adds no runtime dependency and requires only Node built-ins | not ported | replaced by SW2-12 (`wizard/__tests__/package.test.ts`: no runtime dependency; the bundle is one file); the ES-09 case reads `sdk/bin/setup.js` |
| expo install that exits 1 after a good install (SSF-02.1, SSF-02.2) goes on, with a warning that names the exit code, when every package is in package.json | ported | same name |
| expo install that exits 1 after a good install (SSF-02.1, SSF-02.2) with an app.config.ts it goes on to the manual step instead of stopping at the install | ported | same name |
| expo install that exits 1 after a good install (SSF-02.1, SSF-02.2) still stops with 2 when a package is missing after the failed install | ported | same name |
| expo install that exits 1 after a good install (SSF-02.1, SSF-02.2) stops with 2 when package.json cannot be read again | ported | same name |
| expo install that exits 1 after a good install (SSF-02.1, SSF-02.2) counts a package in devDependencies as installed | ported | same name |
| expo install that stops after the install and is run again (EXPI-01, D-229) runs the same command once more, with nothing added, and finishes without an error (AC 1, 2) | ported | same name |
| expo install that stops after the install and is run again (EXPI-01, D-229) does not run it a third time when the second run exits with an error too (AC 3) | ported | same name |
| expo install that stops after the install and is run again (EXPI-01, D-229) runs it once with app.config.js, which the CLI cannot edit (AC 4) | ported | same name |
| expo install that stops after the install and is run again (EXPI-01, D-229) runs it once with app.config.ts, which the CLI cannot edit (AC 4) | ported | same name |
| expo install that stops after the install and is run again (EXPI-01, D-229) runs it once with app.config.mjs, which the CLI cannot edit (AC 4) | ported | same name |
| expo install that stops after the install and is run again (EXPI-01, D-229) runs it once with app.config.cjs, which the CLI cannot edit (AC 4) | ported | same name |
| expo install that stops after the install and is run again (EXPI-01, D-229) does not run it again when a package is missing after the error (AC 5) | ported | same name |
| expo install that stops after the install and is run again (EXPI-01, D-229) does not run it again when package.json cannot be read after the error (AC 5) | ported | same name |
| expo install that stops after the install and is run again (EXPI-01, D-229) runs it once when it exits with 0 (AC 6) | ported | same name |
| expo install that stops after the install and is run again (EXPI-01, D-229) runs it once when the process cannot be started | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) goes on with a warning for ">=52 <58" | ported, renamed: the Expo SDK from a range that does not name one (SSF-02.11) goes on for ">=52 <58" (the SW2 spec has no warning for it) | same as the `latest` case above |
| the Expo SDK from a range that does not name one (SSF-02.11) goes on with a warning for ">=52" | ported, renamed: the Expo SDK from a range that does not name one (SSF-02.11) goes on for ">=52" (the SW2 spec has no warning for it) | same as the `latest` case above |
| the Expo SDK from a range that does not name one (SSF-02.11) goes on with a warning for "*" | ported, renamed: the Expo SDK from a range that does not name one (SSF-02.11) goes on for "*" (the SW2 spec has no warning for it) | same as the `latest` case above |
| the Expo SDK from a range that does not name one (SSF-02.11) goes on with a warning for "latest" | ported, renamed: the Expo SDK from a range that does not name one (SSF-02.11) goes on for "latest" (the SW2 spec has no warning for it) | same as the `latest` case above |
| the Expo SDK from a range that does not name one (SSF-02.11) goes on with a warning for "^52.0.0 \|\| ^53.0.0" | ported, renamed: the Expo SDK from a range that does not name one (SSF-02.11) goes on for "^52.0.0 || ^53.0.0" (the SW2 spec has no warning for it) | same as the `latest` case above |
| the Expo SDK from a range that does not name one (SSF-02.11) goes on with a warning for "next" | ported, renamed: the Expo SDK from a range that does not name one (SSF-02.11) goes on for "next" (the SW2 spec has no warning for it) | same as the `latest` case above |
| the Expo SDK from a range that does not name one (SSF-02.11) goes on with a warning for "workspace:*" | ported, renamed: the Expo SDK from a range that does not name one (SSF-02.11) goes on for "workspace:*" (the SW2 spec has no warning for it) | same as the `latest` case above |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("~57.0.26") is 57 | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("^53.0.0") is 53 | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("53") is 53 | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("57.x") is 57 | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("v54.0.1") is 54 | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("=55.0.0") is 55 | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("~57.0.0-beta.1") is 57 | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange(">=52 <58") is null | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange(">=53") is null | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("latest") is null | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("*") is null | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("") is null | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) majorFromRange("1.2.3.4") is null | ported | same name |
| the Expo SDK from a range that does not name one (SSF-02.11) refuses a range that is exactly SDK 52 | ported | same name |
| app.config.json (SSF-02.5) is read and written like app.json | ported | same name |
| app.config.json (SSF-02.5) wins over app.json, which Expo does too, and leaves app.json alone | ported | same name |
| app.config.json (SSF-02.5) is left alone when it already lists the plugin | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) does not add the plugin again when app.json lists "@espresso-notify/react-native" | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) does not add the plugin again when app.json lists "@espresso-notify/react-native/app.plugin.js" | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) does not add the plugin again when app.json lists "@espresso-notify/react-native/app.plugin" | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) does not add the plugin again when app.json lists "./node_modules/@espresso-notify/react-native/app.plugin.js" | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) does not add the plugin again when app.json lists "node_modules/@espresso-notify/react-native/app.plugin.js" | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) does not add the plugin again when app.json lists "/home/ana/meu app/node_modules/@espresso-notify/react-native/app.plugin.js" | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on Windows too, "@espresso-notify/react-native" is the plugin and raises no warning | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on Windows too, "@espresso-notify/react-native/app.plugin.js" is the plugin and raises no warning | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on Windows too, "@espresso-notify/react-native/app.plugin" is the plugin and raises no warning | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on Windows too, "./node_modules/@espresso-notify/react-native/app.plugin.js" is the plugin and raises no warning | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on Windows too, "node_modules/@espresso-notify/react-native/app.plugin.js" is the plugin and raises no warning | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on Windows too, "/home/ana/meu app/node_modules/@espresso-notify/react-native/app.plugin.js" is the plugin and raises no warning | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on linux a plugin written with a backslash is a manual step (GAP-H) ".\\node_modules\\@espresso-notify\\react-native\\app.plugin.js": file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on linux a plugin written with a backslash is a manual step (GAP-H) [".\\node_modules\\@espresso-notify\\react-native\\app.plugin.js",{"apsEnvironment":"production"}]: file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on linux a plugin written with a backslash is a manual step (GAP-H) "@espresso-notify\\react-native\\app.plugin.js": file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on linux a plugin written with a backslash is a manual step (GAP-H) ["@espresso-notify\\react-native\\app.plugin.js",{"apsEnvironment":"production"}]: file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on linux a plugin written with a backslash is a manual step (GAP-H) "C:\\Users\\João Silva\\meu app\\node_modules\\@espresso-notify\\react-native\\app.plugin.js": file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on linux a plugin written with a backslash is a manual step (GAP-H) ["C:\\Users\\João Silva\\meu app\\node_modules\\@espresso-notify\\react-native\\app.plugin.js",{"apsEnvironment":"production"}]: file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on linux a plugin written with a backslash is a manual step (GAP-H) --dry-run ends with 2 as the real run does, and writes nothing | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on linux a plugin written with a backslash is a manual step (GAP-H) next to an app.config.ts the app.json that lists it with a backslash is the manual step, and the code file is not judged | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on linux a plugin written with a backslash is a manual step (GAP-H) a list that has the plugin written well and written with a backslash is still a manual step: the bad entry breaks the build | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on darwin a plugin written with a backslash is a manual step (GAP-H) ".\\node_modules\\@espresso-notify\\react-native\\app.plugin.js": file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on darwin a plugin written with a backslash is a manual step (GAP-H) [".\\node_modules\\@espresso-notify\\react-native\\app.plugin.js",{"apsEnvironment":"production"}]: file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on darwin a plugin written with a backslash is a manual step (GAP-H) "@espresso-notify\\react-native\\app.plugin.js": file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on darwin a plugin written with a backslash is a manual step (GAP-H) ["@espresso-notify\\react-native\\app.plugin.js",{"apsEnvironment":"production"}]: file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on darwin a plugin written with a backslash is a manual step (GAP-H) "C:\\Users\\João Silva\\meu app\\node_modules\\@espresso-notify\\react-native\\app.plugin.js": file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on darwin a plugin written with a backslash is a manual step (GAP-H) ["C:\\Users\\João Silva\\meu app\\node_modules\\@espresso-notify\\react-native\\app.plugin.js",{"apsEnvironment":"production"}]: file left alone, says to write it with "/", 1 manual step left, exit 2, never Done | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on darwin a plugin written with a backslash is a manual step (GAP-H) --dry-run ends with 2 as the real run does, and writes nothing | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on darwin a plugin written with a backslash is a manual step (GAP-H) next to an app.config.ts the app.json that lists it with a backslash is the manual step, and the code file is not judged | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on darwin a plugin written with a backslash is a manual step (GAP-H) a list that has the plugin written well and written with a backslash is still a manual step: the bad entry breaks the build | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on Windows a plugin written with a backslash is present, with a warning that EAS Build needs "/" (GAP-H) ".\\node_modules\\@espresso-notify\\react-native\\app.plugin.js": file untouched, exit 0, the warning names EAS Build, no success line | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on Windows a plugin written with a backslash is present, with a warning that EAS Build needs "/" (GAP-H) "@espresso-notify\\react-native\\app.plugin.js": file untouched, exit 0, the warning names EAS Build, no success line | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on Windows a plugin written with a backslash is present, with a warning that EAS Build needs "/" (GAP-H) "C:\\Users\\João Silva\\meu app\\node_modules\\@espresso-notify\\react-native\\app.plugin.js": file untouched, exit 0, the warning names EAS Build, no success line | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) on Windows a plugin written with a backslash is present, with a warning that EAS Build needs "/" (GAP-H) next to an app.config.ts the warning is printed too, and the code file is judged as usual | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) does not add it again when the entry is a [path, options] pair | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) isEspressoPlugin gives the same answer under path.posix | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) isEspressoPlugin gives the same answer under path.win32 | ported | same name |
| the plugin written another way is the same plugin (SSF-02.6, SSF-02.7) adds the plugin when only a similar name is listed | ported | same name |
| app.json with comments or a trailing comma, and app.json that is not JSON (SSF-02.8, SSF-02.9) a line comment: leaves the file alone, says Expo accepts it and the wizard does not, prints the line, exits 2 | ported | same name |
| app.json with comments or a trailing comma, and app.json that is not JSON (SSF-02.8, SSF-02.9) a block comment: leaves the file alone, says Expo accepts it and the wizard does not, prints the line, exits 2 | ported | same name |
| app.json with comments or a trailing comma, and app.json that is not JSON (SSF-02.8, SSF-02.9) a trailing comma: leaves the file alone, says Expo accepts it and the wizard does not, prints the line, exits 2 | ported | same name |
| app.json with comments or a trailing comma, and app.json that is not JSON (SSF-02.8, SSF-02.9) keeps a comment marker inside a string out of the way | ported | same name |
| app.json with comments or a trailing comma, and app.json that is not JSON (SSF-02.8, SSF-02.9) says "not valid JSON" for a file that is broken even without its comments | ported | same name |
| app.json with comments or a trailing comma, and app.json that is not JSON (SSF-02.8, SSF-02.9) does not tell the person to run eas init about a file it could not read | not ported | replaced by SW2-04.5: a config the wizard cannot read still has no `extra.eas.projectId` for it to see, so the EAS step is listed (as a manual step without a terminal); `app-identity.test.ts` asserts the rule |
| app.json with comments or a trailing comma, and app.json that is not JSON (SSF-02.8, SSF-02.9) isJson5Like is true for comments and trailing commas only | ported | same name |
| ios/ and android/ that exist (SSF-02.10) warns that the plugin applies only after `npx expo prebuild`, and not to use --clean | ported | same name |
| ios/ and android/ that exist (SSF-02.10) names just the folder that is there | ported | same name |
| ios/ and android/ that exist (SSF-02.10) says nothing about prebuild in a project without native folders | ported | same name |
| ios/ and android/ that exist (SSF-02.10) warns also with an app.config.ts (the folders hold the old native config either way) | ported | same name |
| ios/ and android/ that exist (SSF-02.10) a file called ios is not a folder | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) writes app.json back with CRLF when it had CRLF (SSF-03.2) | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) writes LF when it had LF, and CRLF without a final newline when that is how it was | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) keeps the byte order mark and reads a package.json that has one (SSF-03.3) | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) finds App.json (SSF-03.4) | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) works in a folder with spaces and accents, and keeps the folder out of the command line (SSF-03.5) | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) the pure helpers and the whole run under path.posix (SSF-03.1, SSF-03.6) reads package.json and app.json, writes app.json and spots ios/ with the paths of the system | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) the pure helpers and the whole run under path.posix (SSF-03.1, SSF-03.6) reads the installed Expo SDK from node_modules/expo/package.json | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) the pure helpers and the whole run under path.posix (SSF-03.1, SSF-03.6) findFile and findFolder ignore case and tell a folder from a file | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) the pure helpers and the whole run under path.win32 (SSF-03.1, SSF-03.6) reads package.json and app.json, writes app.json and spots ios/ with the paths of the system | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) the pure helpers and the whole run under path.win32 (SSF-03.1, SSF-03.6) reads the installed Expo SDK from node_modules/expo/package.json | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) the pure helpers and the whole run under path.win32 (SSF-03.1, SSF-03.6) findFile and findFolder ignore case and tell a folder from a file | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) detectEol and formatJson round-trip both endings | ported | same name |
| the same on every system: line endings, byte order mark, case, paths (SSF-03) installInvocation on win32 keeps the arguments constant whatever the environment holds | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) keeps 1.0, an integer above 2^53, \u escapes, \/ and a repeated key as the person wrote them | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) appends to a list written over several lines with CRLF and tabs, and touches nothing else | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) a compact list | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) a list with spaces inside the brackets | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) a list with one entry | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) an empty list | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) an empty list on several lines | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) an entry that is a [name, options] pair | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) a string with brackets, quotes and the word plugins inside | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) adds the "plugins" key, in the style of the file: 2 spaces | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) adds the "plugins" key, in the style of the file: 4 spaces and no final newline | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) adds the "plugins" key, in the style of the file: tabs and CRLF | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) adds the "plugins" key, in the style of the file: a compact file | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) adds the "plugins" key, in the style of the file: a space before the colon | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) adds the "plugins" key, in the style of the file: no "expo" wrapper | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) adds the "plugins" key, in the style of the file: an empty "expo" object (no style to copy: the usual ": ") | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) adds the "plugins" key, in the style of the file: an empty "expo" object over several lines | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) adds the "plugins" key, in the style of the file: a byte order mark | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) puts the key in the object that Expo reads: "expo" when it is an object, else the file itself | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) is stable: a second run finds the plugin and writes nothing | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) changes only the plugins list of every layout (indent 0) | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) changes only the plugins list of every layout (indent 1) | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) changes only the plugins list of every layout (indent 2) | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) changes only the plugins list of every layout (indent 3) | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) changes only the plugins list of every layout (indent 4) | ported | same name |
| app.json is edited by inserting text, never written again from the parsed object (SSF-02.12) changes only the plugins list of every layout (indent "\t") | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) a JSON array at the root: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) a JSON array with content: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) null: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) a number: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) "plugins" that is a string: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) "plugins" that is null: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) "plugins" that is an object: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) "expo" that is a list: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) "expo" that is a string: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) "expo" written twice: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) "plugins" written twice: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json the wizard cannot edit without changing what is in it is left alone, with the manual step (SSF-02.13) does the same with app.config.json | ported | same name |
| --dry-run ends with the code the real run ends with, for a JSON config (SSF-02.14) comments: both exit 2 and the dry run changes nothing | ported | same name |
| --dry-run ends with the code the real run ends with, for a JSON config (SSF-02.14) a trailing comma: both exit 2 and the dry run changes nothing | ported | same name |
| --dry-run ends with the code the real run ends with, for a JSON config (SSF-02.14) not JSON: both exit 2 and the dry run changes nothing | ported | same name |
| --dry-run ends with the code the real run ends with, for a JSON config (SSF-02.14) a root array: both exit 2 and the dry run changes nothing | ported | same name |
| --dry-run ends with the code the real run ends with, for a JSON config (SSF-02.14) "plugins" that is not a list: both exit 2 and the dry run changes nothing | ported | same name |
| --dry-run ends with the code the real run ends with, for a JSON config (SSF-02.14) an app.json it can edit: both exit 0 and the dry run says what it would add | ported | same name |
| a code config that only names the package is not "already set up" (SSF-02.15) app.config.ts that names it in a comment: asks to check the file, says no success, exits 0 | ported | same name |
| a code config that only names the package is not "already set up" (SSF-02.15) app.config.ts that names it in a string that is not the plugins list: asks to check the file, says no success, exits 0 | ported | same name |
| a code config that only names the package is not "already set up" (SSF-02.15) app.config.ts that names it in the plugins list: asks to check the file, says no success, exits 0 | ported | same name |
| a code config that only names the package is not "already set up" (SSF-02.15) says the same after an install that changed package.json | ported | same name |
| a code config that only names the package is not "already set up" (SSF-02.15) keeps "Nothing to change" for a project that really needs nothing (app.json lists the plugin) | ported | same name |
| app.json that lists the plugin next to an app.config.ts (SSF-02.16) app.config.ts spreads config: no manual step, exit 0, nothing written, and the closing asks to check the file instead of saying it is set up (GAP-G) | ported | same name |
| app.json that lists the plugin next to an app.config.ts (SSF-02.16) app.config.js spreads config: no manual step, exit 0, nothing written, and the closing asks to check the file instead of saying it is set up (GAP-G) | ported | same name |
| app.json that lists the plugin next to an app.config.ts (SSF-02.16) app.config.mjs spreads config: no manual step, exit 0, nothing written, and the closing asks to check the file instead of saying it is set up (GAP-G) | ported | same name |
| app.json that lists the plugin next to an app.config.ts (SSF-02.16) app.config.cjs spreads config: no manual step, exit 0, nothing written, and the closing asks to check the file instead of saying it is set up (GAP-G) | ported | same name |
| app.json that lists the plugin next to an app.config.ts (SSF-02.16) recognises the plugin in app.json written another way, and a spread without spaces | ported | same name |
| app.json that lists the plugin next to an app.config.ts (SSF-02.16) app.config.json beats app.json: its list is the one that counts | ported | same name |
| app.json that lists the plugin next to an app.config.ts (SSF-02.16) does not spread config: the manual step explains that Expo uses what app.config.ts returns | ported | same name |
| app.json that lists the plugin next to an app.config.ts (SSF-02.16) a spread written only in a comment does not count | ported | same name |
| app.json that lists the plugin next to an app.config.ts (SSF-02.16) app.json without the plugin keeps the plain manual step (SSF-02.3) | ported | same name |
| app.json that lists the plugin next to an app.config.ts (SSF-02.16) an app.json that cannot be read is no proof: the plain manual step | ported | same name |
| on Windows the command interpreter does not look for npx in the project folder (SSF-03.7) passes NoDefaultCurrentDirectoryInExePath=1, with the rest of the environment, to the process it starts | ported | same name |
| on Windows the command interpreter does not look for npx in the project folder (SSF-03.7) does not change the environment of the caller | ported | same name |
| on Windows the command interpreter does not look for npx in the project folder (SSF-03.7) replaces a NoDefaultCurrentDirectoryInExePath that the environment set to something else | ported | same name |
| on Windows the command interpreter does not look for npx in the project folder (SSF-03.7) linux: the process inherits the environment as it is (no env option) | ported | same name |
| on Windows the command interpreter does not look for npx in the project folder (SSF-03.7) darwin: the process inherits the environment as it is (no env option) | ported | same name |
| installEnvironment (SSF-03.7) on win32 drops a spelling of the name with other capitals, because Windows ignores case | ported | same name |
| installEnvironment (SSF-03.7) on linux it adds nothing | ported | same name |
| installEnvironment (SSF-03.7) on darwin it adds nothing | ported | same name |
| installEnvironment (SSF-03.7) on freebsd it adds nothing | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) a file with a BOM, CRLF, tabs, 1.0, a big integer, an escape and a repeated key: one insertion, every other byte as written, exit 0 | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) appends to a list that was already there: the plugins Expo added come after the entries of the person | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) a file with comments: put back byte for byte, the manual step lists every plugin line, exit 2, never Done | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) a file the wizard cannot extend (a repeated "expo"): put back, the manual step lists every plugin line, exit 2 | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) JSON5 that the wizard cannot parse (unquoted keys): put back, lists only what Expo added, not the entries of the person | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) the plugin was already listed by the person: only the plugins Expo added are inserted, the wizard never doubles it | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) Expo changed the bytes but added no plugin (it only reformatted): the file is put back and the wizard adds only its own plugin | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) a failed `expo install` (exit 1, packages in) that rewrote the file: it is put back as well | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) a failed `expo install` with a package missing still puts the file back before it stops | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) app.config.json is the file Expo rewrites when both exist, and app.json is put back too if it changed | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) with an app.config.ts the JSON file is put back too, and the plugin stays a manual step | ported | same name |
| Expo rewrites app.json during `expo install`: the wizard puts the file back and adds the plugins as text (SSF-02.17) when Expo leaves the bytes alone, the wizard says nothing about a rewrite | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) plugins set after the spread: the closing asks to check the file, never says it is set up, exit 0 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) plugins set as a string key: the closing asks to check the file, never says it is set up, exit 0 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) plugins built from config.plugins: the closing asks to check the file, never says it is set up, exit 0 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a spread of config.expo: the closing asks to check the file, never says it is set up, exit 0 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a spread of config.plugins: the closing asks to check the file, never says it is set up, exit 0 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a config that is not the parameter: the closing asks to check the file, never says it is set up, exit 0 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a call spread, not an object spread: the closing asks to check the file, never says it is set up, exit 0 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a "...config" written only in a string is no spread: the manual step explains the precedence, exit 2 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a "...config" written only in a single-quoted string is no spread: the manual step explains the precedence, exit 2 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a "...config" written only in a template is no spread: the manual step explains the precedence, exit 2 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a "...config" written only in a comment is no spread: the manual step explains the precedence, exit 2 | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) an arrow function with a destructured parameter with a spread of config: the plugin is never claimed, the closing asks to check the file, exit 0 (GAP-G) | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a typed arrow function with a spread of config: the plugin is never claimed, the closing asks to check the file, exit 0 (GAP-G) | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a plain parameter with a spread of config: the plugin is never claimed, the closing asks to check the file, exit 0 (GAP-G) | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a function declaration with a spread of config: the plugin is never claimed, the closing asks to check the file, exit 0 (GAP-G) | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a spread after other keys with a spread of config: the plugin is never claimed, the closing asks to check the file, exit 0 (GAP-G) | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a plugins word only in a comment with a spread of config: the plugin is never claimed, the closing asks to check the file, exit 0 (GAP-G) | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) two spreads with a spread of config: the plugin is never claimed, the closing asks to check the file, exit 0 (GAP-G) | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a spread into a variable that is never returned with a spread of config: the plugin is never claimed, the closing asks to check the file, exit 0 (GAP-G) | ported, renamed: a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a spread into a variable that is never returned: the plugin is never claimed, the file is left alone and the line is a manual step (GAP-G, T33) | T33 reads a function that returns a literal object; on one line it cannot edit it, so the case ends as a manual step (exit 2) instead of the check-the-file closing; the plugin is still never claimed |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a spread in one branch only with a spread of config: the plugin is never claimed, the closing asks to check the file, exit 0 (GAP-G) | ported | same name |
| a spread of config that may still drop the plugins of app.json asks to check the file (SSF-02.16) a config that is a constant while the parameter has another name with a spread of config: the plugin is never claimed, the closing asks to check the file, exit 0 (GAP-G) | ported | same name |
| an "expo" that is false, 0, an empty string or any other value that is not an object (SSF-02.13) false: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" or "already lists" | ported | same name |
| an "expo" that is false, 0, an empty string or any other value that is not an object (SSF-02.13) 0: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" or "already lists" | ported | same name |
| an "expo" that is false, 0, an empty string or any other value that is not an object (SSF-02.13) an empty string: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" or "already lists" | ported | same name |
| an "expo" that is false, 0, an empty string or any other value that is not an object (SSF-02.13) true: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" or "already lists" | ported | same name |
| an "expo" that is false, 0, an empty string or any other value that is not an object (SSF-02.13) a number: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" or "already lists" | ported | same name |
| an "expo" that is false, 0, an empty string or any other value that is not an object (SSF-02.13) false and a root that already lists the plugin: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" or "already lists" | ported | same name |
| an "expo" that is false, 0, an empty string or any other value that is not an object (SSF-02.13) a list and a root that already lists the plugin: file intact, says why, prints the line, "1 manual step left", exit 2, never "Done" or "already lists" | ported | same name |
| an "expo" that is false, 0, an empty string or any other value that is not an object (SSF-02.13) --dry-run ends with 2 for them as well | ported | same name |
| an "expo" that is false, 0, an empty string or any other value that is not an object (SSF-02.13) next to an app.config.ts that spreads config, a root list does not count as proof when "expo" is false | ported | same name |
| an "expo" that is false, 0, an empty string or any other value that is not an object (SSF-02.13) "expo": null is still read at the root, where Expo reads it | ported | same name |
| an app.json that is not valid UTF-8 is left alone, byte for byte (SSF-02.18) a legacy Windows code page (e-acute as the byte E9): bytes unchanged, says it is not UTF-8, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json that is not valid UTF-8 is left alone, byte for byte (SSF-02.18) UTF-16 with a byte order mark (what PowerShell 5 writes): bytes unchanged, says it is not UTF-8, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json that is not valid UTF-8 is left alone, byte for byte (SSF-02.18) a lone continuation byte: bytes unchanged, says it is not UTF-8, prints the line, "1 manual step left", exit 2, never "Done" | ported | same name |
| an app.json that is not valid UTF-8 is left alone, byte for byte (SSF-02.18) --dry-run ends with 2 and writes nothing | ported | same name |
| an app.json that is not valid UTF-8 is left alone, byte for byte (SSF-02.18) valid UTF-8 with accents, a byte order mark and an emoji is edited: one insertion, the same bytes around it | ported | same name |
| an app.json that is not valid UTF-8 is left alone, byte for byte (SSF-02.18) a file that already holds U+FFFD written as UTF-8 is valid UTF-8 and is edited | ported | same name |
| an app.json that is not valid UTF-8 is left alone, byte for byte (SSF-02.18) after an `expo install` that rewrote it (and damaged the bytes): the original bytes are back and the manual step lists what Expo added | ported | same name |
| the check after the insertion refuses a result that is not the original plus the plugin (SSF-02.12, M1) a position inside a string: the result is not JSON, so there is a problem and no text | ported | same name |
| the check after the insertion refuses a result that is not the original plus the plugin (SSF-02.12, M1) a position that gives valid JSON with the plugin in the wrong object: there is a problem and no text | ported | same name |
| the check after the insertion refuses a result that is not the original plus the plugin (SSF-02.12, M1) with the real reader the same texts are edited | ported | same name |
| the explanation line of the precedence step is printed (SSF-02.16, M30) app.json lists the plugin and app.config.ts does not pass it on: the line says so before the manual step | ported, renamed: the explanation line of the precedence step is printed (SSF-02.16, M30) app.json lists the plugin and app.config.ts does not pass it on: the manual step says Expo uses what the code returns | with nothing to write the run closes after the probe and prints the manual step only; the step itself carries the explanation (`Expo uses what <file> returns, not <json>`, `spread "...config"`) |
| the explanation line of the precedence step is printed (SSF-02.16, M30) app.config.json lists the plugin and app.config.js does not pass it on: the line says so before the manual step | ported, renamed: the explanation line of the precedence step is printed (SSF-02.16, M30) app.config.json lists the plugin and app.config.js does not pass it on: the manual step says Expo uses what the code returns | same as the case above |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) a link that Expo replaced by a regular file comes back as the same link, and the plugins go into the file it points to | ported, rewritten: SSF-02.17 write-through of a link is superseded by SWS-09.2 (owner, 2026-11-05); the test now asserts the refusal (no write, manual step with the reason) | |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) a link with another spelling (./ and ..) comes back with the text it had | ported, rewritten: SSF-02.17 write-through of a link is superseded by SWS-09.2 (owner, 2026-11-05); the test now asserts the refusal (no write, manual step with the reason) | |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) Expo writes through the link (the link stays): the file it points to gets the bytes back and then the plugins | ported, rewritten: SSF-02.17 write-through of a link is superseded by SWS-09.2 (owner, 2026-11-05); the test now asserts the refusal (no write, manual step with the reason) | |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) a link to a read-only file (0444) comes back as the link, the unchanged target is not written, and the plugin line is a manual step, not a crash (GAP-K) | ported, rewritten: SSF-02.17 write-through of a link is superseded by SWS-09.2 (owner, 2026-11-05); the test now asserts the refusal (no write, manual step with the reason) | |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) the permissions come back: 0600 after Expo wrote the file with 0644 | ported | same name |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) a read-only app.json (0444) comes back read-only, and the plugin line is a manual step, not a crash | ported | same name |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) a read-only app.json with the packages already installed is the same manual step (no install ran) | ported | same name |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) --dry-run on a read-only app.json ends with 2 like the real run: no "Would add", the same manual step, nothing written (GAP-I) | ported | same name |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) --dry-run asks the file system whether app.json can be written, and a refusal is the same manual step as in a real run (also as root) | ported | same name |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) when the link cannot be made again (EPERM) the file holds your bytes plus the plugins, the link target is untouched, and the message says what changed | ported | same name |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) when the permissions cannot be set again the message says which they are, and the closing asks to check them (exit 0) | ported | same name |
| Expo replaces a link or changes the permissions of app.json while it installs: the wizard puts both back (SSF-02.17, GAP-F) a config that is not a link and has the mode it had is put back as before, with the same words | ported | same name |
| a config that disappears while `expo install` runs comes back (SSF-02.17, S8) app.json deleted by the process: back with the bytes it had plus one insertion of the plugin, exit 0, and the message says it was gone | ported | same name |
| a config that disappears while `expo install` runs comes back (SSF-02.17, S8) app.config.json deleted by the process: back with the bytes it had plus one insertion of the plugin, exit 0, and the message says it was gone | ported | same name |
| a symbolic link that disappears while `expo install` runs comes back as the link (S8) the link is made again and the plugin goes into the file it points to | ported, rewritten: SSF-02.17 write-through of a link is superseded by SWS-09.2 (owner, 2026-11-05); the test now asserts the refusal (no write, manual step with the reason) | |

## The second suite, case by case (`sdk/__tests__/setup-wizard-expo-cli.test.ts`)

All 23 cases are ported under the same name (`describe` and test titles unchanged) to `setup-wizard-expo-cli.test.ts`, which
runs the new command through `nodeIo` with the real spawn. Changes: the config fixtures are objects with the identity added
(`withIdentity`); the manual steps are read from `manual`; the environment adds `EXPO_NO_GIT_STATUS=1` (the Expo SDK 57 CLI
otherwise waits on a git check); and the timeout is 300 s because the Expo SDK 57 CLI is slow at random in this environment
(the legacy suite fails 2 of 23 on the same machine for the same reason, a 120 s timeout).

| Legacy case | Status |
| --- | --- |
| the wizard on top of the real `npx expo install` (offline, fake npm) finds at least one Expo CLI to run | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules app.json: installs, the plugin is listed once, exit 0 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules app.config.json: installs, the plugin is listed once, exit 0 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules app.config.ts: expo exits 1 after installing; the wizard goes on and ends with the manual step, exit 2 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules app.config.ts that spreads config next to an app.json that lists the plugin: exit 0, no manual step, and a request to check the file, never a success line (SSF-02.16) | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules app.config.ts that already lists the plugin: the second run ends with exit 0 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules Expo rewrites the JSON config while it installs (SSF-02.17) app.json with comments stays byte for byte, the manual step lists every plugin, exit 2, never Done | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules Expo rewrites the JSON config while it installs (SSF-02.17) app.config.json with comments stays byte for byte, the manual step lists every plugin, exit 2, never Done | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules Expo rewrites the JSON config while it installs (SSF-02.17) app.json as a link to another file, with the mode 0600: Expo replaces the link and writes 0644, the wizard puts the link and the mode back and the plugins go into the file it points to (GAP-F) | ported, rewritten: SSF-02.17 write-through of a link is superseded by SWS-09.2 (owner, 2026-11-05); the test now asserts the refusal (no write, manual step with the reason) |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules Expo rewrites the JSON config while it installs (SSF-02.17) app.config.json as a link to another file, with the mode 0600: Expo replaces the link and writes 0644, the wizard puts the link and the mode back and the plugins go into the file it points to (GAP-F) | ported, rewritten: SSF-02.17 write-through of a link is superseded by SWS-09.2 (owner, 2026-11-05); the test now asserts the refusal (no write, manual step with the reason) |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules Expo rewrites the JSON config while it installs (SSF-02.17) app.json with a BOM, CRLF, tabs, 1.0, a big integer, an escape and a repeated key: one insertion, every other byte kept, exit 0 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo CLI of sdk/node_modules Expo rewrites the JSON config while it installs (SSF-02.17) app.config.json with a BOM, CRLF, tabs, 1.0, a big integer, an escape and a repeated key: one insertion, every other byte kept, exit 0 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test app.json: installs, the plugin is listed once, exit 0 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test app.config.json: installs, the plugin is listed once, exit 0 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test app.config.ts: expo exits 1 after installing; the wizard goes on and ends with the manual step, exit 2 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test app.config.ts that spreads config next to an app.json that lists the plugin: exit 0, no manual step, and a request to check the file, never a success line (SSF-02.16) | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test app.config.ts that already lists the plugin: the second run ends with exit 0 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test Expo rewrites the JSON config while it installs (SSF-02.17) app.json with comments stays byte for byte, the manual step lists every plugin, exit 2, never Done | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test Expo rewrites the JSON config while it installs (SSF-02.17) app.config.json with comments stays byte for byte, the manual step lists every plugin, exit 2, never Done | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test Expo rewrites the JSON config while it installs (SSF-02.17) app.json as a link to another file, with the mode 0600: Expo replaces the link and writes 0644, the wizard puts the link and the mode back and the plugins go into the file it points to (GAP-F) | ported, rewritten: SSF-02.17 write-through of a link is superseded by SWS-09.2 (owner, 2026-11-05); the test now asserts the refusal (no write, manual step with the reason) |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test Expo rewrites the JSON config while it installs (SSF-02.17) app.config.json as a link to another file, with the mode 0600: Expo replaces the link and writes 0644, the wizard puts the link and the mode back and the plugins go into the file it points to (GAP-F) | ported, rewritten: SSF-02.17 write-through of a link is superseded by SWS-09.2 (owner, 2026-11-05); the test now asserts the refusal (no write, manual step with the reason) |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test Expo rewrites the JSON config while it installs (SSF-02.17) app.json with a BOM, CRLF, tabs, 1.0, a big integer, an escape and a repeated key: one insertion, every other byte kept, exit 0 | ported, same name |
| the wizard on top of the real `npx expo install` (offline, fake npm) with the Expo SDK 57 CLI of examples/expo-push-test Expo rewrites the JSON config while it installs (SSF-02.17) app.config.json with a BOM, CRLF, tabs, 1.0, a big integer, an escape and a repeated key: one insertion, every other byte kept, exit 0 | ported, same name |
