// feature: inbox.ui
import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import * as fs from 'fs'
import * as path from 'path'

// INB-21 and INB-23, in a real browser: axe in both themes, no horizontal scroll of the page, hit areas of 44 px, the keyboard, the sheet on a phone,
// the direction, the color scheme and the motion preference. The captures of S-INB-20 to S-INB-25 go to evidence/ for the owner.

const EVIDENCE = path.resolve(__dirname, '../../.specs/features/in-app-inbox/evidence/inbox-react')
const AXE = require.resolve('axe-core/axe.min.js')

const SIZES = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
} as const
type SizeName = keyof typeof SIZES

async function open(page: Page, params: Record<string, string> = {}): Promise<void> {
  await page.goto('/?' + new URLSearchParams(params).toString())
  await page.waitForSelector('.esp-inbox-bell, .esp-inbox-page, .esp-inbox-state')
  await page.waitForTimeout(150)
}

async function axeViolations(page: Page, include?: string): Promise<Array<{ id: string; impact: string; nodes: string[] }>> {
  await page.addScriptTag({ path: AXE })
  return page.evaluate(async (sel) => {
    const context = sel ? { include: [[sel]] } : document
    const result = await (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: Array<{ id: string; impact: string; nodes: Array<{ target: string[] }> }> }> } }).axe.run(context, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
    })
    return result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 3) }))
  }, include)
}

async function expectNoSeriousViolation(page: Page, include?: string): Promise<void> {
  const found = await axeViolations(page, include)
  expect(found.filter((v) => v.impact === 'serious' || v.impact === 'critical'), JSON.stringify(found)).toEqual([])
}

async function noHorizontalScroll(page: Page): Promise<void> {
  const over = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth, body: document.body.scrollWidth }))
  expect(over.scroll, JSON.stringify(over)).toBeLessThanOrEqual(over.inner)
  expect(over.body, JSON.stringify(over)).toBeLessThanOrEqual(over.inner)
}

async function capture(page: Page, name: string, target?: Locator): Promise<void> {
  fs.mkdirSync(EVIDENCE, { recursive: true })
  const file = path.join(EVIDENCE, `${name}.png`)
  if (target) await target.screenshot({ path: file })
  else await page.screenshot({ path: file })
}

const bell = (page: Page): Locator => page.locator('.esp-inbox-bell')
const dialog = (page: Page): Locator => page.getByRole('dialog')

async function openPanel(page: Page): Promise<void> {
  await bell(page).click()
  await expect(dialog(page)).toBeVisible()
  await page.waitForSelector('.esp-inbox-item')
  // The sheet slides in for a moment; axe and the captures wait for it to settle.
  await page.waitForTimeout(350)
}

for (const theme of ['light', 'dark'] as const) {
  for (const size of Object.keys(SIZES) as SizeName[]) {
    test.describe(`${theme} at ${SIZES[size].width} px`, () => {
      test.use({ viewport: SIZES[size], isMobile: size === 'phone', hasTouch: size === 'phone' })

      test('the panel: axe, no horizontal scroll, and the capture of S-INB-20, 21 and 23', async ({ page }) => {
        await open(page, { theme, scenario: 'tabs' })
        await capture(page, `S-INB-20-bell-badge-${theme}-${size}`, page.locator('header'))
        await openPanel(page)
        await expectNoSeriousViolation(page)
        await noHorizontalScroll(page)
        await capture(page, `S-INB-21-panel-${theme}-${size}`)
      })

      test('the full page with tabs and the bar: axe, no horizontal scroll, capture of S-INB-22, 24 and 25', async ({ page }) => {
        await open(page, { theme, view: 'page', scenario: 'tabs' })
        await page.waitForSelector('.esp-inbox-item')
        await expectNoSeriousViolation(page)
        await noHorizontalScroll(page)
        await capture(page, `S-INB-22-page-${theme}-${size}`)
        if (theme === 'light') {
          await page.getByRole('button', { name: 'Select' }).click()
          await page.locator('.esp-inbox-check input').nth(0).check()
          await page.locator('.esp-inbox-check input').nth(1).check()
          await expectNoSeriousViolation(page)
          await capture(page, `S-INB-25-selection-${theme}-${size}`)
          await page.getByRole('button', { name: 'Delete', exact: true }).click()
          await expect(page.getByRole('alertdialog')).toBeVisible()
          await expectNoSeriousViolation(page)
          await capture(page, `S-INB-25-confirm-delete-${theme}-${size}`)
        }
      })
    })
  }
}

// INB-21.12 (decision D3 of 2026-11-25): "Archive read" over more messages than the first page, and Undo restores all of them.
for (const theme of ['light', 'dark'] as const) {
  for (const size of Object.keys(SIZES) as SizeName[]) {
    test.describe(`archive read and Undo, ${theme} at ${SIZES[size].width} px`, () => {
      test.use({ viewport: SIZES[size], isMobile: size === 'phone', hasTouch: size === 'phone' })

      test('120 read messages archived in one call, Undo restores all 120, axe and no horizontal scroll', async ({ page }) => {
        await open(page, { theme, view: 'page', scenario: 'bulk' })
        await page.getByRole('button', { name: 'More actions' }).click()
        await page.getByRole('menuitem', { name: 'Archive read' }).click()
        await expect(page.getByRole('status')).toContainText('120 messages archived')
        await expectNoSeriousViolation(page)
        await noHorizontalScroll(page)
        const undo = page.getByRole('button', { name: 'Undo' })
        const box = await undo.boundingBox()
        expect(box!.height).toBeGreaterThanOrEqual(44)
        await undo.click()
        await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0)
        await expect
          .poll(async () => {
            const calls = (await page.evaluate(() => JSON.parse(sessionStorage.getItem('calls') || '[]'))) as Array<{ path: string; body?: { action?: string; ids?: string[] } }>
            return calls.filter((c) => c.path === '/v1/inbox/messages/actions' && c.body?.action === 'unarchive').map((c) => (c.body?.ids || []).length)
          })
          .toEqual([100, 20])
        const archived = await page.evaluate(() => (window as unknown as { __world: { api: { rows: Array<{ archived?: boolean }> } } }).__world.api.rows.filter((r) => r.archived).length)
        expect(archived).toBe(0)
        if (theme === 'light') await capture(page, `S-INB-25-undo-bulk-${theme}-${size}`)
      })
    })
  }
}

// INB-23.4 (decision D6 of 2026-11-25): the five languages released after the first three, in a real browser at 390 px: axe, no horizontal scroll and no text cut.
test.describe('the languages released at launch', () => {
  test.use({ viewport: SIZES.phone, isMobile: true, hasTouch: true })
  for (const lang of ['fr', 'ru', 'ja', 'zh-Hans', 'zh-Hant']) {
    test(`${lang}: the page and the panel pass axe, do not scroll sideways and cut no text`, async ({ page }) => {
      for (const theme of ['light', 'dark'] as const) {
        await open(page, { theme, view: 'page', lang })
        await expectNoSeriousViolation(page)
        await noHorizontalScroll(page)
        const cut = await page.evaluate(() =>
          Array.from(document.querySelectorAll('.esp-inbox-page button, .esp-inbox-page h1, .esp-inbox-page h2, .esp-inbox-page [role="tab"]'))
            .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible')
            .map((el) => (el.textContent || '').slice(0, 40)),
        )
        expect(cut, `${lang} ${theme}`).toEqual([])
        const shown = await page.locator('.esp-inbox-page').innerText()
        expect(shown, `${lang} ${theme}: the page is in the language`).not.toMatch(/Mark all as read|Archive read|You are all caught up/)
        if (theme === 'light') await capture(page, `S-INB-22-lang-${lang}-light-phone`)
        await open(page, { theme, scenario: 'tabs', lang })
        await openPanel(page)
        await expectNoSeriousViolation(page)
        await noHorizontalScroll(page)
      }
      expect(await page.evaluate(() => document.documentElement.lang)).toBe(lang)
    })
  }
})

test.describe('the states (S-INB-21 to S-INB-23)', () => {
  test.use({ viewport: SIZES.phone, isMobile: true, hasTouch: true })

  test('loading, empty and error each pass axe and fit the screen', async ({ page }) => {
    for (const [scenario, expected] of [
      ['loading', '.esp-inbox-skeleton'],
      ['empty', '.esp-inbox-state-empty'],
      ['error', '.esp-inbox-state-error'],
    ] as const) {
      for (const theme of ['light', 'dark'] as const) {
        await open(page, { theme, view: 'page', scenario })
        await page.waitForSelector(expected)
        await expectNoSeriousViolation(page)
        await noHorizontalScroll(page)
        if (theme === 'light') await capture(page, `S-INB-22-state-${scenario}-${theme}-phone`)
      }
    }
  })

  test('the rows: unread, read, severity, image and long text', async ({ page }) => {
    await open(page, { theme: 'light', view: 'page' })
    await capture(page, 'S-INB-23-rows-light-phone', page.locator('.esp-inbox-list'))
    await open(page, { theme: 'light', view: 'page', scenario: 'long' })
    await noHorizontalScroll(page)
    await capture(page, 'S-INB-23-long-text-light-phone', page.locator('.esp-inbox-list'))
  })

  test('archiving shows Undo that fits the screen', async ({ page }) => {
    await open(page, { theme: 'light', view: 'page' })
    await page.locator('.esp-inbox-item .esp-inbox-icon-button').first().click()
    await page.getByRole('menuitem', { name: 'Archive' }).click()
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
    await noHorizontalScroll(page)
    await expectNoSeriousViolation(page)
    await capture(page, 'S-INB-25-undo-light-phone')
  })

  test('the bell without a badge, with 99+, and inert for nobody identified', async ({ page }) => {
    await open(page, { scenario: 'badge99' })
    await expect(page.locator('.esp-inbox-badge')).toHaveText('99+')
    await capture(page, 'S-INB-20-bell-99plus-light-phone', page.locator('header'))
    await open(page, { badge: 'false' })
    await expect(page.locator('.esp-inbox-badge')).toHaveCount(0)
    await open(page, { identified: 'false', inert: '1' })
    await expect(bell(page)).toHaveAttribute('aria-disabled', 'true')
    await capture(page, 'S-INB-20-bell-inert-light-phone', page.locator('header'))
    await page.goto('/?identified=false')
    await page.waitForSelector('header')
    await expect(page.locator('.esp-inbox-bell')).toHaveCount(0)
  })
})

test.describe('no horizontal scroll at 360 and 390 px, and the targets (INB-21.8)', () => {
  for (const width of [360, 390]) {
    test.describe(`${width} px`, () => {
      test.use({ viewport: { width, height: 780 }, isMobile: true, hasTouch: true })

      test('long titles and bodies stay inside the rows, with the panel open and on the page', async ({ page }) => {
        await open(page, { scenario: 'long' })
        await openPanel(page)
        await noHorizontalScroll(page)
        const wide = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.esp-inbox-item-main')).filter((el) => el.scrollWidth > el.clientWidth + 1).length)
        expect(wide).toBe(0)
        await open(page, { view: 'page', scenario: 'long' })
        await noHorizontalScroll(page)
      })

      test('every control has a hit area of 44 px: bell, close, row, menu, tabs, bar, checkbox, notice, menu items', async ({ page }) => {
        await open(page, { view: 'page', scenario: 'tabs' })
        await page.waitForSelector('.esp-inbox-item')
        await page.locator('.esp-inbox-item .esp-inbox-icon-button').first().click()
        const small = await page.evaluate(() => {
          const out: string[] = []
          const sel = 'button, a[href], [role="tab"], [role="menuitem"], .esp-inbox-check'
          document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
            const r = el.getBoundingClientRect()
            if (r.width === 0 || r.height === 0) return
            if (r.width < 43.5 || r.height < 43.5) out.push(`${el.className || el.tagName} ${Math.round(r.width)}x${Math.round(r.height)}`)
          })
          return out
        })
        expect(small).toEqual([])
        await page.keyboard.press('Escape')
        await page.getByRole('button', { name: 'Select' }).click()
        const checks = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.esp-inbox-check')).map((el) => ({ w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) })))
        expect(checks.length).toBeGreaterThan(5)
        for (const size of checks) {
          expect(size.w).toBeGreaterThanOrEqual(43.9)
          expect(size.h).toBeGreaterThanOrEqual(43.9)
        }
        await open(page, {})
        const bellBox = await bell(page).boundingBox()
        expect(bellBox!.width).toBeGreaterThanOrEqual(43.9)
        expect(bellBox!.height).toBeGreaterThanOrEqual(43.9)
        await openPanel(page)
        const close = await page.getByRole('button', { name: 'Close notifications' }).boundingBox()
        expect(close!.width).toBeGreaterThanOrEqual(43.9)
        expect(close!.height).toBeGreaterThanOrEqual(43.9)
      })
    })
  }
})

test.describe('the keyboard on a desktop (INB-21.8)', () => {
  test.use({ viewport: SIZES.desktop })

  test('open from the bell, move inside, use a row menu, close with Escape and get the focus back', async ({ page }) => {
    await open(page, { scenario: 'tabs' })
    await page.keyboard.press('Tab')
    await expect(bell(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page)).toBeFocused()
    // Tab walks the header, the tabs and the rows in order.
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Close notifications' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('tab', { selected: true })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('tab', { name: /^Orders/ })).toBeFocused()
    await expect(page.getByRole('tab', { name: /^Orders/ })).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Home')
    await expect(page.getByRole('tab', { name: /^All/ })).toHaveAttribute('aria-selected', 'true')
    // The first row, then its menu button.
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Message actions' }).first()).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: /^Mark as read|^Mark as unread/ })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('menuitem', { name: 'Archive' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Message actions' }).first()).toBeFocused()
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expect(bell(page)).toBeFocused()
  })

  test('opening shows the badge at zero at once and sends one marking for the visible messages', async ({ page }) => {
    await open(page)
    await expect(page.locator('.esp-inbox-badge')).toHaveText('16')
    await bell(page).click()
    await expect(page.locator('.esp-inbox-badge')).toHaveCount(0)
    await page.waitForTimeout(500)
    const seen = await page.evaluate(() => (window as unknown as { __world: { server: { calls: Array<{ path: string; body?: { action?: string; ids?: string[] } }> } } }).__world.server.calls.filter((c) => c.path === '/v1/inbox/messages/actions' && c.body && c.body.action === 'seen'))
    expect(seen).toHaveLength(1)
    expect(seen[0].body!.ids!.length).toBeGreaterThan(10)
  })

  test('a row with a link: click is sent, then the same tab goes to the link', async ({ page }) => {
    await open(page)
    await bell(page).click()
    await page.locator('a.esp-inbox-item-main').first().click()
    await page.waitForURL(/\/orders\/\d+/)
    await expect(page.locator('#landed')).toBeVisible()
    const calls = await page.evaluate(() => JSON.parse(sessionStorage.getItem('calls') || '[]') as Array<{ body?: { action?: string } }>)
    expect(calls.some((c) => c.body && c.body.action === 'click')).toBe(true)
    expect(page.context().pages()).toHaveLength(1)
  })

  test('the dropdown is anchored under the bell and a press outside closes it', async ({ page }) => {
    await open(page)
    await openPanel(page)
    const b = (await bell(page).boundingBox())!
    const d = (await dialog(page).boundingBox())!
    expect(d.y).toBeGreaterThanOrEqual(b.y + b.height)
    expect(Math.abs(d.x + d.width - (b.x + b.width))).toBeLessThan(60)
    await page.mouse.click(40, 600)
    await expect(dialog(page)).toHaveCount(0)
  })
})

test.describe('the sheet on a phone (INB-21.4)', () => {
  test.use({ viewport: SIZES.phone, isMobile: true, hasTouch: true })

  test('fills the screen, traps the focus, and Escape or the back action closes it and returns the focus to the bell', async ({ page }) => {
    await open(page)
    await bell(page).tap()
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page)).toHaveAttribute('aria-modal', 'true')
    const box = (await dialog(page).boundingBox())!
    expect(Math.round(box.width)).toBe(390)
    expect(Math.round(box.height)).toBe(844)
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => !!document.querySelector('[role="dialog"]')!.contains(document.activeElement))).toBe(true)
    }
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Shift+Tab')
      expect(await page.evaluate(() => !!document.querySelector('[role="dialog"]')!.contains(document.activeElement))).toBe(true)
    }
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expect(bell(page)).toBeFocused()
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
    // The back action.
    await bell(page).tap()
    await expect(dialog(page)).toBeVisible()
    await page.goBack()
    await expect(dialog(page)).toHaveCount(0)
    await expect(bell(page)).toBeFocused()
  })

  test('motion runs only when the user has not asked for less', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await open(page)
    await bell(page).tap()
    expect(await dialog(page).evaluate((el) => getComputedStyle(el).animationName)).toBe('esp-inbox-sheet-in')
    await page.keyboard.press('Escape')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await bell(page).tap()
    expect(await dialog(page).evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
  })

  test('a sheet keeps clear of the safe areas: the padding follows env()', async ({ page }) => {
    await open(page)
    await bell(page).tap()
    const css = await dialog(page).evaluate((el) => getComputedStyle(el).paddingTop)
    expect(css).toBe('0px')
    expect(await page.evaluate(() => Array.from(document.styleSheets).some((s) => Array.from(s.cssRules).some((r) => r.cssText.includes('safe-area-inset-top'))))).toBe(true)
  })
})

test.describe('the theme and the direction (INB-23.2, INB-23.8)', () => {
  test.use({ viewport: SIZES.desktop })

  test('system follows the preference of the system; light and dark force their own', async ({ page }) => {
    const bg = async (): Promise<string> => page.locator('.esp-inbox-popover').evaluate((el) => getComputedStyle(el).getPropertyValue('--_bg').trim())
    await page.emulateMedia({ colorScheme: 'dark' })
    await open(page, { theme: 'system' })
    expect(await bg()).toBe('#111318')
    await open(page, { theme: 'light' })
    expect(await bg()).toBe('#ffffff')
    await page.emulateMedia({ colorScheme: 'light' })
    await open(page, { theme: 'system' })
    expect(await bg()).toBe('#ffffff')
    await open(page, { theme: 'dark' })
    expect(await bg()).toBe('#111318')
  })

  test('an app can change a token without touching the code', async ({ page }) => {
    await open(page, { theme: 'light' })
    await page.addStyleTag({ content: ':root { --esp-inbox-primary: rgb(200, 30, 120); --esp-inbox-counter-bg: rgb(10, 120, 60); }' })
    expect(await page.locator('.esp-inbox-badge').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(10, 120, 60)')
  })

  test('right to left mirrors the dot, the time, the menu and the panel', async ({ page }) => {
    const geometry = async () => {
      await openPanel(page)
      return page.evaluate(() => {
        const row = document.querySelector<HTMLElement>('.esp-inbox-item[data-state="unread"]')!
        const x = (sel: string): number => {
          const r = row.querySelector<HTMLElement>(sel)!.getBoundingClientRect()
          return r.left + r.width / 2
        }
        const bell = document.querySelector<HTMLElement>('.esp-inbox-bell')!.getBoundingClientRect()
        const panel = document.querySelector<HTMLElement>('[role="dialog"]')!.getBoundingClientRect()
        return { dot: x('.esp-inbox-dot'), title: x('.esp-inbox-item-title-text'), menu: x('.esp-inbox-icon-button'), panelEdgeToBell: panel.left - bell.left, bell: bell.left }
      })
    }
    await open(page, { dir: 'ltr' })
    const ltr = await geometry()
    expect(ltr.dot).toBeLessThan(ltr.title)
    expect(ltr.menu).toBeGreaterThan(ltr.title)
    await open(page, { dir: 'rtl' })
    const rtl = await geometry()
    expect(rtl.dot).toBeGreaterThan(rtl.title)
    expect(rtl.menu).toBeLessThan(rtl.title)
    // The dropdown opens toward the other side too: its start edge is not at the bell.
    expect(Math.sign(ltr.panelEdgeToBell)).not.toBe(Math.sign(rtl.panelEdgeToBell) || 99)
  })
})

test.describe('a long list (INB-21.7)', () => {
  test.use({ viewport: SIZES.tablet })

  test('above 100 rows only the ones in view are in the DOM, and scrolling brings the next ones', async ({ page }) => {
    await open(page, { view: 'page', scenario: 'many' })
    await page.waitForSelector('.esp-inbox-item')
    const first = await page.evaluate(() => ({ n: document.querySelectorAll('.esp-inbox-item').length, total: document.documentElement.scrollHeight }))
    expect(first.n).toBeLessThan(60)
    expect(first.total).toBeGreaterThan(150 * 60)
    await page.evaluate(() => window.scrollTo(0, 9000))
    await page.waitForTimeout(300)
    const later = await page.evaluate(() => ({ ids: Array.from(document.querySelectorAll('.esp-inbox-item')).map((e) => (e.closest('[data-id]') as HTMLElement).dataset.id!), n: document.querySelectorAll('.esp-inbox-item').length }))
    expect(later.n).toBeLessThan(60)
    expect(later.ids).not.toContain('m1')
    expect(Number(later.ids[0].slice(1))).toBeGreaterThan(50)
    await noHorizontalScroll(page)
  })
})
