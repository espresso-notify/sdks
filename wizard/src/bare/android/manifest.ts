/**
 * `AndroidManifest.xml`: Android 13 and newer ask the person before a notification shows, and the app can ask only if the
 * manifest declares `POST_NOTIFICATIONS`. The wizard puts `<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>`
 * right before `<application`, with the indentation of that line and no marker comment (the line itself is what a second run
 * and `--undo` read). The file is read
 * with the tag scan of the property lists (comments, CDATA and the DOCTYPE are skipped), so a permission named in a comment
 * does not count and the attributes may come in any order. A manifest the wizard cannot read gets a step for the person.
 */
import { insertSnippet } from '../../engine/insert';
import type { EditResult } from '../../engine/splice';
import { parse, type Element } from '../ios/plist';

export const PERMISSION = 'android.permission.POST_NOTIFICATIONS';
export const PERMISSION_TAG = 'android-permission';
export const PERMISSION_LINE = `<uses-permission android:name="${PERMISSION}"/>`;

const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;
const startsItsLine = (text: string, at: number): boolean => /^[ \t]*$/.test(text.slice(lineStart(text, at), at));
const indentOfLine = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(lineStart(text, at)))![0];

/** The value of `android:name` in the opening tag of `element`, or `null`. */
function nameOf(text: string, element: Element): string | null {
  const match = /\bandroid:name\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(text.slice(element.start, element.openEnd));
  return match ? (match[1] ?? match[2]) : null;
}

const manual = (file: string, why: string): EditResult => ({ kind: 'manual', why: `${file}: ${why}`, snippet: PERMISSION_LINE, file });

/** The edit that declares `POST_NOTIFICATIONS`; `already` when a `uses-permission` names it. */
export function planManifest(text: string, file: string): EditResult {
  const tree = parse(text);
  const root = tree?.find((element) => element.name === 'manifest');
  if (!tree || !root || root.closeStart === null) {
    return manual(file, 'it is not an XML file the wizard can read (a `<manifest>` element that opens and closes). Add the line inside <manifest>, before <application.');
  }
  if (root.children.some((child) => child.name === 'uses-permission' && nameOf(text, child) === PERMISSION)) {
    return { kind: 'already', why: `${file} already declares ${PERMISSION}.` };
  }
  const applications = root.children.filter((child) => child.name === 'application');
  if (applications.length !== 1) {
    return manual(file, `${applications.length === 0 ? 'it has no <application> element' : 'it has more than one <application> element'}. Add the line inside <manifest>, before <application.`);
  }
  const application = applications[0];
  if (!startsItsLine(text, application.start)) {
    return manual(file, '<application is not at the start of its line. Add the line inside <manifest>, before <application.');
  }
  const indent = indentOfLine(text, application.start);
  return insertSnippet(text, { file, anchor: lineStart(text, application.start), body: `${indent}${PERMISSION_LINE}`, snippet: PERMISSION_LINE, why: `declare ${PERMISSION}` });
}
