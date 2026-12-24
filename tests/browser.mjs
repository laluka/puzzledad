import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium, firefox } from 'playwright'
import { generatePuzzle } from '../geometry.mjs'
import { imageBank, starterPhotos } from '../photos.mjs'

const url = process.argv[2] || 'http://127.0.0.1:8000/'
const key = 'puzzledad/game/1'
const fixture = {
  photoId: 'garden', shape: 'classic', count: 24, seed: 42, pattern: 'repeating', cutVersion: 3,
  orientation: 'fixed', placements: [], order: Array.from({ length: 24 }, (_, i) => i),
  elapsed: 0, guide: true, frame: true, edges: false, paused: false, started: false,
}
const { pieces } = generatePuzzle({ width: 4, height: 3 }, fixture)
const near = (a, b, tolerance = 3) => assert.ok(Math.abs(a - b) < tolerance, a + ' differs from ' + b)

async function checkCursor(page, point) {
  const cursor = await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, point)
  assert.equal(cursor, 'crosshair')
}

async function checkHighlight(page, id) {
  const style = await page.locator('[data-piece="' + id + '"]').evaluate(node => {
    const { stroke, strokeWidth, vectorEffect } = getComputedStyle(node)
    return { stroke, strokeWidth, vectorEffect }
  })
  assert.deepEqual(style, { stroke: 'rgb(255, 224, 123)', strokeWidth: '1.25px', vectorEffect: 'non-scaling-stroke' })
}

async function setup(browser, saved = {}, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(({ key, fixture }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture))
  }, { key, fixture: { ...fixture, ...saved } })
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
  return { page, read, settle, coords, ready, pick, drag, errors }
}

async function run(browser) {
  const { page, read, settle, coords, ready, pick, drag, errors } = await setup(browser)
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
  const viewWidth = await page.evaluate(() => document.querySelector('#board').viewBox.baseVal.width)
  await page.mouse.wheel(0, -120)
  await page.waitForSelector('#board[data-zoomed]')
  await page.waitForFunction(w => document.querySelector('#board').viewBox.baseVal.width < w * .8, viewWidth)
  await settle()
  const after = await coords(15)
  near(after[0], before[0], 1)
  near(after[1], before[1], 1)
  await checkCursor(page, before)
  await page.mouse.down()
  await page.mouse.move(before[0] + 52, before[1] + 23, { steps: 3 })
  await checkCursor(page, [before[0] + 52, before[1] + 23])
  await page.mouse.up()
  await settle()
  near((await coords(15))[0], before[0] + 52)
  await page.click('#zoom-fit')
  await settle()
  // Firefox also reports wheel deltas as lines and pages.
  for (const [mode, deltaY] of [[1, -3], [2, 1]]) {
    await page.evaluate(([deltaMode, deltaY]) => {
      document.querySelector('#board').dispatchEvent(new WheelEvent('wheel', {
        deltaMode, deltaY, clientX: 720, clientY: 430, cancelable: true,
      }))
    }, [mode, deltaY])
    await page.waitForFunction(([initial, mode]) => {
      const current = document.querySelector('#board').viewBox.baseVal.width
      return mode === 1 ? current < initial * .9 : Math.abs(initial - current) < .1
    }, [viewWidth, mode])
  }
  await pick(2)
  const grip = await coords(2, 50, 180)
  await page.mouse.move(...grip)
  await page.mouse.wheel(0, -120)
  await page.waitForSelector('#board[data-zoomed]')
  await settle()
  const held = await coords(2, 0, 0, true)
  near(held[0], grip[0])
  near(held[1], grip[1])
  await checkCursor(page, grip)
  await checkHighlight(page, 2)
  await page.keyboard.press('r')
  await page.waitForSelector('.loose-piece[aria-label*="rotated 90 degrees"]')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await settle()
  assert.equal((await read()).positions[2], undefined)
  assert.equal(await page.locator('#board[data-dragging]').count(), 0)
  await page.click('#zoom-fit')
  await page.locator('.loose-piece:has([data-piece="2"])').focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await checkHighlight(page, 2)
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
  await page.click('#new-game')
  await page.click('#setup-form [type="submit"]')
  const fresh = await read()
  assert.equal(fresh.corner, 'bottom-right')
  assert.equal(fresh.thumbnail, true)
  assert.equal(fresh.frame, false)
  assert.equal(fresh.placements.length, 0)
  assert.deepEqual(errors, [])
  await page.close()
}

async function clickCarry(browser) {
  const { page, read, coords, settle, errors } = await setup(browser)
  const origin = await coords(0, 0, 0, true)
  const overPiece = await coords(3, 0, 0, true)
  await page.mouse.move(...origin)
  await checkCursor(page, origin)
  await checkHighlight(page, 0)
  await page.mouse.click(...origin)
  await checkCursor(page, origin)
  await page.mouse.move(...overPiece, { steps: 4 })
  await settle()
  const held = await coords(0, 0, 0, true)
  near(held[0], overPiece[0])
  near(held[1], overPiece[1])
  await checkCursor(page, overPiece)
  await checkHighlight(page, 0)
  await page.mouse.click(...overPiece, { button: 'right' })
  await page.keyboard.press('Escape')
  await settle()
  await checkCursor(page, overPiece)
  assert.equal(await page.locator('#board[data-carrying]').count(), 0)
  assert.deepEqual((await read()).positions, {})
  assert.deepEqual((await read()).turns, {})
  const restored = await coords(0, 0, 0, true)
  near(restored[0], origin[0])
  near(restored[1], origin[1])

  await page.mouse.click(...origin)
  await page.mouse.move(640, 380)
  await page.mouse.click(640, 380, { button: 'right' })
  await page.mouse.move(730, 420)
  await page.mouse.wheel(0, -100)
  await page.waitForSelector('#board[data-zoomed]')
  await settle()
  await checkCursor(page, [730, 420])
  await page.mouse.click(730, 420)
  await settle()
  assert.equal((await read()).turns[0], 1)
  await checkCursor(page, [730, 420])
  assert.equal(await page.locator('#board[data-carrying]').count(), 0)
  await page.mouse.move(810, 410)
  await settle()
  const stopped = await coords(0, 0, 0, true)
  near(stopped[0], 730)
  near(stopped[1], 420)
  await page.reload()
  await page.waitForSelector('.loose-piece[aria-label*="rotated 90 degrees"]')
  assert.deepEqual(errors, [])
  await page.close()
}

async function rotateAndFinish(browser) {
  const { page, read, drag, coords, errors } = await setup(browser, {
    orientation: 'shuffled', turns: { 0: 1, 1: 1 },
    placements: fixture.order.slice(2).map(id => ({ id, at: id * 1000 })),
    positions: { 0: { x: 530, y: 300, depth: 1 }, 1: { x: 800, y: 500, depth: 2 } },
    elapsed: 24000, started: true, guide: false, frame: false,
  }, { reducedMotion: 'reduce' })
  await drag(1, 530 - pieces[1].x, 468 - pieces[1].y)
  assert.deepEqual((await read()).groups, [[1, 0]])
  await page.mouse.click(...await coords(0, 0, 0, true), { button: 'right' })
  const rotated = await read()
  assert.equal(rotated.turns[1], 2)
  near(rotated.positions[0].x, 530)
  near(rotated.positions[1].x, 530 - pieces[1].x + pieces[0].x)
  await page.keyboard.press('r')
  await page.keyboard.press('r')
  assert.equal((await read()).turns[0], 0)
  await page.click('#shuffle')
  await page.setViewportSize({ width: 1100, height: 790 })
  await page.waitForFunction(() => document.querySelector('#table-image').width === 1100)
  assert.equal(await page.locator('.loose-piece').count(), 1)
  await page.mouse.click(...await coords(1, 0, 0, true))
  await page.mouse.move(610, 415)
  await page.mouse.click(610, 415, { button: 'right' })
  await page.waitForSelector('.loose-piece[aria-label*="rotated 90 degrees"]')
  assert.equal(await page.locator('#board[data-carrying]').count(), 1)
  for (let turn = 0; turn < 3; turn++) await page.mouse.click(610, 415, { button: 'right' })
  await page.mouse.click(...await coords(1))
  await page.waitForSelector('#results-dialog[open]')
  const solved = await read()
  assert.equal(solved.placements.length, 24)
  assert.deepEqual(solved.groups, [])
  assert.equal(solved.placements[22].at, solved.placements[23].at)
  await page.click('#results-dialog [data-close]')
  await page.reload()
  await page.waitForSelector('#show-results')
  assert.equal(await page.locator('.loose-piece').count(), 0)
  assert.equal(await page.isVisible('#thumbnail'), false)
  assert.deepEqual(errors, [])
  await page.close()
}

async function overlap(browser) {
  const { page, read, coords, settle, errors } = await setup(browser, {
    positions: { 0: { x: 500, y: 375, depth: 2 }, 3: { x: 500, y: 280, depth: 1 } },
  })
  // Just beyond the top piece's flat edge, a transparent hit stroke used to
  // steal the lower piece. Drag the exposed area and preserve the grab offset.
  const inside = await coords(0, 0, -pieces[0].y + 4, true)
  const outside = await coords(0, 0, -pieces[0].y - 4, true)
  const hit = pt => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.dataset.piece, pt)
  assert.equal(await hit(inside), '0')
  assert.equal(await hit(outside), '3')
  const start = await coords(3, 0, 0, true)
  await page.mouse.move(...outside)
  await page.mouse.down()
  await page.mouse.move(outside[0] + 120, outside[1] + 70)
  await page.mouse.up()
  await settle()
  const end = await coords(3, 0, 0, true)
  near(end[0] - start[0], 120)
  near(end[1] - start[1], 70)
  assert.equal((await read()).positions[0].depth, 2)
  assert.deepEqual(errors, [])
  await page.close()
}

async function photoPicker(browser) {
  const { page, read, ready, errors } = await setup(browser)
  await page.click('#new-game')
  const selected = () => page.getAttribute('.photo-tile[aria-current="true"]', 'data-photo')
  assert.equal(await selected(), 'garden')
  assert.equal(await page.locator('.photo-tile').count(), starterPhotos.length)
  assert.equal(await page.isVisible('#photo-credit'), false)
  await page.click('#image-bank')
  assert.equal(await page.locator('.photo-tile').count(), imageBank.length)
  assert.equal(await page.isVisible('#photo-credit'), true)
  for (const photo of imageBank) {
    const tile = page.locator('[data-photo="' + photo.id + '"]')
    await tile.click()
    assert.equal(await selected(), photo.id)
    assert.equal(await page.inputValue('#setup-photo-select'), photo.id)
    assert.equal(await page.getAttribute('#photo-source', 'href'), photo.creditUrl)
    assert.equal(await page.getAttribute('#setup-img', 'alt'), photo.alt)
    assert.equal(await tile.locator('img').getAttribute('src'), photo.thumbnail)
    await tile.locator('img').evaluate(img => img.decode())
    // Firefox can resolve decode() for the previous image during a pending load.
    await page.waitForFunction(() => {
      const img = document.querySelector('#setup-img')
      return img.complete && img.currentSrc === img.src
    })
    assert.deepEqual(await page.locator('#setup-img').evaluate(async img => {
      await img.decode()
      return [img.getAttribute('src'), img.naturalWidth, img.naturalHeight]
    }), [photo.source, 1920, 1080])
  }
  const photo = imageBank.at(-1)
  await page.click('#setup-preview')
  assert.equal(await page.textContent('#preview-title'), photo.name)
  assert.equal(await page.getAttribute('#preview-img', 'src'), photo.source)
  await page.keyboard.press('Escape')
  assert.equal(await page.isVisible('#setup-dialog'), true)
  assert.equal((await read()).photoId, 'garden')
  await page.click('#photo-shelf')
  assert.equal(await selected(), 'garden')
  await page.click('#image-bank')
  assert.equal(await selected(), photo.id)
  await page.click('#setup-form [type="submit"]')
  await ready()
  assert.equal((await read()).photoId, photo.id)
  await page.reload()
  await ready()
  assert.equal(await page.getAttribute('#thumbnail', 'src'), photo.source)
  await page.click('#new-game')
  assert.equal(await selected(), photo.id)
  assert.equal(await page.isVisible('#remove-photo'), false)
  assert.deepEqual(errors, [])
  await page.close()
}

async function photoRecovery(browser) {
  const { page, read, ready, errors } = await setup(browser)
  await page.click('#new-game')
  await page.click('#image-bank')
  let release
  const slow = new Promise(resolve => { release = resolve })
  await page.route('**/photos/red-panda.webp', async route => {
    await slow
    await route.abort()
  }, { times: 1 })
  const pending = page.waitForRequest('**/photos/red-panda.webp')
  await page.click('[data-photo="red-panda"]')
  await pending
  assert.equal(await page.isDisabled('#start-puzzle'), true)
  assert.equal(await page.isHidden('#setup-img'), true)
  assert.equal(await page.getAttribute('#setup-preview img:not(#setup-img)', 'src'), './assets/photos/thumbs/red-panda.webp')
  const failed = page.waitForEvent('requestfailed', {
    predicate: request => request.url().endsWith('/photos/red-panda.webp'),
  })
  await page.click('[data-photo="lotus"]')
  await page.waitForSelector('#start-puzzle:enabled')
  release()
  await failed
  assert.equal(await page.isVisible('#photo-error'), false)

  await page.route('**/photos/rio.webp', route => route.abort(), { times: 1 })
  await page.click('[data-photo="rio"]')
  await page.waitForSelector('#photo-error')
  await page.locator('#setup-form').evaluate(form => form.requestSubmit())
  assert.equal((await read()).photoId, 'garden')
  await page.click('#retry-photo')
  await page.click('#start-puzzle')
  await ready()
  assert.equal((await read()).photoId, 'rio')

  await page.click('#new-game')
  await page.setInputFiles('#file-input', fileURLToPath(new URL('../assets/photos/thumbs/lotus.webp', import.meta.url)))
  await page.waitForSelector('#remove-photo')
  assert.equal(await page.getAttribute('#photo-shelf', 'aria-pressed'), 'true')
  assert.equal(await page.isVisible('#photo-credit'), false)
  await page.click('#remove-photo')
  assert.equal(await page.inputValue('#setup-photo-select'), 'rio')
  await page.click('#photo-shelf')
  assert.equal(await page.locator('.photo-tile').count(), starterPhotos.length)
  assert.deepEqual(errors, [])
  await page.close()
}

async function mobile(browser) {
  const { page, coords, read, settle, errors } = await setup(browser, {}, {
    viewport: { width: 390, height: 844 }, hasTouch: true,
  })
  await page.touchscreen.tap(...await coords(2, 0, 0, true))
  await page.touchscreen.tap(...await coords(2))
  assert.equal((await read()).placements[0].id, 2)

  if (browser.browserType() === chromium) {
    const session = await page.context().newCDPSession(page)
    const touch = (type, ...points) => session.send('Input.dispatchTouchEvent', {
      type, touchPoints: points.map(([x, y], id) => ({ id, x, y })),
    })
    await touch('touchStart', await coords(3, 0, 0, true))
    await touch('touchMove', await coords(3))
    await touch('touchEnd')
    assert.equal((await read()).placements.length, 2)
    await touch('touchStart', [160, 370], [230, 370])
    await touch('touchMove', [120, 370], [270, 370])
    await touch('touchEnd')
    await page.waitForSelector('#board[data-zoomed]')
    assert.equal((await read()).placements.length, 2)
    await page.tap('#zoom-fit')
  }
  await page.tap('#new-game')
  await page.tap('#image-bank')
  assert.equal(await page.locator('#setup-dialog').evaluate(dialog =>
    dialog.scrollWidth === dialog.clientWidth && dialog.scrollHeight === dialog.clientHeight), true)
  await page.tap('[data-photo="red-panda"]')
  await page.tap('#setup-preview')
  assert.equal(await page.textContent('#preview-title'), 'Red panda')
  await page.tap('#reference-dialog [data-close]')
  await page.tap('#photo-shelf')
  await page.selectOption('#setup-photo-select', 'shopping-bag-lookout')
  await page.selectOption('#piece-count', '150')
  await page.tap('#setup-form [type="submit"]')
  await page.tap('#guide-toggle')
  await page.tap('[name=guide][value=thumbnail]')
  await page.keyboard.press('Escape')
  for (const [width, height] of [[390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height })
    await settle()
    const { ratio, covered } = await page.evaluate(() => {
      const t = document.querySelector('#thumbnail').getBoundingClientRect()
      const covered = [...document.querySelectorAll('[data-piece]')].some(piece => {
        const b = piece.getBoundingClientRect()
        return b.left < t.right && b.right > t.left && b.top < t.bottom && b.bottom > t.top
      })
      return { ratio: (t.width - 4) / (t.height - 4), covered }
    })
    near(ratio, 945 / 1680, .01)
    assert.equal(covered, false)
  }
  assert.deepEqual(errors, [])
  await page.close()
}

for (const type of [firefox, chromium]) {
  const browser = await type.launch()
  try {
    await run(browser)
    await clickCarry(browser)
    await rotateAndFinish(browser)
    await overlap(browser)
    await photoPicker(browser)
    await photoRecovery(browser)
    await mobile(browser)
    console.log(type.name(), browser.version(), 'passed', url)
  } finally {
    await browser.close()
  }
}
