# Corpus of real Xcode projects

The files in `corpus/` are copies, without change, of `project.pbxproj` files of public sample and test apps of the
Firebase iOS SDK (https://github.com/firebase/firebase-ios-sdk), Apache License 2.0, Copyright Google LLC. `LICENSE` is the
license file of that repository at the commit pinned in `corpus.json`, which also lists, for every file, the path in the
repository, its size and its Git blob id. `node fixtures/pbxproj/fetch.mjs` downloads them again and compares each one with
that blob id; `--check` compares the folder with `corpus.json` offline.

They are test data for the reader of `project.pbxproj`: they show the shapes real projects have (old object versions,
`LastUpgradeCheck = 0910;`, watch and tvOS targets, references in many groups). Nothing in them is executed.

To run the same checks over any folder of projects (every `project.pbxproj` under it is read, for the ranges and against both
oracles): `WIZARD_PBXPROJ_DIR=<folder> npm run test:pbxproj`.
