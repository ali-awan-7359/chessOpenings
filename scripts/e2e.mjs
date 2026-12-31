// Drives the built app in headless Chromium. Run `npm run build` first.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { port: 4179, strictPort: false }, logLevel: 'error' })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium' })

const failures = []
const only = process.argv[2] && new RegExp(process.argv[2])
async function scenario(name, size, fn) {
  if (only && !only.test(name)) return
  const ctx = await browser.newContext({ viewport: size, reducedMotion: /readable|layout/.test(name) ? 'reduce' : 'no-preference' })
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  // Without a graphics card, Chromium remarks on its own software drawing.
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall due to ReadPixels|software WebGL/.test(m.text()) && errors.push(m.text()))
  try { await fn(page); assert.deepEqual(errors, []); console.log('ok   ' + name) }
  catch (e) { failures.push(name); console.log(`FAIL ${name}\n${e.stack}\n${await page.locator('main').innerText({ timeout: 1000 }).then((t) => t.slice(0, 400), () => '')}\n${errors.join('\n')}`) }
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
/** Visible text that is too faint against what is behind it (WCAG AA). */
const faint = (page) => page.evaluate(() => {
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  const rgba = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data] }
  const lum = (c) => { const [r, g, b] = c.map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const bad = new Set()
  for (const e of document.querySelectorAll('nav *, main *, #themes *')) {
    const text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join('').trim()
    if (!text || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest('.board, .sr, :disabled, .mini')) continue
    let bg, x = e
    for (; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none') break; if (rgba(s.backgroundColor)[3] === 255) { bg = rgba(s.backgroundColor); break } }
    if (!bg) continue
    const s = getComputedStyle(e), [a, b] = [lum(rgba(s.color).slice(0, 3)), lum(bg.slice(0, 3))].sort((m, n) => n - m)
    const ratio = (a + 0.05) / (b + 0.05), size = parseFloat(s.fontSize), big = size >= 24 || (size >= 18.66 && s.fontWeight >= 700)
    if (ratio < (big ? 3 : 4.5)) bad.add(`${e.tagName}.${e.className} "${text.slice(0, 24)}" ${ratio.toFixed(2)}`)
  }
  return [...bad]
})
const book = JSON.parse(readFileSync('src/data/openings.json', 'utf8')), more = JSON.parse(readFileSync('src/data/lines.json', 'utf8')).lines
/** Plays my side of a line in practice, from move `ply` to its end. */
async function finish(page, id, ply, side = 'white') {
  const board = new Chess(), full = [id, more[book.findIndex((r) => r[2] === id)][0]].join(' ').split(' ').map((san) => board.move(san))
  assert.ok(full.length >= 20, `${id} is only ${full.length} long`)
  for (let i = ply; i < full.length; i += 2) {
    if (i) await page.locator('.cell.now', { hasText: new RegExp(`^${full[i - 1].san.replace('+', '\\+')}$`) }).waitFor()
    await page.locator('.coach strong', { hasText: /^(Your move|Play )/ }).waitFor()
    await move(page, full[i].lan, side)
  }
}
const says = (page, text) => page.locator('.coach', { hasText: text }).waitFor()
const line = encodeURIComponent('l:e4 e5 Nf3 Nc6 Bc4')
const twoPuzzles = [
  ['t1', '6k1/5ppp/8/8/8/8/r4PPP/1R4K1 b - - 0 1', 'a2a7 b1b8', 1400, [0]],
  ['t2', 'r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 0 1', 'c8g4 f3f7', 1420, [0]],
]
const desktop = { width: 1440, height: 900 }

await Promise.all([
  scenario('learn, then recall with a slip, then save', desktop, async (p) => {
    await go(p, `practice?set=${line}&side=white`)
    for (const [san, m] of [['e4', 'e2e4'], ['Nf3', 'g1f3'], ['Bc4', 'f1c4']]) { await says(p, 'Play ' + san); await move(p, m) }
    await finish(p, 'e4 e5 Nf3 Nc6 Bc4', 6)
    await says(p, 'Now play it from memory')
    assert.ok(await p.locator('.cell.blank').count() >= 20)
    await move(p, 'd2d4')
    await says(p, 'not this line')
    await says(p, 'Your move')
    await move(p, 'e2e4'); await says(p, 'e4 is right'); await says(p, 'Your move')
    await move(p, 'g1f3'); await says(p, 'Nf3 is right'); await says(p, 'Your move')
    await finish(p, 'e4 e5 Nf3 Nc6 Bc4', 4); await says(p, 'Finished with 1 slip'); await says(p, 'tomorrow')
    await p.keyboard.press('Enter')
    await p.getByText('0 of 1 clean').waitFor()
    await go(p, 'progress')
    await p.locator('.rows a', { hasText: 'Italian Game' }).waitFor()
    await p.reload()
    await p.locator('.rows a', { hasText: 'Italian Game' }).waitFor()
  }),
  scenario('black side, hint shows the move', desktop, async (p) => {
    await go(p, `practice?set=${encodeURIComponent('l:e4 c6')}&side=black`)
    await p.getByRole('button', { name: 'Test me' }).click()
    await says(p, 'Your move')
    await p.getByRole('button', { name: 'Hint' }).click()
    await p.keyboard.press('h')
    await says(p, 'Play c6')
    await finish(p, 'e4 c6', 1, 'black')
    await says(p, 'Finished with 1 slip')
  }),
  scenario('library search and opening page', desktop, async (p) => {
    await go(p, '')
    assert.ok(await p.locator('.card').count() > 80)
    await p.fill('#q', 'najdorf')
    await p.getByRole('heading', { name: '1 opening' }).waitFor()
    await p.locator('.card').click()
    await p.getByRole('heading', { name: 'Sicilian Defense', level: 1 }).waitFor()
    assert.ok(!(await p.locator('#lineq').isVisible()), 'the long list should start closed')
    await p.locator('.known .line', { hasText: 'Najdorf' }).click()
    assert.ok(await p.locator('.cell').filter({ hasText: /\S/ }).count() >= 20, 'a famous line should run for ten moves')
    await p.locator('.every summary').click()
    await p.fill('#lineq', 'najdorf')
    await p.locator('.every .line').first().click()
    assert.match(await p.locator('.sheet h2').innerText(), /Najdorf/)
    await p.getByRole('link', { name: 'Start practice' }).click()
    await p.getByText('Line 1 of 10').first().waitFor()
  }),
  scenario('in-app links, back button and titles', desktop, async (p) => {
    await go(p, '')
    await p.evaluate(() => { window.alive = true })
    await p.locator('.card', { hasText: 'Sicilian Defense' }).first().click()
    await p.locator('.every summary').click()
    await p.locator('.lines h3 a', { hasText: 'Najdorf Variation' }).click()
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
      await says(p, san + ' is right')
    }
    await finish(p, 'e4 e5 Nf3 Nc6 Bb5', 6)
    await says(p, 'Clean run'); await says(p, 'in 3 days')
    await p.getByRole('button', { name: 'Finish' }).click()
    await p.getByText('1 of 1 clean').waitFor()
    await go(p, 'practice?set=' + encodeURIComponent('f:sicilian-defense'))
    await says(p, 'Your move').catch(() => says(p, 'Play '))
    assert.ok((await p.locator('.cell.now').innerText()).length > 0)
    assert.notEqual(await p.locator('.cell.now').innerText(), 'e4')
  }),
  scenario('step buttons: watch, go back, skip', desktop, async (p) => {
    await go(p, `practice?set=${line}&side=white`)
    await says(p, 'Play e4')
    await p.getByRole('button', { name: 'Forward', exact: true }).click()
    await says(p, 'Play Nf3')
    await p.getByRole('button', { name: 'Back', exact: true }).click()
    await says(p, 'Play e4')
    await p.getByRole('button', { name: 'Auto-play' }).click()
    await p.locator('.coach', { hasText: 'Now play it from memory' }).waitFor({ timeout: 25000 })
    await p.keyboard.press('ArrowRight')
    await says(p, 'Counted as a slip')
    await p.getByRole('button', { name: 'Skip line' }).click()
    await p.getByText('All skipped').waitFor()
    await go(p, 'openings/ruy-lopez')
    await p.locator('.deep .chip', { hasText: 'Marshall' }).click()
    await p.locator('.note', { hasText: 'lasting pressure' }).waitFor()
    await p.getByRole('button', { name: 'To the start' }).click()
    await p.getByRole('button', { name: 'Auto-play' }).click()
    await p.locator('.cell.now', { hasText: 'Nf3' }).waitFor()
    await p.getByRole('link', { name: 'Practise these' }).click()
    await p.getByText('Line 1 of 5').first().waitFor()
  }),
  scenario('play the computer', desktop, async (p) => {
    await go(p, 'play?opening=ruy-lopez&side=black')
    await p.getByRole('button', { name: 'Benji', exact: true }).click()
    await p.getByRole('button', { name: '10 min' }).click()
    await p.getByRole('button', { name: 'Play Benji' }).click()
    await says(p, 'Your move')
    // h5 leaves the book, so the reply comes from Stockfish.
    await move(p, 'h7h5', 'black')
    await p.locator('.cell').nth(6).filter({ hasText: /\w/ }).waitFor({ timeout: 25000 })
    await says(p, 'Your move')
    await p.getByRole('button', { name: 'Hint' }).click()
    await p.locator('.cg-shapes line, .cg-shapes path').first().waitFor({ state: 'attached' })
    await p.getByRole('button', { name: 'Take back' }).click()
    assert.equal(await p.locator('.cell.now').innerText(), 'Bb5')
    await p.reload()
    await says(p, 'Your move')
    await move(p, 'a7a6', 'black')
    await p.locator('.cell').nth(6).filter({ hasText: /\w/ }).waitFor({ timeout: 25000 })
    await p.getByRole('button', { name: 'Resign' }).click()
    await p.getByRole('button', { name: 'Yes, resign' }).click()
    await p.locator('.ending', { hasText: 'You lost' }).waitFor()
    await p.locator('.ending').getByRole('button', { name: 'Export PGN' }).click()
    assert.match(await p.getByLabel('PGN', { exact: true }).inputValue(), /\[White "Benji"\]\n\[Black "You"\]\n\[Result "1-0"\]\n\[ECO "C\d\d"\][^]*1\. e4 e5 2\. Nf3 Nc6 3\. Bb5 .* 1-0\n$/)
    await p.keyboard.press('Escape'); await p.locator('.pgn').waitFor({ state: 'detached' })
    await p.getByRole('link', { name: 'New game' }).click()
    await p.locator('.games', { hasText: 'against Benji' }).waitFor()
  }),
  scenario('export earlier games as PGN', { width: 390, height: 844 }, async (p) => {
    const games = Array.from({ length: 34 }, (_, i) => ({ id: 'g' + i, moves: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#', me: 'white', white: 'You', black: 'Pip', outcome: { winner: 'white', reason: 'checkmate' }, date: Date.UTC(2026, 10, 20, 12) - i * 864e5 }))
    await p.addInitScript((g) => localStorage.setItem('openings-history', JSON.stringify(g)), games)
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    const saved = async (click) => { const [d] = await Promise.all([p.waitForEvent('download'), click()]); return [d.suggestedFilename(), readFileSync(await d.path(), 'utf8')] }
    await go(p, 'play')
    await p.locator('.games').getByRole('button', { name: 'Export PGN' }).first().click()
    const [name, one] = await saved(() => p.getByRole('button', { name: 'Download' }).click())
    assert.equal(name, 'chess-2026-11-20-you-vs-pip.pgn')
    assert.match(one, /\[Date "2026\.11\.20"\][^]*4\. Qxf7# 1-0\n$/)
    await p.getByRole('button', { name: 'Copy PGN' }).click(); await p.getByText('Copied').waitFor()
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), one)
    await p.getByRole('button', { name: 'Close' }).click()
    await go(p, 'review')
    assert.equal(await p.locator('.games li').count(), 30)
    const [, all] = await saved(() => p.getByRole('button', { name: 'Download all 34' }).click())
    assert.equal(all.match(/^\[Event /gm).length, 34)
    await p.getByRole('button', { name: 'Show all 34' }).click()
    assert.equal(await p.locator('.games li').count(), 34)
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
    await p.locator('.games a').first().click()
    await p.getByRole('button', { name: 'Export PGN' }).click()
    assert.equal(await p.getByLabel('PGN', { exact: true }).inputValue(), one)
  }),
  scenario('same device: promotion and mate', desktop, async (p) => {
    await go(p, 'play')
    await p.getByRole('button', { name: 'Same device' }).click()
    await p.getByRole('button', { name: 'Start game' }).click()
    for (const m of ['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6b7', 'h7h6', 'b7a8']) { const n = await p.locator('button.cell').count(); await move(p, m); if (m !== 'b7a8') await p.waitForFunction((k) => document.querySelectorAll('button.cell').length > k, n) }
    await p.getByRole('button', { name: 'knight' }).click()
    await p.locator('.cell.now', { hasText: 'bxa8=N' }).waitFor()
  }),
  scenario('explorer engine check', desktop, async (p) => {
    await go(p, 'explorer?m=e4+e5+Ke2')
    await p.getByRole('button', { name: 'Ask Stockfish' }).click()
    await p.locator('.eval', { hasText: /Black is/ }).waitFor({ timeout: 25000 })
  }),
  scenario('two friends: invite, moves, reload, draw, rematch', desktop, async (host) => {
    const other = await browser.newContext({ viewport: { width: 390, height: 844 } })
    try {
      const guest = await other.newPage()
      for (const x of [host, guest]) x.setDefaultTimeout(25000)
      await go(host, 'play')
      await host.getByRole('button', { name: 'A friend' }).click()
      await host.getByRole('button', { name: 'White', exact: true }).click()
      await host.getByRole('button', { name: '5 min', exact: true }).click()
      await host.getByRole('button', { name: 'Create a game link' }).click()
      await guest.goto(await host.locator('#invite').inputValue())
      await says(host, 'Your move'); await says(guest, 'Your friend’s move')
      await move(host, 'e2e4'); await says(guest, 'Your move')
      await move(guest, 'c7c5', 'black'); await says(host, 'Your move')
      assert.equal(await host.locator('h1').innerText(), 'Sicilian Defense')
      // Chat: open beside the board on a computer, behind a button on a phone.
      await host.getByLabel('Message', { exact: true }).fill('Hello <b>you</b>'); await host.keyboard.press('Enter')
      await guest.getByRole('button', { name: 'Chat, 1 new' }).click()
      await guest.locator('.log p', { hasText: 'Hello <b>you</b>' }).waitFor()
      await guest.getByRole('button', { name: 'Nice move' }).click()
      await host.locator('.log p:not(.mine)', { hasText: 'Nice move' }).waitFor()
      const sheet = await guest.locator('.chat').boundingBox()
      assert.ok(sheet.y >= 0 && sheet.x === 0 && sheet.width === 390 && sheet.y + sheet.height < 500, JSON.stringify(sheet))
      await guest.waitForTimeout(300) // the button's colours fade in
      for (const x of [host, guest]) assert.deepEqual(await faint(x), [])
      await guest.getByRole('button', { name: 'Close chat' }).click()
      await guest.reload()
      await guest.locator('.strip-moves [aria-current]', { hasText: 'c5' }).waitFor()
      await says(guest, 'Your friend’s move'); await says(host, 'Your move')
      // The reload kept the chat, and nothing was delivered twice.
      await guest.getByRole('button', { name: 'Chat' }).click()
      assert.equal(await guest.locator('.log p').count(), 2); assert.equal(await host.locator('.log p').count(), 2)
      await guest.getByRole('button', { name: 'Close chat' }).click()
      await move(host, 'g1f3'); await says(guest, 'Your move')
      await host.getByRole('button', { name: 'Offer draw' }).click()
      await guest.getByRole('button', { name: 'Accept' }).click()
      for (const x of [host, guest]) await x.locator('.ending', { hasText: 'agreement' }).waitFor()
      await guest.getByRole('button', { name: 'Rematch' }).click()
      await host.getByRole('button', { name: 'Accept rematch' }).click()
      await says(guest, 'Your move'); await says(host, 'Your friend’s move')
      const third = await (await browser.newContext()).newPage()
      await third.goto(host.url())
      await third.getByText('This game is full').waitFor({ timeout: 25000 })
      await third.context().close()
    } finally { await other.close() }
  }),
  scenario('two friends: no clock, move at once', desktop, async (host) => {
    const other = await browser.newContext()
    try {
      const guest = await other.newPage()
      for (const x of [host, guest]) x.setDefaultTimeout(25000)
      await go(host, 'play')
      await host.getByRole('button', { name: 'A friend' }).click()
      await host.getByRole('button', { name: 'White', exact: true }).click()
      await host.getByRole('button', { name: 'Create a game link' }).click()
      await guest.goto(await host.locator('#invite').inputValue())
      await says(host, 'Your move')
      await move(host, 'e2e4'); await says(guest, 'Your move')
      await move(guest, 'c7c5', 'black'); await says(host, 'Your move')
    } finally { await other.close() }
  }),
  // Two networks that refuse a direct link, as on much mobile data: everything has to go through the relay.
  scenario('two friends: no direct link', desktop, async (host) => {
    const other = await browser.newContext({ viewport: { width: 390, height: 844 } })
    try {
      const guest = await other.newPage()
      for (const x of [host, guest]) {
        x.setDefaultTimeout(30000)
        await x.addInitScript(() => { const R = RTCPeerConnection; window.RTCPeerConnection = class extends R { constructor(c) { super({ ...c, iceTransportPolicy: 'relay' }) } } })
      }
      await go(host, 'play')
      await host.getByRole('button', { name: 'A friend' }).click()
      await host.getByRole('button', { name: 'White', exact: true }).click()
      await host.getByRole('button', { name: 'Create a game link' }).click()
      await guest.goto(await host.locator('#invite').inputValue())
      await says(host, 'Your move'); await says(guest, 'Your friend’s move')
      await move(host, 'e2e4'); await says(guest, 'Your move')
      await move(guest, 'c7c5', 'black'); await says(host, 'Your move')
      await host.getByLabel('Message', { exact: true }).fill('Hello'); await host.keyboard.press('Enter')
      await guest.getByRole('button', { name: 'Chat, 1 new' }).waitFor()
      await guest.reload()
      await says(guest, 'Your friend’s move'); await says(host, 'Your move')
      await move(host, 'g1f3'); await says(guest, 'Your move')
      await host.reload()
      await says(host, 'Your friend’s move'); await says(guest, 'Your move')
      await move(guest, 'd7d6', 'black'); await says(host, 'Your move')
    } finally { await other.close() }
  }),
  scenario('review: grades, best move, try again', desktop, async (p) => {
    p.setDefaultTimeout(30000)
    await go(p, 'review')
    await p.fill('#pgn', '[White "Ann"]\n[Black "Bob"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0')
    await p.getByRole('button', { name: 'Review this game' }).click()
    await p.locator('.tally .elo').waitFor()
    await p.getByRole('button', { name: 'Next mistake' }).click()
    await p.locator('.verdict', { hasText: 'Nf6: blunder' }).waitFor()
    await p.locator('.verdict', { hasText: 'mate in 1' }).waitFor()
    await p.getByRole('button', { name: 'Try again' }).click()
    await move(p, 'a7a6'); await says(p, 'a6 is not it')
    await move(p, 'g7g6'); await says(p, 'g6 works')
    await p.keyboard.press('ArrowDown')
    await p.locator('.verdict', { hasText: 'Checkmate' }).waitFor()
    await p.reload(); await p.locator('.tally', { hasText: 'Ann' }).waitFor()
  }),
  scenario('review: estimated Elo for a full game, and a brilliant move', desktop, async (p) => {
    p.setDefaultTimeout(60000)
    await go(p, 'review')
    await p.fill('#pgn', '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0')
    await p.getByRole('button', { name: 'Review this game' }).click()
    await p.locator('.tally .elo').waitFor()
    const elo = await p.locator('.tally .elo td').allInnerTexts()
    assert.ok(elo.length === 2 && elo.every((t) => /^\d{3,4}$/.test(t)) && Number(elo[0]) >= 1250 && Number(elo[0]) - Number(elo[1]) >= 300, JSON.stringify(elo))
    assert.match(await p.locator('.tally .acc').first().innerText(), /\d\d\.\d%\s+\d\d\.\d%/)
    console.log('     Opera game', elo.map((t) => t.replace(/\s+/g, ' ')).join(' | '), await p.locator('.cell').evaluateAll((l) => l.filter((c) => c.querySelector('[aria-label=Brilliant]')).map((c) => c.textContent)))
  }),
  scenario('phone game: fills the screen, queues a move', { width: 390, height: 664 }, async (p) => {
    await go(p, 'play?side=white')
    await p.getByRole('button', { name: 'Otis', exact: true }).click()
    await p.locator('#opening').scrollIntoViewIfNeeded()
    await p.getByRole('button', { name: 'Play Otis' }).click()
    await says(p, 'Your move')
    const box = () => p.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); return { y: scrollY, h: innerHeight, page: document.documentElement.scrollHeight, top: q('cg-board').top, w: q('cg-board').width, coach: q('.strip-moves').bottom, tools: [q('.tools').top, q('.tools').bottom] } })
    const a = await box()
    assert.equal(a.y, 0); assert.ok(a.top >= 0 && a.w >= 340 && a.coach <= a.tools[0] && a.tools[1] <= a.h, JSON.stringify(a))
    await move(p, 'e2e4')
    await move(p, 'g1f3')
    await p.waitForFunction(() => document.querySelectorAll('.strip-moves button').length >= 3)
    assert.equal(await p.locator('.strip-moves button').nth(2).innerText(), 'Nf3')
    const b = await box(); assert.equal(b.top, a.top); assert.equal(b.w, a.w)
  }),
  // Known puzzles stand in for the files, so the test knows the answers.
  scenario('puzzles: miss, solve, level up, promotion', desktop, async (p) => {
    p.setDefaultTimeout(15000)
    await p.route('**/puzzles/*.json', (r) => r.fulfill({ json: twoPuzzles }))
    await go(p, 'puzzles')
    await p.locator('.path3d[data-state=ready] canvas').waitFor()
    await p.getByRole('button', { name: 'Club player' }).click()
    await p.getByRole('link', { name: 'Start climbing' }).click()
    const solve = async () => { // whichever of the two came up
      await says(p, 'Your turn')
      const long = await p.locator('cg-board piece').count() > 12
      return long
    }
    const right = async (long) => { if (!long) return move(p, 'b1b8'); await move(p, 'f3f7') }
    let long = await solve()
    await move(p, long ? 'e1d1' : 'g1f1'); await says(p, 'is not it')
    await right(long); await says(p, 'Missed')
    await p.locator('.gain', { hasText: 'rating' }).waitFor()
    assert.match(await p.locator('.focus-top .meta').innerText(), /Rating 14\d\d/)
    await p.getByRole('button', { name: 'Next puzzle' }).click()
    long = await solve(); await right(long); await says(p, 'First try')
    await p.locator('.gain', { hasText: 'points' }).waitFor()
    await p.waitForFunction(() => Number(document.querySelector('.scene').dataset.at) > 0.2)
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('openings-trainer')).puzzles)
    assert.ok(saved.tried === 2 && saved.solved === 1 && saved.missed.length === 1 && saved.points >= 10, JSON.stringify(saved))
    // One puzzle short of the second land: solving it turns the pawn into a knight.
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('openings-trainer')); s.puzzles.points = 724; localStorage.setItem('openings-trainer', JSON.stringify(s)) })
    await go(p, 'puzzles/solve')
    await p.locator('.path3d[data-state=ready] canvas').waitFor()
    await right(await solve())
    await p.locator('.gain strong', { hasText: 'You are a knight now' }).waitFor()
    await p.waitForFunction(() => Number(document.querySelector('.scene').dataset.at) >= 10)
    assert.deepEqual(await faint(p), [])
    await p.evaluate((row) => { const s = JSON.parse(localStorage.getItem('openings-trainer')); s.puzzles.missed = [row]; localStorage.setItem('openings-trainer', JSON.stringify(s)) }, twoPuzzles[0])
    await go(p, 'puzzles/solve?set=missed'); await right(await solve()); await says(p, 'Solved')
    await p.getByRole('button', { name: 'Next puzzle' }).click(); await p.getByText('Nothing left to try again').waitFor()
  }),
  scenario('puzzles: hint, solution, daily and a theme', { width: 390, height: 844 }, async (p) => {
    p.setDefaultTimeout(15000)
    await go(p, 'puzzles/mate-in-2')
    await says(p, /Your turn/)
    await p.getByRole('button', { name: 'Hint' }).click(); await says(p, 'Move this piece')
    await p.getByRole('button', { name: 'Show move' }).click(); await says(p, 'Play ')
    await p.getByRole('button', { name: 'Solution' }).click(); await says(p, 'Missed')
    await p.locator('.tags a', { hasText: 'Mate in 2' }).waitFor()
    await p.keyboard.press('ArrowLeft'); assert.ok(await p.getByRole('button', { name: 'Forward' }).isEnabled())
    await go(p, 'puzzles/daily'); await says(p, /Your turn/)
    await go(p, 'puzzles/solve?opening=sicilian-defense'); await says(p, /Your turn/)
    await p.getByRole('heading', { name: 'Sicilian Defense' }).waitFor()
  }),
  scenario('puzzle rush: score, three strikes, best saved', desktop, async (p) => {
    p.setDefaultTimeout(15000)
    await p.route('**/puzzles/*.json', (r) => r.fulfill({ json: twoPuzzles.slice(0, 1) }))
    await go(p, 'puzzles/rush')
    await p.getByRole('button', { name: '3 minutes' }).click()
    await p.locator('.rush-bar time', { hasText: '2:5' }).waitFor()
    // The same puzzle every time here, so wait for the board to be reset.
    for (const [m, n] of [['b1b8', 1], ['g1f1', 2], ['g1f1', 3], ['g1f1', 4]]) { await says(p, 'Your turn'); await move(p, m); if (n < 4) { await p.locator('.marks li').nth(n - 1).waitFor(); await p.locator('.coach', { hasText: 'Your turn' }).waitFor({ state: 'detached' }) } }
    await p.getByRole('heading', { name: '1 solved' }).waitFor()
    await p.getByText('A new best for 3 minutes!').waitFor()
    await p.locator('.marks button').nth(1).click(); await p.getByRole('heading', { name: 'Look again' }).waitFor()
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('openings-trainer')).puzzles.rush.three), 1)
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
  scenario('themes: pick one, keep it after a reload', desktop, async (p) => {
    const ground = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor)
    await go(p, '')
    const before = await ground()
    assert.equal(before, 'rgb(38, 36, 33)', 'new visitors get Charcoal')
    await p.locator('nav').getByRole('button', { name: 'Theme' }).click()
    await p.getByRole('button', { name: 'Midnight' }).click()
    assert.notEqual(await ground(), before)
    assert.equal(await p.locator('.app').getAttribute('data-board'), 'slate')
    await p.keyboard.press('Escape')
    await p.locator('#themes').waitFor({ state: 'hidden' })
    const picked = await ground()
    await p.reload({ waitUntil: 'commit' })
    await p.locator('html[data-theme=midnight]').waitFor()
    await p.locator('html[data-ready]').waitFor()
    assert.equal(await ground(), picked)
    await p.setViewportSize({ width: 390, height: 664 })
    const [pick, art] = [await p.locator('.theme-top').boundingBox(), await p.locator('.hero-board').boundingBox()]
    assert.ok(art.x + art.width <= pick.x, 'the theme button covers the board')
    await p.locator('.theme-top').click()
    await p.getByRole('button', { name: 'Daylight' }).click()
    assert.notEqual(await ground(), picked)
  }),
  ...['green', 'charcoal', 'midnight', 'rosewood', 'daylight'].map((theme) =>
    scenario(`themes: ${theme} is readable`, { width: 1200, height: 800 }, async (p) => {
      await p.addInitScript((t) => localStorage.setItem('openings-trainer', JSON.stringify({ cards: {}, settings: { theme: t } })), theme)
      p.setDefaultTimeout(15000)
      const found = []
      const look = async (where) => { await p.waitForTimeout(350); found.push(...(await faint(p)).map((x) => `${where}: ${x}`)) }
      for (const h of ['', 'openings/ruy-lopez', 'practice', 'explorer?m=e4+e5+Nf3', 'progress', 'play', 'review']) { await go(p, h); await look(h) }
      await go(p, 'puzzles'); await p.locator('.path3d[data-state=ready]').waitFor(); await look('puzzles')
      await go(p, 'puzzles/solve'); await says(p, 'Your turn'); await p.getByRole('button', { name: 'Solution' }).click(); await says(p, 'Missed'); await look('puzzle')
      await go(p, 'name-the-opening'); await p.keyboard.press('1'); await look('quiz')
      await go(p, 'review?m=e4+e5+Nf3+f6+Nxe5+fxe5+Qh5%2B&me=black'); await p.locator('.tally').waitFor({ timeout: 40000 }); await look('review')
      await go(p, 'play'); await p.getByRole('button', { name: 'Bruno', exact: true }).click(); await p.getByRole('button', { name: '10 min' }).click(); await p.getByRole('button', { name: 'White', exact: true }).click(); await p.getByRole('button', { name: 'Play Bruno' }).click(); await p.locator('.focus').waitFor()
      await move(p, 'e2e4'); await p.locator('.cell', { hasText: 'e4' }).waitFor(); await look('game')
      await p.getByRole('button', { name: 'Resign' }).click(); await look('resign'); await p.getByRole('button', { name: 'Yes, resign' }).click(); await look('ending')
      assert.deepEqual([...new Set(found)], [])
    })),
  ...[[1440, 900], [1280, 800], [1024, 700], [720, 900], [375, 667], [320, 568], [844, 390]].map(([width, height]) =>
    scenario(`layout fits at ${width}×${height}`, { width, height }, async (p) => {
      for (const h of ['', 'openings/ruy-lopez', 'openings/sicilian-defense/najdorf-variation', 'practice', 'explorer', 'name-the-opening', 'progress', 'openings/nope', 'practice?set=due', 'puzzles', 'puzzles/fork', 'puzzles/solve', 'puzzles/rush', 'puzzles/nope', 'play', 'review', 'review?m=e4+e5+Nf3+Nc6+Bb5+a6']) {
        await go(p, h)
        await p.locator('main > *').first().waitFor()
        await p.waitForTimeout(150)
        const r = await p.evaluate(() => {
          const b = document.querySelector('.stage .board')?.getBoundingClientRect()
          const clipped = [...document.querySelectorAll('h1,h2,h3,.btn,.seg button')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && getComputedStyle(e).textOverflow !== 'ellipsis').map((e) => e.textContent)
          return { inner: document.querySelector('.stage cg-board')?.getBoundingClientRect().width, nav: (() => { const n = document.querySelector('nav'); return n.scrollWidth - n.clientWidth })(), over: document.documentElement.scrollWidth - innerWidth, board: b && [b.width, b.height, b.bottom], pieces: document.querySelectorAll('.stage piece').length, clipped }
        })
        assert.ok(r.over <= 0, `${h} scrolls sideways by ${r.over}`)
        assert.ok(r.nav <= 0, `${h} menu is cut off by ${r.nav}`)
        assert.deepEqual(r.clipped, [], h)
        assert.equal(await p.locator('.opening .seg').evaluateAll((l) => l.filter((e) => e.children[0].offsetTop !== e.children[1].offsetTop).length), 0, `${h} side switch wraps`)
        if (r.board) {
          assert.ok(Math.abs(r.board[0] - r.board[1]) < 1 && r.board[0] > 230, `${h} board ${r.board}`)
          assert.ok(r.board[2] <= height, `${h} board ends at ${r.board[2]} of ${height}`)
          assert.ok(r.pieces > (h.startsWith('puzzles') ? 2 : 10), h)
          assert.ok(Math.abs(r.inner - r.board[0]) < 0.5, `${h} squares ${r.inner} do not fill the frame ${r.board[0]}`)
        }
      }
    })),
])
await browser.close()
await server.close()
process.exit(failures.length ? 1 : 0)
