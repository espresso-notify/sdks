// The page the browser tests open: a site header with the bell, or the full inbox page, over the real core and a fake of the inbox routes.
import { createRoot } from 'react-dom/client'
import { createInboxClient } from '@espresso-notify/core/inbox'
import { InboxPage, InboxPopover, InboxProvider } from '../../src'
import { FakeServer } from '../../../sdk-core/__tests__/helpers/fakes'
import { FakeInboxApi } from '../../../sdk-core/__tests__/helpers/inboxApi'

const q = new URLSearchParams(location.search)
const scenario = q.get('scenario') || 'default'
const view = q.get('view') || 'header'
const colorMode = (q.get('theme') || 'system') as 'light' | 'dark' | 'system'
const language = q.get('lang') || 'en'
const dir = (q.get('dir') || undefined) as 'ltr' | 'rtl' | undefined
const identified = q.get('identified') !== 'false'

const LONG = 'A very long title that keeps going without a single break so that it has to wrap or be cut inside the row, 0123456789abcdefghijklmnopqrstuvwxyz'.repeat(3)
const count = scenario === 'empty' ? 0 : scenario === 'many' ? 400 : scenario === 'badge99' ? 150 : scenario === 'bulk' ? 120 : 24
const now = Date.now()

const api = new FakeInboxApi(count, (n) => ({
  title: scenario === 'long' ? LONG : `Order #${1000 + n} update`,
  body: scenario === 'long' ? LONG.repeat(2) : n % 4 === 0 ? '' : `Your parcel ${n} is on the way and should arrive soon.`,
  severity: ['none', 'low', 'medium', 'high'][n % 4],
  image_url: n % 5 === 0 ? `/img/${n}.svg` : '',
  web_url: n % 2 === 1 ? `/orders/${n}` : '',
  category: n % 3 === 0 ? 'news' : 'orders',
  read: scenario === 'bulk' || n % 3 === 0,
  seen: scenario === 'bulk' || n % 3 === 0,
  created_at: new Date(now - n * 7 * 60_000).toISOString(),
}))
if (scenario === 'tabs') {
  api.tabs = [
    { id: 't1', names: { en: 'All', pt: 'Todas', es: 'Todas' }, filter: { state: 'active' } },
    { id: 't2', names: { en: 'Orders', pt: 'Pedidos', es: 'Pedidos' }, filter: { state: 'active', category: ['orders'] } },
    { id: 't3', names: { en: 'News and offers', pt: 'Novidades e ofertas', es: 'Novedades y ofertas' }, filter: { state: 'active', category: ['news'] } },
  ] as never
}

const server = new FakeServer()
const world = { api, server, mode: scenario === 'error' ? 'error' : scenario === 'loading' ? 'hold' : 'ok' }
server.handler = (call) => {
  // The calls survive a navigation (a click on a row leaves the page), so a test can read them on the next one.
  try {
    const seen = JSON.parse(sessionStorage.getItem('calls') || '[]')
    seen.push({ method: call.method, path: call.path, body: call.body })
    sessionStorage.setItem('calls', JSON.stringify(seen))
  } catch {
    // No storage: the test reads window.__world instead.
  }
  if (call.path === '/v1/inbox/messages' && world.mode === 'error') return { status: 500, body: { error: 'x', code: 'server_error' } }
  if (call.path === '/v1/inbox/messages' && world.mode === 'hold') return new Promise(() => undefined)
  return api.handler(call)
}
;(window as unknown as { __world: unknown }).__world = world

const client = createInboxClient({
  baseUrl: 'https://api.test',
  projectKey: 'pk_demo',
  tokenSource: { get: async () => 'tok-1', renew: async () => 'tok-1' },
  user: 'ana',
  fetch: server.fetch,
  pageSize: scenario === 'many' ? 150 : 20,
})
;(window as unknown as { __client: unknown }).__client = client

const dark = colorMode === 'dark'
document.documentElement.style.background = dark ? '#0b0d11' : '#ffffff'
document.body.style.cssText = `margin:0;font-family:system-ui,sans-serif;background:${dark ? '#0b0d11' : '#ffffff'};color:${dark ? '#eceef2' : '#14161a'}`
document.documentElement.lang = language

function App() {
  return (
    <InboxProvider client={client} identified={identified} colorMode={colorMode} language={language} dir={dir}>
      {view === 'page' ? (
        <main>
          <InboxPage />
        </main>
      ) : (
        <>
          <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 16px', borderBottom: `1px solid ${dark ? '#343a47' : '#d5d9e0'}` }}>
            <strong>Acme Shop</strong>
            <InboxPopover whenUnidentified={q.get('inert') ? 'inert' : 'hide'} showBadge={q.get('badge') !== 'false'} />
          </header>
          <main style={{ padding: 16 }}>
            <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Your orders</h1>
            <p style={{ maxWidth: 560 }}>Some page content that sits behind the notifications panel. It is long enough to show the page does not move when the panel is open.</p>
            <a href="/orders/100" style={{ color: dark ? '#8aacff' : '#2456cf' }}>
              Order 100
            </a>
          </main>
        </>
      )}
    </InboxProvider>
  )
}

createRoot(document.getElementById('root') as HTMLElement).render(<App />)
