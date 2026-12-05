// The packed package must load in Node both ways: `require` and a native `import` (a server render that leaves the
// dependency outside its bundle). The ES module build has imports with no file extension, which only a bundler resolves,
// so Node is sent to the CommonJS build.
import { execFileSync } from 'child_process'
import * as path from 'path'

const ROOT = path.join(__dirname, '..')

function node(type: 'module' | 'commonjs', script: string): string {
  return execFileSync(process.execPath, ['--input-type=' + type, '-e', script], { cwd: ROOT, encoding: 'utf8' }).trim()
}

describe('@espresso-notify/core in plain Node', () => {
  it('gives createInboxClient to import and to require', () => {
    expect(node('module', "const m = await import('@espresso-notify/core/inbox'); console.log(typeof m.createInboxClient)")).toBe('function')
    expect(node('commonjs', "console.log(typeof require('@espresso-notify/core/inbox').createInboxClient)")).toBe('function')
  })
  it('gives renderToString to import and to require', () => {
    expect(node('module', "const m = await import('@espresso-notify/core/inapp-render'); console.log(typeof m.renderToString)")).toBe('function')
    expect(node('commonjs', "console.log(typeof require('@espresso-notify/core/inapp-render').renderToString)")).toBe('function')
  })
  it('gives eraseInboxStorage to import and to require', () => {
    expect(node('module', "const m = await import('@espresso-notify/core/inbox'); console.log(typeof m.eraseInboxStorage)")).toBe('function')
    expect(node('commonjs', "console.log(typeof require('@espresso-notify/core/inbox').eraseInboxStorage)")).toBe('function')
  })
})
