import type { Options } from '../args';
import type { Endpoints } from '../constants';
import type { Io } from '../spawn';
import type { KeyResult } from './index';

const ANSI_CSI = /\u001b\[[0-?]*[ -/]*[@-~]/g;
const ANSI_OSC = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?/g;
const CONTROL = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g;
const MAX_NAME = 80;

/** A name from the server made safe to print: no escape sequence, control or direction-changing character, one line, short. */
export function cleanName(value: unknown): string {
  const text = typeof value === 'string' ? value : '';
  const clean = text.replace(ANSI_OSC, '').replace(ANSI_CSI, '').replace(CONTROL, ' ').replace(/\s+/g, ' ').trim();
  if (clean === '') return '(unnamed)';
  return clean.length > MAX_NAME ? `${clean.slice(0, MAX_NAME - 1)}…` : clean;
}

export const billingLink = (endpoints: Endpoints): string => `${endpoints.panel}/organization/billing`;

/** The warning for an organization with a payment that failed (`past_due`): the key still works, a new project or key does not. */
export function billingWarning(endpoints: Endpoints): string[] {
  return [
    'Billing: the last payment of this organization failed. Your project keeps working, but creating projects or keys is blocked until it is paid.',
    `Update the payment here: ${billingLink(endpoints)}`,
  ];
}

export type Target = { ok: true } | { ok: false; code: 1 };

/**
 * When the key came from the browser: says which organization and project it belongs to and, on a terminal, asks before
 * anything is written (default Yes). `--yes` and CI only print. A key from `--key` or the variable has no organization to
 * name (it comes from the key itself), so nothing is printed or asked.
 */
export async function confirmTarget(io: Pick<Io, 'out' | 'err' | 'confirm'>, options: Pick<Options, 'yes'>, endpoints: Endpoints, result: KeyResult, canAsk: boolean): Promise<Target> {
  if (result.source !== 'browser') return { ok: true };
  io.out(`Signed in. This will connect: ${cleanName(result.organization)} · ${cleanName(result.project)}\n`);
  if (result.billing === 'past_due') for (const line of billingWarning(endpoints)) io.out(`${line}\n`);
  if (!canAsk) return { ok: true };
  if ((await io.confirm('Write the configuration for this project?', { defaultYes: true })) === 'no') {
    io.err('[espresso-notify] Cancelled. Nothing was changed.\n');
    return { ok: false, code: 1 };
  }
  return { ok: true };
}
