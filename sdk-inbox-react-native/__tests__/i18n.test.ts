// feature: inbox.ui
// The dictionaries and the translator (INB-23.4, INB-23.7).
import { DICTIONARIES } from '../src/dictionaries'
import { createTranslator, directionOf, resolveLanguage } from '../src/i18n'
import languages from '../../i18n/languages.json'
import { DICTIONARIES as WEB } from '../../sdk-inbox-react/src/dictionaries'

const KEYS = Object.keys(DICTIONARIES['en-US']).sort()

describe('the dictionaries', () => {
  it('are keyed by codes of the language list, and the ones built in are released there', () => {
    const released = languages.languages.filter((l: { released: boolean }) => l.released).map((l: { code: string }) => l.code)
    for (const code of Object.keys(DICTIONARIES)) expect(released).toContain(code)
    // SPEC_AMENDMENT 2026-11-25 (decision D6): every language released at launch is built in, the three of the first release and fr, ru, ja, zh-Hans and zh-Hant.
    expect(Object.keys(DICTIONARIES).sort()).toEqual(['en-US', 'es-ES', 'fr', 'ja', 'pt-BR', 'ru', 'zh-Hans', 'zh-Hant'])
  })

  it('have the same keys in every language, and every plural has its other form', () => {
    for (const [code, dictionary] of Object.entries(DICTIONARIES)) {
      expect([code, Object.keys(dictionary).sort()]).toEqual([code, KEYS])
      for (const [key, entry] of Object.entries(dictionary)) {
        if (typeof entry !== 'string') expect([code, key, typeof entry.other]).toEqual([code, key, 'string'])
        expect([code, key, JSON.stringify(entry).includes('Espresso Notify')]).toEqual([code, key, false])
      }
    }
  })

  it('use the same placeholders in every language for the same key', () => {
    const holes = (e: unknown): string[] => (JSON.stringify(e).match(/\{[a-z]+\}/g) || []).filter((v, i, a) => a.indexOf(v) === i).sort()
    for (const dictionary of Object.values(DICTIONARIES)) for (const key of KEYS) expect([key, holes(dictionary[key as keyof typeof dictionary])]).toEqual([key, holes(DICTIONARIES['en-US'][key as keyof typeof dictionary])])
  })
})

describe('the dictionaries against the web screens (INB-23.4)', () => {
  it('carry every text of the web screens, with the same words, so one product speaks one way', () => {
    for (const code of Object.keys(WEB)) {
      for (const [key, entry] of Object.entries(WEB[code])) expect([code, key, DICTIONARIES[code][key as keyof (typeof DICTIONARIES)['en-US']]]).toEqual([code, key, entry])
    }
  })
})

describe('the translator', () => {
  it('picks the built-in language of a tag, and falls back to English', () => {
    expect(resolveLanguage('pt-PT')).toBe('pt-BR')
    expect(resolveLanguage('es_MX')).toBe('es-ES')
    expect(resolveLanguage('en-GB')).toBe('en-US')
    expect(resolveLanguage('hi')).toBe('en-US') // a language of the list that is not released yet
    expect(resolveLanguage('de')).toBe('en-US')
    expect(resolveLanguage(undefined)).toBe('en-US')
  })

  it('says the bell label in the language, with the count', () => {
    expect(createTranslator({ language: 'pt-BR' }).t('bell.label.unseen', 3)).toBe('Notificações, 3 não vistas')
    expect(createTranslator({ language: 'pt-BR' }).t('bell.label.unseen', 1)).toBe('Notificações, 1 não vista')
    expect(createTranslator({ language: 'en-US' }).t('bell.label.unread', 3)).toBe('Notifications, 3 unread')
    expect(createTranslator({ language: 'es-ES' }).t('bell.label.unseen', 2)).toBe('Notificaciones, 2 sin ver')
  })

  it('uses CLDR plural categories: one in the singular, other in the plural, zero when the entry has it', () => {
    const pt = createTranslator({ language: 'pt-BR' })
    expect(pt.t('bell.label.unread', 1)).toBe('Notificações, 1 não lida')
    expect(pt.t('bell.label.unread', 3)).toBe('Notificações, 3 não lidas')
    expect(pt.t('bell.label.unread', 0)).toBe('Notificações, nenhuma não lida')
    // In pt (CLDR) 0 and 1 are both "one"; an entry without `zero` would read "0 nova". The explicit zero is what keeps the label right.
    expect(pt.t('undo.archived', 2)).toBe('2 mensagens arquivadas')
    expect(createTranslator({ language: 'en-US' }).t('confirm.delete.title', 1)).toBe('Delete this message?')
    expect(createTranslator({ language: 'en-US' }).t('confirm.delete.title', 3)).toBe('Delete 3 messages?')
  })

  it('a form the language has but the entry lacks falls to other (many in pt and es for millions)', () => {
    expect(createTranslator({ language: 'es-ES' }).t('undo.archived', 1000000)).toBe('1.000.000 mensajes archivados')
  })

  it('writes every number and time with Latin digits, whatever the language', () => {
    for (const language of ['pt-BR', 'es-ES', 'en-US']) {
      const tr = createTranslator({ language })
      expect(tr.number(1234567)).toMatch(/^[0-9.,\s  ]+$/)
      const now = Date.parse('2026-11-05T12:00:00Z')
      for (const iso of ['2026-11-05T11:55:00Z', '2026-11-05T09:00:00Z', '2026-11-03T12:00:00Z', '2026-10-01T12:00:00Z']) expect(tr.time(iso, now)).not.toMatch(/[^\u0000-ɏ -⁯]/)
    }
    expect(createTranslator({ language: 'pt-BR' }).time('2026-11-05T11:55:00Z', Date.parse('2026-11-05T12:00:00Z'))).toMatch(/5/)
    expect(createTranslator({ language: 'pt-BR' }).time('2026-11-05T11:59:50Z', Date.parse('2026-11-05T12:00:00Z'))).toBe('agora')
  })

  it('a missing key falls back to English, the override wins, and nothing translates the content of a message', () => {
    const partial = createTranslator({ language: 'pt-BR', messages: { 'panel.title': 'Avisos' } })
    expect(partial.t('panel.title')).toBe('Avisos')
    expect(partial.t('panel.close')).toBe('Fechar notificações')
    const patched = { ...DICTIONARIES['pt-BR'] } as Record<string, unknown>
    delete patched['panel.viewAll']
    ;(DICTIONARIES as Record<string, unknown>)['pt-BR'] = patched
    try {
      expect(createTranslator({ language: 'pt-BR' }).t('panel.viewAll')).toBe('View all')
    } finally {
      ;(DICTIONARIES as Record<string, unknown>)['pt-BR'] = { ...patched, 'panel.viewAll': 'Ver todas' }
    }
    // The translator only has the texts of the screens: a title or body from the API never goes through it.
    expect(Object.keys(DICTIONARIES['en-US']).some((k) => /^(message|title|body)\b/.test(k))).toBe(false)
  })

  it('knows the direction of right-to-left languages', () => {
    expect(directionOf('ar')).toBe('rtl')
    expect(directionOf('ur-PK')).toBe('rtl')
    expect(directionOf('pt-BR')).toBe('ltr')
    expect(createTranslator({ language: 'pt-BR' }).dir).toBe('ltr')
  })
})

describe('the languages released at launch (INB-23.4, decision D6 of 2026-11-25)', () => {
  const plurals = (code: string): string[] => (languages.languages.find((l: { code: string }) => l.code === code) as unknown as { plural: string[] }).plural

  it.each(['fr', 'ru', 'ja', 'zh-Hans', 'zh-Hant'])('%s has exactly the keys of English, no text left in English and the forms of its CLDR plural rules', (code) => {
    const dictionary = DICTIONARIES[code]
    expect(Object.keys(dictionary).sort()).toEqual(KEYS)
    const forms = plurals(code)
    let plural = 0
    for (const [key, entry] of Object.entries(dictionary)) {
      if (typeof entry === 'string') {
        // The whole text is translated: no English sentence is left in a language that does not write in Latin letters.
        if (code === 'ja' || code === 'zh-Hans' || code === 'zh-Hant' || code === 'ru') expect([key, /[A-Za-z]{4,}/.test(entry.replace(/\{n\}/g, ''))]).toEqual([key, false])
        continue
      }
      plural += 1
      const own = Object.keys(entry).filter((form) => form !== 'zero')
      // Every form is one of the language, and `other` is always there; ru has one, few, many and other, ja and zh only other.
      for (const form of own) expect([code, key, forms.includes(form)]).toEqual([code, key, true])
      expect([code, key, own.includes('other')]).toEqual([code, key, true])
      if (code === 'ru') expect([key, own.sort()]).toEqual([key, ['few', 'many', 'one', 'other']])
      if (code === 'ja' || code === 'zh-Hans' || code === 'zh-Hant') expect([key, own]).toEqual([key, ['other']])
    }
    expect(plural).toBeGreaterThan(8)
  })

  it('picks the language by the whole tag: Simplified and Traditional Chinese apart, and English for a tag it does not know', () => {
    const cases: Array<[string, string]> = [
      ['zh', 'zh-Hans'], ['zh-CN', 'zh-Hans'], ['zh-SG', 'zh-Hans'], ['zh-Hans', 'zh-Hans'], ['zh-Hans-CN', 'zh-Hans'], ['zh_CN', 'zh-Hans'],
      ['zh-TW', 'zh-Hant'], ['zh-HK', 'zh-Hant'], ['zh-MO', 'zh-Hant'], ['zh-Hant', 'zh-Hant'], ['zh-Hant-HK', 'zh-Hant'], ['zh-Hant-TW', 'zh-Hant'], ['zh_TW', 'zh-Hant'],
      ['fr', 'fr'], ['fr-CA', 'fr'], ['ru-RU', 'ru'], ['ja-JP', 'ja'], ['ja', 'ja'],
      ['de', 'en-US'], ['ar', 'en-US'], ['xx-YY', 'en-US'], ['', 'en-US'],
    ]
    for (const [tag, want] of cases) expect([tag, resolveLanguage(tag)]).toEqual([tag, want])
  })

  it('writes every number and time of the new languages with Latin digits (the text around them is in the script of the language)', () => {
    const now = Date.parse('2026-11-05T12:00:00Z')
    for (const language of ['fr', 'ru', 'ja', 'zh-Hans', 'zh-Hant']) {
      const tr = createTranslator({ language })
      expect([language, tr.number(1234567)]).toEqual([language, expect.stringMatching(/^[0-9.,\s]+$/)])
      for (const iso of ['2026-11-05T11:55:00Z', '2026-11-05T09:00:00Z', '2026-11-03T12:00:00Z', '2026-10-01T12:00:00Z']) {
        const digits = tr.time(iso, now).match(/\p{Nd}/gu) || []
        expect([language, iso, digits.every((d) => /[0-9]/.test(d))]).toEqual([language, iso, true]) // a relative time may be a word ("avant-hier"), never other digits
      }
    }
  })

  it('says the bell label, the plurals and the time in each language', () => {
    expect(createTranslator({ language: 'fr' }).t('bell.label.unseen', 3)).toBe('Notifications, 3 non vues')
    expect(createTranslator({ language: 'fr' }).t('bell.label.unread', 0)).toBe('Notifications, aucune non lue')
    expect(createTranslator({ language: 'ru' }).t('bell.label.unseen', 1)).toBe('Уведомления, 1 непросмотренное')
    expect(createTranslator({ language: 'ru' }).t('bell.label.unseen', 2)).toBe('Уведомления, 2 непросмотренных')
    expect(createTranslator({ language: 'ru' }).t('bell.label.unseen', 5)).toBe('Уведомления, 5 непросмотренных')
    expect(createTranslator({ language: 'ru' }).t('bell.label.unseen', 21)).toBe('Уведомления, 21 непросмотренное')
    expect(createTranslator({ language: 'ru' }).t('bell.label.unseen', 0)).toBe('Уведомления, непросмотренных нет')
    expect(createTranslator({ language: 'ru' }).t('time.days', 3)).toBe('3 дня назад')
    expect(createTranslator({ language: 'ru' }).t('time.days', 11)).toBe('11 дней назад')
    expect(createTranslator({ language: 'ja' }).t('undo.archived', 3)).toBe('3 件のメッセージをアーカイブしました')
    expect(createTranslator({ language: 'zh-Hans' }).t('undo.archived', 120)).toBe('已归档 120 条消息')
    expect(createTranslator({ language: 'zh-Hant' }).t('undo.archived', 120)).toBe('已封存 120 則訊息')
    expect(createTranslator({ language: 'zh-TW' }).t('undo.action')).toBe('復原')
    expect(createTranslator({ language: 'zh-CN' }).t('undo.action')).toBe('撤销')
    expect(createTranslator({ language: 'zh-Hans' }).t('item.menu.unarchive')).toBe('移回收件箱')
    expect(createTranslator({ language: 'zh-Hant' }).t('item.menu.unarchive')).toBe('移回收件匣')
    expect(createTranslator({ language: 'ja' }).t('bell.label.unread', 12)).toBe('通知、未読 12 件')
    // The message of the API is never in a dictionary: a language only changes the texts of the screen.
    expect(createTranslator({ language: 'ru' }).time('2026-11-05T11:59:50Z', Date.parse('2026-11-05T12:00:00Z'))).toBe('только что')
  })
})
