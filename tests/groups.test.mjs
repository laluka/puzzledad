import test from 'node:test'
import assert from 'node:assert/strict'
import { generatePuzzle, shapes } from '../geometry.mjs'
import { atPoint, positionOf, onTable, matchGroups, validGroups } from '../groups.mjs'
import { layoutTable } from '../layout.mjs'

const puzzle = (shape, count = 24, pattern = 'random') =>
  generatePuzzle({ width: 4, height: 3 }, { shape, pattern, count, seed: 104 })
const { pieces } = puzzle('classic')
const group = (ids, x, y = 300, turns = 0) => ({ ids, x, y, turns })
function match(moving, ...others) {
  const index = new Map()
  for (const g of [moving, ...others]) for (const id of g.ids) index.set(id, g)
  return matchGroups(moving, index, pieces)
}

test('every cut has a connected, bidirectional side graph and finite snap radii', () => {
  for (const shape in shapes) for (const pattern of ['random', 'repeating']) {
    const { pieces } = puzzle(shape, 150, pattern)
    const seen = new Set([0])
    for (const id of seen) {
      assert.ok(Number.isFinite(pieces[id].snap) && pieces[id].snap > 0)
      for (const other of pieces[id].neighbors) {
        assert.ok(pieces[other].neighbors.includes(id))
        seen.add(other)
      }
    }
    assert.equal(seen.size, pieces.length)
  }
  assert.deepEqual([...pieces[0].neighbors].sort(), [1, 6])
})

test('squares join along partial edges and never just a corner', () => {
  const { pieces } = puzzle('squares', 100)
  for (const p of pieces) for (const q of pieces) {
    const a = p.bounds, b = q.bounds
    const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left)
    const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
    assert.equal(p.neighbors.includes(q.id), (Math.abs(dx) < .001 && dy > .001) ||
      (Math.abs(dy) < .001 && dx > .001))
  }
})

test('two pairs merge off the board, rotate and clamp as one', () => {
  const a = match(group([0], -531), group([1], -540))
  const b = match(group([6], -540), group([7], -540))
  const merged = match(a, b)
  assert.deepEqual(merged, group([0, 1, 6, 7], -540))
  const center = positionOf(merged, pieces[6])
  for (let turns = 1; turns <= 4; turns++) {
    Object.assign(merged, atPoint(pieces[6], center, turns % 4))
    const p = positionOf(merged, pieces[6])
    assert.ok(Math.hypot(center.x - p.x, center.y - p.y) < .001)
  }
  const clamped = onTable(merged, pieces, { x: -100, y: 0, width: 1200, height: 800 })
  assert.equal(clamped.x, -97)
  assert.equal(clamped.y, 300)
})

test('only appropriately oriented true neighbors within tolerance snap', () => {
  const a = group([0], 200)
  assert.deepEqual(match(a, group([7], 200), group([6], 200, 300, 1), group([1], 350)), a)
  assert.deepEqual(match({ ...a, turns: 1 }, group([1], 207, 300, 1)), group([0, 1], 207, 300, 1))
  assert.deepEqual(match(a, group([1], 201), group([6], 209), group([7], 200)).ids, [0, 1, 6, 7])
})

test('reject disconnected, duplicate, overlapping or already placed saved groups', () => {
  assert.deepEqual(validGroups([[1, 1], [1, 6], [0, 1], [1, 2], [6, 7], [25, 26]], pieces, new Set([7])), [[0, 1]])
  assert.deepEqual(validGroups(undefined, pieces, new Set()), [])
})

test('fresh trays fit on screen without overlap at phone and desktop sizes', () => {
  for (const count of [24, 150, 1000]) for (const [width, height] of [[390, 790], [1440, 850]]) {
    const board = puzzle('classic', count)
    const { positions, view } = layoutTable(board, width, height, board.pieces.map(p => p.id))
    const boxes = [{ left: 0, right: board.width, top: 0, bottom: board.height }]
    for (const piece of board.pieces) {
      const pos = positions.get(piece.id)
      const dx = pos.x - piece.x, dy = pos.y - piece.y
      const { left, right, top, bottom } = piece.bounds
      const box = { left: left + dx, right: right + dx, top: top + dy, bottom: bottom + dy }
      assert.ok(box.left >= view.x && box.right <= view.x + view.width)
      assert.ok(box.top >= view.y && box.bottom <= view.y + view.height)
      for (const b of boxes) assert.ok(b.left >= box.right || b.right <= box.left || b.top >= box.bottom || b.bottom <= box.top)
      boxes.push(box)
    }
  }
})
