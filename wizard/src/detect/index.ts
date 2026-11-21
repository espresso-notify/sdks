import type { Manager, Mode, Options } from '../args';
import type { Io } from '../spawn';
import { isInteractive } from '../spawn';
import { allDependencies, isDir, isFile, isInside, isInsideReal, listDir, readPackage, type FsIo, type PackageJson } from './fsutil';
import { findManager } from './manager';
import { appCandidates, isMonorepoRoot } from './monorepo';
import { pushLibraries, type PushLibraries } from './push';
import { detectWeb, WEB_LOOKED_FOR, webLanguage, type WebDetection } from '../web/detect';
import { belowReactNativeFloor, EXPO_FLOOR, expoSdkMajor, reactNativeVersion, RN_FLOOR, type Version } from './versions';

export { COMPATIBLE_PUSH, CONFLICTING_PUSH, pushLibraries } from './push';
export { EXPO_FLOOR, RN_FLOOR } from './versions';

export type DetectIo = Pick<Io, 'fs' | 'path' | 'cwd' | 'isTTY' | 'env' | 'out' | 'err' | 'ask'>;

export interface Detection {
  /** The folder of the app. */
  root: string;
  kind: Mode;
  pkg: PackageJson;
  expoSdk: number | null;
  reactNative: Version | null;
  packageManager: Manager;
  language: 'ts' | 'js';
  /** The root component, relative to the app folder, when one is found. */
  rootComponent: string | null;
  push: PushLibraries;
  /** The web app, when `kind` is `web`. */
  web?: WebDetection;
}

export type Detected = { ok: true; detection: Detection } | { ok: false; code: 1 };

const refuse = (io: DetectIo, message: string): Detected => {
  io.err(`[espresso-notify] ${message}\n`);
  return { ok: false, code: 1 };
};

const ROOT_COMPONENTS = [
  'App.tsx', 'App.ts', 'App.jsx', 'App.js',
  'app/_layout.tsx', 'app/_layout.ts', 'app/_layout.jsx', 'app/_layout.js',
  'src/App.tsx', 'src/App.ts', 'src/App.jsx', 'src/App.js',
  'src/app/_layout.tsx', 'src/app/_layout.jsx', 'src/app/_layout.js',
  'index.tsx', 'index.ts', 'index.jsx', 'index.js',
];

/** The root component of the app and the language to write in: TypeScript when there is a `tsconfig.json` and the component is `.ts`/`.tsx`. */
export function findLanguage(io: FsIo, root: string): { language: 'ts' | 'js'; rootComponent: string | null } {
  let rootComponent: string | null = null;
  for (const candidate of ROOT_COMPONENTS) {
    let dir = root;
    let found: string | null = null;
    const parts = candidate.split('/');
    for (let i = 0; i < parts.length; i += 1) {
      const last = i === parts.length - 1;
      const hit = listDir(io, dir).find((entry) => entry.directory === !last && entry.name.toLowerCase() === parts[i].toLowerCase());
      if (!hit) break;
      dir = io.path.join(dir, hit.name);
      if (last) found = dir;
    }
    if (found) {
      rootComponent = io.path.relative(root, found).split(io.path.sep).join('/');
      break;
    }
  }
  const hasTsconfig = isFile(io, io.path.join(root, 'tsconfig.json'));
  const language = hasTsconfig && (rootComponent === null || /\.tsx?$/i.test(rootComponent)) ? 'ts' : 'js';
  return { language, rootComponent };
}

async function chooseOne(io: DetectIo, question: string, choices: string[]): Promise<number | null> {
  choices.forEach((choice, index) => io.out(`  ${index + 1}) ${choice}\n`));
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const answer = (await io.ask(`${question} [1-${choices.length}] `, choices.length <= 9 ? { keys: choices.map((_, i) => String(i + 1)), enter: '' } : undefined)).trim();
    if (answer === '') return null;
    const n = Number(answer);
    if (Number.isInteger(n) && n >= 1 && n <= choices.length) return n - 1;
  }
  return null;
}

type Resolved = { root: string } | { code: 1 };

async function resolveApp(io: DetectIo, options: Options, forced?: { kind: Mode }): Promise<Resolved> {
  const interactive = isInteractive(io) && !options.yes;
  if (options.app !== undefined) {
    const root = io.path.resolve(io.cwd, options.app);
    if (!isInside(io, io.cwd, root) || !isInsideReal(io, io.cwd, root)) return fail(io, '`--app` must be a folder inside the current folder.');
    if (!isDir(io, root)) return fail(io, '`--app` is not a folder.');
    if (!isFile(io, io.path.join(root, 'package.json'))) return fail(io, '`--app` has no package.json.');
    return { root };
  }
  const pkg = readPackage(io, io.cwd);
  const deps = pkg ? allDependencies(pkg) : {};
  if (pkg && (deps.expo || deps['react-native'])) return { root: io.cwd };
  if (!isMonorepoRoot(io, io.cwd)) return { root: io.cwd };
  // A workspace entry can point out of the folder the command ran in (`../company-app`): that app is not one of this project's.
  const candidates = appCandidates(io, io.cwd, forced === undefined ? 'all' : forced.kind === 'web' ? 'web' : 'mobile').filter((candidate) => isInside(io, io.cwd, candidate.dir) && isInsideReal(io, io.cwd, candidate.dir));
  if (candidates.length === 0) return { root: io.cwd };
  if (candidates.length === 1) {
    io.out(`This is a monorepo. Using the only app in it: ${candidates[0].rel}\n`);
    return { root: candidates[0].dir };
  }
  if (!interactive) {
    io.err('[espresso-notify] This is a monorepo with more than one app. Run again with `--app <folder>`, one of:\n');
    for (const candidate of candidates) io.err(`  ${candidate.rel}\n`);
    return { code: 1 };
  }
  io.out('This is a monorepo. Which app should the wizard set up?\n');
  const picked = await chooseOne(io, 'App', candidates.map((c) => c.rel));
  if (picked === null) return fail(io, 'No app chosen. Nothing was changed.');
  return { root: candidates[picked].dir };
}

function fail(io: DetectIo, message: string): { code: 1 } {
  io.err(`[espresso-notify] ${message}\n`);
  return { code: 1 };
}

/** Looks at the project and decides what it is, or refuses with exit code 1 after saying why. Reads only. */
export async function detectProject(io: DetectIo, options: Options, forced?: { kind: Mode; label: string }): Promise<Detected> {
  const resolved = await resolveApp(io, options, forced);
  if ('code' in resolved) return { ok: false, code: 1 };
  const root = resolved.root;
  const pkg = readPackage(io, root);
  const forcedWeb = forced?.kind === 'web';
  // A page with an index.html and no package.json is a web page only when `-i web` says so.
  if (!pkg && !forcedWeb) return refuse(io, 'There is no package.json here (or it cannot be read). Run the wizard in the folder of your app.');
  const deps = pkg ? allDependencies(pkg) : {};

  const hasExpo = Boolean(deps.expo);
  const hasRn = Boolean(deps['react-native']);
  let kind: Mode = hasExpo ? 'expo' : 'bare';
  let web: WebDetection | undefined;
  if (forcedWeb) {
    web = detectWeb(io, root, pkg, true) ?? undefined;
    if (!web) return refuse(io, `\`${forced.label}\` needs a web app, and none was found here. The wizard looked for ${WEB_LOOKED_FOR}.`);
    kind = 'web';
  } else if (!hasExpo && !hasRn) {
    // A platform asked for by name (`-i expo`, `--mode bare`) is never turned into the web flow.
    if (!forced && !options.mode) web = detectWeb(io, root, pkg, false) ?? undefined;
    if (!web) return refuse(io, `This is neither an Expo nor a React Native app: neither \`expo\` nor \`react-native\` is a dependency.${forced || options.mode ? '' : ' For a web app, use `-i web`.'}`);
    kind = 'web';
  }
  if (web?.floorProblem) return refuse(io, web.floorProblem);
  if (web) io.out(`${web.notes.map((note) => `${note}\n`).join('')}`);
  const wanted = web ? undefined : (forced ?? (options.mode ? { kind: options.mode, label: `--mode ${options.mode}` } : undefined));
  if (wanted) {
    if (wanted.kind === 'expo' && !hasExpo) {
      return refuse(io, `\`${wanted.label}\` needs \`expo\` in package.json, and it is not there.${hasRn ? ' This app has react-native without Expo.' : ''}`);
    }
    if (wanted.kind === 'bare' && !hasRn) return refuse(io, `\`${wanted.label}\` needs \`react-native\` in package.json, and it is not there.`);
    kind = wanted.kind;
  }

  const expo = hasExpo ? expoSdkMajor(io, root, deps.expo) : null;
  if (kind === 'expo' && expo !== null && expo < EXPO_FLOOR) {
    return refuse(io, `Expo SDK ${expo} is too old. The wizard needs Expo SDK ${EXPO_FLOOR} or newer.`);
  }
  const rn = hasRn ? reactNativeVersion(io, root, deps['react-native']) : null;
  if (kind === 'bare' && rn !== null && belowReactNativeFloor(rn)) {
    return refuse(io, `React Native ${rn.version} is too old. The wizard needs React Native 0.${RN_FLOOR.minor} or newer.`);
  }

  let packageManager: Manager;
  if (options.pm) packageManager = options.pm;
  else if (web && !pkg) packageManager = 'npm';
  else {
    const found = findManager(io, root);
    if (found.kind === 'found') packageManager = found.manager;
    else if (found.kind === 'none') {
      packageManager = 'npm';
      io.out('No lock file found; using npm. Pass `--pm` to choose another package manager.\n');
    } else if (isInteractive(io) && !options.yes) {
      io.out(`Several lock files are here (${found.files.join(', ')}). Which package manager does the app use?\n`);
      const picked = await chooseOne(io, 'Package manager', found.managers);
      if (picked === null) return refuse(io, 'No package manager chosen. Nothing was changed.');
      packageManager = found.managers[picked];
    } else {
      return refuse(io, `Several lock files are here (${found.files.join(', ')}). Run again with \`--pm ${found.managers.join('|')}\`.`);
    }
  }

  const { language, rootComponent } = web ? { language: webLanguage(io, root, web), rootComponent: null } : findLanguage(io, root);
  const push = pushLibraries(deps);
  return { ok: true, detection: { root, kind, pkg: pkg ?? {}, expoSdk: expo, reactNative: rn, packageManager, language, rootComponent, push, ...(web ? { web } : {}) } };
}

/** What to tell the person about the push libraries, and which provider the SDK will use. */
export function describePush(push: PushLibraries): string[] {
  const lines: string[] = [];
  if (push.compatible.length > 0) lines.push(`Found ${push.compatible.join(' and ')}; the wizard keeps ${push.compatible.length > 1 ? 'them' : 'it'} as it is.`);
  lines.push(
    push.provider ? `The SDK will register devices through ${push.provider}.` : 'No push library is installed yet; the SDK picks one once the wizard installs the packages.',
  );
  return lines;
}
