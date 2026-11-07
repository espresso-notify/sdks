/**
 * The ids of the objects the wizard adds to `project.pbxproj`. A project file has no comment the Xcode editor keeps, so the
 * mark of the wizard is in the id: 24 hexadecimals, the first 8 are always `ESPRESSO_ID_PREFIX` and the other 16 come from a
 * hash of the kind and the path of the object. `--undo` finds the objects by the prefix, and the hash lets it tell an
 * object it wrote from one the person changed. Xcode keeps the ids when it saves the file again.
 */
import { createHash } from 'node:crypto';

/** Eight hexadecimals chosen so that no id of the 18 real projects of the tests starts with them (checked by a test). */
export const ESPRESSO_ID_PREFIX = 'C0FFEE01';

const ID = /^[0-9A-F]{24}$/;

/** The id of the object of kind `isa` for `path` (the path from the project folder, written with `/`). */
export function objectId(isa: string, path: string): string {
  return ESPRESSO_ID_PREFIX + createHash('sha1').update(`${isa}:${path}`, 'utf8').digest('hex').slice(0, 16).toUpperCase();
}

/** Whether `id` is one the wizard made, at least by its prefix. */
export const hasPrefix = (id: string): boolean => id.startsWith(ESPRESSO_ID_PREFIX) && ID.test(id);

/** Whether `id` is the one the wizard makes for this kind and path. */
export const isIdOf = (id: string, isa: string, path: string): boolean => id === objectId(isa, path);
