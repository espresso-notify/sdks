// feature: inbox.ui
// The bottom sheet: 90% of the window, closed by a drag past 30% or by the back action, safe areas, the keyboard, a tablet, and seen on open (INB-22.3, INB-22.9).
import { act, fireEvent, screen } from '@testing-library/react-native'
import { Dimensions, Keyboard, Modal, StyleSheet, Text } from 'react-native'
import { BADGE_MAX, InboxBellSheet, InboxProvider, InboxSheet, SHEET_CLOSE_DRAG, SHEET_HEIGHT, SHEET_MAX_WIDTH } from '../src'
import { drag, makeWorld, mountWorld, settle } from './helpers/harness'

const flush = (world: ReturnType<typeof makeWorld>, ms = 300) => act(() => world.clock.advance(ms))
const actions = (world: ReturnType<typeof makeWorld>) => world.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions').map((c) => c.body)
const sheet = () => screen.getByTestId('esp-inbox-sheet')
const style = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, number | string>

function window(width: number, height: number): jest.SpyInstance {
  return jest.spyOn(Dimensions, 'get').mockImplementation(() => ({ width, height, scale: 2, fontScale: 1 }))
}

// The first render of the suite loads the whole tree and can pass 5 s on a loaded machine; the timeout is for the machine, not a retry.
jest.setTimeout(20000)

afterEach(() => jest.restoreAllMocks())

describe('the size and the safe area (INB-22.3, INB-22.9)', () => {
  it('opens at 90% of the height of the window and fills the width of a phone', async () => {
    window(390, 844)
    await mountWorld(makeWorld(2), <InboxSheet open onClose={() => undefined}><Text>content</Text></InboxSheet>)
    expect(SHEET_HEIGHT).toBe(0.9)
    expect(style(sheet()).height).toBe(Math.round(844 * 0.9))
    expect(style(sheet()).width).toBe(390)
    expect(screen.getByText('content')).toBeTruthy()
  })

  it('is at most 640 dp wide on a tablet, centered', async () => {
    window(820, 1180)
    await mountWorld(makeWorld(2), <InboxSheet open onClose={() => undefined} />)
    expect(SHEET_MAX_WIDTH).toBe(640)
    expect(style(sheet()).width).toBe(640)
    expect(style(sheet()).alignSelf).toBe('center')
  })

  it('keeps clear of the bottom and the side safe areas, and the top one is left in the gap above the sheet', async () => {
    window(390, 844)
    await mountWorld(makeWorld(1), <InboxSheet open onClose={() => undefined} />, { safeAreaInsets: { top: 47, bottom: 34, left: 10, right: 12 } })
    expect(style(sheet()).paddingBottom).toBe(34)
    expect(style(sheet()).paddingStart).toBe(10)
    expect(style(sheet()).paddingEnd).toBe(12)
    expect(style(sheet()).height).toBe(Math.round(Math.min(844 * 0.9, 844 - 47)))
  })

  it('gives the window height back when the sheet is taller than what the top inset leaves', async () => {
    window(390, 400)
    await mountWorld(makeWorld(1), <InboxSheet open onClose={() => undefined} />, { safeAreaInsets: { top: 100, bottom: 0, left: 0, right: 0 } })
    expect(style(sheet()).height).toBe(300)
  })
})

describe('closing (INB-22.3)', () => {
  it('a drag past 30% of the height closes it, and a shorter one springs back', async () => {
    window(390, 800)
    const onClose = jest.fn()
    await mountWorld(makeWorld(1), <InboxSheet open onClose={onClose} />)
    const height = Math.round(800 * 0.9)
    expect(SHEET_CLOSE_DRAG).toBe(0.3)
    await drag(screen.getByTestId('esp-inbox-sheet-grab'), 0, { dy: height * 0.3 - 10 })
    expect(onClose).not.toHaveBeenCalled()
    await drag(screen.getByTestId('esp-inbox-sheet-grab'), 0, { dy: height * 0.3 + 10 })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('the back action of the system closes it', async () => {
    const onClose = jest.fn()
    await mountWorld(makeWorld(1), <InboxSheet open onClose={onClose} />)
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose())
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('the backdrop and the close button close it, each with an accessible name', async () => {
    const onClose = jest.fn()
    await mountWorld(makeWorld(1), <InboxSheet open onClose={onClose} />)
    // The sheet is a modal for a screen reader, so the backdrop (a tap target for the eyes) is out of the accessibility tree.
    fireEvent.press(screen.getByTestId('esp-inbox-sheet-backdrop', { includeHiddenElements: true }))
    fireEvent.press(screen.getByRole('button', { name: 'Close notifications' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('renders nothing while it is closed, and nothing when the inbox is off', async () => {
    await mountWorld(makeWorld(1), <InboxSheet open={false} onClose={() => undefined} />)
    expect(screen.queryByTestId('esp-inbox-sheet')).toBeNull()
    screen.unmount()
    const off = makeWorld(1)
    off.api.disabled = 'inbox_disabled'
    await mountWorld(off, <InboxSheet open onClose={() => undefined} />)
    expect(screen.queryByTestId('esp-inbox-sheet')).toBeNull()
  })

  it('the header is a heading, is in the language of the UI, and its buttons are at least 44 dp', async () => {
    await mountWorld(makeWorld(1), <InboxSheet open onClose={() => undefined} />, { language: 'pt' })
    expect(screen.getByRole('header', { name: 'Notificações' })).toBeTruthy()
    for (const name of ['Marcar tudo como lido', 'Fechar notificações']) {
      const button = screen.getAllByRole('button', { name }).find((b) => b.props.style) || screen.getByRole('button', { name })
      expect(style(button).minHeight).toBeGreaterThanOrEqual(44)
      expect(style(button).minWidth).toBeGreaterThanOrEqual(44)
    }
    expect(sheet().props.accessibilityViewIsModal).toBe(true)
  })

  it('mirrors in a right to left language', async () => {
    await mountWorld(makeWorld(1), <InboxSheet open onClose={() => undefined} />, { language: 'ar' })
    expect(style(screen.getByTestId('esp-inbox-sheet-root')).direction).toBe('rtl')
  })
})

describe('the keyboard (INB-22.3)', () => {
  it('lifts the sheet above the keyboard and shrinks it so the field and the button stay in view, then puts it back', async () => {
    window(390, 844)
    let show: (e: unknown) => void = () => undefined
    let hide: () => void = () => undefined
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, fn: (e: unknown) => void) => {
      if (/Show|ChangeFrame/.test(name)) show = fn
      else hide = fn as () => void
      return { remove: () => undefined }
    }) as never)
    await mountWorld(makeWorld(1), <InboxSheet open onClose={() => undefined} />, { safeAreaInsets: { top: 47, bottom: 34, left: 0, right: 0 } })
    expect(style(sheet()).marginBottom).toBe(0)
    act(() => show({ endCoordinates: { height: 336 } }))
    expect(style(sheet()).marginBottom).toBe(336)
    expect(style(sheet()).height).toBe(844 - 336 - 47)
    expect(style(sheet()).paddingBottom).toBe(0)
    act(() => hide())
    expect(style(sheet()).marginBottom).toBe(0)
    expect(style(sheet()).height).toBe(Math.round(844 * 0.9))
    expect(style(sheet()).paddingBottom).toBe(34)
  })
})

describe('seen when it opens (INB-22.3)', () => {
  it('marks the messages of the list seen in one request, once each', async () => {
    const world = makeWorld(3)
    const view = await mountWorld(world, <InboxSheet open onClose={() => undefined} />)
    await flush(world)
    expect(actions(world)).toEqual([{ action: 'seen', ids: ['m1', 'm2', 'm3'] }])
    await act(async () => void (await settle()))
    await flush(world)
    expect(actions(world)).toHaveLength(1)
    void view
  })

  it('marks nothing while it is closed, and marks only the new ones on the next opening', async () => {
    const world = makeWorld(2)
    const { client, view } = await mountWorld(world, <InboxSheet open={false} onClose={() => undefined} />)
    await flush(world)
    expect(actions(world)).toEqual([])
    const sheetWith = (open: boolean) => (
      <InboxProvider client={client} language="en">
        <InboxSheet open={open} onClose={() => undefined} />
      </InboxProvider>
    )
    view.rerender(sheetWith(true))
    await flush(world)
    expect(actions(world)).toEqual([{ action: 'seen', ids: ['m1', 'm2'] }])
    view.rerender(sheetWith(false))
    world.api.rows.push({ ...world.api.rows[0], id: 'm9', seen: false })
    await act(() => client.refresh())
    await flush(world)
    view.rerender(sheetWith(true))
    await flush(world)
    expect(actions(world)).toEqual([{ action: 'seen', ids: ['m1', 'm2'] }, { action: 'seen', ids: ['m9'] }])
  })

  it('does not mark what was already seen', async () => {
    const world = makeWorld(2, () => ({ seen: true }))
    await mountWorld(world, <InboxSheet open onClose={() => undefined} />)
    await flush(world)
    expect(actions(world)).toEqual([])
  })
})

describe('the bell that opens the sheet', () => {
  it('opens on press, shows the badge as zero while open and the count again after, and the marked messages leave the badge', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxBellSheet />)
    expect(BADGE_MAX).toBe(99)
    expect(screen.getByRole('button', { name: 'Notifications, 3 unseen' })).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Notifications, 3 unseen' }))
    await act(async () => void (await settle()))
    expect(screen.getByTestId('esp-inbox-sheet')).toBeTruthy()
    await flush(world)
    expect(actions(world)).toEqual([{ action: 'seen', ids: ['m1', 'm2', 'm3'] }])
    fireEvent.press(screen.getByTestId('esp-inbox-sheet-backdrop', { includeHiddenElements: true }))
    await flush(world, 400)
    expect(screen.getByRole('button', { name: 'Notifications, none unseen' })).toBeTruthy()
  })
})

describe('what the sheet shows by default', () => {
  it('the tabs and the list of the inbox, and a row opens through onAction', async () => {
    const world = makeWorld(2, () => ({ web_url: 'https://shop.test/o/1' }))
    const onAction = jest.fn()
    await mountWorld(world, <InboxSheet open onClose={() => undefined} onAction={onAction} />)
    expect(screen.getByRole('button', { name: /Title 1/ })).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: /Title 1/ }))
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('Mark all as read in the header reaches the server', async () => {
    const world = makeWorld(2)
    await mountWorld(world, <InboxSheet open onClose={() => undefined} />)
    fireEvent.press(screen.getByRole('button', { name: 'Mark all as read' }))
    await flush(world)
    expect(world.server.calls.filter((c) => c.path === '/v1/inbox/messages/bulk').map((c) => c.body)).toEqual([{ action: 'read_all' }])
  })
})

describe('the header at a large font scale (found on a device at 200%: the close button fell off the edge)', () => {
  it('wraps, and the title has no zero basis, so a long action moves to the next line instead of squeezing the title out', async () => {
    window(390, 844)
    await mountWorld(makeWorld(2), <InboxSheet open onClose={() => undefined} />)
    const header = style(screen.getByTestId('esp-inbox-sheet-header'))
    expect(header.flexWrap).toBe('wrap')
    const title = style(screen.getByRole('header'))
    expect(title.flex).toBeUndefined()
    expect(title.flexGrow).toBe(1)
    expect(title.flexShrink).toBe(0)
    expect(title.maxWidth).toBe('100%')
  })
})
