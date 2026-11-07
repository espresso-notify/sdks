# React Native CLI template fixtures

Text files of the app that `npx @react-native-community/cli init` creates, used by the tests of the wizard so each edit is
tested against the real shape of the template.

| Folder | Template package |
| --- | --- |
| `0.76.9/` | `@react-native-community/template@0.76.9` (`AppDelegate.mm`, Objective-C++) |
| `0.79.7/` | `@react-native-community/template@0.79.7` |
| `0.80.3/` | `@react-native-community/template@0.80.3` |
| `0.87.1/` | `@react-native-community/template@0.87.1` |
| `0.88.0/` | `@react-native-community/template@0.88.0` (`AppDelegate.swift` with a one-expression body, and `SceneDelegate.swift`) |

`generate.mjs` builds the folders: it downloads each package with `npm pack`, compares the download with the integrity the
registry states and `lock.json` pins, and keeps only the text files the wizard reads or edits (see `KEEP` in the script).
`node fixtures/rn/generate.mjs --check` compares the folders with `lock.json` offline. The folder `HelloWorld` is the
template's own placeholder: `init` renames it to the app name. Nothing was generated or built, so there is no `Pods/`,
`node_modules/`, keystore, image or lock file here. Do not edit these files to make a test pass; if a template changes,
run the script with `--update` and review the diff.

The template is distributed under the MIT license (Copyright (c) Meta Platforms, Inc. and affiliates).
