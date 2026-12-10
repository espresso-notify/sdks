// feature: inbox.ui
// The direction of the screens: the language decides, the app can force it, the app's own mirroring is honored (INB-22.5).
import { render, screen } from '@testing-library/react-native'
import { I18nManager, StyleSheet, Text } from 'react-native'
import { InboxProvider, InboxRoot, resolveDirection, useInboxUi } from '../src'
import { makeManualClient } from './helpers/harness'

const Probe = () => (
  <InboxRoot testID="root">
    <Text testID="out">{useInboxUi().direction}</Text>
  </InboxRoot>
)
const mount = (props: Record<string, unknown>) => {
  const manual = makeManualClient()
  render(<InboxProvider client={manual.client} identified={false} {...props}><Probe /></InboxProvider>)
  return { direction: String(screen.getByTestId('out').props.children), style: StyleSheet.flatten(screen.getByTestId('root').props.style) }
}

describe('right to left (INB-22.5)', () => {
  afterEach(() => {
    ;(I18nManager as { isRTL: boolean }).isRTL = false
  })

  it.each(['ar', 'ur', 'ar-EG', 'ur-PK'])('%s mirrors the root: the direction style is rtl', (language) => {
    const m = mount({ language })
    expect(m.direction).toBe('rtl')
    expect(m.style.direction).toBe('rtl')
  })

  it.each(['en', 'pt-BR', 'es'])('%s keeps the root left to right', (language) => {
    expect(mount({ language }).style.direction).toBe('ltr')
  })

  it('dir forces the direction either way, for a language and for the device', () => {
    expect(mount({ language: 'en', dir: 'rtl' }).style.direction).toBe('rtl')
    expect(mount({ language: 'ar', dir: 'ltr' }).style.direction).toBe('ltr')
  })

  it('an app already mirrored by I18nManager mirrors the inbox when the language follows the device, and not when the app names a language', () => {
    ;(I18nManager as { isRTL: boolean }).isRTL = true
    expect(mount({ language: 'auto' }).style.direction).toBe('rtl')
    expect(mount({ language: 'en' }).style.direction).toBe('ltr')
  })

  it('resolveDirection is a plain function of its four facts', () => {
    expect(resolveDirection({ language: 'auto', translatorDir: 'ltr', mirrored: true })).toBe('rtl')
    expect(resolveDirection({ language: 'auto', translatorDir: 'ltr', mirrored: false })).toBe('ltr')
    expect(resolveDirection({ language: 'ar', translatorDir: 'rtl', mirrored: false })).toBe('rtl')
    expect(resolveDirection({ language: 'ar', translatorDir: 'rtl', mirrored: true, dir: 'ltr' })).toBe('ltr')
  })

  it('the numbers stay in Latin digits in a right to left language', () => {
    const manual = makeManualClient()
    let shown = ''
    const Count = () => {
      shown = useInboxUi().translator.number(12345)
      return null
    }
    render(<InboxProvider client={manual.client} identified={false} language="ar"><Count /></InboxProvider>)
    expect(shown).toMatch(/^[0-9.,\s  ]+$/)
  })
})
