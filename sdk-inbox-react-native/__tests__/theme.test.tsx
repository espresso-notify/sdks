// feature: inbox.ui
// The theme tokens of the React Native screens: the names of the web, the colors, the contrast, the modes and the overrides (INB-23.1, INB-23.2, INB-23.6).
import { render, screen } from '@testing-library/react-native'
import { Text, useColorScheme } from 'react-native'
import { DEFAULT_THEMES as WEB_THEMES, TOKEN_NAMES as WEB_NAMES } from '../../sdk-inbox-react/src/tokens'
import { InboxProvider, InboxRoot, useInboxUi } from '../src'
import { DEFAULT_THEMES, TOKEN_NAMES, resolveScheme, resolveTheme } from '../src/theme'
import type { InboxTheme } from '../src/theme'
import { contrast } from './helpers/contrast'
import { makeManualClient } from './helpers/harness'

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }))
const systemScheme = (useColorScheme as unknown) as jest.Mock

const EXPECTED_NAMES = ['bg', 'surface', 'text', 'text-muted', 'primary', 'counter-bg', 'counter-text', 'border', 'unread-dot', 'radius', 'font-size', 'severity-low', 'severity-medium', 'severity-high']

describe('the token names (INB-23.1)', () => {
  it('are the fourteen of the spec, written out, so renaming one in the source fails here', () => {
    expect([...TOKEN_NAMES]).toEqual(EXPECTED_NAMES)
  })

  it('are the same list, in the same order, as the tokens of the web screens', () => {
    expect([...TOKEN_NAMES]).toEqual([...WEB_NAMES])
  })

  it('both themes carry exactly those names and no other', () => {
    expect(Object.keys(DEFAULT_THEMES.light)).toEqual(EXPECTED_NAMES)
    expect(Object.keys(DEFAULT_THEMES.dark)).toEqual(EXPECTED_NAMES)
  })

  it('the colors are the ones of the web themes, and the sizes are the web pixels as numbers', () => {
    for (const mode of ['light', 'dark'] as const) {
      for (const name of EXPECTED_NAMES) {
        const web = WEB_THEMES[mode][name as keyof typeof WEB_THEMES.light]
        const own = DEFAULT_THEMES[mode][name as keyof InboxTheme]
        expect([mode, name, own]).toEqual([mode, name, typeof own === 'number' ? parseFloat(web) : web])
      }
    }
  })
})

describe('the contrast of the default themes (INB-23.6)', () => {
  for (const mode of ['light', 'dark'] as const) {
    const T = DEFAULT_THEMES[mode]
    it(`${mode}: text reaches 4.5:1 on the screen and on the row`, () => {
      for (const ink of [T.text, T['text-muted'], T.primary]) for (const ground of [T.bg, T.surface]) expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(T['counter-text'], T['counter-bg'])).toBeGreaterThanOrEqual(4.5)
    })
    it(`${mode}: the unread dot, the severity icons and the border of a control reach 3:1`, () => {
      for (const mark of [T['unread-dot'], T['severity-low'], T['severity-medium'], T['severity-high']]) for (const ground of [T.bg, T.surface]) expect(contrast(mark, ground)).toBeGreaterThanOrEqual(3)
    })
  }
})

describe('the color modes and the overrides (INB-23.2)', () => {
  it('light and dark are forced, and system follows the device and only for system', () => {
    expect(resolveScheme('light', 'dark')).toBe('light')
    expect(resolveScheme('dark', 'light')).toBe('dark')
    expect(resolveScheme('system', 'dark')).toBe('dark')
    expect(resolveScheme('system', 'light')).toBe('light')
    expect(resolveScheme('system', null)).toBe('light')
  })

  it('one override set changes both schemes, a split one only its own, and a value of the wrong type is ignored', () => {
    expect(resolveTheme('light', { primary: '#ff0000' }).primary).toBe('#ff0000')
    expect(resolveTheme('dark', { primary: '#ff0000' }).primary).toBe('#ff0000')
    expect(resolveTheme('dark', { light: { primary: '#ff0000' } }).primary).toBe(DEFAULT_THEMES.dark.primary)
    expect(resolveTheme('dark', { dark: { radius: 4 } }).radius).toBe(4)
    expect(resolveTheme('light', { radius: '4px' as unknown as number }).radius).toBe(9)
    expect(resolveTheme('light', { radius: NaN }).radius).toBe(9)
    expect(resolveTheme('light', { nonsense: 'x' } as never)).toEqual(DEFAULT_THEMES.light)
  })
})

const Probe = () => {
  const ui = useInboxUi()
  return (
    <InboxRoot testID="root">
      <Text testID="out">{`${ui.colorMode}|${ui.scheme}|${ui.theme.primary}|${ui.theme.radius}|${ui.translator.t('bell.label.unseen', 3)}`}</Text>
    </InboxRoot>
  )
}
const mount = (props: Record<string, unknown> = {}) => {
  const manual = makeManualClient()
  return render(<InboxProvider client={manual.client} identified={false} language="en" {...props}><Probe /></InboxProvider>)
}
const out = (): string => String(screen.getByTestId('out').props.children)

describe('the theme reaches the screens', () => {
  beforeEach(() => systemScheme.mockReturnValue('light'))

  it('system is the default and follows the device', () => {
    mount()
    expect(out()).toContain('system|light|#2456cf')
    systemScheme.mockReturnValue('dark')
    mount()
    expect(out()).toContain('system|dark|#8aacff')
  })

  it.each(['light', 'dark'] as const)('colorMode=%s ignores the device', (mode) => {
    systemScheme.mockReturnValue(mode === 'light' ? 'dark' : 'light')
    mount({ colorMode: mode })
    expect(out()).toContain(`${mode}|${mode}|`)
  })

  it('an unknown color mode becomes system', () => {
    mount({ colorMode: 'sepia' })
    expect(out()).toContain('system|light|')
  })

  it('the override of the app wins, and the root paints the background of the scheme', () => {
    mount({ theme: { light: { primary: '#123456', radius: 14 } } })
    expect(out()).toContain('system|light|#123456|14')
    expect(screen.getByTestId('root').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ backgroundColor: DEFAULT_THEMES.light.bg })]))
  })

  it('a part used without a provider speaks English with the light theme', () => {
    render(<Probe />)
    expect(out()).toBe('system|light|#2456cf|9|Notifications, 3 unseen')
  })
})
