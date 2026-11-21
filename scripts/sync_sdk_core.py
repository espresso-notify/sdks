#!/usr/bin/env python3
"""sync_sdk_core: keep the copy of the shared TypeScript core inside the web and React Native SDKs.

    python3 scripts/sync_sdk_core.py            copy what each SDK uses of sdk-core/src to <sdk>/src/core
    python3 scripts/sync_sdk_core.py --check         exit 1 and name the differences, change nothing

`sdk-core/src` is the one source of the headless core (the in-app messages module, the renderer and the generic modules). The web SDK has no runtime
dependency (a test of its manifest says so) and each SDK is mirrored alone, so neither can import the core as a package: each carries a byte-for-byte
copy at `src/core` of the files it uses (the entry points in ENTRIES and what they import), compiled with the SDK. Edit the core in `sdk-core/src` only, then run this script; a jest test in each SDK fails when its
copy differs from the source.

Exit codes: 0 done or clean, 1 a copy differs (--check), 2 the source is missing.
"""
import argparse
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join("sdk-core", "src")
# What each SDK uses of the core: the entry points, and every file they import (followed through relative imports). The rest of the core is not
# copied, so it is not compiled, packed or scanned in the SDK until an entry point needs it.
ENTRIES = {
    os.path.join("sdk-web", "src", "core"): ["inapp-render/index.ts", "inapp/index.ts", "inbox/index.ts"],
    os.path.join("sdk", "src", "core"): ["inapp-render/index.ts", "inapp/index.ts", "inbox/index.ts"],
}
TARGETS = list(ENTRIES)
MARKER = "COPY_OF_SDK_CORE.txt"
MARKER_TEXT = "This directory is a copy of sdk-core/src made by scripts/sync_sdk_core.py. Do not edit it here: change sdk-core/src and run the script.\n"


def files(base):
    out = {}
    for folder, _dirs, names in os.walk(base):
        for name in names:
            path = os.path.join(folder, name)
            rel = os.path.relpath(path, base)
            if rel == MARKER:
                continue
            with open(path, "rb") as handle:
                out[rel] = handle.read()
    return out


IMPORT = re.compile(r"""(?:from|import)\s*['"](\.{1,2}/[^'"]+)['"]""")


def closure(root, entries):
    """The files of sdk-core/src that `entries` reach through relative imports, as paths relative to it."""
    base = os.path.join(root, SOURCE)
    seen = {}
    pending = list(entries)
    while pending:
        rel = os.path.normpath(pending.pop())
        if rel in seen:
            continue
        with open(os.path.join(base, rel), "rb") as handle:
            data = handle.read()
        seen[rel] = data
        text = re.sub(r"/\*.*?\*/|^\s*//.*$", "", data.decode("utf-8"), flags=re.S | re.M)
        for target in IMPORT.findall(text):
            joined = os.path.normpath(os.path.join(os.path.dirname(rel), target))
            for candidate in (joined + ".ts", os.path.join(joined, "index.ts")):
                if os.path.isfile(os.path.join(base, candidate)):
                    pending.append(candidate)
                    break
            else:
                raise SystemExit("sync_sdk_core: %s imports %s, which is not in %s" % (rel, target, SOURCE))
    return seen


def differences(root, target):
    source = closure(root, ENTRIES[target])
    dest_dir = os.path.join(root, target)
    dest = files(dest_dir) if os.path.isdir(dest_dir) else {}
    problems = []
    for rel in sorted(source):
        if rel not in dest:
            problems.append("%s: missing" % os.path.join(target, rel))
        elif dest[rel] != source[rel]:
            problems.append("%s: differs from %s" % (os.path.join(target, rel), os.path.join(SOURCE, rel)))
    for rel in sorted(dest):
        if rel not in source:
            problems.append("%s: not in %s" % (os.path.join(target, rel), SOURCE))
    marker = os.path.join(dest_dir, MARKER)
    if not os.path.isfile(marker) or open(marker, encoding="utf-8").read() != MARKER_TEXT:
        problems.append("%s: missing or changed" % os.path.join(target, MARKER))
    return problems


def sync(root, target):
    dest = os.path.join(root, target)
    if os.path.isdir(dest):
        shutil.rmtree(dest)
    for rel, data in closure(root, ENTRIES[target]).items():
        path = os.path.join(dest, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as handle:
            handle.write(data)
    with open(os.path.join(dest, MARKER), "w", encoding="utf-8") as handle:
        handle.write(MARKER_TEXT)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--root", default=ROOT)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args(argv)
    if not os.path.isdir(os.path.join(args.root, SOURCE)):
        print("sync_sdk_core: %s not found" % SOURCE, file=sys.stderr)
        return 2
    if args.check:
        problems = [p for target in TARGETS for p in differences(args.root, target)]
        for problem in problems:
            print(problem)
        return 1 if problems else 0
    for target in TARGETS:
        sync(args.root, target)
    return 0


if __name__ == "__main__":
    sys.exit(main())
