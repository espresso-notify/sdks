import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { BARE_PACKAGES, FIREBASE_RULES, MIN_REACT_NATIVE_MINOR, SDK_PACKAGE } from '../src/bare/versions';
import { EXPO_FLOOR, RN_FLOOR } from '../src/detect/versions';
import { EXPO_PACKAGES } from '../src/expo/install';

// feature: setup-wizard-v2 (SW2-12.7, SW2-05.11)
// The packages and the floors the wizard writes are tied to the package.json of the SDK, which is the contract.

const SDK_DIR = path.join(__dirname, '..', '..', 'sdk');
const WIZARD_SRC = path.join(__dirname, '..', 'src');

interface SdkPackage {
  name: string;
  files?: string[];
  codegenConfig?: unknown;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
}
const readSdk = (dir: string): SdkPackage => JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as SdkPackage;

/** Peers that the SDK declares and that the wizard does not install, each decided one by one. */
const NOT_INSTALLED = [
  '@react-native-async-storage/async-storage', // optional queue on disk; the closing mentions it as a hint
  '@react-native-firebase/app-check', // optional attestation provider
  'expo-crypto', // optional, only for request signing
  'react-native-ios-appattest', // optional attestation provider
  'react-native-secure-sign', // optional, request signing
  'react-native-ssl-public-key-pinning', // optional, pinning
  'react-native-webview', // only to show in-app messages, a feature the wizard does not set up (decided with the in-app feature)
  'react', // the app already has it
];
/** Peers that are the app itself: the wizard reads their version for the floor and never installs them. */
const THE_APP = ['expo', 'react-native'];

/**
 * Installed packages that the SDK does not declare as a peer because another peer of the SDK declares them: React Native
 * Firebase `messaging` needs `app` (its own peer), and a Firebase `app` of another major breaks it, so the wizard installs both
 * at the same major. The test requires the package that brings it to be a peer of the SDK.
 */
const COMPANIONS: Record<string, string> = { '@react-native-firebase/app': '@react-native-firebase/messaging' };

interface Contract {
  peers: Record<string, string>;
  expoFlow: readonly string[];
  bareFlow: readonly string[];
  notInstalled: readonly string[];
}

/** What is wrong, one sentence each; empty when the package lists and the SDK agree. */
export function problemsOf(c: Contract): string[] {
  const problems: string[] = [];
  const peers = new Set(Object.keys(c.peers));
  for (const name of c.expoFlow) if (!peers.has(name)) problems.push(`the Expo flow installs ${name}, which is not in peerDependencies of the SDK`);
  for (const name of c.bareFlow) if (!peers.has(name) && !(COMPANIONS[name] && peers.has(COMPANIONS[name]))) problems.push(`the bare flow installs ${name}, which is not in peerDependencies of the SDK`);
  const known = new Set([...c.expoFlow, ...c.bareFlow, ...c.notInstalled, ...THE_APP]);
  for (const name of peers) if (!known.has(name)) problems.push(`the SDK declares the peer ${name}: decide whether a flow installs it or add it to the closed list of the packages that are not installed`);
  for (const name of c.notInstalled) if (!peers.has(name)) problems.push(`${name} is in the closed list of the packages that are not installed, and the SDK no longer declares it`);
  return problems;
}

/** The first number of a range such as `>=53.0.0`. */
const floorOf = (range: string): { major: number; minor: number } => {
  const match = /^>=\s*(\d+)\.(\d+)/.exec(range);
  if (!match) throw new Error(`not a floor: ${range}`);
  return { major: parseInt(match[1], 10), minor: parseInt(match[2], 10) };
};

/** What breaks the autolinking of the native module of the SDK. */
export function nativeProblems(dir: string): string[] {
  const problems: string[] = [];
  const pkg = readSdk(dir);
  const files = pkg.files ?? [];
  if (!pkg.codegenConfig) problems.push('package.json has no codegenConfig: the native module is not autolinked');
  for (const entry of ['ios', 'android', 'EspressoNotifyTransport.podspec']) {
    if (!files.includes(entry)) problems.push(`"${entry}" is not in files: the native module is not in the package`);
    if (!existsSync(path.join(dir, entry))) problems.push(`${entry} does not exist in the SDK folder`);
  }
  for (const extra of ['expo-module.config.json', 'react-native.config.js']) {
    if (existsSync(path.join(dir, extra)) || files.includes(extra)) {
      problems.push(`the SDK carries ${extra}: that makes it an Expo Module or a manual link, and the wizard would have to write lines for it (risk R9 of the Design)`);
    }
  }
  return problems;
}

describe('the packages the flows install exist in peerDependencies of the SDK (SW2-12.7)', () => {
  const sdk = readSdk(SDK_DIR);
  const peers = sdk.peerDependencies!;
  const contract: Contract = {
    peers,
    expoFlow: EXPO_PACKAGES,
    bareFlow: BARE_PACKAGES.filter((name) => name !== SDK_PACKAGE),
    notInstalled: NOT_INSTALLED,
  };

  it('the Expo flow installs six packages, all peers of the SDK', () => {
    expect([...EXPO_PACKAGES].sort()).toEqual(['expo-application', 'expo-constants', 'expo-device', 'expo-localization', 'expo-notifications', 'expo-secure-store']);
    for (const name of EXPO_PACKAGES) expect(Object.keys(peers)).toContain(name);
  });

  it('the bare flow installs the Firebase app and messaging and react-native-notify-kit, all peers of the SDK', () => {
    expect(BARE_PACKAGES.filter((name) => name !== SDK_PACKAGE).sort()).toEqual(['@react-native-firebase/app', '@react-native-firebase/messaging', 'react-native-notify-kit']);
    expect(SDK_PACKAGE).toBe(sdk.name);
    for (const name of ['@react-native-firebase/messaging', 'react-native-notify-kit']) expect(Object.keys(peers)).toContain(name);
    // the SDK does not list `app`: it comes with `messaging`, which the SDK does list
    expect(Object.keys(peers)).not.toContain('@react-native-firebase/app');
    expect(Object.keys(peers)).toContain(COMPANIONS['@react-native-firebase/app']);
  });

  it('nothing is wrong between the lists of the wizard and the peers of the SDK today', () => {
    expect(problemsOf(contract)).toEqual([]);
  });

  it('every peer of the SDK is optional but react-native (so "required" cannot be the criterion for a new one)', () => {
    const required = Object.keys(peers).filter((name) => sdk.peerDependenciesMeta?.[name]?.optional !== true);
    expect(required).toEqual(['react-native']);
  });

  it('a package the flow installs that the SDK does not list fails, by name', () => {
    expect(problemsOf({ ...contract, expoFlow: [...EXPO_PACKAGES, 'expo-fake-package'] })).toEqual(['the Expo flow installs expo-fake-package, which is not in peerDependencies of the SDK']);
    expect(problemsOf({ ...contract, bareFlow: [...contract.bareFlow, 'react-native-fake'] })).toEqual(['the bare flow installs react-native-fake, which is not in peerDependencies of the SDK']);
  });

  it('a new peer of the SDK that no flow and no closed list names fails and asks for the decision', () => {
    expect(problemsOf({ ...contract, peers: { ...peers, 'react-native-new-thing': '>=1.0.0' } })).toEqual([
      'the SDK declares the peer react-native-new-thing: decide whether a flow installs it or add it to the closed list of the packages that are not installed',
    ]);
  });

  it('a companion whose host is no longer a peer of the SDK fails', () => {
    const { '@react-native-firebase/messaging': _gone, ...rest } = peers;
    expect(problemsOf({ ...contract, peers: rest })).toContain('the bare flow installs @react-native-firebase/app, which is not in peerDependencies of the SDK');
  });

  it('a package of the closed list that the SDK stopped declaring fails too, so the list does not rot', () => {
    const { 'expo-crypto': _gone, ...rest } = peers;
    expect(problemsOf({ ...contract, peers: rest })).toEqual(['expo-crypto is in the closed list of the packages that are not installed, and the SDK no longer declares it']);
  });
});

describe('the floors of the wizard are the floors of the SDK (SW2-12.7)', () => {
  const peers = readSdk(SDK_DIR).peerDependencies!;

  it('the Expo SDK floor of the wizard is the major of peerDependencies.expo (>=53.0.0)', () => {
    expect(peers.expo).toBe('>=53.0.0');
    expect(EXPO_FLOOR).toBe(floorOf(peers.expo).major);
  });

  it('the React Native floor of the detection and of the bare flow is the minor of peerDependencies.react-native (>=0.79.0)', () => {
    expect(peers['react-native']).toBe('>=0.79.0');
    const floor = floorOf(peers['react-native']);
    expect(RN_FLOOR).toEqual({ major: floor.major, minor: floor.minor });
    expect(MIN_REACT_NATIVE_MINOR).toBe(floor.minor);
  });

  it('the oldest rule of the Firebase table starts at the floor, and the major it picks satisfies the Firebase peer of the SDK', () => {
    expect(Math.min(...FIREBASE_RULES.map((rule) => rule.minRN))).toBe(MIN_REACT_NATIVE_MINOR);
    const firebase = floorOf(peers['@react-native-firebase/messaging']);
    for (const rule of FIREBASE_RULES) expect(rule.major).toBeGreaterThanOrEqual(firebase.major);
  });
});

describe('the native module of the SDK links itself (SW2-05.11)', () => {
  it('codegenConfig, ios, android and the podspec are in the package, and there is no expo-module.config.json nor react-native.config.js', () => {
    expect(nativeProblems(SDK_DIR)).toEqual([]);
  });

  it('so the wizard writes no Podfile or Gradle line for the SDK: only the read of Podfile.lock names the pod', () => {
    const named = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return named(full);
        return entry.name.endsWith('.ts') && /EspressoNotifyTransport|use_native_modules!?\s*\(|pod\s+'Espresso/.test(readFileSync(full, 'utf8')) ? [path.relative(WIZARD_SRC, full)] : [];
      });
    expect(named(WIZARD_SRC).sort()).toEqual([path.join('bare', 'ios', 'pod-lock.ts')]);
  });

  describe('an SDK that turns into an Expo Module fails and points to the risk R9', () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(path.join(tmpdir(), 'sdk-contract-'));
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it.each(['expo-module.config.json', 'react-native.config.js'])('%s present', (file) => {
      writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', files: ['ios', 'android', 'EspressoNotifyTransport.podspec'], codegenConfig: {} }));
      writeFileSync(path.join(dir, file), '{}');
      const problems = nativeProblems(dir);
      expect(problems.some((p) => p.includes(file) && p.includes('R9'))).toBe(true);
    });

    it('a missing codegenConfig and a missing podspec fail', () => {
      writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', files: ['ios', 'android'] }));
      const problems = nativeProblems(dir);
      expect(problems).toContain('package.json has no codegenConfig: the native module is not autolinked');
      expect(problems).toContain('"EspressoNotifyTransport.podspec" is not in files: the native module is not in the package');
    });
  });
});
