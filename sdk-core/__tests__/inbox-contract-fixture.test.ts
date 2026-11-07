// The contract fixture refuses what the contract refuses (INB-20): a client that keeps to it passes, one that does not is named in `violations`.
import { createContractServer } from './contract-fixture'
import type { RecordedCall } from './helpers/fakes'

function call(method: string, path: string, over: Partial<RecordedCall> = {}): RecordedCall {
  return { method, path, url: path, query: {}, headers: {}, body: undefined, ...over }
}

describe('the contract fixture server', () => {
  it('answers the six routes with the bodies of the contract for a valid token', () => {
    const server = createContractServer({ count: 3 })
    const headers = { 'X-Identity-Token': server.issueToken() }
    const page = server.handler(call('GET', '/v1/inbox/messages', { query: { limit: '2', state: 'active' }, headers }))
    expect(page.status).toBe(200)
    expect((page.body as any).items).toHaveLength(2)
    expect((page.body as any).next_cursor).toBe('2')
    expect(server.handler(call('GET', '/v1/inbox/summary', { headers })).body).toEqual({ unseen: 3, unread: 3, capped: false })
    expect(server.handler(call('POST', '/v1/inbox/counts', { headers, body: { filters: [{ name: 'all', state: 'active' }] } })).body).toEqual({ counts: { all: { unseen: 3, unread: 3, total: 3 } }, capped: false })
    expect(server.handler(call('POST', '/v1/inbox/messages/actions', { headers, body: { action: 'read', ids: ['m1'] } })).body).toEqual({ matched: 1, updated: 1 })
    expect(server.handler(call('POST', '/v1/inbox/messages/bulk', { headers, body: { action: 'read_all' } })).body).toEqual({ updated: 3 })
    expect(server.handler(call('GET', '/v1/inbox/config', { headers })).status).toBe(200)
    expect(server.violations).toEqual([])
  })

  it('answers the errors of the table: no token 403, expired 401, refused 403, no message 404, bad cursor 400', () => {
    const server = createContractServer({ count: 2 })
    const token = server.issueToken()
    const headers = { 'X-Identity-Token': token }
    expect(server.handler(call('GET', '/v1/inbox/summary')).body).toMatchObject({ code: 'identity_verification_failed' })
    expect(server.handler(call('GET', '/v1/inbox/summary', { headers: { 'X-Identity-Token': 'nope' } })).status).toBe(403)
    expect(server.handler(call('POST', '/v1/inbox/messages/actions', { headers, body: { action: 'read', ids: ['zzz'] } })).body).toMatchObject({ code: 'message_not_found' })
    expect(server.handler(call('GET', '/v1/inbox/messages', { headers, query: { limit: '5', cursor: '-1' } })).body).toMatchObject({ code: 'invalid_cursor' })
    server.refuse('inbox_disabled')
    expect(server.handler(call('GET', '/v1/inbox/summary', { headers }))).toMatchObject({ status: 403, body: { code: 'inbox_disabled' } })
    server.refuse(null)
    server.expireTokens()
    expect(server.handler(call('GET', '/v1/inbox/summary', { headers }))).toMatchObject({ status: 401, body: { code: 'identity_token_expired' } })
    expect(server.handler(call('GET', '/v1/inbox/summary', { headers: { 'X-Identity-Token': server.issueToken() } })).status).toBe(200)
    expect(server.violations).toEqual([])
  })

  it('names every request that leaves the contract', () => {
    const server = createContractServer()
    const token = server.issueToken()
    const headers = { 'X-Identity-Token': token }
    server.handler(call('GET', '/v1/inbox/messages', { headers, query: { limit: '0' } }))
    server.handler(call('GET', '/v1/inbox/messages', { headers, query: { limit: '5', extra: '1' } }))
    server.handler(call('GET', '/v1/inbox/messages', { headers, query: { limit: '5', state: 'bogus' } }))
    server.handler(call('POST', '/v1/inbox/messages/actions', { headers, body: { action: 'read', ids: ['m1'], user_id: 7 } }))
    server.handler(call('POST', '/v1/inbox/messages/actions', { headers, body: { action: 'explode', ids: ['m1'] } }))
    server.handler(call('POST', '/v1/inbox/messages/actions', { headers, body: { action: 'read', ids: [] } }))
    server.handler(call('POST', '/v1/inbox/counts', { headers, body: { filters: [] } }))
    server.handler(call('POST', '/v1/inbox/messages/bulk', { headers, body: { action: 'read_all', filter: { owner: 'x' } } }))
    server.handler(call('GET', '/v1/inbox/summary', { headers, url: '/v1/inbox/summary?t=' + token }))
    server.handler(call('POST', '/v1/inbox/messages/actions', { headers, body: { action: 'read', ids: [token] } }))
    expect(server.violations).toHaveLength(10)
  })

  it('refuses a body over 8 KiB with 413 and a delete_all without confirm with 400', () => {
    const server = createContractServer()
    const headers = { 'X-Identity-Token': server.issueToken() }
    expect(server.handler(call('POST', '/v1/inbox/messages/actions', { headers, body: { action: 'read', ids: ['x'.repeat(9000)] } })).status).toBe(413)
    expect(server.handler(call('POST', '/v1/inbox/messages/bulk', { headers, body: { action: 'delete_all' } }))).toMatchObject({ status: 400, body: { code: 'invalid_request' } })
    expect(server.handler(call('POST', '/v1/inbox/messages/bulk', { headers, body: { action: 'delete_all', confirm: true } })).body).toEqual({ updated: 5 })
  })
})
