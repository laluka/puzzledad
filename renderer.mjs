// Bake each cut once. Zoom and pan then need only cropped image blits, and
// dragging only clears the top canvas. SVG paths above both handle focus and hits.
function bake(photo, puzzle) {
  const { width, height, pieces } = puzzle
  const scale = 2
  const fit = Math.max(width / photo.naturalWidth, height / photo.naturalHeight)
  const w = photo.naturalWidth * fit
  const h = photo.naturalHeight * fit
  const photoBox = [(width - w) / 2, (height - h) / 2, w, h]
  const atlas = document.createElement('canvas')
  atlas.width = 3072
  let x = 0, y = 0, row = 0
  const tiles = pieces.map(({ bounds: b }) => {
    const sw = Math.ceil((b.right - b.left) * scale) + 4
    const sh = Math.ceil((b.bottom - b.top) * scale) + 4
    if (x + sw > atlas.width) {
      y += row
      x = row = 0
    }
    const tile = [x, y, sw, sh, b.left - 2 / scale, b.top - 2 / scale, sw / scale, sh / scale]
    x += sw
    row = Math.max(row, sh)
    return tile
  })
  atlas.height = y + row
  const ctx = atlas.getContext('2d')
  const seams = new Path2D()
  for (const piece of pieces) {
    const [sx, sy, , , left, top] = tiles[piece.id]
    const path = new Path2D(piece.path)
    seams.addPath(path)
    ctx.setTransform(scale, 0, 0, scale, sx - left * scale, sy - top * scale)
    ctx.save()
    ctx.clip(path)
    ctx.drawImage(photo, ...photoBox)
    ctx.restore()
    ctx.strokeStyle = '#283026ad'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 1
    ctx.stroke(path)
  }
  return { atlas, tiles, photo, photoBox, seams }
}

export function createRenderer(table, moving) {
  const base = table.getContext('2d')
  const active = moving.getContext('2d')
  let cache, source
  // Use the already decoded selection, or the guide image on a page reload.
  async function load(image, puzzle, ready, failed) {
    cache = null
    source = image
    try {
      await image.decode()
    } catch {
      if (source === image) failed()
      return
    }
    if (source !== image) return
    cache = bake(image, puzzle)
    ready()
  }

  function resize(width, height) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.round(width * ratio)
    const h = Math.round(height * ratio)
    if (w === table.width && h === table.height) return
    for (const canvas of [table, moving]) {
      canvas.width = w
      canvas.height = h
    }
  }

  function clear(ctx, view) {
    ctx.resetTransform()
    ctx.clearRect(0, 0, table.width, table.height)
    ctx.scale(table.width / view.width, table.height / view.height)
    ctx.translate(-view.x, -view.y)
  }

  function drawGroup(ctx, group) {
    ctx.save()
    ctx.translate(group.x, group.y)
    if (group.turns) ctx.rotate(group.turns * Math.PI / 2)
    for (const id of group.ids) ctx.drawImage(cache.atlas, ...cache.tiles[id])
    ctx.restore()
  }

  function drawTable(view, puzzle, game, groups, selected) {
    clear(base, view)
    if (!cache) return
    const { width, height } = puzzle
    const complete = game.placements.length === puzzle.pieces.length
    if (game.frame) {
      base.fillStyle = '#dbe1d3'
      base.fillRect(0, 0, width, height)
    }
    if (game.guide || complete) {
      base.save()
      base.beginPath()
      base.rect(0, 0, width, height)
      base.clip()
      base.globalAlpha = complete ? 1 : .32
      base.drawImage(cache.photo, ...cache.photoBox)
      base.restore()
    }
    if (complete) return
    if (game.frame) {
      base.strokeStyle = '#40563c88'
      base.lineWidth = .9 * view.width / table.clientWidth
      base.stroke(cache.seams)
    }
    for (const { id } of game.placements) base.drawImage(cache.atlas, ...cache.tiles[id])
    for (const group of groups) if (group !== selected) drawGroup(base, group)
  }

  function drawMoving(view, group) {
    clear(active, view)
    if (cache && group) drawGroup(active, group)
  }
  return { load, resize, drawTable, drawMoving }
}
