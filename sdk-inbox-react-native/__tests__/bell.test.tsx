// feature: inbox.ui
// The bell: the badge, the accessible name with the count, the states, and the polite announcement of news (INB-22.1, INB-22.3).
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AccessibilityInfo, StyleSheet } from 'react-native'
import { BADGE_MAX, InboxBell, InboxProvider, MIN_TARGET } from '../src'
import { makeManualClient, makeWorld, mountWorld, settle } from './helpers/harness'

const bell = () => screen.getByRole('button', { name: /^(Notifications|Notificações)/ })
const label = (): string => bell().props.accessibilityLabel

describe('the bell', () => {
  it('shows the unseen count in the badge and in the name, and the badge is hidden from a screen reader', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxBell />)
    expect(label()).toBe('Notifications, 3 unseen')
    expect(screen.getByText('3', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.queryByText('3')).toBeNull()
  })

  it('is at least 44 by 44 dp', async () => {
    const world = makeWorld(1)
    await mountWorld(world, <InboxBell />)
    const style = StyleSheet.flatten(bell().props.style) as Record<string, number>
    expect(style.minWidth).toBeGreaterThanOrEqual(MIN_TARGET)
    expect(style.minHeight).toBeGreaterThanOrEqual(MIN_TARGET)
  })

  it('says 1 in the singular', async () => {
    await mountWorld(makeWorld(1), <InboxBell />)
    expect(label()).toBe('Notifications, 1 unseen')
  })

  it('no badge and "none unseen" when everything is seen', async () => {
    await mountWorld(makeWorld(2, () => ({ seen: true })), <InboxBell />)
    expect(screen.queryByText('0', { includeHiddenElements: true })).toBeNull()
    expect(label()).toBe('Notifications, none unseen')
  })

  it('writes 99+ above 99, names it as more than 99, and shows 99 itself at 99', async () => {
    await mountWorld(makeWorld(150), <InboxBell />)
    expect(BADGE_MAX).toBe(99)
    expect(screen.getByText('99+', { includeHiddenElements: true })).toBeTruthy()
    expect(label()).toBe('Notifications, more than 99 unseen')
    screen.unmount()
    await mountWorld(makeWorld(99), <InboxBell />)
    expect(screen.getByText('99', { includeHiddenElements: true })).toBeTruthy()
  })

  it('counts unread when the app sets the badge to unread', async () => {
    await mountWorld(makeWorld(4, (n) => ({ seen: true, read: n > 2 })), <InboxBell />, { badge: 'unread' })
    expect(label()).toBe('Notifications, 2 unread')
    expect(screen.getByText('2', { includeHiddenElements: true })).toBeTruthy()
  })

  it('says it in the language of the UI', async () => {
    await mountWorld(makeWorld(3), <InboxBell />, { language: 'pt-BR' })
    expect(label()).toBe('Notificações, 3 não vistas')
  })

  it('while the count is loading there is no badge and the name says no "0"', async () => {
    const manual = makeManualClient()
    manual.set({ status: 'loading', badge: 0, unseen: 0 })
    render(<InboxProvider client={manual.client} language="en"><InboxBell /></InboxProvider>)
    await act(settle)
    expect(label()).toBe('Notifications')
    expect(label()).not.toMatch(/0|none/)
  })

  it('a count that failed shows no badge and no alarm', async () => {
    const manual = makeManualClient()
    manual.set({ status: 'error', error: 'server_error', badge: 0 })
    render(<InboxProvider client={manual.client} language="en"><InboxBell /></InboxProvider>)
    await act(settle)
    expect(label()).toBe('Notifications')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('showBadge={false} renders no badge and no count', async () => {
    await mountWorld(makeWorld(3), <InboxBell showBadge={false} />)
    expect(screen.queryByText('3', { includeHiddenElements: true })).toBeNull()
    expect(label()).toBe('Notifications')
  })

  it('zeroBadge shows no number while the sheet is open', async () => {
    await mountWorld(makeWorld(3), <InboxBell zeroBadge />)
    expect(screen.queryByText('3', { includeHiddenElements: true })).toBeNull()
    expect(label()).toBe('Notifications, none unseen')
  })

  it('nobody identified: hidden by default, and inert (not pressable) when asked', async () => {
    const manual = makeManualClient()
    const onPress = jest.fn()
    const view = render(<InboxProvider client={manual.client} identified={false} language="en"><InboxBell onPress={onPress} /></InboxProvider>)
    await act(settle)
    expect(screen.queryByRole('button')).toBeNull()
    view.rerender(<InboxProvider client={manual.client} identified={false} language="en"><InboxBell onPress={onPress} whenUnidentified="inert" /></InboxProvider>)
    expect(bell().props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }))
    fireEvent.press(bell())
    expect(onPress).not.toHaveBeenCalled()
  })

  it('the inbox being off (403 inbox_disabled) renders nothing and does not throw', async () => {
    const world = makeWorld(3)
    world.api.disabled = 'inbox_disabled'
    await mountWorld(world, <InboxBell />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('pressing calls onPress and the state of the sheet is on the button', async () => {
    const manual = makeManualClient()
    const onPress = jest.fn()
    render(<InboxProvider client={manual.client} language="en"><InboxBell onPress={onPress} expanded /></InboxProvider>)
    await act(settle)
    fireEvent.press(bell())
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(bell().props.accessibilityState).toEqual(expect.objectContaining({ expanded: true }))
  })
})

describe('the announcement of news', () => {
  it('says new messages to a screen reader, not more than once every 5 seconds, and not the ones already there', async () => {
    jest.useFakeTimers()
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined)
    try {
      const manual = makeManualClient()
      manual.set({ status: 'ready', unseen: 2, badge: 2 })
      render(<InboxProvider client={manual.client} language="en"><InboxBell /></InboxProvider>)
      await act(async () => void (await settle()))
      expect(say).not.toHaveBeenCalled()
      act(() => manual.set({ unseen: 3, badge: 3 }))
      expect(say).toHaveBeenLastCalledWith('1 new notification')
      act(() => void jest.advanceTimersByTime(1000))
      act(() => manual.set({ unseen: 4, badge: 4 }))
      act(() => void jest.advanceTimersByTime(1000))
      act(() => manual.set({ unseen: 6, badge: 6 }))
      act(() => void jest.advanceTimersByTime(2900))
      expect(say).toHaveBeenCalledTimes(1)
      act(() => void jest.advanceTimersByTime(200))
      expect(say).toHaveBeenLastCalledWith('3 new notifications')
      expect(say).toHaveBeenCalledTimes(2)
    } finally {
      jest.useRealTimers()
      say.mockRestore()
    }
  })

  it('a count that goes down says nothing', async () => {
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined)
    const manual = makeManualClient()
    manual.set({ status: 'ready', unseen: 5, badge: 5 })
    render(<InboxProvider client={manual.client} language="en"><InboxBell /></InboxProvider>)
    await act(settle)
    act(() => manual.set({ unseen: 1, badge: 1 }))
    expect(say).not.toHaveBeenCalled()
    say.mockRestore()
  })
})
