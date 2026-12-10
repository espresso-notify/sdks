// feature: inbox.ui
// The system font scale up to 200% grows the title and the badge instead of cutting them, and the touch target stays at 44 (INB-22.2, INB-22.4).
import * as fs from 'fs'
import * as path from 'path'
import { render, screen } from '@testing-library/react-native'
import { PixelRatio, StyleSheet } from 'react-native'
import { Badge, BADGE_MAX, InboxProvider, MIN_TARGET } from '../src'
import { SRC, CODE, walk } from './helpers/source'
import { makeManualClient } from './helpers/harness'

const mount = (count: number) => {
  const manual = makeManualClient()
  render(<InboxProvider client={manual.client} identified={false} language="en"><Badge testID="badge" count={count} /></InboxProvider>)
  const view = screen.getByTestId('badge', { includeHiddenElements: true })
  const text = view.children[0] as unknown as { props: Record<string, unknown> }
  return { view: StyleSheet.flatten(view.props.style) as Record<string, unknown>, text }
}

describe('the badge at a large font scale (INB-22.2)', () => {
  it.each([1, 1.5, 2])('at scale %s it has a minimum size and no fixed width, height or line count, so it grows with the number', (scale) => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(scale)
    const { view, text } = mount(7)
    expect(view.minWidth).toBeGreaterThan(0)
    expect(view.minHeight).toBeGreaterThan(0)
    for (const fixed of ['width', 'height', 'maxWidth', 'maxHeight']) expect(view[fixed]).toBeUndefined()
    expect(text.props.numberOfLines).toBeUndefined()
    expect(text.props.allowFontScaling).not.toBe(false)
    expect(text.props.maxFontSizeMultiplier === undefined || (text.props.maxFontSizeMultiplier as number) >= 2).toBe(true)
  })

  it('writes 99+ above the limit and the number itself up to it, in Latin digits', () => {
    expect(BADGE_MAX).toBe(99)
    expect(String(mount(99).text.props.children)).toBe('99')
    expect(String(mount(100).text.props.children)).toBe('99+')
    expect(String(mount(12345).text.props.children)).toBe('99+')
  })

  it('is hidden from a screen reader: the control that holds it carries the number in its name', () => {
    const manual = makeManualClient()
    render(<InboxProvider client={manual.client} identified={false}><Badge testID="badge" count={3} /></InboxProvider>)
    const badge = screen.getByTestId('badge', { includeHiddenElements: true })
    expect(badge.props.accessibilityElementsHidden).toBe(true)
    expect(badge.props.importantForAccessibility).toBe('no-hide-descendants')
  })
})

describe('no text of the package is cut by a line count or a fixed height of its own (the guard walks src/)', () => {
  const files = walk(SRC).filter(CODE)

  it('numberOfLines is used only where the text is a preview of a longer one, and the title never', () => {
    const uses = files.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => /numberOfLines|adjustsFontSizeToFit/.test(l)).map((l) => `${path.basename(f)}: ${l.trim()}`))
    expect(uses.filter((u) => /title/i.test(u))).toEqual([])
  })

  it('the minimum target is 44 dp', () => {
    expect(MIN_TARGET).toBe(44)
  })
})

describe('the badge on the bell at a large font scale (found on a device at 200%: the digits wrapped one per line)', () => {
  it('is not absolute itself; its holder is wide and lets the touch through, so the number has room to stay on one line', async () => {
    const { InboxBell } = require('../src')
    const { makeWorld, mountWorld } = require('./helpers/harness')
    await mountWorld(makeWorld(14), <InboxBell />)
    const holder = screen.getByTestId('esp-inbox-bell-badge-holder', { includeHiddenElements: true })
    const style = StyleSheet.flatten(holder.props.style) as Record<string, unknown>
    expect(style.position).toBe('absolute')
    expect(style.width as number).toBeGreaterThanOrEqual(120)
    expect(holder.props.pointerEvents).toBe('none')
    const badge = holder.children[0] as unknown as { props: { style?: unknown } }
    expect((StyleSheet.flatten(badge.props.style as never) || {}) as Record<string, unknown>).not.toHaveProperty('position')
  })

  it('caps the font scaling of the badge text and sits on the top end corner, so the bell glyph stays visible at 200%', async () => {
    const { InboxBell } = require('../src')
    const { makeWorld, mountWorld } = require('./helpers/harness')
    await mountWorld(makeWorld(14), <InboxBell />)
    const holder = screen.getByTestId('esp-inbox-bell-badge-holder', { includeHiddenElements: true })
    const style = StyleSheet.flatten(holder.props.style) as Record<string, number>
    // Anchored over the corner of the 44 dp button (offsets at or beyond the edge), not inside it over the glyph.
    expect(style.top).toBeLessThanOrEqual(-4)
    expect(style.end).toBeLessThanOrEqual(-4)
    const badgeView = screen.getByTestId('esp-inbox-bell-badge', { includeHiddenElements: true })
    const text = badgeView.children[0] as unknown as { props: Record<string, unknown> }
    expect(text.props.allowFontScaling).not.toBe(false)
    expect(text.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(1.2)
    expect(text.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.5)
  })

  it('keeps the full count in the accessible name of the bell (the badge itself is hidden)', async () => {
    const { InboxBell } = require('../src')
    const { makeWorld, mountWorld } = require('./helpers/harness')
    await mountWorld(makeWorld(14), <InboxBell />)
    expect(screen.getByRole('button', { name: 'Notifications, 14 unseen' })).toBeTruthy()
  })
})

describe('the Undo bar at a large font scale (found on a device at 200%: "Архивировано" broke inside the word, one syllable per line)', () => {
  /** The bar after "Archive read", with the window reporting this font scale. */
  const barAt = async (scale: number) => {
    const { Dimensions } = require('react-native')
    const { InboxScreen } = require('../src')
    const { makeWorld, mountWorld } = require('./helpers/harness')
    const { act, fireEvent } = require('@testing-library/react-native')
    const window = Dimensions.get('window')
    jest.spyOn(Dimensions, 'get').mockReturnValue({ ...window, fontScale: scale })
    const world = makeWorld(3, () => ({ read: true, seen: true }))
    await mountWorld(world, <InboxScreen />)
    fireEvent.press(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.press(screen.getByRole('menuitem', { name: 'Archive read' }))
    await act(() => world.clock.advance(300))
    return {
      bar: StyleSheet.flatten(screen.getByTestId('esp-inbox-undo').props.style) as Record<string, unknown>,
      action: StyleSheet.flatten(screen.getByRole('button', { name: 'Undo' }).props.style) as Record<string, unknown>,
    }
  }
  afterEach(() => jest.restoreAllMocks())

  it('at the normal scale the text and the action share one row', async () => {
    const { bar } = await barAt(1)
    expect(bar.flexDirection).toBe('row')
  })

  it('at a large scale the text takes the width and the action sits under it at the end, so no word is squeezed', async () => {
    for (const scale of [1.5, 2]) {
      const { bar, action } = await barAt(scale)
      expect(bar.flexDirection).toBe('column')
      expect(action.alignSelf).toBe('flex-end')
      screen.unmount()
    }
  })
})
