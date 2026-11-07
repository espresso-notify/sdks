/**
 * Links the entitlements file to the app target in `project.pbxproj`: the file reference, its place in the group of the
 * app, and `CODE_SIGN_ENTITLEMENTS` in every build configuration of the target. Four small insertions of whole lines, each
 * object with an id that starts with `ESPRESSO_ID_PREFIX`. A target that already points at another entitlements file is not
 * touched (the key goes into that file instead); a layout the reader does not recognize gives a step for the person and
 * no bytes. The inverse is in `undo.ts`.
 */
import type { EditResult, Splice } from '../../../engine/splice';
import { quote, childrenOf, configurationsOf, findAppGroup, findAppTarget, insertListItem, insertObject, insertSetting, parentsOf, fullPathOf, settingsOf } from './edits';
import { objectId } from './ids';
import { PbxprojError, entryOf, scan, stringOf, stringsOf } from './scanner';

export const ENTITLEMENTS_SETTING = 'CODE_SIGN_ENTITLEMENTS';
export const ENTITLEMENTS_TYPE = 'text.plist.entitlements';

/**
 * What the project needs. `entitlements` is the path of the file the target uses, from the folder of the project (`ios`):
 * the one it already has, or the one the wizard creates. `existing` is true when the target uses a file of the person.
 */
export type EntitlementsEdit =
  | { kind: 'edit'; splices: Splice[]; entitlements: string; existing: false }
  | { kind: 'already'; why: string; entitlements: string; existing: boolean }
  | Extract<EditResult, { kind: 'manual' }>;

/** The fields of the file reference in the layout of the group: its own `path`, or a `name` and the path from the project when the group has no path (the layout of the React Native template). */
export const fileReferenceBody = (type: string, name: string, path: string, groupHasPath: boolean): string =>
  groupHasPath ? `{isa = PBXFileReference; lastKnownFileType = ${type}; path = ${quote(name)}; sourceTree = "<group>"; }` : `{isa = PBXFileReference; lastKnownFileType = ${type}; name = ${quote(name)}; path = ${quote(path)}; sourceTree = "<group>"; }`;

/** The snippet a person adds by hand when the wizard cannot. */
export const entitlementsSnippet = (appName: string): string =>
  `In Xcode: select the "${appName}" target, open Signing & Capabilities, add Push Notifications. Or set ${ENTITLEMENTS_SETTING} = ${appName}/${appName}.entitlements; in both build configurations of the target.`;

const manual = (file: string, appName: string, why: string): EntitlementsEdit => ({ kind: 'manual', why: `${file}: ${why}`, snippet: entitlementsSnippet(appName), file });

/** Reads `text` and answers what to insert to link the entitlements file of the app target `appName`. Never throws. */
export function planEntitlementsLink(text: string, appName: string, file: string): EntitlementsEdit {
  let project;
  try {
    project = scan(text);
  } catch (error) {
    if (error instanceof PbxprojError) return manual(file, appName, `the wizard could not read it as an Xcode project (${error.message})`);
    throw error;
  }
  const target = findAppTarget(project, appName);
  if (!target) return manual(file, appName, `it has no single application target to put the capability on (looked for "${appName}")`);
  const configurations = configurationsOf(project, target);
  if (configurations.length === 0 || configurations.some((configuration) => !settingsOf(configuration))) {
    return manual(file, appName, `the target "${appName}" has no list of build configurations the wizard recognizes`);
  }
  const found = findAppGroup(project, configurations, appName);
  if (!found || !childrenOf(found.group)) return manual(file, appName, `it has no group for the files of "${appName}" the wizard recognizes`);
  const { group, folder } = found;
  const groupPath = stringOf(entryOf(group.dict, 'path')?.value);
  const groupFull = fullPathOf(project, parentsOf(project), group.id);
  if (groupFull === undefined) return manual(file, appName, `the group of "${appName}" does not start in the folder of the project`);

  const name = `${appName}.entitlements`;
  const entitlements = `${groupFull || folder}/${name}`;
  const refId = objectId('PBXFileReference', entitlements);

  const current = configurations.map((configuration) => stringOf(entryOf(settingsOf(configuration)!, ENTITLEMENTS_SETTING)?.value));
  const other = current.find((value) => value !== undefined && value !== entitlements);
  if (other !== undefined) {
    return { kind: 'already', why: `The target "${appName}" already uses ${other} for its entitlements.`, entitlements: other, existing: true };
  }

  // Every configuration already points at the file and no reference of the wizard is there (what `expo prebuild` writes: the
  // setting is set and the file is not listed in the project). Nothing is added, because `--undo` could not tell the settings
  // from the ones that were there before; the capability is the key in that file.
  if (current.every((value) => value === entitlements) && !project.byId.has(refId)) {
    return { kind: 'already', why: `Every build configuration of "${appName}" already points at ${entitlements}.`, entitlements, existing: true };
  }

  const splices: Splice[] = [];
  const add = (splice: Splice | null): boolean => {
    if (splice) splices.push(splice);
    return splice !== null;
  };
  if (!project.byId.has(refId)) {
    if (!add(insertObject(project, 'PBXFileReference', refId, name, fileReferenceBody(ENTITLEMENTS_TYPE, name, entitlements, groupPath !== undefined), 'add the entitlements file to the project'))) {
      return manual(file, appName, 'the file references are not laid out one to a line, so the wizard did not insert one');
    }
  }
  if (!stringsOf(entryOf(group.dict, 'children')?.value).includes(refId)) {
    if (!add(insertListItem(project, group, 'children', refId, name, `put the entitlements file in the group of "${appName}"`))) {
      return manual(file, appName, `the group of "${appName}" is not laid out the way Xcode writes it, so the wizard did not add a file to it`);
    }
  }
  for (const [at, configuration] of configurations.entries()) {
    if (current[at] === entitlements) continue;
    const label = stringOf(entryOf(configuration.dict, 'name')?.value) ?? 'a configuration';
    if (!add(insertSetting(project, configuration, ENTITLEMENTS_SETTING, entitlements, `point ${label} at the entitlements file`))) {
      return manual(file, appName, `the settings of the configuration "${label}" are not laid out the way Xcode writes them`);
    }
  }
  if (splices.length === 0) return { kind: 'already', why: `${file} already links ${entitlements} to the target "${appName}".`, entitlements, existing: false };
  return { kind: 'edit', splices, entitlements, existing: false };
}
