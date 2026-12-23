function orientedBounds(piece, turns = 0) {
  const left = piece.bounds.left - piece.x
  const right = piece.bounds.right - piece.x
  const top = piece.bounds.top - piece.y
  const bottom = piece.bounds.bottom - piece.y
  if (turns === 1) return { left: -bottom, right: -top, top: left, bottom: right }
  if (turns === 2) return { left: -right, right: -left, top: -bottom, bottom: -top }
  if (turns === 3) return { left: top, right: bottom, top: -right, bottom: -left }
  return { left, right, top, bottom }
}

function pack(puzzle, view, order, turns, reserved) {
  const gap = Math.sqrt(puzzle.width * puzzle.height / order.length) * .11
  const margin = gap * 1.7
  const gutter = gap * 1.6
  const left = view.x + margin
  const top = view.y + margin
  const right = view.x + view.width - margin
  const bottom = view.y + view.height - margin
  const strips = [
    { x: left, y: top, width: right - left, height: -gutter - top },
    { x: left, y: puzzle.height + gutter, width: right - left, height: bottom - puzzle.height - gutter },
    { x: left, y: -gutter, width: -gutter - left, height: puzzle.height + gutter * 2 },
    { x: puzzle.width + gutter, y: -gutter, width: right - puzzle.width - gutter, height: puzzle.height + gutter * 2 },
  ].filter(rectangle => rectangle.width > 0 && rectangle.height > 0)
  // Cut the thumbnail corner out of the tray, including on short screens
  // where it can cross from the top or bottom strip into a side strip.
  const zones = []
  function addZone(x, y, width, height) {
    if (width > 0 && height > 0) zones.push({ x, y, width, height, used: 0, rows: [] })
  }
  for (const { x, y, width, height } of strips) {
    if (!reserved || x >= reserved.right || x + width <= reserved.left ||
        y >= reserved.bottom || y + height <= reserved.top) {
      addZone(x, y, width, height)
      continue
    }
    const start = Math.max(x, reserved.left)
    const end = Math.min(x + width, reserved.right)
    addZone(x, y, start - x, height)
    addZone(end, y, x + width - end, height)
    addZone(start, y, end - start, reserved.top - y)
    addZone(start, reserved.bottom, end - start, y + height - reserved.bottom)
  }
  const entries = order.map(id => {
    const piece = puzzle.pieces[id]
    const { left, right, top, bottom } = orientedBounds(piece, turns[id])
    return { id, left, top, width: right - left + gap, height: bottom - top + gap }
  })
  // Fit variable-width shelves instead of sizing every slot to the largest
  // piece. Keep the shuffled order within each band of similar heights.
  entries.sort((a, b) => Math.ceil(b.height / gap) - Math.ceil(a.height / gap))
  for (const entry of entries) {
    let best, row
    for (const zone of zones) {
      if (zone.width < entry.width) continue
      const space = zone.rows.find(r => entry.height <= r.height && r.used + entry.width <= zone.width)
      if (space) {
        row = space
        break
      }
      if (zone.used + entry.height <= zone.height && (!best || zone.used / zone.height < best.used / best.height)) best = zone
    }
    if (!row) {
      if (!best) return null
      row = { height: entry.height, used: 0, entries: [] }
      best.rows.push(row)
      best.used += row.height
    }
    row.entries.push(entry)
    row.used += entry.width
  }
  const positions = new Map()
  for (const zone of zones) {
    if (!zone.rows.length) continue
    const dy = (zone.height - zone.used) / zone.rows.length
    let y = zone.y + dy / 2
    for (const row of zone.rows) {
      const dx = (zone.width - row.used) / row.entries.length
      let x = zone.x + dx / 2
      for (const entry of row.entries) {
        positions.set(entry.id, {
          x: x + gap / 2 - entry.left,
          y: y + (row.height - entry.height + gap) / 2 - entry.top,
        })
        x += entry.width + dx
      }
      y += row.height + dy
    }
  }
  return positions
}

export function layoutTable(puzzle, width, height, order, turns = [], fullscreen = false, corner = null) {
  width = Math.max(1, width)
  height = Math.max(1, height)
  const aspect = width / height
  const sideRoom = aspect >= 1.12
  const fitWidth = Math.min(width * (sideRoom ? .72 : .94),
    height * (sideRoom ? .96 : .6) * puzzle.width / puzzle.height) *
    (fullscreen ? (sideRoom ? .82 : .9) : 1)
  function arrange(scale) {
    const worldWidth = width / scale
    const worldHeight = height / scale
    const view = {
      x: (puzzle.width - worldWidth) / 2,
      y: (puzzle.height - worldHeight) / 2,
      width: worldWidth,
      height: worldHeight,
    }
    const reserved = corner && {
      left: view.x + corner.left / scale,
      right: view.x + corner.right / scale,
      top: view.y + corner.top / scale,
      bottom: view.y + corner.bottom / scale,
    }
    const positions = pack(puzzle, view, order, turns, reserved)
    return positions ? { view, positions } : null
  }
  let high = Math.max(.000001, fitWidth / puzzle.width)
  let best = arrange(high)
  if (best) return best
  let low = high * .87
  while (!(best = arrange(low))) {
    high = low
    low *= .87
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = (high + low) / 2
    const next = arrange(scale)
    if (next) {
      best = next
      low = scale
    } else {
      high = scale
    }
  }
  return best
}
