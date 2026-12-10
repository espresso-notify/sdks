// Local development only: points node_modules/@espresso-notify/core at the sibling sdk-core so the build resolves the types of the core.
// In the published mirror the core comes from npm and this script does nothing.
import { existsSync, mkdirSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = join(root, 'node_modules', '@espresso-notify', 'core')
const core = resolve(root, '..', 'sdk-core')
if (!existsSync(target) && existsSync(join(core, 'package.json'))) {
  mkdirSync(dirname(target), { recursive: true })
  symlinkSync(core, target, 'dir')
}
