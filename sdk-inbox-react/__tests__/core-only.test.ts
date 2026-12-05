// feature: inbox.ui
// An app that uses only the core carries no interface code (INB-23.5).
import * as path from 'path'
import * as esbuild from 'esbuild'

describe('the core alone', () => {
  it('bundles without React, without the screens and without their class names', async () => {
    const entry = path.join(__dirname, '..', '..', 'sdk-core', 'src', 'inbox', 'index.ts')
    const result = await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', minify: false, platform: 'neutral', logLevel: 'silent' })
    const code = result.outputFiles[0].text
    expect(code.length).toBeGreaterThan(1000)
    expect(code).not.toMatch(/react/i)
    expect(code).not.toMatch(/esp-inbox/)
    expect(code).not.toMatch(/InboxPopover|InboxBell|InboxPage|InboxProvider/)
    expect(code).not.toMatch(/\bdocument\b|\bwindow\b/)
  })

  it('the screens package keeps its own code out of the core: the core has no dependency on it', () => {
    const pkg = JSON.parse(require('fs').readFileSync(path.join(__dirname, '..', '..', 'sdk-core', 'package.json'), 'utf8'))
    expect(JSON.stringify(pkg.dependencies || {})).not.toContain('inbox-react')
    expect(pkg.sideEffects).toBe(false)
  })
})
