import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.KNIGHTLINE_URL || 'http://127.0.0.1:4173'
const emailA = process.env.KNIGHTLINE_E2E_EMAIL_A
const emailB = process.env.KNIGHTLINE_E2E_EMAIL_B
const password = process.env.KNIGHTLINE_E2E_PASSWORD
const shotDir = process.env.KNIGHTLINE_E2E_SHOTS || ''

if (!emailA || !emailB || !password) {
  console.error('Set KNIGHTLINE_E2E_EMAIL_A, KNIGHTLINE_E2E_EMAIL_B, and KNIGHTLINE_E2E_PASSWORD')
  process.exit(1)
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/local/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

async function shot(page, name) {
  if (!shotDir) return
  await mkdir(shotDir, { recursive: true })
  await page.screenshot({ path: `${shotDir}/${name}.png`, fullPage: true })
}

async function openStageMenu(page) {
  const menu = page.getByRole('button', { name: 'Menu' })
  if (await menu.count()) await menu.click()
}

async function chooseFlat(page) {
  await openStageMenu(page)
  const board = page.getByRole('button', { name: 'Board' })
  if (!(await board.count())) return
  await board.click()
  await page.getByRole('button', { name: 'Flat board' }).click()
  await page.getByRole('button', { name: 'Close board settings' }).click()
}

async function openHome(page) {
  await page.goto(base, { waitUntil: 'networkidle' })
  await chooseFlat(page)
  await openStageMenu(page)
  const home = page.getByRole('button', { name: 'Home' })
  if (await home.count()) await home.click()
  await page.getByRole('tab', { name: 'Play Online' }).click()
}

async function signIn(page, email) {
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in' }).click()
  await page.getByText(`Signed in as ${email}`).waitFor({ timeout: 20000 })
  await page.getByRole('button', { name: 'Close account' }).click()
}

async function clickMove(page, from, to, san) {
  await page.getByText('Your move').waitFor({ timeout: 20000 })
  const board = page.locator('.board-flat')
  await board.locator(`[data-square="${from}"]`).click()
  await page.locator('.play-board').waitFor({ state: 'visible' })
  await page.waitForFunction(
    (square) => document.querySelector('.play-board')?.getAttribute('data-selected') === square,
    from,
    { timeout: 5000 },
  )
  await board.locator(`[data-square="${to}"]`).click()
  await page.getByText(san, { exact: true }).waitFor({ timeout: 15000 })
}

async function openOnline(page) {
  await openStageMenu(page)
  const home = page.getByRole('button', { name: 'Home' })
  if (await home.count()) await home.click()
  await page.getByRole('tab', { name: 'Play Online' }).click()
}

const white = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const black = await browser.newPage({ viewport: { width: 390, height: 844 } })
const watcher = await browser.newPage({ viewport: { width: 1280, height: 900 } })

const report = { code: null, errors: [] }

try {
  await openHome(white)
  await signIn(white, emailA)
  await white.getByLabel('Your name').fill('E2E White')
  await white.getByRole('button', { name: 'White', exact: true }).click()
  await white.getByRole('button', { name: 'Create game' }).click()
  const code = (await white.locator('.room-code').innerText({ timeout: 20000 })).trim()
  report.code = code
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error(`bad room code ${code}`)

  await openHome(black)
  await signIn(black, emailB)
  await black.getByLabel('Your name').fill('E2E Black')
  await black.getByLabel('Room code').fill(code)
  await black.getByRole('button', { name: 'Join' }).click()
  await black.getByText('waiting', { exact: false }).waitFor({ timeout: 5000 }).catch(() => undefined)
  await white.getByText('Your move', { exact: false }).waitFor({ timeout: 20000 })
  await chooseFlat(white)
  await chooseFlat(black)

  await openHome(watcher)
  await signIn(watcher, emailA)
  await watcher.getByText('Live games').waitFor()
  await watcher.getByRole('button', { name: new RegExp(code) }).waitFor({ timeout: 5000 }).catch(() => undefined)
  const liveText = await watcher.locator('section', { hasText: 'Live games' }).innerText()
  if (!liveText.includes('E2E White') || !liveText.includes('E2E Black')) {
    throw new Error(`live list missing the game: ${liveText}`)
  }
  await shot(watcher, 'live-games-laptop')

  const moves = [
    [white, 'f2', 'f3', 'f3'],
    [black, 'e7', 'e5', 'e5'],
    [white, 'g2', 'g4', 'g4'],
    [black, 'd8', 'h4', 'Qh4#'],
  ]
  for (const [page, from, to, san] of moves) {
    await clickMove(page, from, to, san)
  }
  await white.getByText('wins', { exact: false }).waitFor({ timeout: 20000 })
  await black.getByText('wins', { exact: false }).waitFor({ timeout: 20000 })

  await openOnline(white)
  await white.getByText('Game history').waitFor()
  const whiteHistory = white.locator('.history-games').getByRole('button', { name: /E2E Black/ }).first()
  await whiteHistory.waitFor({ timeout: 20000 })
  await shot(white, 'history-laptop')
  await whiteHistory.click()
  await openStageMenu(white)
  await white.getByRole('button', { name: 'Review' }).waitFor({ timeout: 15000 })
  await white.getByRole('button', { name: 'Review' }).click()
  await white.getByText('Game review').waitFor({ timeout: 20000 })
  const reviewText = await white.locator('body').innerText()
  if (!reviewText.includes('f3') || !reviewText.includes('Qh4#') || !reviewText.includes('E2E Black')) {
    throw new Error(`history review is missing the full game: ${reviewText}`)
  }
  await shot(white, 'history-review-laptop')

  await openOnline(black)
  await black.locator('.history-games').getByRole('button', { name: /E2E White/ }).first().waitFor({ timeout: 20000 })
  await shot(black, 'history-phone')

  await openOnline(watcher)
  await watcher.waitForTimeout(1500)
  const after = await watcher.locator('body').innerText()
  if (after.includes(code) && after.includes('Live games') && after.includes('E2E White vs E2E Black')) {
    throw new Error('finished game is still on the live list')
  }

  console.log(JSON.stringify({ ok: true, code }))
} catch (error) {
  report.errors.push(error instanceof Error ? error.message : String(error))
  await shot(white, 'e2e-white-failure').catch(() => undefined)
  await shot(black, 'e2e-black-failure').catch(() => undefined)
  await shot(watcher, 'e2e-watcher-failure').catch(() => undefined)
  report.watcher = await watcher.locator('body').innerText().catch(() => '')
  console.error(JSON.stringify(report))
  process.exitCode = 1
} finally {
  await browser.close()
  if (shotDir) await writeFile(`${shotDir}/e2e-report.json`, JSON.stringify(report, null, 2))
}
