/**
 * The platforms the wizard knows. One module per platform; the edit engine and the rest of the core import none of them, so a
 * new platform enters here and changes neither the engine nor the name of the command.
 */
import type { Mode, Options } from '../args';
import type { Planner } from '../run';
import { planBare } from '../bare';
import { inspectBare } from '../bare/closing-facts';
import type { Facts } from '../credentials/closing';
import type { Detection } from '../detect';
import type { LoginConfig } from '../login';
import type { Io } from '../spawn';
import type { FsIo } from '../detect/fsutil';
import { inspectExpo } from '../expo/closing-facts';
import { planExpo } from '../expo';
import { webIntegration } from '../web';
// What each platform writes, recognised from the code, for a second run and for `--undo` (no marker comment is written).
import '../js/owned';
import '../web/owned';
import '../bare/owned';

export type IntegrationName = 'expo' | 'react-native' | 'web';

export interface Integration {
  name: IntegrationName;
  /** The kind of project (`detect`) this platform sets up. */
  kind: Mode;
  /** What the person reads when it was picked by detection. */
  detected: string | ((detection: Detection) => string);
  plan: Planner;
  /** What the closing reads from the app (never writes): the credential files and the EAS project. */
  inspect(io: FsIo, root: string): Facts;
  /**
   * What the platform needs before the login opens: the sites a web app offers to the page of the dashboard (asked of the person,
   * or taken from the flags). `login` is handed to the login, `offered` to the planner after the key is known.
   */
  begin?(io: Io, options: Options, detection: Detection): Promise<{ ok: true; login?: LoginConfig; offered?: string[] } | { ok: false; code: 1 }>;
}

export const expo: Integration = { name: 'expo', kind: 'expo', detected: 'Detected an Expo app.', plan: planExpo, inspect: inspectExpo };
export const reactNative: Integration = { name: 'react-native', kind: 'bare', detected: 'Detected a React Native app (without Expo).', plan: planBare, inspect: inspectBare };

export const INTEGRATIONS: readonly Integration[] = [expo, reactNative, webIntegration];

/** Names kept for platforms that will come: choosing one exits with 1 and says it does not exist yet. */
export const RESERVED_INTEGRATIONS = ['flutter', 'ios', 'android'] as const;

export type Choice = { ok: true; integration: Integration | null } | { ok: false; code: 1; message: string };

/** `-i <name>`: the integration, `null` when the flag is missing (detection decides), or why the name cannot be used. */
export function chooseIntegration(options: Pick<Options, 'integration'>): Choice {
  const name = options.integration;
  if (name === undefined) return { ok: true, integration: null };
  const found = INTEGRATIONS.find((integration) => integration.name === name);
  if (found) return { ok: true, integration: found };
  if ((RESERVED_INTEGRATIONS as readonly string[]).includes(name)) {
    return { ok: false, code: 1, message: `The "${name}" setup does not exist yet. Today the wizard sets up: ${INTEGRATIONS.map((i) => i.name).join(', ')}.` };
  }
  return { ok: false, code: 1, message: `"${name}" is not a platform the wizard knows. Use \`-i ${INTEGRATIONS.map((i) => i.name).join('\` or \`-i ')}\`, or leave -i out to detect it.` };
}

export const integrationOfKind = (kind: Mode): Integration => INTEGRATIONS.find((integration) => integration.kind === kind) ?? expo;
