/**
 * The service worker of an app that already has the package (SWW-07): the worker of the installed package is compared with the
 * file in the public folder. A copy the wizard of 0.2.0 wrote and nobody edited is renewed, with a summary of the change (the
 * path, the old size and the new size), as the bytes of the package with no header, and the next run finds nothing to change.
 * A copy whose body no longer matches the hash of its header, or a file with no header and other bytes, is never replaced: it
 * is a step by hand with the path of the worker of the package. The same reading serves the first install, where the file
 * does not exist yet.
 */
import type { FsIo } from '../detect/fsutil';
import type { ManualStep, PlanItem } from '../plan';
import type { WebDetection } from './detect';
import { PACKAGE_NAME, planWorker, readPackageWorker, WORKER_STEP_ID, type WorkerPlan } from './service-worker';

const UPDATE = `Update the package (\`${PACKAGE_NAME}@latest\`) and run the wizard again.`;

export interface WorkerChange {
  /** The wizard cannot go on: why (the package has no worker, or it cannot be read). */
  stop?: string;
  /** The edit, or "already" when the file is the worker of the package. */
  item?: PlanItem;
  /** The file is not the wizard's to change. */
  manual?: ManualStep;
  checks: string[];
  /** What the plan found: `update` when the package has a newer worker and the copy is the wizard's, intact. */
  action?: WorkerPlan['action'];
}

/** The item of the plan for one worker file; an update says it renews the file. */
export function workerItem(plan: WorkerPlan): PlanItem {
  const update = plan.action === 'update';
  return {
    id: WORKER_STEP_ID,
    file: plan.file as string,
    label: plan.rel,
    create: plan.create,
    result: plan.result,
    done: update ? `Updated ${plan.rel} to the worker of the installed package.` : `Wrote ${plan.rel}.`,
    would: `Would ${update ? 'update' : 'create'}: ${plan.rel}`,
    ...(plan.summary ? { summary: plan.summary } : {}),
  };
}

/** Reads the worker of the installed package and plans the file: create, renew, already done, or a step by hand. */
export function planWorkerUpdate(io: FsIo, root: string, web: Pick<WebDetection, 'publicDir' | 'publicManual' | 'base'>): WorkerChange {
  const read = readPackageWorker(io, root);
  if (!read.ok) {
    const why =
      read.reason === 'no-export'
        ? `The installed ${PACKAGE_NAME} has no \`./sw.js\` export, so it is too old for the wizard. ${UPDATE}`
        : read.reason === 'not-installed'
          ? `${PACKAGE_NAME} is not in node_modules after the install. Install it with your package manager and run the wizard again.`
          : `The service worker of ${PACKAGE_NAME} could not be read from node_modules. Install the package again and run the wizard again.`;
    return { stop: why, checks: [] };
  }
  const plan = planWorker(io, root, web, read.bytes, read.file);
  if (plan.result.kind === 'manual') return { manual: { id: WORKER_STEP_ID, label: plan.rel, line: plan.result.why }, checks: plan.checks, action: plan.action };
  return { item: workerItem(plan), checks: plan.checks, action: plan.action };
}
