/**
 * The install step of the web flow (SWW-02.1, .7, .9): the package manager the app already uses adds `@espresso-notify/web`,
 * then the service worker is read from the package that is now in `node_modules`. The command is a file and a list of
 * arguments, never a line for a shell. If the install does not finish nothing else is written (the run ends with 2), and a
 * dry run only says what it would do.
 */
import type { Manager } from '../args';
import type { FsIo } from '../detect/fsutil';
import type { InstallOutcome, InstallStep, ManualStep, PlanItem } from '../plan';
import type { Io } from '../spawn';
import { invoke, packageSpec, type Tool } from '../spawn';
import type { WebDetection } from './detect';
import { PACKAGE_NAME, SW_FILENAME, SW_SCOPE, WORKER_STEP_ID } from './service-worker';
import { planWorkerUpdate } from './worker-update';

export type WebInstallIo = Pick<Io, 'fs' | 'path' | 'spawn' | 'platform' | 'env' | 'out' | 'err' | 'pid'>;

/** The tool and the arguments that add the package with the manager of the app. */
export function installInvocation(manager: Manager): { tool: Tool; args: string[] } {
  const spec = packageSpec(PACKAGE_NAME);
  switch (manager) {
    case 'yarn':
      return { tool: 'yarn', args: ['add', spec] };
    case 'pnpm':
      return { tool: 'pnpm', args: ['add', spec] };
    case 'bun':
      return { tool: 'bun', args: ['add', spec] };
    default:
      return { tool: 'npm', args: ['install', spec] };
  }
}

/** The command line, for the person to read. */
export function installCommand(manager: Manager): string {
  const { tool, args } = installInvocation(manager);
  return `${tool} ${args.join(' ')}`;
}

/** The code the command exits with, or the error that kept it from starting. */
function start(io: WebInstallIo, root: string, manager: Manager): Promise<number | Error> {
  return new Promise((resolve) => {
    let child;
    try {
      const { tool, args } = installInvocation(manager);
      const invocation = invoke(tool, args, io.platform, io.env);
      child = io.spawn(invocation.file, invocation.args, { cwd: root, ...(invocation.env ? { env: invocation.env } : {}), shell: false, windowsHide: true, stdio: 'inherit' });
    } catch (error) {
      resolve(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    child.on('error', (error) => resolve(error));
    child.on('close', (code) => resolve(code ?? 1));
  });
}

/** Where the worker goes, from the app folder, or `null` when the public folder is not known. */
export function workerPath(web: Pick<WebDetection, 'publicDir'>): string | null {
  if (web.publicDir === null) return null;
  return [...(web.publicDir === '.' ? [] : web.publicDir.split('/')), ...SW_SCOPE.split('/').filter(Boolean), SW_FILENAME].join('/');
}

/** What a dry run and the report before the question show for the worker: the file to create, with no bytes made up. */
export function workerPreview(io: FsIo, root: string, web: Pick<WebDetection, 'publicDir'>): PlanItem | null {
  const rel = workerPath(web);
  if (rel === null) return null;
  const file = io.path.join(root, ...rel.split('/'));
  return {
    id: WORKER_STEP_ID,
    file,
    label: rel,
    create: true,
    result: { kind: 'edit', splices: [{ start: 0, end: 0, text: '', why: 'copy the service worker of the package' }] },
    summary: `Create ${rel}: the service worker of ${PACKAGE_NAME}, copied from the package after it is installed (a header line first, then the worker).`,
    would: `Would create: ${rel}`,
  };
}

/** The outcome of reading the worker of the installed package and planning its file: the edit, the step by hand, or a stop. */
export function workerOutcome(io: FsIo, root: string, web: Pick<WebDetection, 'publicDir' | 'publicManual' | 'base'>): InstallOutcome {
  const change = planWorkerUpdate(io, root, web);
  if (change.stop !== undefined) return { stop: `[espresso-notify] ${change.stop}`, late: [], manual: [], checks: [] };
  return { late: change.item ? [change.item] : [], manual: change.manual ? [change.manual] : [], checks: change.checks };
}

/**
 * The step that installs the package and brings the worker. Run after the confirmation: the command first, then the worker
 * read from the package, which comes back as an edit that depends on the install (`late`).
 */
export function webInstallStep(io: WebInstallIo, root: string, manager: Manager, web: Pick<WebDetection, 'publicDir' | 'publicManual' | 'base'>): InstallStep {
  const command = installCommand(manager);
  const preview = workerPreview(io, root, web);
  return {
    id: 'web-install',
    command,
    preview: preview ? [preview] : [],
    async run(): Promise<InstallOutcome> {
      io.out(`      Running: ${command}\n`);
      const code = await start(io, root, manager);
      if (code !== 0) {
        const message = `[espresso-notify] The install did not finish${code instanceof Error ? ` (${code.message})` : ` (exit code ${code})`}. Run it yourself from the app folder, then run the wizard again:\n  ${command}`;
        io.err(`${message}\n`);
        return { stop: message, late: [], manual: [], checks: [] };
      }
      const outcome = workerOutcome(io, root, web);
      if (outcome.stop !== undefined) io.err(`${outcome.stop}\n`);
      return outcome;
    },
  };
}
