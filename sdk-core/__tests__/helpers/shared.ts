// Data these tests share with the API and the dashboard. The repository that holds those parts has the originals, and
// the tests read them there (UPDATE_GOLDEN=1 rewrites them). The public mirror of the SDKs holds only this package and
// reads the copies under `__tests__/fixtures/shared`, which a test of the original repository keeps byte for byte equal.
import * as fs from 'fs'
import * as path from 'path'

const ROOT = path.join(__dirname, '..', '..', '..')
const HAS_ORIGINALS = fs.existsSync(path.join(ROOT, 'backend', 'go.mod'))

const ORIGINALS: Array<[string, string]> = [
  ['constants.json', 'sdk-parity/constants.json'],
  ['inapp-url-rules.json', 'sdk-parity/fixtures/inapp-url-rules.json'],
  ['inapp-render', 'sdk-parity/fixtures/inapp-render'],
  ['inappschema', 'backend/internal/pkg/inappschema/testdata'],
]

export function shared(name: string): string {
  const found = ORIGINALS.find(([copy]) => name === copy || name.startsWith(copy + '/'))
  if (!found) throw new Error('no shared test data named ' + name)
  const [copy, original] = found
  return HAS_ORIGINALS ? path.join(ROOT, original + name.slice(copy.length)) : path.join(__dirname, '..', 'fixtures', 'shared', name)
}
