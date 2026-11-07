/**
 * `--undo` for `project.pbxproj`. The file has no comment Xcode keeps, so the objects the wizard added are the ones whose
 * id starts with `ESPRESSO_ID_PREFIX`. Removing them takes out the lines of those objects, the items of lists that name
 * them (the children of the group, the files of a build phase) and the `CODE_SIGN_ENTITLEMENTS` lines that point at the
 * entitlements file the wizard made. An object whose fields no longer match what the wizard wrote is not removed without
 * a yes. A project the reader does not recognize, or a layout other than one entry to a line, leaves zero bytes written.
 */
import { MAX_SCAN_FILES, MAX_SCAN_FILE_BYTES, SCAN_SKIP_FOLDERS } from '../../../engine/marks';
import { applySplices, type Splice, SpliceError, byteOffset } from '../../../engine/splice';
import type { UndoFile, UndoHandler, UndoIo } from '../../../engine/undo';
import { ENTITLEMENTS_SETTING } from './entitlements-edit';
import { configurationsOf, fullPathOf, lineEndAfter, lineStart, ownsLines, parentsOf, settingsOf } from './edits';
import { ESPRESSO_ID_PREFIX, hasPrefix, objectId } from './ids';
import { PbxprojError, entryOf, objectsOf, scan, stringOf, stringsOf, type EntryNode, type PbxObject, type Pbxproj } from './scanner';

/** A kind of object the wizard writes, with the fields it writes in it. */
const FILE_TYPES = new Set(['text.plist.entitlements', 'text.plist.xml']);
const sameKeys = (object: PbxObject, keys: string[]): boolean => object.dict.entries.length === keys.length && keys.every((key) => entryOf(object.dict, key));

/** Whether a file reference is exactly what the wizard writes for its path, in either layout of the group. */
function refIsIntact(project: Pbxproj, parents: Map<string, PbxObject>, ref: PbxObject): boolean {
  const full = fullPathOf(project, parents, ref.id);
  const own = stringOf(entryOf(ref.dict, 'path')?.value);
  const named = entryOf(ref.dict, 'name');
  const shape = named ? sameKeys(ref, ['isa', 'lastKnownFileType', 'name', 'path', 'sourceTree']) && stringOf(named.value) === own?.split('/').pop() : sameKeys(ref, ['isa', 'lastKnownFileType', 'path', 'sourceTree']);
  return (
    ref.isa === 'PBXFileReference' &&
    shape &&
    FILE_TYPES.has(stringOf(entryOf(ref.dict, 'lastKnownFileType')?.value) ?? '') &&
    stringOf(entryOf(ref.dict, 'sourceTree')?.value) === '<group>' &&
    full !== undefined &&
    ref.id === objectId('PBXFileReference', full)
  );
}

function buildFileIsIntact(project: Pbxproj, parents: Map<string, PbxObject>, build: PbxObject): boolean {
  const ref = project.byId.get(stringOf(entryOf(build.dict, 'fileRef')?.value) ?? '');
  const full = ref ? fullPathOf(project, parents, ref.id) : undefined;
  return build.isa === 'PBXBuildFile' && sameKeys(build, ['isa', 'fileRef']) && full !== undefined && build.id === objectId('PBXBuildFile', full);
}

/** The whole lines an entry or item takes, as a removal; `null` when it shares its lines with something else. */
function wholeLines(text: string, start: number, end: number, why: string): Splice | null {
  if (!ownsLines(text, start, end)) return null;
  return { start: byteOffset(text, lineStart(text, start)), end: byteOffset(text, lineEndAfter(text, end)), text: '', why };
}

interface Unit {
  /** The reference to a file, which carries the unit; or the object that stands alone. */
  label: string;
  ids: string[];
  intact: boolean;
  splices: Splice[];
}

/** Everything that goes when the wizard's objects go, in units: a file reference with its build files, list items and settings. */
function unitsOf(project: Pbxproj): { units: Unit[]; stuck: string | null } {
  const { text } = project;
  const parents = parentsOf(project);
  const prefixed = [...project.byId.values()].filter((object) => hasPrefix(object.id));
  const units: Unit[] = [];
  const taken = new Set<string>();
  const stuck = (what: string): { units: Unit[]; stuck: string } => ({ units: [], stuck: what });

  const itemsNaming = (ids: Set<string>): { start: number; end: number }[] => {
    const found: { start: number; end: number }[] = [];
    for (const object of project.byId.values()) {
      for (const entry of object.dict.entries) {
        if (entry.value.kind !== 'list') continue;
        for (const item of entry.value.items) if (item.value.kind === 'string' && ids.has(item.value.value)) found.push({ start: item.start, end: item.end });
      }
    }
    return found;
  };

  for (const ref of prefixed.filter((object) => object.isa === 'PBXFileReference')) {
    const builds = prefixed.filter((object) => object.isa === 'PBXBuildFile' && stringOf(entryOf(object.dict, 'fileRef')?.value) === ref.id);
    const ids = new Set([ref.id, ...builds.map((build) => build.id)]);
    const full = fullPathOf(project, parents, ref.id);
    const own = stringOf(entryOf(ref.dict, 'path')?.value);
    const lines: Splice[] = [];
    const ranges: { start: number; end: number }[] = [...[ref, ...builds].map((object) => object.entry), ...itemsNaming(ids)];
    // the settings that point at an entitlements file the wizard made
    if (stringOf(entryOf(ref.dict, 'lastKnownFileType')?.value) === 'text.plist.entitlements') {
      for (const owner of objectsOf(project, 'PBXNativeTarget')) {
        for (const configuration of configurationsOf(project, owner)) {
          const settings = settingsOf(configuration);
          const setting: EntryNode | undefined = settings ? entryOf(settings, ENTITLEMENTS_SETTING) : undefined;
          const value = setting ? stringOf(setting.value) : undefined;
          if (setting && value !== undefined && (value === full || value === own)) ranges.push({ start: setting.start, end: setting.end });
        }
      }
    }
    for (const range of ranges) {
      const removal = wholeLines(text, range.start, range.end, 'remove what the wizard added to the Xcode project');
      if (!removal) return stuck(`an entry of ${ref.id} shares its line with other text`);
      lines.push(removal);
    }
    for (const id of ids) taken.add(id);
    units.push({ label: own ?? ref.id, ids: [...ids], intact: refIsIntact(project, parents, ref) && builds.every((build) => buildFileIsIntact(project, parents, build)), splices: lines });
  }
  for (const object of prefixed.filter((candidate) => !taken.has(candidate.id))) {
    const removal = wholeLines(text, object.entry.start, object.entry.end, 'remove what the wizard added to the Xcode project');
    if (!removal) return stuck(`the entry ${object.id} shares its line with other text`);
    const listed = itemsNaming(new Set([object.id])).map((range) => wholeLines(text, range.start, range.end, 'remove what the wizard added to the Xcode project'));
    if (listed.some((splice) => splice === null)) return stuck(`an item that names ${object.id} shares its line with other text`);
    units.push({ label: object.id, ids: [object.id], intact: false, splices: [removal, ...(listed as Splice[])] });
  }
  return { units, stuck: null };
}

/** The splices of one project file for `--undo`, as the item `UndoFile` the engine shows and applies. */
export function undoItemFor(text: string, file: string, rel: string): UndoFile | null {
  if (!text.includes(ESPRESSO_ID_PREFIX)) return null;
  const item: UndoFile = { file, rel, auto: [], asks: [], manual: [], check: 'none', tags: [] };
  let project: Pbxproj;
  try {
    project = scan(text);
  } catch (error) {
    if (!(error instanceof PbxprojError)) throw error;
    item.manual.push({ why: `${rel}: the wizard could not read it as an Xcode project, so nothing was removed from it (${error.message})` });
    return item;
  }
  const { units, stuck } = unitsOf(project);
  if (stuck) {
    item.manual.push({ why: `${rel}: ${stuck}, so nothing was removed from it` });
    return item;
  }
  if (units.length === 0) return null;

  const dedupe = (splices: Splice[]): Splice[] => {
    const seen = new Set<string>();
    return splices.filter((splice) => !seen.has(`${splice.start}:${splice.end}`) && seen.add(`${splice.start}:${splice.end}`));
  };
  const auto = dedupe(units.filter((unit) => unit.intact).flatMap((unit) => unit.splices));
  const asks = units.filter((unit) => !unit.intact);
  const everything = dedupe(units.flatMap((unit) => unit.splices));

  // the result must still be a project that has none of the objects that were removed, and the groups must not cross
  try {
    const result = applySplices(Buffer.from(text, 'utf8'), everything).toString('utf8');
    const again = scan(result);
    if ([...again.byId.keys()].some(hasPrefix)) throw new SpliceError('Mismatch', 'objects with the prefix would still be there');
    const listed = new Set(units.flatMap((unit) => unit.ids));
    for (const object of again.byId.values()) {
      for (const entry of object.dict.entries) {
        if (entry.value.kind === 'list' && entry.value.items.some((i) => i.value.kind === 'string' && listed.has(i.value.value))) {
          throw new SpliceError('Mismatch', 'a list would still name a removed object');
        }
      }
    }
  } catch (error) {
    if (!(error instanceof SpliceError) && !(error instanceof PbxprojError)) throw error;
    item.manual.push({ why: `${rel}: removing the objects would leave a project that does not read back as expected, so nothing was removed from it` });
    return item;
  }
  item.auto = auto;
  for (const unit of asks) {
    item.asks.push({ splices: unit.splices.filter((splice) => !auto.some((a) => a.start === splice.start && a.end === splice.end)), why: `${rel}: the object for ${unit.label} was changed after the wizard wrote it` });
  }
  return item;
}

function* projectFiles(io: UndoIo, root: string): Generator<string> {
  const skip = new Set(SCAN_SKIP_FOLDERS.map((name) => name.toLowerCase()));
  let visited = 0;
  const walk = function* (folder: string): Generator<string> {
    let entries: ReturnType<typeof io.fs.readdirSync>;
    try {
      entries = io.fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of [...entries].sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = io.path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!skip.has(entry.name.toLowerCase())) yield* walk(full);
      } else if (entry.isFile() && entry.name === 'project.pbxproj') {
        yield full;
      }
      visited += 1;
      if (visited > MAX_SCAN_FILES) return;
    }
  };
  yield* walk(root);
}

/** The handler `--undo` calls for the project files under the folder of the app. */
export const pbxprojUndoHandler: UndoHandler = {
  name: 'pbxproj',
  async collect(io, root) {
    const files: UndoFile[] = [];
    for (const file of projectFiles(io, root)) {
      let bytes: Buffer;
      try {
        if (io.fs.statSync(file).size > MAX_SCAN_FILE_BYTES * 8) continue;
        bytes = io.fs.readFileSync(file);
      } catch {
        continue;
      }
      let text: string;
      try {
        text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      } catch {
        continue;
      }
      const item = undoItemFor(text, file, io.path.relative(root, file));
      if (item) files.push(item);
    }
    return files;
  },
};
