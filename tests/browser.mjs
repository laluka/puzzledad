import assert from 'node:assert/strict'
import { chromium, firefox } from 'playwright'
import { generatePuzzle } from '../geometry.mjs'

const url = process.argv[2] || 'http://127.0.0.1:8000/'
const key = 'puzzledad/game/1'
const fixture = {
  photoId: 'garden', shape: 'classic', count: 24, seed: 42, pattern: 'repeating', cutVersion: 3,
  orientation: 'fixed', placements: [], order: Array.from({ length: 24 }, (_, i) => i),
  elapsed: 0, guide: true, frame: true, edges: false, paused: false, started: false,
}
const { pieces } = generatePuzzle({ width: 4, height: 3 }, fixture)
const near = (a, b, tolerance = 3) => assert.ok(Math.abs(a - b) < tolerance, a + ' differs from ' + b)

async function run(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(({ key, fixture }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture))
  }, { key, fixture })
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const ready = async () => {
    await page.waitForSelector('[data-piece]')
    await page.waitForFunction(() => {
      const canvas = document.querySelector('#table-image')
      return canvas?.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3]
    })
    await settle()
  }
  async function coords(id, dx = 0, dy = 0, actual = false) {
    return page.evaluate(({ id, x, y, actual }) => {
      const node = document.querySelector(actual ? '[data-piece="' + id + '"]' : '#board')
      const screen = new DOMPoint(x, y).matrixTransform(node.getScreenCTM())
      return [screen.x, screen.y]
    }, { id, x: pieces[id].x + dx, y: pieces[id].y + dy, actual })
  }
  const pick = async id => {
    const start = await coords(id, 0, 0, true)
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.dataset.piece, start), String(id))
    await page.mouse.move(...start)
    await page.mouse.down()
  }
  const drag = async (id, x, y) => {
    await pick(id)
    await page.mouse.move(...await coords(id, x, y), { steps: 4 })
    await page.mouse.up()
    await settle()
  }

  await page.goto(url)
  await ready()
  await drag(0, -550, 170)
  for (const [index, id] of [1, 6, 7].entries()) {
    await drag(id, -545, 164)
    const game = await read()
    assert.equal(game.groups.length, 1)
    assert.equal(game.groups[0].length, index + 2)
    assert.equal(game.placements.length, 0)
    near(game.positions[id].x - pieces[id].x, -550)
  }
  await drag(6, 432, 182)
  await page.reload()
  await ready()
  assert.equal(await page.locator('.loose-piece').count(), 21)
  for (const id of [0, 1, 6, 7]) {
    const expected = await coords(id, 432, 182)
    const actual = await coords(id, 0, 0, true)
    near(actual[0], expected[0])
    near(actual[1], expected[1])
  }
  await page.click('#edge-toggle')
  assert.equal(await page.locator('[data-piece="7"]').count(), 1)
  await page.click('#edge-toggle')
  await drag(7, 0, 0)
  assert.equal((await read()).placements.length, 4)
  assert.deepEqual((await read()).groups, [])
  assert.equal(await page.textContent('#progress-text'), '4 / 24')

  const before = await coords(15)
  await page.mouse.move(...before)
  await page.mouse.wheel(0, -120)
  await page.waitForSelector('#board[data-zoomed]')
  await settle()
  const after = await coords(15)
  near(after[0], before[0], 1)
  near(after[1], before[1], 1)
  await page.mouse.down()
  await page.mouse.move(before[0] + 52, before[1] + 23, { steps: 3 })
  await page.mouse.up()
  await settle()
  near((await coords(15))[0], before[0] + 52)
  await page.click('#zoom-fit')
  await settle()
  await pick(2)
  await page.mouse.move(...await coords(2, 50, 180))
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await settle()
  assert.equal((await read()).positions[2], undefined)
  assert.equal(await page.locator('#board[data-dragging]').count(), 0)
  await page.locator('.loose-piece:has([data-piece="2"])').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.ok((await read()).positions[2])

  await page.click('#guide-toggle')
  const radio = value => page.check('#guide-options input[value="' + value + '"]')
  await radio('hidden')
  await page.keyboard.press('Escape')
  await page.click('#frame-toggle')
  await settle()
  assert.equal(await page.evaluate(() => {
    const c = document.querySelector('#table-image')
    return c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[3]
  }), 0)
  await page.click('#guide-toggle')
  await radio('background')
  assert.equal((await read()).guide, true)
  await radio('thumbnail')
  for (const corner of ['top-left', 'top-right', 'bottom-left', 'bottom-right']) {
    await radio(corner)
    const rect = await page.locator('#thumbnail').boundingBox()
    const stage = await page.locator('#stage').boundingBox()
    near(corner.endsWith('left') ? rect.x : stage.width - rect.x - rect.width, 10)
    near(corner.startsWith('top') ? rect.y : stage.height - rect.y - rect.height, 10)
  }
  await page.reload()
  await page.waitForSelector('#thumbnail[data-corner="bottom-right"]')
  assert.equal((await read()).frame, false)
  assert.deepEqual(errors, [])
  await page.close()
}

for (const type of [firefox, chromium]) {
  const browser = await type.launch()
  try {
    await run(browser)
    console.log(type.name(), browser.version(), 'passed', url)
  } finally {
    await browser.close()
  }
}
