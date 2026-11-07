import * as nodeFs from 'node:fs';
import * as nodePath from 'node:path';

/** The calls of the file system the engine makes, so a test can hand it a fake (or `path.win32` for a Windows project). */
export interface EngineFs {
  readFileSync(path: string): Buffer;
  writeFileSync(path: string, data: Uint8Array, options?: { mode?: number; flag?: string }): void;
  renameSync(from: string, to: string): void;
  unlinkSync(path: string): void;
  /** Creates a folder (and its parents); a flow that creates a file in a new folder needs it. */
  mkdirSync?(path: string, options: { recursive: true }): void;
  rmdirSync(path: string): void;
  chmodSync(path: string, mode: number): void;
  statSync(path: string): { mode: number; size: number; isFile(): boolean; isDirectory(): boolean };
  lstatSync(path: string): { mode: number; size: number; isFile(): boolean; isDirectory(): boolean; isSymbolicLink(): boolean };
  realpathSync(path: string): string;
  /** Where a symbolic link points; the real file system has it, a fake one may not. */
  readlinkSync?(path: string): string;
  symlinkSync?(target: string, path: string): void;
  /** Throws when the file cannot be written (a dry run asks this instead of writing). */
  accessSync?(path: string, mode?: number): void;
  readdirSync(path: string, options: { withFileTypes: true }): { name: string; isFile(): boolean; isDirectory(): boolean; isSymbolicLink(): boolean }[];
}

export type PathApi = nodePath.PlatformPath;

/** What the edit engine needs from the world. The full `Io` of the wizard (a later task) carries these fields too. */
export interface EngineIo {
  fs: EngineFs;
  path: PathApi;
  /** `process.platform` of the machine the project is on. */
  platform: string;
  sleep(ms: number): Promise<void>;
}

/** The engine on the real machine. */
export function nodeEngineIo(): EngineIo {
  return {
    fs: nodeFs as unknown as EngineFs,
    path: nodePath,
    platform: process.platform,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}
