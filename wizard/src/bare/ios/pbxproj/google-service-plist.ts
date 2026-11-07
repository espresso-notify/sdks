/**
 * Adds `GoogleService-Info.plist` to the app target when the file has appeared in the folder of the app: a file reference,
 * a build file, the file in the group of the app, and the build file in the Resources phase of the target. Four small
 * insertions of whole lines, each new object with an id that starts with `ESPRESSO_ID_PREFIX`. A reference the person made
 * in Xcode is reused, never added twice. `undo.ts` takes the same objects out again, and never the plist itself.
 */
import { childrenOf, configurationsOf, findAppGroup, findAppTarget, fullPathOf, insertListItem, insertObject, parentsOf } from './edits';
import { fileReferenceBody } from './entitlements-edit';
import { objectId } from './ids';
import { PbxprojError, entryOf, objectsOf, scan, stringOf, stringsOf, type PbxObject } from './scanner';
import type { EditResult, Splice } from '../../../engine/splice';

export const GOOGLE_PLIST = 'GoogleService-Info.plist';
const PLIST_TYPE = 'text.plist.xml';

export const plistSnippet = (appName: string): string => `In Xcode: drag ${GOOGLE_PLIST} into the "${appName}" group, tick the "${appName}" target and Copy items if needed.`;
const manual = (file: string, appName: string, why: string): EditResult => ({ kind: 'manual', why: `${file}: ${why}`, snippet: plistSnippet(appName), file });

export interface PlistLinkInput {
  appName: string;
  /** The label of the project file for the report. */
  file: string;
  /** `GoogleService-Info.plist` is in the folder of the app. Without it nothing is changed. */
  present: boolean;
}

/** The edit that puts the plist in the Resources phase of the app target. Never throws. */
export function planGoogleServiceLink(text: string, input: PlistLinkInput): EditResult {
  const { appName, file } = input;
  if (!input.present) return { kind: 'already', why: `${GOOGLE_PLIST} is not in the app yet, so the Xcode project is not changed.` };
  let project;
  try {
    project = scan(text);
  } catch (error) {
    if (error instanceof PbxprojError) return manual(file, appName, `the wizard could not read it as an Xcode project (${error.message})`);
    throw error;
  }
  const target = findAppTarget(project, appName);
  if (!target) return manual(file, appName, `it has no single application target (looked for "${appName}")`);
  const configurations = configurationsOf(project, target);
  const found = findAppGroup(project, configurations, appName);
  if (!found || !childrenOf(found.group)) return manual(file, appName, `it has no group for the files of "${appName}" the wizard recognizes`);
  const { group, folder } = found;
  const parents = parentsOf(project);
  const groupFull = fullPathOf(project, parents, group.id);
  if (groupFull === undefined) return manual(file, appName, `the group of "${appName}" does not start in the folder of the project`);
  const groupHasPath = stringOf(entryOf(group.dict, 'path')?.value) !== undefined;
  const full = `${groupFull || folder}/${GOOGLE_PLIST}`;

  const phases = stringsOf(entryOf(target.dict, 'buildPhases')?.value)
    .map((id) => project.byId.get(id))
    .filter((phase): phase is PbxObject => phase?.isa === 'PBXResourcesBuildPhase');
  if (phases.length !== 1) return manual(file, appName, `the target "${appName}" does not have exactly one Resources phase`);
  const phase = phases[0];

  // a reference to the plist that is already in the group (the person's, or the wizard's from before)
  const inGroup = stringsOf(entryOf(group.dict, 'children')?.value);
  const existing = objectsOf(project, 'PBXFileReference').find((ref) => inGroup.includes(ref.id) && fullPathOf(project, parents, ref.id) === full);
  const refId = existing?.id ?? objectId('PBXFileReference', full);
  const buildId = objectId('PBXBuildFile', full);
  const phaseFiles = stringsOf(entryOf(phase.dict, 'files')?.value);
  const builds = objectsOf(project, 'PBXBuildFile').filter((build) => stringOf(entryOf(build.dict, 'fileRef')?.value) === refId);
  const wired = builds.find((build) => phaseFiles.includes(build.id));
  if (wired && inGroup.includes(refId)) return { kind: 'already', why: `${file} already has ${GOOGLE_PLIST} in the Resources phase of "${appName}".` };

  const splices: Splice[] = [];
  const add = (splice: Splice | null, what: string): EditResult | null => {
    if (splice) {
      splices.push(splice);
      return null;
    }
    return manual(file, appName, `${what} is not laid out the way Xcode writes it, so the wizard did not add to it`);
  };
  let failed: EditResult | null = null;
  if (!project.byId.has(refId)) {
    failed = add(insertObject(project, 'PBXFileReference', refId, GOOGLE_PLIST, fileReferenceBody(PLIST_TYPE, GOOGLE_PLIST, full, groupHasPath), `add ${GOOGLE_PLIST} to the project`), 'the list of file references');
  }
  if (!failed && !inGroup.includes(refId)) {
    failed = add(insertListItem(project, group, 'children', refId, GOOGLE_PLIST, `put ${GOOGLE_PLIST} in the group of "${appName}"`), `the group of "${appName}"`);
  }
  if (!failed && !wired) {
    const usable = builds[0]?.id ?? buildId;
    if (!builds[0]) {
      failed = add(insertObject(project, 'PBXBuildFile', buildId, `${GOOGLE_PLIST} in Resources`, `{isa = PBXBuildFile; fileRef = ${refId} /* ${GOOGLE_PLIST} */; }`, `build ${GOOGLE_PLIST} with the app`), 'the list of build files');
    }
    if (!failed) failed = add(insertListItem(project, phase, 'files', usable, `${GOOGLE_PLIST} in Resources`, `copy ${GOOGLE_PLIST} into the app`), 'the Resources phase');
  }
  if (failed) return failed;
  return { kind: 'edit', splices };
}
