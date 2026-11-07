/**
 * The text insertions the wizard makes in `project.pbxproj`, always whole lines placed with the ranges the scanner found:
 * an object in its section (in the order of the ids, which is how Xcode sorts them), an item in a list, a setting in
 * `buildSettings` (in the order of the keys). Each function answers `null` when the layout is not the one Xcode writes
 * (an entry that shares its line with something else, a list with no trailing comma), and the caller turns that into a
 * step left to the person with no bytes written.
 */
import { insertionAt, type Splice } from '../../../engine/splice';
import { entryOf, objectsOf, stringOf, stringsOf, type DictNode, type ListNode, type PbxObject, type Pbxproj } from './scanner';

export const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;

/** The index just after the line break that ends the line `at` is in (the end of the text when there is none). */
export function lineEndAfter(text: string, at: number): number {
  const newline = text.indexOf('\n', at);
  return newline < 0 ? text.length : newline + 1;
}

export const indentOf = (text: string, at: number): string => /^[ \t]*/.exec(text.slice(lineStart(text, at)))![0];

/** Whether the range `[start, end)` is the only thing on its lines: blanks before it on the first line and after it on the last. */
export function ownsLines(text: string, start: number, end: number): boolean {
  return /^[ \t]*$/.test(text.slice(lineStart(text, start), start)) && /^[ \t]*\r?\n?$/.test(text.slice(end, lineEndAfter(text, end)));
}

/** A value the way Xcode writes it: bare when it is made of letters, digits, `_`, `.` and `/`, else in quotes. */
export function quote(value: string): string {
  return /^[A-Za-z0-9_./]+$/.test(value) ? value : `"${value.replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n')}"`;
}

/** The splice that inserts the object `id = body;` in the section of its kind. */
export function insertObject(project: Pbxproj, isa: string, id: string, comment: string, body: string, why: string): Splice | null {
  const { text } = project;
  const same = objectsOf(project, isa);
  if (same.length === 0 || same.some((object) => !ownsLines(text, object.entry.start, object.entry.end))) return null;
  const next = same.find((object) => object.id > id);
  const anchor = next ?? same[same.length - 1];
  const at = next ? lineStart(text, next.entry.start) : lineEndAfter(text, anchor.entry.end);
  const line = `${indentOf(text, anchor.entry.start)}${id} /* ${comment} */ = ${body};`;
  return safely(() => insertionAt(text, at, line, why));
}

/** The splice that adds `id /* comment *\/,` after the last item of the list `name` of `object`. */
export function insertListItem(project: Pbxproj, object: PbxObject, name: string, id: string, comment: string, why: string): Splice | null {
  const { text } = project;
  const list = entryOf(object.dict, name)?.value;
  if (list?.kind !== 'list') return null;
  const last = list.items[list.items.length - 1];
  if (last) {
    if (text[last.end - 1] !== ',' || !ownsLines(text, last.start, last.end)) return null;
    const line = `${indentOf(text, last.start)}${id} /* ${comment} */,`;
    return safely(() => insertionAt(text, lineEndAfter(text, last.end), line, why));
  }
  const close = list.end - 1;
  if (!/^[ \t]*$/.test(text.slice(lineStart(text, close), close))) return null;
  return safely(() => insertionAt(text, lineStart(text, close), `${indentOf(text, close)}\t${id} /* ${comment} */,`, why));
}

/** The splice that adds `key = value;` to `buildSettings` of a configuration, in the order of the keys. */
export function insertSetting(project: Pbxproj, configuration: PbxObject, key: string, value: string, why: string): Splice | null {
  const { text } = project;
  const settings = entryOf(configuration.dict, 'buildSettings')?.value;
  if (settings?.kind !== 'dict') return null;
  if (settings.entries.some((entry) => !ownsLines(text, entry.start, entry.end))) return null;
  const next = settings.entries.find((entry) => entry.key > key);
  const last = settings.entries[settings.entries.length - 1];
  const line = (indent: string): string => `${indent}${key} = ${quote(value)};`;
  if (next) return safely(() => insertionAt(text, lineStart(text, next.start), line(indentOf(text, next.start)), why));
  if (last) return safely(() => insertionAt(text, lineEndAfter(text, last.end), line(indentOf(text, last.start)), why));
  const close = settings.end - 1;
  if (!/^[ \t]*$/.test(text.slice(lineStart(text, close), close))) return null;
  return safely(() => insertionAt(text, lineStart(text, close), line(`${indentOf(text, close)}\t`), why));
}

function safely(make: () => Splice): Splice | null {
  try {
    return make();
  } catch {
    return null;
  }
}

/** The app target: the application target called `appName`, or the only application target. */
export function findAppTarget(project: Pbxproj, appName: string): PbxObject | null {
  const apps = objectsOf(project, 'PBXNativeTarget').filter((target) => stringOf(entryOf(target.dict, 'productType')?.value) === 'com.apple.product-type.application');
  const named = apps.filter((target) => stringOf(entryOf(target.dict, 'name')?.value) === appName);
  if (named.length === 1) return named[0];
  return named.length === 0 && apps.length === 1 ? apps[0] : null;
}

/** The build configurations of an object (a target or the project), in file order. */
export function configurationsOf(project: Pbxproj, owner: PbxObject): PbxObject[] {
  const list = project.byId.get(stringOf(entryOf(owner.dict, 'buildConfigurationList')?.value) ?? '');
  if (list?.isa !== 'XCConfigurationList') return [];
  return stringsOf(entryOf(list.dict, 'buildConfigurations')?.value).flatMap((id) => {
    const configuration = project.byId.get(id);
    return configuration?.isa === 'XCBuildConfiguration' ? [configuration] : [];
  });
}

export const settingsOf = (configuration: PbxObject): DictNode | null => {
  const value = entryOf(configuration.dict, 'buildSettings')?.value;
  return value?.kind === 'dict' ? value : null;
};

export const childrenOf = (group: PbxObject): ListNode | null => {
  const value = entryOf(group.dict, 'children')?.value;
  return value?.kind === 'list' ? value : null;
};

/** The group that lists each child, by the id of the child. */
export function parentsOf(project: Pbxproj): Map<string, PbxObject> {
  const parents = new Map<string, PbxObject>();
  for (const object of project.byId.values()) {
    if (object.isa !== 'PBXGroup' && object.isa !== 'PBXVariantGroup') continue;
    for (const id of stringsOf(entryOf(object.dict, 'children')?.value)) parents.set(id, object);
  }
  return parents;
}

/**
 * The path of a file or group from the folder of the project, written with `/`: its own path after the paths of the groups
 * above it. A group with no path (only a name) adds nothing. `undefined` for a path that does not start in the group tree.
 */
export function fullPathOf(project: Pbxproj, parents: Map<string, PbxObject>, id: string, depth = 0): string | undefined {
  const object = project.byId.get(id);
  if (!object || depth > 32) return undefined;
  const own = stringOf(entryOf(object.dict, 'path')?.value);
  const tree = stringOf(entryOf(object.dict, 'sourceTree')?.value);
  if (tree === 'SOURCE_ROOT') return own;
  if (tree !== undefined && tree !== '<group>') return undefined;
  const parent = parents.get(id);
  const above = parent ? fullPathOf(project, parents, parent.id, depth + 1) : '';
  if (above === undefined) return undefined;
  return own ? (above ? `${above}/${own}` : own) : above;
}

/** `INFOPLIST_FILE` as a path from the folder of the project (`$(SRCROOT)/` taken off). */
const projectRelative = (value: string): string => value.replace(/^\$\((?:SRCROOT|PROJECT_DIR)\)\//, '');

export interface AppGroup {
  group: PbxObject;
  /** The folder of the files of the app, from the folder of the project (the one `Info.plist` is in). */
  folder: string;
}

/**
 * The group that holds the files of the app target: the one that lists its `Info.plist` (found by the path in
 * `INFOPLIST_FILE`), else the one at the folder or with the name of the app. Two groups that could be it give `null`.
 */
export function findAppGroup(project: Pbxproj, configurations: PbxObject[], appName: string): AppGroup | null {
  const infoPath = configurations
    .map((configuration) => {
      const settings = settingsOf(configuration);
      const value = settings ? stringOf(entryOf(settings, 'INFOPLIST_FILE')?.value) : undefined;
      return value ? projectRelative(value) : undefined;
    })
    .find((value) => value);
  const folder = infoPath && infoPath.includes('/') ? infoPath.slice(0, infoPath.lastIndexOf('/')) : appName;
  const parents = parentsOf(project);
  if (infoPath) {
    const groups = new Set<PbxObject>();
    for (const ref of objectsOf(project, 'PBXFileReference')) {
      const parent = parents.get(ref.id);
      if (parent && fullPathOf(project, parents, ref.id) === infoPath) groups.add(parent);
    }
    if (groups.size === 1) return { group: [...groups][0], folder };
  }
  const named = objectsOf(project, 'PBXGroup').filter((group) => {
    const path = stringOf(entryOf(group.dict, 'path')?.value);
    return path === folder || path === appName || (path === undefined && stringOf(entryOf(group.dict, 'name')?.value) === appName);
  });
  return named.length === 1 ? { group: named[0], folder } : null;
}
