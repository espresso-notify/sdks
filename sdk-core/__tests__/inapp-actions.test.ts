// feature: inapp.messages
// feature: inapp.actions
import * as fs from 'fs'
import * as path from 'path'
import { ActionPorts, buttonLabelOverride, createActionExecutor, presentButton } from '../src/inapp/actions'
import { allowedUrl, urlProblem } from '../src/inapp/urlSafety'
import type { ActionSpec, DeviceFacts, DocBlock, Platform } from '../src/inapp/types'
import { createMemoryStorage } from '../src/storage'
import { doc } from './helpers/inapp'
import { harness, ready } from './helpers/engine'

const SAMPLES: Array<{ url: string; web: boolean; link_schemes: string[]; allowed: boolean; reason: string; note: string }> = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', 'backend', 'internal', 'pkg', 'inappschema', 'testdata', 'urls.json'), 'utf8'),
).urls

const btn = (id: string, action: ActionSpec, extra: Partial<DocBlock> = {}): DocBlock => ({ id, type: 'button', label: id, action, ...extra }) as DocBlock

interface Calls {
  openUrl: string[]
  openStore: string[]
  settings: number
  prompt: number
  attrs: Array<[string, unknown]>
  custom: any[]
}

async function setup(opts: { platform?: Platform; permission?: DeviceFacts['permission']; kit?: any; ports?: Partial<ActionPorts>; locale?: string; storage?: ReturnType<typeof createMemoryStorage> } = {}) {
  const platform = opts.platform || 'ios'
  const h = harness({ facts: { platform, permission: opts.permission || 'default', locale: opts.locale || 'pt-BR' } })
  h.add('m', { kit: opts.kit || { link_schemes: ['myapp'], ios_store_url: 'https://apps.example.test/app', android_store_url: 'https://play.example.test/app' } }, doc({ blocks: [{ id: 'x', type: 'close' }] }))
  await ready(h)
  h.scheduler.trigger({ type: 'session_start' })
  await h.settle()
  const calls: Calls = { openUrl: [], openStore: [], settings: 0, prompt: 0, attrs: [], custom: [] }
  let permission = opts.permission || 'default'
  const ports: ActionPorts = {
    platform,
    getPermission: () => permission,
    requestPushPermission: async () => {
      calls.prompt += 1
      permission = 'granted'
    },
    openAppSettings: async () => {
      calls.settings += 1
    },
    openUrl: async (u) => void calls.openUrl.push(u),
    openStore: async (u) => void calls.openStore.push(u),
    setAttribute: async (k, v) => void calls.attrs.push([k, v]),
    onCustom: (p) => calls.custom.push(p),
    ...(opts.ports || {}),
  }
  const exec = createActionExecutor({ ports, host: h.scheduler, storage: opts.storage })
  const ctx = { kit: h.items[0].kit, data: { campaign: 'x' } as Record<string, unknown> }
  return { h, calls, exec, ctx, ports }
}

describe('urlProblem over the shared samples (IAM-14.6, IAM-01.8)', () => {
  it('has the samples of the backend', () => {
    expect(SAMPLES.length).toBeGreaterThanOrEqual(50)
  })
  it.each(SAMPLES.map((s, i) => [`${i}: ${s.url.slice(0, 40)} (${s.note || s.reason || 'allowed'})`, s] as const))('%s', (_n, s) => {
    expect(urlProblem(s.url, { linkSchemes: s.link_schemes }, s.web)).toBe(s.reason)
    expect(allowedUrl(s.url, { linkSchemes: s.link_schemes }, s.web)).toBe(s.allowed)
  })
})

describe('every action records one click, then the dismissal with the reason action (IAM-16.1, 16.7)', () => {
  const cases: Array<[string, ActionSpec]> = [
    ['dismiss', { type: 'dismiss' }],
    ['open_url', { type: 'open_url', url: 'https://example.com/a' }],
    ['request_push_permission', { type: 'request_push_permission' }],
    ['custom', { type: 'custom', name: 'go_home', value: 'x' }],
    ['set_attribute', { type: 'set_attribute', key: 'plan', value: 'gold' }],
    ['open_store', { type: 'open_store' }],
  ]
  it.each(cases)('%s: click first, dismiss after', async (_n, action) => {
    const { h, exec, ctx } = await setup()
    await exec.run(btn('b1', action), ctx)
    const order = h.recorded.filter((r) => r.type === 'click' || r.type === 'dismiss').map((r) => [r.type, r.buttonId, r.reason])
    expect(order).toEqual([['click', 'b1', undefined], ['dismiss', undefined, 'action']])
    expect(h.scheduler.current()).toBeNull()
    expect(h.events('error')).toEqual([])
  })

  it('keep_open does not dismiss, and the click is still recorded once', async () => {
    const { h, exec, ctx, calls } = await setup()
    await exec.run(btn('b1', { type: 'custom', name: 'step', value: '1', keep_open: true }), ctx)
    expect(h.scheduler.current()).not.toBeNull()
    expect(h.records('click')).toHaveLength(1)
    expect(h.records('dismiss')).toEqual([])
    expect(calls.custom).toHaveLength(1)
  })
})

describe('permission (IAM-16.2, IAM-16.3)', () => {
  it('never asked: calls the system prompt', async () => {
    const { exec, ctx, calls } = await setup({ permission: 'default' })
    await exec.run(btn('p', { type: 'request_push_permission' }), ctx)
    expect(calls.prompt).toBe(1)
    expect(calls.settings).toBe(0)
  })

  it('denied on an app: opens the settings of the app and does not prompt', async () => {
    const { exec, ctx, calls } = await setup({ platform: 'android', permission: 'denied' })
    await exec.run(btn('p', { type: 'request_push_permission' }), ctx)
    expect(calls.settings).toBe(1)
    expect(calls.prompt).toBe(0)
  })

  it('the button is hidden once granted, and on web also once denied', () => {
    const b = btn('p', { type: 'request_push_permission' })
    const device = (platform: Platform, permission: DeviceFacts['permission']): DeviceFacts => ({ platform, permission })
    expect(presentButton(b, device('ios', 'default'), {}).visible).toBe(true)
    expect(presentButton(b, device('ios', 'denied'), {}).visible).toBe(true)
    expect(presentButton(b, device('ios', 'granted'), {}).visible).toBe(false)
    expect(presentButton(b, device('web', 'default'), {}).visible).toBe(true)
    expect(presentButton(b, device('web', 'denied'), {}).visible).toBe(false)
    expect(presentButton(b, device('web', 'granted'), {}).visible).toBe(false)
  })

  it('with the permission denied on an app, asks the host for "Abrir ajustes" from the catalog, or the label of the document', () => {
    const b = btn('p', { type: 'request_push_permission' })
    const denied = (locale: string): DeviceFacts => ({ platform: 'ios', permission: 'denied', locale })
    expect(buttonLabelOverride(b, denied('pt-BR'))).toBe('Abrir ajustes')
    expect(buttonLabelOverride(b, denied('es-MX'))).toBe('Abrir ajustes')
    expect(buttonLabelOverride(b, denied('en-US'))).toBe('Open settings')
    expect(buttonLabelOverride(b, denied('ja-JP'))).toBe('Open settings')
    expect(buttonLabelOverride({ ...b, label_denied: 'Ajustes do app' }, denied('pt-BR'))).toBe('Ajustes do app')
    expect(buttonLabelOverride(b, { platform: 'ios', permission: 'default', locale: 'pt-BR' })).toBeUndefined()
    expect(buttonLabelOverride(b, { platform: 'web', permission: 'denied', locale: 'pt-BR' })).toBeUndefined()
    expect(presentButton(b, denied('pt-BR'), {}).label).toBe('Abrir ajustes')
  })

  it('an unavailable permission API is an error that still dismisses', async () => {
    const { h, exec, ctx } = await setup({ ports: { requestPushPermission: undefined } })
    await exec.run(btn('p', { type: 'request_push_permission' }), ctx)
    expect(h.events('error')).toEqual([expect.objectContaining({ campaignId: 'm', code: 'permission_unavailable' })])
    expect(h.records('dismiss')).toEqual([expect.objectContaining({ reason: 'action' })])
  })
})

describe('store, custom and attributes (IAM-16.4 to 16.6)', () => {
  it('open_store opens the store address of the kit for the platform', async () => {
    const ios = await setup({ platform: 'ios' })
    await ios.exec.run(btn('s', { type: 'open_store' }), ios.ctx)
    expect(ios.calls.openStore).toEqual(['https://apps.example.test/app'])
    const android = await setup({ platform: 'android' })
    await android.exec.run(btn('s', { type: 'open_store' }), android.ctx)
    expect(android.calls.openStore).toEqual(['https://play.example.test/app'])
  })

  it('open_store is not drawn on web or without an address in the kit, and an executed one is an error that still dismisses', async () => {
    const s = btn('s', { type: 'open_store' })
    expect(presentButton(s, { platform: 'web', permission: 'default' }, { ios_store_url: 'https://x.test/a' }).visible).toBe(false)
    expect(presentButton(s, { platform: 'ios', permission: 'default' }, {}).visible).toBe(false)
    expect(presentButton(s, { platform: 'android', permission: 'default' }, { ios_store_url: 'https://x.test/a' }).visible).toBe(false)
    const web = await setup({ platform: 'web' })
    await web.exec.run(s, web.ctx)
    expect(web.calls.openStore).toEqual([])
    expect(web.h.events('error')).toEqual([expect.objectContaining({ code: 'store_unavailable' })])
    expect(web.h.scheduler.current()).toBeNull()
  })

  it('refuses a store address that is not https', async () => {
    const { h, exec, calls } = await setup({ kit: { ios_store_url: 'javascript:alert(1)' } })
    await exec.run(btn('s', { type: 'open_store' }), { kit: h.items[0].kit, data: null })
    expect(calls.openStore).toEqual([])
    expect(h.events('error')).toEqual([expect.objectContaining({ code: 'url_not_allowed' })])
  })

  it('custom hands name, value, button_id and the data of the document to the app and to the click event', async () => {
    const { h, exec, ctx, calls } = await setup()
    await exec.run(btn('promo', { type: 'custom', name: 'open_promo', value: 'spring' }), ctx)
    expect(calls.custom).toEqual([{ name: 'open_promo', value: 'spring', button_id: 'promo', data: { campaign: 'x' } }])
    expect(h.events('click')).toEqual([expect.objectContaining({ button_id: 'promo', action: 'custom', name: 'open_promo', value: 'spring', data: { campaign: 'x' } })])
  })

  it('set_attribute accepts 20 keys and the 21st is an error that still dismisses; a key already written does not count again', async () => {
    const { h, exec, ctx, calls } = await setup()
    for (let i = 0; i < 20; i++) {
      await exec.run(btn('a' + i, { type: 'set_attribute', key: 'k' + i, value: i, keep_open: true }), ctx)
    }
    expect(calls.attrs).toHaveLength(20)
    await exec.run(btn('again', { type: 'set_attribute', key: 'k3', value: 'new', keep_open: true }), ctx)
    expect(calls.attrs).toHaveLength(21)
    expect(h.events('error')).toEqual([])
    expect(h.scheduler.current()).not.toBeNull()
    await exec.run(btn('over', { type: 'set_attribute', key: 'k20', value: true, keep_open: true }), ctx)
    expect(calls.attrs).toHaveLength(21)
    expect(h.events('error')).toEqual([expect.objectContaining({ code: 'attribute_limit' })])
    expect(h.scheduler.current()).toBeNull() // dismissed although keep_open: an action that fails closes the message
  })

  it('remembers the written keys across restarts through the storage', async () => {
    const storage = createMemoryStorage()
    const first = await setup({ storage })
    for (let i = 0; i < 20; i++) await first.exec.run(btn('a' + i, { type: 'set_attribute', key: 'k' + i, value: i, keep_open: true }), first.ctx)
    const second = await setup({ storage })
    await second.exec.run(btn('x', { type: 'set_attribute', key: 'fresh', value: 1 }), second.ctx)
    expect(second.calls.attrs).toEqual([])
    expect(second.h.events('error')).toEqual([expect.objectContaining({ code: 'attribute_limit' })])
  })
})

describe('open_url revalidates the address (IAM-14.6)', () => {
  it.each([
    ['javascript:alert(1)'],
    ['http://example.com'],
    ['//evil.example'],
    ['data:text/html,x'],
    ['file:///etc/passwd'],
    ['intent://x#Intent;end'],
    ['JAVASCRIPT:alert(1)'],
    ['https://'],
    ['notmyapp://x'],
  ])('ignores %s with url_not_allowed and still dismisses', async (url) => {
    const { h, exec, ctx, calls } = await setup()
    await exec.run(btn('u', { type: 'open_url', url }), ctx)
    expect(calls.openUrl).toEqual([])
    expect(h.events('error')).toEqual([expect.objectContaining({ code: 'url_not_allowed' })])
    expect(h.records('click')).toHaveLength(1)
    expect(h.records('dismiss')).toEqual([expect.objectContaining({ reason: 'action' })])
  })

  it('opens https, a deep link of the kit, and on web a path with one slash; refuses that path on an app', async () => {
    const app = await setup({ platform: 'ios' })
    await app.exec.run(btn('u1', { type: 'open_url', url: 'https://example.com/x', keep_open: true }), app.ctx)
    await app.exec.run(btn('u2', { type: 'open_url', url: 'myapp://orders/42', keep_open: true }), app.ctx)
    await app.exec.run(btn('u3', { type: 'open_url', url: '/pricing', keep_open: true }), app.ctx)
    expect(app.calls.openUrl).toEqual(['https://example.com/x', 'myapp://orders/42'])
    expect(app.h.events('error')).toEqual([expect.objectContaining({ code: 'url_not_allowed' })])
    const web = await setup({ platform: 'web' })
    await web.exec.run(btn('u3', { type: 'open_url', url: '/pricing' }), web.ctx)
    expect(web.calls.openUrl).toEqual(['/pricing'])
  })

  it('fills the variables of the address before it checks it', async () => {
    const { exec, calls } = await setup()
    await exec.run(btn('u', { type: 'open_url', url: 'https://example.com/{{id}}' }), { kit: {}, data: null, resolve: (t) => t.replace('{{id}}', '42') })
    expect(calls.openUrl).toEqual(['https://example.com/42'])
  })
})

describe('a failing port (IAM-16.8)', () => {
  it.each([
    ['open_url', { type: 'open_url', url: 'https://example.com' } as ActionSpec, { openUrl: async () => { throw new Error('x') } }, 'open_url_failed'],
    ['set_attribute', { type: 'set_attribute', key: 'a', value: 1 } as ActionSpec, { setAttribute: async () => { throw new Error('x') } }, 'set_attribute_failed'],
    ['request_push_permission', { type: 'request_push_permission' } as ActionSpec, { requestPushPermission: async () => { throw new Error('x') } }, 'permission_failed'],
    ['open_store', { type: 'open_store' } as ActionSpec, { openStore: async () => { throw new Error('x') } }, 'open_store_failed'],
    ['custom', { type: 'custom', name: 'n', value: 'v' } as ActionSpec, { onCustom: () => { throw new Error('x') } }, 'custom_failed'],
  ])('%s: emits the error with its code and still dismisses, even with keep_open', async (_n, action, port, code) => {
    const { h, exec, ctx } = await setup({ ports: port as any })
    await exec.run(btn('b', { ...action, keep_open: true }), ctx)
    expect(h.events('error')).toEqual([expect.objectContaining({ campaignId: 'm', code })])
    expect(h.records('dismiss')).toEqual([expect.objectContaining({ reason: 'action' })])
    expect(h.scheduler.current()).toBeNull()
  })
})
