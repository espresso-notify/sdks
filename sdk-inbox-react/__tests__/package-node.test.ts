// The packed package must load in Node both ways: `require` and a native `import` (a server render that leaves the
// dependency outside its bundle). The ES module build has imports with no file extension, which only a bundler resolves,
// so Node is sent to the CommonJS build.
import { execFileSync } from 'child_process'
import * as path from 'path'

const ROOT = path.join(__dirname, '..')

function node(type: 'module' | 'commonjs', script: string): string {
  return execFileSync(process.execPath, ['--input-type=' + type, '-e', script], { cwd: ROOT, encoding: 'utf8' }).trim()
}

describe('@espresso-notify/inbox-react in plain Node', () => {
  it('gives eraseInbox to import and to require', () => {
    expect(node('module', "const m = await import('@espresso-notify/inbox-react'); console.log(typeof m.eraseInbox)")).toBe('function')
    expect(node('commonjs', "console.log(typeof require('@espresso-notify/inbox-react').eraseInbox)")).toBe('function')
  })
  it('gives InboxProvider to import and to require', () => {
    expect(node('module', "const m = await import('@espresso-notify/inbox-react'); console.log(typeof m.InboxProvider)")).toBe('function')
    expect(node('commonjs', "console.log(typeof require('@espresso-notify/inbox-react').InboxProvider)")).toBe('function')
  })
})
