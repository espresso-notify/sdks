import type { EditResult } from './engine/splice';

/** One file the wizard edits or creates. `result` is what the edit function answered for the current bytes of `file`. */
export interface PlanItem {
  id: string;
  /** Edits of one group apply together or not at all (a manual item turns the whole group manual). */
  group?: string;
  /** Absolute path. */
  file: string;
  /** What the person calls it in the report (`ios/Podfile`). */
  label?: string;
  /** The file does not exist yet: the splices are against an empty file and the folder is created. */
  create?: boolean;
  result: EditResult;
  /** What the wizard says after it wrote the file (`Added "x" to expo.plugins in app.json.`). */
  done?: string;
  /** What it says in a dry run, in place of a write. */
  would?: string;
  /** What the report shows in place of the diff, for a file that is long and not the person's (the path, the size and the first lines). */
  summary?: string;
}

/** A step the wizard cannot do and prints for the person. */
export interface ManualStep {
  id: string;
  label: string;
  line: string;
}

/** What a command that runs after the confirmation answers: edits that depend on its result, steps left to the person, and checks. */
export interface InstallOutcome {
  /** The wizard cannot go on (the install did not finish): the message, and the run ends with 2. */
  stop?: string;
  late: PlanItem[];
  manual: ManualStep[];
  checks: string[];
}

/**
 * A command the wizard runs after the person confirmed (`npx expo install ...`). Its `preview` is what the diff shows before
 * the question and what a dry run lists; the edits it really makes come back from `run`, because they depend on what the
 * command did to the files.
 */
export interface InstallStep {
  id: string;
  /** The command line, for the person to read. */
  command: string;
  preview: PlanItem[];
  run(): Promise<InstallOutcome>;
}

export interface Plan {
  items: PlanItem[];
  manual: ManualStep[];
  installs?: InstallStep[];
  /** Runs once after every command: the edits that depend on what the commands did (the Expo config after `expo install`). */
  finish?: () => Promise<InstallOutcome>;
  /** Runs once after the files are written: what needs the new files in place (`pod install` after the Podfile changed). Not run in a dry run. */
  after?: () => Promise<InstallOutcome>;
  /** The plan is incomplete until a question is answered (an identifier the wizard asks for): the app is not "nothing to change". */
  pending?: boolean;
  /** Lines for the closing that ask the person to check something; they do not make the run end with 2. */
  checks?: string[];
  /** Lines printed after the closing that do not change what it says ("Nothing to change." stays): a key in the code other than the one given. */
  notes?: string[];
}

export const emptyPlan = (): Plan => ({ items: [], manual: [] });
