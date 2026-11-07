/**
 * @jest-environment node
 */
// The web SDK has no runtime dependency, so it carries a copy of the shared core (sdk-core/src) at src/core, made by scripts/sync_sdk_core.py.
// This test fails when the copy and the source differ: change sdk-core/src, then run `python3 scripts/sync_sdk_core.py`.
import { spawnSync } from 'child_process'
import { join, resolve } from 'path'

const ROOT = resolve(__dirname, '..', '..')

it('has a src/core that is byte for byte sdk-core/src', () => {
  const run = spawnSync('python3', [join(ROOT, 'scripts', 'sync_sdk_core.py'), '--root', ROOT, '--check'], { encoding: 'utf8' })
  expect(run.stdout.split('\n').filter((line) => line.startsWith('sdk-web/'))).toEqual([])
  expect(run.error).toBeUndefined()
})
