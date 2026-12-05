/** @jest-environment jsdom */
// feature: inbox.ui
import { act, fireEvent, render, screen } from '@testing-library/react'
import { BADGE_MAX, InboxBell, InboxProvider } from '../src'
import { makeManualClient, makeWorld, mountWorld, settle } from './helpers/harness'

const bell = () => screen.getByRole('button', { name: /^(Notifications|Notificações)/ })
const badge = () => document.querySelector('.esp-inbox-badge')

describe('the bell (S-INB-20, INB-21.2)', () => {
  it('shows the unseen count in the badge and in the name', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxBell />)
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 3 unseen')
    expect(badge()!.textContent).toBe('3')
    expect(badge()!.getAttribute('aria-hidden')).toBe('true')
  })

  it('says 1 in the singular and none at zero, with no badge at zero', async () => {
    const one = makeWorld(1)
    await mountWorld(one, <InboxBell />)
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 1 unseen')
  })

  it('no badge and "none unseen" when everything is seen', async () => {
    const world = makeWorld(2, () => ({ seen: true }))
    await mountWorld(world, <InboxBell />)
    expect(badge()).toBeNull()
    expect(bell().getAttribute('aria-label')).toBe('Notifications, none unseen')
  })

  it('writes 99+ above 99 and names it as more than 99', async () => {
    const world = makeWorld(150)
    await mountWorld(world, <InboxBell />)
    expect(BADGE_MAX).toBe(99)
    expect(badge()!.textContent).toBe('99+')
    expect(bell().getAttribute('aria-label')).toBe('Notifications, more than 99 unseen')
  })

  it('shows 99 itself at 99', async () => {
    const world = makeWorld(99)
    await mountWorld(world, <InboxBell />)
    expect(badge()!.textContent).toBe('99')
  })

  it('counts unread when the app sets the badge to unread', async () => {
    const world = makeWorld(4, (n) => ({ seen: true, read: n > 2 }))
    await mountWorld(world, <InboxBell />, { badge: 'unread' })
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 2 unread')
    expect(badge()!.textContent).toBe('2')
  })

  it('says it in the language of the UI', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxBell />, { language: 'pt-BR' })
    expect(bell().getAttribute('aria-label')).toBe('Notificações, 3 não vistas')
  })

  it('while the count is loading there is no badge and the name says no "0"', async () => {
    const manual = makeManualClient()
    manual.set({ status: 'loading', badge: 0, unseen: 0 })
    render(<InboxProvider client={manual.client} language="en"><InboxBell /></InboxProvider>)
    await act(settle)
    expect(badge()).toBeNull()
    expect(bell().getAttribute('aria-label')).toBe('Notifications')
    expect(bell().getAttribute('aria-label')).not.toMatch(/0|none/)
  })

  it('a count that failed shows no badge and no alarm', async () => {
    const manual = makeManualClient()
    manual.set({ status: 'error', error: 'server_error', badge: 0 })
    render(<InboxProvider client={manual.client} language="en"><InboxBell /></InboxProvider>)
    await act(settle)
    expect(badge()).toBeNull()
    expect(bell().getAttribute('aria-label')).toBe('Notifications')
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })

  it('showBadge={false} renders no badge and no count', async () => {
    const world = makeWorld(3)
    await mountWorld(world, <InboxBell showBadge={false} />)
    expect(badge()).toBeNull()
    expect(bell().getAttribute('aria-label')).toBe('Notifications')
  })

  it('nobody identified: hidden by default, and inert (not pressable) when asked', async () => {
    const manual = makeManualClient()
    const onPress = jest.fn()
    const view = render(<InboxProvider client={manual.client} identified={false} language="en"><InboxBell onPress={onPress} /></InboxProvider>)
    await act(settle)
    expect(screen.queryByRole('button')).toBeNull()
    view.rerender(<InboxProvider client={manual.client} identified={false} language="en"><InboxBell onPress={onPress} whenUnidentified="inert" /></InboxProvider>)
    expect(bell().getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(bell())
    expect(onPress).not.toHaveBeenCalled()
    expect(badge()).toBeNull()
  })

  it('the inbox being off (403 inbox_disabled) renders nothing and does not throw', async () => {
    const world = makeWorld(3)
    world.api.disabled = 'inbox_disabled'
    await mountWorld(world, <InboxBell />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('pressing calls onPress and the state of the panel is on the button', async () => {
    const manual = makeManualClient()
    const onPress = jest.fn()
    render(<InboxProvider client={manual.client} language="en"><InboxBell onPress={onPress} expanded controls="p1" hasPopup="dialog" /></InboxProvider>)
    await act(settle)
    fireEvent.click(bell())
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(bell().getAttribute('aria-expanded')).toBe('true')
    expect(bell().getAttribute('aria-controls')).toBe('p1')
    expect(bell().getAttribute('aria-haspopup')).toBe('dialog')
  })
})

describe('the live region (INB-21.8)', () => {
  it('announces new messages politely, not more than once every 5 seconds, and not the ones already there', async () => {
    jest.useFakeTimers()
    try {
      const manual = makeManualClient()
      manual.set({ status: 'ready', unseen: 2, badge: 2 })
      render(<InboxProvider client={manual.client} language="en"><InboxBell /></InboxProvider>)
      await act(async () => void (await settle()))
      const region = () => screen.getAllByRole('status')[0]
      expect(region().getAttribute('aria-live')).toBe('polite')
      expect(region().textContent).toBe('')
      act(() => manual.set({ unseen: 3, badge: 3 }))
      expect(region().textContent).toBe('1 new notification')
      act(() => void jest.advanceTimersByTime(1000))
      act(() => manual.set({ unseen: 4, badge: 4 }))
      act(() => void jest.advanceTimersByTime(1000))
      act(() => manual.set({ unseen: 6, badge: 6 }))
      // Within the 5 seconds nothing new is said; the news waits and is said once.
      act(() => void jest.advanceTimersByTime(2900))
      expect(region().textContent).toBe('1 new notification')
      act(() => void jest.advanceTimersByTime(200))
      expect(region().textContent).toBe('3 new notifications')
    } finally {
      jest.useRealTimers()
    }
  })

  it('a count that goes down says nothing', async () => {
    const manual = makeManualClient()
    manual.set({ status: 'ready', unseen: 5, badge: 5 })
    render(<InboxProvider client={manual.client} language="en"><InboxBell /></InboxProvider>)
    await act(settle)
    act(() => manual.set({ unseen: 1, badge: 1 }))
    expect(screen.getAllByRole('status')[0].textContent).toBe('')
  })
})
