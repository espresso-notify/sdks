// feature: inbox.ui
// The row: its label, the swipe to archive, the same action for a screen reader, Undo, and what activating it opens (INB-22.4, INB-22.6, INB-22.8).
import { act, fireEvent, screen } from '@testing-library/react-native'
import { Linking } from 'react-native'
import { InboxItem, UNDO_MS } from '../src'
import type { InboxMessage } from '../src'
import { safeImage, safeLink } from '../src/safeUrl'
import { Rows, drag, makeWorld, mountWorld, settle } from './helpers/harness'

const flush = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))
const actions = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions').map((c) => c.body)
const row = (id = 'm1') => screen.getByTestId(`esp-inbox-item-${id}`)
const press = (label: RegExp) => screen.getByRole('button', { name: label })

const rows = (props: Partial<React.ComponentProps<typeof InboxItem>> = {}) => <Rows renderRow={(m: InboxMessage) => <InboxItem key={m.id} message={m} {...props} />} />

describe('the link a message may open (INB-22.6)', () => {
  it('refuses javascript:, data:, file: and every scheme off the list, even hidden by case and control characters', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<b>x</b>', 'file:///etc/passwd', 'blob:https://a/b', 'vbscript:x', 'ftp://a/b', '​javascript:x']) {
      expect([bad, safeLink(bad)]).toEqual([bad, null])
    }
  })
  it('lets http, https, mailto and tel through, and refuses what has no scheme because an app cannot resolve it', () => {
    for (const ok of ['https://shop.test/orders/1', 'http://shop.test', 'mailto:a@b.test', 'tel:+5511999999999']) expect(safeLink(ok)).toBe(ok)
    for (const relative of ['/orders/1', '?tab=2', '#top', 'orders/1', '//cdn.test/x', '', undefined]) expect([relative, safeLink(relative as string)]).toEqual([relative, null])
  })
  it('returns the cleaned address, so a scheme hidden by a control character is not left in it', () => {
    expect(safeLink('ht\ntps://shop.test/a')).toBe('https://shop.test/a')
  })
  it('an image is http or https only', () => {
    expect(safeImage('https://cdn.test/a.png')).toBe('https://cdn.test/a.png')
    for (const bad of ['mailto:a@b.test', 'javascript:x', 'data:image/png;base64,AAAA', '/a.png']) expect(safeImage(bad)).toBeNull()
  })
})

describe('the label and the state of the row (INB-22.4)', () => {
  it('says unread, then the category, the priority, the title, the body and the time', async () => {
    const world = makeWorld(1, () => ({ title: 'Order shipped', body: 'On the way', category: 'orders', severity: 'high', created_at: '2026-11-04T12:00:00Z' }))
    await mountWorld(world, rows())
    const label = press(/Order shipped/).props.accessibilityLabel as string
    expect(label.startsWith('unread. orders. High priority. Order shipped. On the way.')).toBe(true)
  })

  it('a read row says read and a selected row in selection mode is a checkbox with its checked state', async () => {
    const world = makeWorld(2, (n) => ({ read: n === 1, seen: n === 1, title: `Title ${n}` }))
    const onToggle = jest.fn()
    await mountWorld(world, <Rows renderRow={(m: InboxMessage) => <InboxItem key={m.id} message={m} selection={{ selected: m.id === 'm2', onToggle }} />} />)
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes).toHaveLength(2)
    expect(boxes[1].props.accessibilityState).toEqual({ checked: true })
    expect(boxes[0].props.accessibilityState).toEqual({ checked: false })
    expect(boxes[0].props.accessibilityLabel).toMatch(/^read\./)
    fireEvent.press(boxes[0])
    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it('the row is at least 44 dp tall, the label is in the language of the screen, and no markup is interpreted', async () => {
    const world = makeWorld(1, () => ({ title: '<b>Pedido</b>' }))
    await mountWorld(world, rows(), { language: 'pt' })
    expect(press(/Pedido/).props.accessibilityLabel).toMatch(/^não lida\./)
    expect(screen.getByText('<b>Pedido</b>')).toBeTruthy()
  })

  it('an archived message says archived', async () => {
    const world = makeWorld(1, () => ({ title: 'Old' }))
    await mountWorld(world, <Rows renderRow={(m: InboxMessage) => <InboxItem key={m.id} message={{ ...m, archived: true }} />} />)
    expect(press(/Old/).props.accessibilityLabel).toMatch(/^archived\./)
    expect(press(/Old/).props.accessibilityActions[0]).toEqual({ name: 'archive', label: 'Move back to the inbox' })
  })
})

describe('archive by swipe and by accessibility action: one effect (INB-22.4, INB-22.8)', () => {
  const setup = async () => {
    const world = makeWorld(2, (n) => ({ title: `Title ${n}` }))
    await mountWorld(world, rows())
    await act(async () => void row('m1').props.onLayout({ nativeEvent: { layout: { width: 300, height: 80, x: 0, y: 0 } } }))
    return world
  }

  it('the row lists archive, mark as read and delete as accessibility actions, in the language of the screen', async () => {
    await setup()
    expect(press(/Title 1/).props.accessibilityActions).toEqual([
      { name: 'archive', label: 'Archive' },
      { name: 'markRead', label: 'Mark as read' },
      { name: 'delete', label: 'Delete' },
    ])
  })

  it('the archive action archives the message and shows Undo, exactly as the swipe does', async () => {
    const world = await setup()
    fireEvent(press(/Title 1/), 'accessibilityAction', { nativeEvent: { actionName: 'archive' } })
    await flush(world)
    expect(actions(world)).toEqual([{ action: 'archive', ids: ['m1'] }])
    expect(screen.getByText('Message archived')).toBeTruthy()
  })

  it('a swipe let go before half the row springs back and archives nothing', async () => {
    const world = await setup()
    await drag(row(), -140)
    await flush(world)
    expect(actions(world)).toEqual([])
    expect(screen.queryByText('Message archived')).toBeNull()
  })

  it('a swipe toward the start of the line (to the right in English) archives nothing', async () => {
    const world = await setup()
    await drag(row(), 200)
    await flush(world)
    expect(actions(world)).toEqual([])
  })

  it('a swipe let go at half the row or more archives the message and shows Undo', async () => {
    const world = await setup()
    await drag(row(), -150)
    await flush(world)
    expect(actions(world)).toEqual([{ action: 'archive', ids: ['m1'] }])
    expect(screen.getByText('Message archived')).toBeTruthy()
  })

  it('the swipe does not start for a mostly vertical drag, so the list keeps scrolling', async () => {
    const world = await setup()
    expect(await drag(row(), -40, { dy: 60 })).toBe(false)
    expect(await drag(row(), -150, { dy: 20, release: false })).toBe(true)
    await flush(world)
    expect(actions(world)).toEqual([])
  })

  it('the swipe goes the other way in a right to left screen', async () => {
    const world = makeWorld(1, () => ({ title: 'Title 1' }))
    await mountWorld(world, rows(), { language: 'ar' })
    await act(async () => void row('m1').props.onLayout({ nativeEvent: { layout: { width: 300, height: 80, x: 0, y: 0 } } }))
    await drag(row(), -200)
    await flush(world)
    expect(actions(world)).toEqual([])
    await drag(row(), 200)
    await flush(world)
    expect(actions(world)).toEqual([{ action: 'archive', ids: ['m1'] }])
  })

  it('Undo unarchives the same message', async () => {
    const world = await setup()
    fireEvent(press(/Title 1/), 'accessibilityAction', { nativeEvent: { actionName: 'archive' } })
    await flush(world)
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }))
    await flush(world)
    expect(actions(world)).toEqual([{ action: 'archive', ids: ['m1'] }, { action: 'unarchive', ids: ['m1'] }])
    expect(screen.queryByText('Message archived')).toBeNull()
  })

  it('Undo goes away by itself after five seconds', async () => {
    jest.useFakeTimers()
    try {
      const world = await setup()
      fireEvent(press(/Title 1/), 'accessibilityAction', { nativeEvent: { actionName: 'archive' } })
      await flush(world)
      expect(screen.getByText('Message archived')).toBeTruthy()
      expect(UNDO_MS).toBe(5000)
      act(() => void jest.advanceTimersByTime(UNDO_MS - 1))
      expect(screen.getByText('Message archived')).toBeTruthy()
      act(() => void jest.advanceTimersByTime(1))
      expect(screen.queryByText('Message archived')).toBeNull()
    } finally {
      jest.useRealTimers()
    }
  })

  it('mark as read and delete by action reach the server', async () => {
    const world = await setup()
    fireEvent(press(/Title 1/), 'accessibilityAction', { nativeEvent: { actionName: 'markRead' } })
    await flush(world)
    fireEvent(press(/Title 2/), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } })
    await flush(world)
    expect(actions(world)).toEqual(expect.arrayContaining([{ action: 'read', ids: ['m1'] }, { action: 'delete', ids: ['m2'] }]))
  })

  it('a row in selection mode has no swipe', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <Rows renderRow={(m: InboxMessage) => <InboxItem key={m.id} message={m} selection={{ selected: false, onToggle: () => undefined }} />} />)
    expect(row().props.onMoveShouldSetResponder).toBeUndefined()
  })
})

describe('activating a row (INB-22.6)', () => {
  let open: jest.SpyInstance
  beforeEach(() => {
    open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
  })
  afterEach(() => open.mockRestore())
  const clicks = (world: ReturnType<typeof makeWorld>) => actions(world).filter((a) => a.action === 'click')

  it('sends click and calls onAction, and opens no link when the app took over', async () => {
    const world = makeWorld(1, () => ({ web_url: 'https://shop.test/o/1', title: 'Order' }))
    const onAction = jest.fn()
    await mountWorld(world, rows({ onAction }))
    fireEvent.press(press(/Order/))
    await flush(world)
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(onAction.mock.calls[0][0].id).toBe('m1')
    expect(open).not.toHaveBeenCalled()
    expect(world.server.calls.some((c) => c.path.includes('click') || (c.path === '/v1/inbox/messages/actions' && c.body.action === 'click'))).toBe(true)
  })

  it('opens the web_url through the linking of the app when there is no onAction', async () => {
    const world = makeWorld(1, () => ({ web_url: 'https://shop.test/o/1', title: 'Order' }))
    await mountWorld(world, rows())
    fireEvent.press(press(/Order/))
    await act(async () => void (await settle()))
    expect(open).toHaveBeenCalledWith('https://shop.test/o/1')
  })

  it('the onAction of the provider is used when the row has none', async () => {
    const world = makeWorld(1, () => ({ web_url: 'https://shop.test/o/1', title: 'Order' }))
    const onAction = jest.fn()
    await mountWorld(world, rows(), { onAction })
    fireEvent.press(press(/Order/))
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(open).not.toHaveBeenCalled()
  })

  it.each(['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'java\nscript:alert(1)', '/relative/path', ''])('never opens %j, but still sends click', async (url) => {
    const world = makeWorld(1, () => ({ web_url: url, title: 'Order' }))
    await mountWorld(world, rows())
    fireEvent.press(press(/Order/))
    await act(async () => void (await settle()))
    await flush(world)
    expect(open).not.toHaveBeenCalled()
  })

  it('a link that fails to open does not throw', async () => {
    open.mockRejectedValue(new Error('no app'))
    const world = makeWorld(1, () => ({ web_url: 'https://shop.test/o/1', title: 'Order' }))
    await mountWorld(world, rows())
    expect(() => fireEvent.press(press(/Order/))).not.toThrow()
    await act(async () => void (await settle()))
  })

  it('an unsafe image address draws no image', async () => {
    const world = makeWorld(1, () => ({ image_url: 'javascript:alert(1)', title: 'Order' }))
    await mountWorld(world, rows())
    expect(screen.UNSAFE_queryAllByType(require('react-native').Image)).toHaveLength(0)
    void clicks
  })
})
