/**
 * @jest-environment node
 */
// The web SDK has no runtime dependency, so it carries a copy of the shared core (sdk-core/src) at src/core, made by scripts/sync_sdk_core.py.
// This test fails when the copy and the source differ: change sdk-core/src, then run `python3 scripts/sync_sdk_core.py`.
import { spawnSync } from 'child_process'
import { existsSync } from 'fs'
import { join, resolve } from 'path'

const ROOT = resolve(__dirname, '..', '..')
const SCRIPT = join(ROOT, 'scripts', 'sync_sdk_core.py')

it('has the script that checks the copy (the public mirror carries it too)', () => {
  expect(existsSync(SCRIPT)).toBe(true)
})

it('has a src/core that is byte for byte sdk-core/src', () => {
  const run = spawnSync('python3', [SCRIPT, '--root', ROOT, '--check'], { encoding: 'utf8' })
  expect(run.error).toBeUndefined()
  expect(run.stdout.split('\n').filter((line) => line.startsWith('sdk-web/'))).toEqual([])
  // The exit code is the verdict: 0 clean, 1 a copy differs, 2 the source is missing. Reading only stdout let a missing script pass.
  expect(run.status).toBe(0)
})
