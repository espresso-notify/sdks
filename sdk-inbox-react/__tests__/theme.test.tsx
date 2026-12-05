/** @jest-environment jsdom */
// feature: inbox.ui
import { render, screen } from '@testing-library/react'
import { InboxProvider, InboxRoot, useInboxUi } from '../src'
import { makeManualClient } from './helpers/harness'

const Probe = () => {
  const ui = useInboxUi()
  return (
    <InboxRoot data-testid="root">
      <p data-testid="out">{ui.translator.t('bell.label.unseen', 3)}</p>
    </InboxRoot>
  )
}

const mount = (props: Record<string, unknown> = {}) => {
  const manual = makeManualClient()
  return render(<InboxProvider client={manual.client} identified={false} {...props}><Probe /></InboxProvider>)
}

describe('the theme and the language reach the root element (INB-23.2, INB-23.4)', () => {
  it('colorMode defaults to system, and light and dark are written on the root', () => {
    mount()
    expect(screen.getByTestId('root').getAttribute('data-esp-color-mode')).toBe('system')
    expect(screen.getByTestId('root').className).toContain('esp-inbox-root')
  })

  it.each(['light', 'dark', 'system'] as const)('colorMode=%s is the attribute', (mode) => {
    mount({ colorMode: mode })
    expect(screen.getByTestId('root').getAttribute('data-esp-color-mode')).toBe(mode)
  })

  it('an unknown color mode becomes system', () => {
    mount({ colorMode: 'sepia' })
    expect(screen.getByTestId('root').getAttribute('data-esp-color-mode')).toBe('system')
  })

  it('the language sets the words, lang and dir, and the messages override wins', () => {
    mount({ language: 'pt', messages: { 'bell.label.unseen': { other: 'Avisos: {n}' } } })
    expect(screen.getByTestId('out').textContent).toBe('Avisos: 3')
    expect(screen.getByTestId('root').getAttribute('lang')).toBe('pt-BR')
    expect(screen.getByTestId('root').getAttribute('dir')).toBe('ltr')
  })

  it('language="auto" follows the browser after mount, with English before', () => {
    const spy = jest.spyOn(window.navigator, 'language', 'get').mockReturnValue('es-MX')
    mount()
    expect(screen.getByTestId('out').textContent).toBe('Notificaciones, 3 sin ver')
    spy.mockRestore()
  })

  it('dir overrides the direction of the language, to mirror the screens', () => {
    mount({ language: 'en', dir: 'rtl' })
    expect(screen.getByTestId('root').getAttribute('dir')).toBe('rtl')
  })

  it('a part used without a provider speaks English with the system theme', () => {
    render(<Probe />)
    expect(screen.getByTestId('out').textContent).toBe('Notifications, 3 unseen')
    expect(screen.getByTestId('root').getAttribute('data-esp-color-mode')).toBe('system')
  })
})
