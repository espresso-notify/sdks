// feature: inbox.ui
// The name of a tab is found for every language the API takes a name in (T57).
import { tabLabel } from '../src/tabs'

const NAMES = { en: 'All', pt: 'Todas', es: 'Todas', fr: 'Toutes', ru: 'Все', ja: 'すべて', 'zh-hans': '简体全部', 'zh-hant': '繁體全部' }

describe('tabLabel', () => {
  it.each([
    ['en-US', 'All'],
    ['pt-BR', 'Todas'],
    ['es-ES', 'Todas'],
    ['fr', 'Toutes'],
    ['ru', 'Все'],
    ['ja', 'すべて'],
    ['zh-Hans', '简体全部'],
    ['zh-Hant', '繁體全部'],
  ])('%s finds its own name', (language, label) => {
    expect(tabLabel(NAMES, language, 'x')).toBe(label)
  })

  it('zh-Hans and zh-Hant find the lowercase keys the API accepts, not English', () => {
    expect(tabLabel({ en: 'Orders', 'zh-hans': '订单', 'zh-hant': '訂單' }, 'zh-Hans', 'x')).toBe('订单')
    expect(tabLabel({ en: 'Orders', 'zh-hans': '订单', 'zh-hant': '訂單' }, 'zh-Hant', 'x')).toBe('訂單')
  })

  it('the full tag still wins over the lowercase one, and a missing language falls back to English', () => {
    expect(tabLabel({ en: 'A', 'zh-Hans': 'full', 'zh-hans': 'lower' }, 'zh-Hans', 'x')).toBe('full')
    expect(tabLabel({ en: 'Orders' }, 'zh-Hant', 'x')).toBe('Orders')
  })
})
