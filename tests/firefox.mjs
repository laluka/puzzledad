import assert from 'node:assert/strict'
import { firefox } from 'playwright'
import { randomFrom, shuffle } from '../geometry.mjs'

const url = process.argv[2] || 'http://127.0.0.1:8000/'
const browser = await firefox.launch()
try {
  for (const count of [150, 1000]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(game => localStorage.setItem('puzzledad/game/1', JSON.stringify(game)), {
      photoId: 'garden', shape: 'classic', pattern: 'random', orientation: 'fixed', count, seed: 110,
      order: shuffle(Array.from({ length: count }, (_, i) => i), randomFrom(110)),
      placements: [], elapsed: 0, guide: true, frame: true, paused: false, started: false,
    })
    await page.goto(url)
    await page.waitForSelector('[data-piece]')
    assert.equal(await page.locator('[data-piece]').count(), count)
    // Flush initial paint before measuring. Works with both SVG and canvas builds.
    await page.screenshot()
    const result = await page.evaluate(async () => {
      const board = document.querySelector('#board')
      const next = () => new Promise(resolve => requestAnimationFrame(resolve))
      const initial = board.viewBox.baseVal.width
      const start = await next()
      let narrowest = initial
      for (let i = 0; i < 12; i++) {
        board.dispatchEvent(new WheelEvent('wheel', {
          clientX: 800, clientY: 500, bubbles: true, cancelable: true, deltaY: i < 6 ? -12 : 12,
        }))
        await next()
        narrowest = Math.min(narrowest, board.viewBox.baseVal.width)
      }
      return { elapsed: Math.round(performance.now() - start), initial, narrowest, final: board.viewBox.baseVal.width }
    })
    assert.ok(result.narrowest < result.initial * .9)
    assert.ok(Math.abs(result.final - result.initial) < .1)
    assert.deepEqual(errors, [])
    console.log('Firefox', browser.version(), count, 'pieces, 12 wheel frames in', result.elapsed, 'ms on', url)
    await page.close()
  }
} finally {
  await browser.close()
}
