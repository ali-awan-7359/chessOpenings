// Drives the built app in headless Chromium. Run `npm run build` first.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { port: 4179, strictPort: false }, logLevel: 'error' })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium' })

const failures = []
async function scenario(name, size, fn) {
  const ctx = await browser.newContext({ viewport: size })
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()))
  try { await fn(page); assert.deepEqual(errors, []); console.log('ok   ' + name) }
  catch (e) { failures.push(name); console.log(`FAIL ${name}\n${e.message}\n${errors.join('\n')}`) }
  await ctx.close()
}
const go = async (page, path) => { await page.goto(base + path); await page.locator('html[data-ready]').waitFor() }
async function move(page, uci, side = 'white') {
  for (const sq of [uci.slice(0, 2), uci.slice(2, 4)]) {
    const b = await page.locator('cg-board').boundingBox()
    let x = sq.charCodeAt(0) - 97, y = 8 - Number(sq[1])
    if (side === 'black') [x, y] = [7 - x, 7 - y]
    await page.mouse.click(b.x + ((x + 0.5) * b.width) / 8, b.y + ((y + 0.5) * b.height) / 8)
  }
}
const says = (page, text) => page.locator('.coach', { hasText: text }).waitFor()
const line = encodeURIComponent('l:e4 e5 Nf3 Nc6 Bc4')
const desktop = { width: 1440, height: 900 }

await Promise.all([
  scenario('learn, then recall with a slip, then save', desktop, async (p) => {
    await go(p, `practice?set=${line}&side=white`)
    for (const [san, m] of [['e4', 'e2e4'], ['Nf3', 'g1f3'], ['Bc4', 'f1c4']]) { await says(p, 'Play ' + san); await move(p, m) }
    await says(p, 'Now play it from memory')
    assert.equal(await p.locator('.cell.blank').count(), 5)
    await move(p, 'd2d4')
    await says(p, 'not this line')
    await says(p, 'Your move')
    await move(p, 'e2e4'); await says(p, 'e4 is right'); await says(p, 'Your move')
    await move(p, 'g1f3'); await says(p, 'Nf3 is right'); await says(p, 'Your move')
    await move(p, 'f1c4'); await says(p, 'Finished with 1 slip'); await says(p, 'tomorrow')
    await p.keyboard.press('Enter')
    await p.getByText('0 of 1 clean').waitFor()
    await go(p, 'progress')
    await p.locator('.rows a', { hasText: 'Italian Game' }).waitFor()
    await p.reload()
    await p.locator('.rows a', { hasText: 'Italian Game' }).waitFor()
  }),
  scenario('black side, hint shows the move', desktop, async (p) => {
    await go(p, `practice?set=${encodeURIComponent('l:e4 c6')}&side=black`)
    await p.getByRole('button', { name: 'I know this, test me' }).click()
    await says(p, 'Your move')
    await p.getByRole('button', { name: 'Hint' }).click()
    await p.keyboard.press('h')
    await says(p, 'Play c6')
    await move(p, 'c7c6', 'black')
    await says(p, 'Finished with 1 slip')
  }),
  scenario('library search and opening page', desktop, async (p) => {
    await go(p, '')
    assert.ok(await p.locator('.card').count() > 80)
    await p.fill('#q', 'najdorf')
    await p.getByRole('heading', { name: '1 opening' }).waitFor()
    await p.locator('.card').click()
    await p.getByRole('heading', { name: 'Sicilian Defense', level: 1 }).waitFor()
    await p.fill('#lineq', 'najdorf')
    await p.locator('.line').first().click()
    assert.match(await p.locator('.sheet h2').innerText(), /Najdorf/)
    await p.getByRole('link', { name: 'Start practice' }).click()
    await p.getByText('Line 1 of 10').waitFor()
  }),
  scenario('in-app links, back button and titles', desktop, async (p) => {
    await go(p, '')
    await p.evaluate(() => { window.alive = true })
    await p.locator('.card', { hasText: 'Sicilian Defense' }).first().click()
    await p.locator('.lines h2 a', { hasText: 'Najdorf Variation' }).click()
    await p.getByRole('heading', { name: 'Sicilian Defense: Najdorf Variation', level: 1 }).waitFor()
    assert.equal(new URL(p.url()).pathname, '/openings/sicilian-defense/najdorf-variation')
    assert.match(await p.title(), /Najdorf/)
    await p.goBack()
    await p.getByRole('heading', { name: 'Sicilian Defense', level: 1, exact: true }).waitFor()
    assert.ok(await p.evaluate(() => window.alive), 'a link reloaded the page')
  }),
  scenario('explorer: play, save, paste, remove', desktop, async (p) => {
    await go(p, 'explorer')
    await move(p, 'e2e4')
    await p.locator('.reply', { hasText: 'c5' }).first().click()
    await p.getByRole('heading', { name: 'Sicilian Defense', level: 1 }).waitFor()
    await p.keyboard.press('ArrowLeft')
    assert.equal(await p.locator('.cell.now').innerText(), 'e4')
    await p.locator('summary').click()
    await p.fill('#pgn', 'rubbish'); await p.getByRole('button', { name: 'Load moves' }).click()
    await p.getByRole('alert').waitFor()
    await p.fill('#pgn', '1. e4 e5 2. Ke2 Ke7'); await p.getByRole('button', { name: 'Load moves' }).click()
    await p.locator('.cell.now', { hasText: 'Ke7' }).waitFor()
    await p.fill('#linename', 'Double Bongcloud'); await p.getByRole('button', { name: 'Save to your lines' }).click()
    await p.getByRole('link', { name: 'Practise this line' }).waitFor()
    await go(p, ''); await p.getByRole('heading', { name: 'Double Bongcloud' }).click()
    await p.getByRole('button', { name: 'Remove from your lines' }).click()
    await p.locator('#linename').waitFor()
  }),
  scenario('drag, skip setting and due queue', desktop, async (p) => {
    const cards = { 'white:e4 e5 Nf3 Nc6 Bb5': { box: 1, due: 1, reps: 1, slips: 0, last: 1 } }
    await p.addInitScript((c) => localStorage.getItem('openings-trainer') ?? localStorage.setItem('openings-trainer', JSON.stringify({ cards: c, settings: { skip: true } })), cards)
    await go(p, 'practice?set=due')
    for (const [from, to, san] of [['e2', 'e4', 'e4'], ['g1', 'f3', 'Nf3'], ['f1', 'b5', 'Bb5']]) {
      await says(p, 'Your move')
      const b = await p.locator('cg-board').boundingBox()
      const at = (sq) => [b.x + (sq.charCodeAt(0) - 96.5) * b.width / 8, b.y + (8.5 - sq[1]) * b.height / 8]
      await p.mouse.move(...at(from)); await p.mouse.down(); await p.mouse.move(...at(to), { steps: 8 }); await p.mouse.up()
      if (san !== 'Bb5') await says(p, san + ' is right')
    }
    await says(p, 'Clean run'); await says(p, 'in 3 days')
    await p.getByRole('button', { name: 'Finish' }).click()
    await p.getByText('1 of 1 clean').waitFor()
    await go(p, 'practice?set=' + encodeURIComponent('f:sicilian-defense'))
    await says(p, 'Your move').catch(() => says(p, 'Play '))
    assert.ok((await p.locator('.cell.now').innerText()).length > 0)
    assert.notEqual(await p.locator('.cell.now').innerText(), 'e4')
  }),
  scenario('quiz runs to the end', desktop, async (p) => {
    await go(p, 'name-the-opening')
    for (let i = 0; i < 40; i++) {
      await p.keyboard.press('1')
      await p.locator('.coach').waitFor()
      if (await p.getByRole('button', { name: 'Play again' }).count()) break
      await p.keyboard.press('Enter')
      await p.locator('.coach').waitFor({ state: 'detached' })
    }
    await p.getByRole('button', { name: 'Play again' }).click()
    await p.getByRole('heading', { name: 'Name this opening' }).waitFor()
  }),
  ...[[1440, 900], [1024, 700], [720, 900], [375, 740]].map(([width, height]) =>
    scenario(`layout fits at ${width}px`, { width, height }, async (p) => {
      for (const h of ['', 'openings/ruy-lopez', 'openings/sicilian-defense/najdorf-variation', 'practice', 'explorer', 'name-the-opening', 'progress', 'openings/nope', 'practice?set=due']) {
        await go(p, h)
        await p.locator('main > *').first().waitFor()
        await p.waitForTimeout(150)
        const r = await p.evaluate(() => {
          const b = document.querySelector('.stage .board')?.getBoundingClientRect()
          const clipped = [...document.querySelectorAll('h1,h2,h3,.btn,.seg button')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent)
          return { inner: document.querySelector('.stage cg-board')?.getBoundingClientRect().width, nav: (() => { const n = document.querySelector('nav'); return n.scrollWidth - n.clientWidth })(), over: document.documentElement.scrollWidth - innerWidth, board: b && [b.width, b.height, b.bottom], pieces: document.querySelectorAll('.stage piece').length, clipped }
        })
        assert.ok(r.over <= 0, `${h} scrolls sideways by ${r.over}`)
        assert.ok(r.nav <= 0, `${h} menu is cut off by ${r.nav}`)
        assert.deepEqual(r.clipped, [], h)
        if (r.board) {
          assert.ok(Math.abs(r.board[0] - r.board[1]) < 1 && r.board[0] > 250, `${h} board ${r.board}`)
          assert.ok(r.board[2] <= height, `${h} board ends at ${r.board[2]} of ${height}`)
          assert.ok(r.pieces > 10, h)
          assert.ok(Math.abs(r.inner - r.board[0]) < 0.5, `${h} squares ${r.inner} do not fill the frame ${r.board[0]}`)
        }
      }
    })),
])
await browser.close()
await server.close()
process.exit(failures.length ? 1 : 0)
