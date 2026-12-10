// feature: inbox.ui
// The inbox on an engine whose `Intl` is partial or absent (Hermes on iOS ships NumberFormat and DateTimeFormat without PluralRules and
// RelativeTimeFormat): it mounts, never throws, and writes the plural and relative texts from its own rules and dictionary (INB-23.4, INB-23.7).
import { screen } from '@testing-library/react-native'
import { InboxBell } from '../src'
import { createTranslator } from '../src/i18n'
import { makeWorld, mountWorld } from './helpers/harness'

type IntlShape = Record<string, unknown>
const root = globalThis as unknown as { Intl?: IntlShape }

/** Runs `body` with the named members (or all of `Intl`) removed, and always restores them. */
async function withoutIntl(members: string[] | 'all', body: () => void | Promise<void>): Promise<void> {
  const original = root.Intl as IntlShape
  const saved: Record<string, unknown> = {}
  if (members === 'all') {
    delete root.Intl
  } else {
    for (const m of members) {
      saved[m] = original[m]
      delete original[m]
    }
  }
  try {
    await body()
  } finally {
    root.Intl = original
    for (const m of Object.keys(saved)) original[m] = saved[m]
  }
}

const NOW = Date.parse('2026-11-05T12:00:00Z')
const HERMES = ['PluralRules', 'RelativeTimeFormat']

describe('the translator without Intl.PluralRules and Intl.RelativeTimeFormat', () => {
  it('builds, and picks the plural of en, pt and es by the language rules', async () => {
    await withoutIntl(HERMES, () => {
      const en = createTranslator({ language: 'en-US' })
      expect(en.t('bell.label.unread', 1)).toBe('Notifications, 1 unread')
      expect(en.t('bell.label.unread', 3)).toBe('Notifications, 3 unread')
      expect(en.t('confirm.delete.title', 1)).toBe('Delete this message?')
      expect(en.t('confirm.delete.title', 3)).toBe('Delete 3 messages?')
      const pt = createTranslator({ language: 'pt-BR' })
      expect(pt.t('bell.label.unread', 0)).toBe('Notificações, nenhuma não lida')
      expect(pt.t('bell.label.unread', 1)).toBe('Notificações, 1 não lida')
      expect(pt.t('bell.label.unread', 3)).toBe('Notificações, 3 não lidas')
      // A key with no `zero` form: 0 falls to the language rule, which is `one` in pt (CLDR i = 0..1), not `other`.
      expect(pt.t('undo.archived', 0)).toBe('Mensagem arquivada')
      expect(pt.t('undo.archived', 1000000)).toBe('1.000.000 mensagens arquivadas')
      const es = createTranslator({ language: 'es-ES' })
      expect(es.t('bell.label.unseen', 1)).toBe('Notificaciones, 1 sin ver')
      expect(es.t('bell.label.unseen', 2)).toBe('Notificaciones, 2 sin ver')
      expect(es.t('undo.archived', 1)).toBe('Mensaje archivado')
      expect(es.t('undo.archived', 3)).toBe('3 mensajes archivados')
    })
  })

  it('writes the relative time from the dictionary in en, pt and es', async () => {
    await withoutIntl(HERMES, () => {
      const at = (ms: number): string => new Date(NOW - ms).toISOString()
      const en = createTranslator({ language: 'en-US' })
      expect(en.time(at(10_000), NOW)).toBe('just now')
      expect(en.time(at(5 * 60_000), NOW)).toBe('5 min ago')
      expect(en.time(at(3 * 3600_000), NOW)).toBe('3 hr ago')
      expect(en.time(at(86400_000), NOW)).toBe('1 day ago')
      expect(en.time(at(2 * 86400_000), NOW)).toBe('2 days ago')
      const pt = createTranslator({ language: 'pt-BR' })
      expect(pt.time(at(10_000), NOW)).toBe('agora')
      expect(pt.time(at(5 * 60_000), NOW)).toBe('há 5 min')
      expect(pt.time(at(2 * 86400_000), NOW)).toBe('há 2 dias')
      const es = createTranslator({ language: 'es-ES' })
      expect(es.time(at(5 * 60_000), NOW)).toBe('hace 5 min')
      expect(es.time(at(3 * 3600_000), NOW)).toBe('hace 3 h')
      expect(es.time(at(86400_000), NOW)).toBe('hace 1 día')
      // An older moment is a date, which DateTimeFormat still writes.
      expect(en.time(at(30 * 86400_000), NOW)).toMatch(/2026/)
    })
  })

  it('mounts the bell and the provider', async () => {
    await withoutIntl(HERMES, async () => {
      await mountWorld(makeWorld(3), <InboxBell />, { language: 'pt-BR' })
      expect(screen.getByRole('button', { name: 'Notificações, 3 não vistas' })).toBeTruthy()
    })
  })
})

describe('the translator with no Intl at all', () => {
  it('builds and never throws: numbers grouped by hand, plurals by rule, times from the dictionary, dates in ISO form', async () => {
    await withoutIntl('all', () => {
      expect(typeof Intl).toBe('undefined')
      const en = createTranslator({ language: 'en-US' })
      expect(en.number(1234567)).toBe('1,234,567')
      expect(createTranslator({ language: 'pt-BR' }).number(1234567)).toBe('1.234.567')
      expect(en.t('bell.label.unseen', 3)).toBe('Notifications, 3 unseen')
      expect(createTranslator({ language: 'es-ES' }).t('bell.label.unseen', 1)).toBe('Notificaciones, 1 sin ver')
      expect(en.time(new Date(NOW - 5 * 60_000).toISOString(), NOW)).toBe('5 min ago')
      expect(en.time('2026-09-01T12:00:00Z', NOW)).toMatch(/^2026-09-0[1-2]$/)
      expect(en.dateTime('2026-09-01T12:00:00Z')).toMatch(/^2026-09-0[1-2] \d\d:\d\d$/)
      expect(en.time('not a date', NOW)).toBe('')
    })
  })

  it('mounts the bell and the provider', async () => {
    await withoutIntl('all', async () => {
      await mountWorld(makeWorld(3), <InboxBell />, { language: 'es-ES' })
      expect(screen.getByRole('button', { name: 'Notificaciones, 3 sin ver' })).toBeTruthy()
    })
  })

  it('restores Intl for the tests after it', () => {
    expect(typeof Intl.PluralRules).toBe('function')
    expect(typeof Intl.RelativeTimeFormat).toBe('function')
  })
})

describe('an Intl that exists but refuses what it is asked', () => {
  it('falls back when DateTimeFormat rejects the options and NumberFormat throws', async () => {
    const original = root.Intl as IntlShape
    const { DateTimeFormat, NumberFormat } = original
    original.DateTimeFormat = function (_l: unknown, o?: unknown) {
      if (o) throw new RangeError('dateStyle is not supported')
      return new (DateTimeFormat as new () => unknown)()
    }
    original.NumberFormat = function () {
      throw new TypeError('no')
    }
    try {
      const tr = createTranslator({ language: 'en-US' })
      expect(tr.number(1234)).toBe('1,234')
      expect(tr.dateTime('2026-09-01T12:00:00Z')).not.toBe('')
    } finally {
      original.DateTimeFormat = DateTimeFormat
      original.NumberFormat = NumberFormat
    }
  })
})

