// Each group has one rigid transform from solved coordinates to table coordinates.
// Matching pieces have identical transforms, wherever they sit on the table.
function rotate(x, y, turns) {
  if (turns === 1) return { x: -y, y: x }
  if (turns === 2) return { x: -x, y: -y }
  if (turns === 3) return { x: y, y: -x }
  return { x, y }
}

export function positionOf(group, piece) {
  const p = rotate(piece.x, piece.y, group.turns)
  return { x: group.x + p.x, y: group.y + p.y }
}

export function atPoint(piece, point, turns) {
  const p = rotate(piece.x, piece.y, turns)
  return { x: point.x - p.x, y: point.y - p.y, turns }
}

export function onTable(group, pieces, view) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const id of group.ids) {
    const b = pieces[id].bounds
    const a = rotate(b.left, b.top, group.turns)
    const c = rotate(b.right, b.bottom, group.turns)
    left = Math.min(left, a.x, c.x)
    right = Math.max(right, a.x, c.x)
    top = Math.min(top, a.y, c.y)
    bottom = Math.max(bottom, a.y, c.y)
  }
  const clamp = (n, low, high) => low > high ? (low + high) / 2 : Math.max(low, Math.min(high, n))
  return {
    x: clamp(group.x, view.x - left + 3, view.x + view.width - right - 3),
    y: clamp(group.y, view.y - top + 3, view.y + view.height - bottom - 3),
  }
}

export function validGroups(saved, pieces, placed) {
  const used = new Set(placed)
  if (!Array.isArray(saved)) return []
  return saved.filter(ids => {
    if (!Array.isArray(ids) || ids.length < 2 || ids.length > pieces.length ||
        !ids.every(id => Number.isInteger(id) && pieces[id] && !used.has(id))) return false
    const members = new Set(ids)
    const connected = new Set([ids[0]])
    for (const id of connected) {
      for (const neighbor of pieces[id].neighbors) if (members.has(neighbor)) connected.add(neighbor)
    }
    if (connected.size !== ids.length) return false
    for (const id of ids) used.add(id)
    return true
  })
}

// Align with the closest matching seam, then collect any other matching groups
// at that same offset. Always measure from the anchor so tolerance can't drift.
export function matchGroups(moving, byId, pieces) {
  const joined = new Set([moving])
  let anchor = moving
  let nearest = Infinity
  function visit(group, accept) {
    for (const id of group.ids) {
      for (const neighbor of pieces[id].neighbors) {
        const other = byId.get(neighbor)
        if (!other || joined.has(other) || group.turns !== other.turns) continue
        const delta = Math.hypot(other.x - anchor.x, other.y - anchor.y)
        if (delta <= Math.min(pieces[id].snap, pieces[neighbor].snap) * .8) accept(other, delta)
      }
    }
  }
  let best
  visit(moving, (other, delta) => {
    if (delta < nearest) {
      best = other
      nearest = delta
    }
  })
  if (best) {
    anchor = best
    joined.add(best)
    for (const group of joined) visit(group, other => joined.add(other))
  }
  return { ids: [...joined].flatMap(group => group.ids), x: anchor.x, y: anchor.y, turns: moving.turns }
}
