import { currentCutVersion, generatePuzzle, levels, randomFrom, shapes, shuffle } from './geometry.mjs?v=4'
import { layoutTable } from './layout.mjs?v=5'
import { atPoint, positionOf, matchGroups, onTable, validGroups } from './groups.mjs'
import { createRenderer } from './renderer.mjs?v=3'
import { starterPhotos, imageBank } from './photos.mjs?v=2'

const $ = id => document.getElementById(id)
const board = $('board')
const stage = $('stage')
const looseLayer = $('loose-layer')
const renderer = createRenderer($('table-image'), $('moving-image'))
const thumbnail = $('thumbnail')
const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const setup = $('setup-dialog')
const results = $('results-dialog')
const preview = $('reference-dialog')
const photoSelect = $('setup-photo-select')
const photoList = $('photo-list')
const setupPreview = $('setup-preview')
const startButton = $('start-puzzle')
const shelfButton = $('photo-shelf')
const bankButton = $('image-bank')
const countSelect = $('piece-count')
const patternSelect = $('cut-pattern')
const orientationSelect = $('orientation')
const fileInput = $('file-input')
const keys = { game: 'puzzledad/game/1', photos: 'puzzledad/photos/1' }
const maxPhotoStorage = 3_600_000
const svgNamespace = 'http://www.w3.org/2000/svg'
const finishFormatter = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function svg(element, attributes = {}) {
  const node = document.createElementNS(svgNamespace, element)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  return node
}

function icon(name) {
  const node = svg('svg', { class: 'icon', 'aria-hidden': 'true' })
  node.append(svg('use', { href: '#i-' + name }))
  return node
}

function element(tag, className, content) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (content) node.textContent = content
  return node
}

let storageFailed = false

function readStorage(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? null : JSON.parse(raw)
  } catch {
    storageFailed = true
    return null
  }
}

function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function showStorageStatus() {
  const status = $('storage-status')
  status.toggleAttribute('data-failed', storageFailed)
  const value = storageFailed ? 'Off' : 'On'
  if ($('save-value').textContent !== value) $('save-value').textContent = value
  status.title = storageFailed ? 'Browser storage is unavailable' : 'Saved in this browser'
}

function isPhoto(photo) {
  return photo && typeof photo.id === 'string' && typeof photo.name === 'string' &&
    typeof photo.source === 'string' && photo.source.startsWith('data:image/') &&
    Number.isFinite(photo.width) && photo.width > 0 && Number.isFinite(photo.height) && photo.height > 0
}

const savedPhotos = readStorage(keys.photos)
let uploads = Array.isArray(savedPhotos) ? savedPhotos.filter(isPhoto) : []
const photoShelf = () => [...starterPhotos, ...uploads]
const findPhoto = id => imageBank.find(photo => photo.id === id) || photoShelf().find(photo => photo.id === id)
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]

function newGame(photoId, settings, generated, preferences = {}) {
  return {
    photoId,
    ...settings,
    order: shuffle(generated.pieces.map(piece => piece.id), randomFrom(settings.seed ^ 0x9e3779b9)),
    placements: [],
    positions: {},
    turns: {},
    rotationSeed: settings.seed ^ 0x61c88647,
    depth: 0,
    elapsed: 0,
    started: false,
    paused: false,
    guide: preferences.guide ?? true,
    thumbnail: preferences.thumbnail ?? false,
    corner: preferences.corner ?? 'top-right',
    groups: [],
    frame: preferences.frame ?? true,
    edges: false,
  }
}

function loadPuzzle() {
  const saved = readStorage(keys.game)
  const photo = findPhoto(saved?.photoId)
  if (photo && Object.hasOwn(shapes, saved.shape) && [...levels, 12, 48, 80].includes(saved.count) &&
      ['random', 'repeating'].includes(saved.pattern) && Number.isInteger(saved.seed)) {
    const cutVersion = saved.cutVersion ?? (saved.started || saved.placements?.length ? 1 : currentCutVersion)
    const generated = generatePuzzle(photo, { ...saved, cutVersion })
    const ids = new Set(generated.pieces.map(piece => piece.id))
    const inOrder = Array.isArray(saved.order) && new Set(saved.order).size === ids.size &&
      saved.order.length === ids.size && saved.order.every(id => ids.has(id))
    const validPlacements = Array.isArray(saved.placements) &&
      new Set(saved.placements.map(placement => placement?.id)).size === saved.placements.length &&
      saved.placements.every((placement, index) =>
        ids.has(placement?.id) && Number.isFinite(placement.at) &&
        placement.at >= (index ? saved.placements[index - 1].at : 0))
    if (inOrder && validPlacements && Number.isFinite(saved.elapsed) && saved.elapsed >= 0) {
      const positions = Object.fromEntries(Object.entries(saved.positions || {}).filter(([id, point]) =>
        ids.has(Number(id)) && Number.isFinite(point?.x) && Number.isFinite(point?.y) &&
        Number.isFinite(point?.depth)))
      const depth = Math.max(0, ...Object.values(positions).map(point => point.depth))
      const orientation = saved.orientation === 'shuffled' ? 'shuffled' : 'fixed'
      const turns = Object.fromEntries(Object.entries(saved.turns || {}).filter(([id, turn]) =>
        ids.has(Number(id)) && Number.isInteger(turn) && turn >= 0 && turn < 4))
      const rotationSeed = Number.isInteger(saved.rotationSeed) ? saved.rotationSeed : saved.seed ^ 0x61c88647
      const frame = saved.frame !== false
      const guide = saved.guide !== false
      const thumbnail = !guide && saved.thumbnail === true
      const corner = corners.includes(saved.corner) ? saved.corner : 'top-right'
      return { game: { ...saved, cutVersion, positions, depth, orientation, rotationSeed, turns, frame, guide, thumbnail, corner }, puzzle: generated }
    }
  }
  const settings = {
    shape: 'classic', count: 150, seed: newSeed(), pattern: 'random',
    orientation: 'fixed', cutVersion: currentCutVersion,
  }
  const generated = generatePuzzle(starterPhotos[0], settings)
  return { game: newGame(starterPhotos[0].id, settings, generated), puzzle: generated }
}

let { game, puzzle } = loadPuzzle()
let placed = new Set(game.placements.map(placement => placement.id))
let startedAt = null
let selected = null
let gesture = null
let layout = null
let camera = null
let boardRect
let wheelFrame = 0
let wheelTarget = 1
let wheelAnchor
let zoom = 1
const groups = new Set()
const byId = new Map()
let initialTurns = []
let importing = false
let dragDepth = 0
let toastTimeout
let missTimeout

const complete = () => placed.size === puzzle.pieces.length
const activePhoto = () => findPhoto(game.photoId)
const elapsedTime = () => game.elapsed + (startedAt === null ? 0 : performance.now() - startedAt)
const activeDialog = () => setup.open || results.open || preview.open
const turnsFor = id => game.turns[id] ?? initialTurns[id] ?? 0

function makeInitialTurns() {
  const random = randomFrom(game.rotationSeed)
  initialTurns = game.orientation === 'shuffled' ? puzzle.pieces.map(() => Math.floor(random() * 4)) : []
}

function persist() {
  const record = { ...game, elapsed: elapsedTime() }
  const failed = !saveStorage(keys.game, record)
  if (failed !== storageFailed) storageFailed = failed
  showStorageStatus()
}

function stopClock() {
  if (startedAt === null) return
  game.elapsed += performance.now() - startedAt
  startedAt = null
}

function syncClock() {
  const running = game.started && !game.paused && !complete() && !document.hidden && !activeDialog()
  if (running && startedAt === null) startedAt = performance.now()
  if (!running) stopClock()
  renderTime()
}

function beginClock() {
  if (!game.started) {
    game.started = true
    syncClock()
    persist()
  }
}

function duration(milliseconds) {
  const total = Math.floor(Math.max(0, milliseconds) / 1000)
  const seconds = String(total % 60).padStart(2, '0')
  const minutes = Math.floor(total / 60)
  if (minutes < 60) return minutes + ':' + seconds
  return Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') + ':' + seconds
}

function renderTime() {
  const value = duration(elapsedTime())
  const time = $('elapsed')
  if (time.textContent !== value) time.textContent = value
  const action = complete() ? 'Finished' : game.paused ? 'Resume timer' : 'Pause timer'
  const name = action + '. Elapsed time ' + value
  const button = $('timer-toggle')
  if (button.getAttribute('aria-label') !== name) button.setAttribute('aria-label', name)
  let estimate = '—'
  if (complete()) estimate = 'Done'
  else if (game.paused) estimate = 'Paused'
  else if (placed.size >= 3) {
    const recent = game.placements.slice(-13)
    const span = recent.at(-1).at - recent[0].at
    // A group lands at one instant. Use the overall pace for a single batch.
    const pace = span > 0 ? span / (recent.length - 1) : recent.at(-1).at / placed.size
    estimate = finishFormatter.format(Date.now() + pace * (puzzle.pieces.length - placed.size))
  }
  if ($('estimate').textContent !== estimate) $('estimate').textContent = estimate
}

function announce(message) {
  $('announcement').textContent = message
}

function toast(message) {
  const target = $('toast')
  const dialog = document.querySelector('dialog[open]')
  const container = dialog || document.body
  container.append(target)
  target.classList.toggle('dialog-toast', Boolean(dialog))
  target.textContent = message
  target.hidden = false
  clearTimeout(toastTimeout)
  toastTimeout = setTimeout(() => { target.hidden = true }, 4300)
}

function photoImage(photo, id) {
  const node = new Image()
  node.id = id
  node.alt = photo.alt || photo.name
  node.src = photo.source
  return node
}

function photoThumbnail(photo, loading = 'eager') {
  const node = new Image()
  node.alt = ''
  node.loading = loading
  node.decoding = 'async'
  node.src = photo.thumbnail || photo.source
  return node
}

function renderPhotoShelf(photos) {
  const items = photos.map(photo => {
    const button = element('button', 'photo-tile')
    button.type = 'button'
    button.dataset.photo = photo.id
    button.title = photo.name
    button.setAttribute('aria-label', 'Choose ' + photo.name)
    button.append(photoThumbnail(photo, 'lazy'))
    button.addEventListener('click', () => {
      photoSelect.value = photo.id
      refreshSetupPhoto()
    })
    return button
  })
  photoList.replaceChildren(...items)
}

let paintFrame = 0
let tableDirty = false
let rotation = null

function repaint(table = true) {
  tableDirty ||= table
  if (!paintFrame) paintFrame = requestAnimationFrame(paint)
}

function paint(now) {
  paintFrame = 0
  if (tableDirty) {
    tableDirty = false
    const { x, y, width, height } = camera
    board.setAttribute('viewBox', [x, y, width, height].join(' '))
    renderer.drawTable(camera, puzzle, game, groups, selected?.group)
  }
  let moving = selected?.group
  if (moving) {
    let pose = moving
    if (rotation) {
      const t = Math.min(1, Math.max(0, 1 - (now - rotation.start) / 155))
      const turns = moving.turns - t ** 3
      const angle = turns * Math.PI / 2
      const p = puzzle.pieces[selected.id]
      const center = positionOf(moving, p)
      pose = { ids: moving.ids, turns,
        x: center.x - p.x * Math.cos(angle) + p.y * Math.sin(angle),
        y: center.y - p.x * Math.sin(angle) - p.y * Math.cos(angle) }
      if (t > 0) repaint(false)
      else rotation = null
    }
    transform(moving.node, pose)
    moving = pose
  }
  renderer.drawMoving(camera, moving)
}

function renderBoardState() {
  const count = puzzle.pieces.length
  $('progress-text').textContent = placed.size + ' / ' + count
  $('progress').max = count
  $('progress').value = placed.size
  board.classList.toggle('no-frame', !game.frame)
  board.classList.toggle('complete', complete())
  board.setAttribute('tabindex', game.paused ? '-1' : '0')
  for (const { node } of groups) node.setAttribute('tabindex', game.paused ? '-1' : '0')
  const mode = game.guide ? 'background' : game.thumbnail ? 'thumbnail' : 'hidden'
  for (const input of $('guide-options').querySelectorAll('input')) {
    input.checked = input.value === (input.name === 'guide' ? mode : game.corner)
  }
  $('corner-options').hidden = !game.thumbnail
  $('guide-toggle').title = 'Photo guide · ' + mode
  $('guide-toggle').classList.toggle('enabled', mode !== 'hidden')
  $('frame-toggle').setAttribute('aria-pressed', String(game.frame))
  $('edge-toggle').setAttribute('aria-pressed', String(game.edges))
  for (const id of ['guide-toggle', 'frame-toggle', 'edge-toggle', 'shuffle']) $(id).hidden = complete()
  $('edge-toggle').disabled = game.paused || complete()
  $('shuffle').disabled = game.paused || complete()
  $('timer-toggle').disabled = complete()
  $('timer-toggle').setAttribute('aria-pressed', String(game.paused))
  $('timer-icon').setAttribute('href', game.paused ? '#i-play' : '#i-pause')
  $('pause-overlay').hidden = !game.paused
  $('show-results').hidden = !complete()
  renderTime()
  repaint()
}

function setView(centerX, centerY) {
  const { view } = layout
  const width = view.width / zoom
  const height = view.height / zoom
  const x = Math.max(view.x, Math.min(view.x + view.width - width, centerX - width / 2))
  const y = Math.max(view.y, Math.min(view.y + view.height - height, centerY - height / 2))
  camera = { x, y, width, height }
  board.toggleAttribute('data-zoomed', zoom > 1)
  $('zoom-out').disabled = zoom === 1
  $('zoom-fit').disabled = zoom === 1
  $('zoom-in').disabled = zoom === 4
  repaint()
}

function viewCenter() {
  return { x: camera.x + camera.width / 2, y: camera.y + camera.height / 2 }
}

function stopWheel() {
  cancelAnimationFrame(wheelFrame)
  wheelFrame = 0
}

function zoomTable(multiplier, point = viewCenter()) {
  stopWheel()
  const priorZoom = zoom
  zoom = Math.max(1, Math.min(4, zoom * multiplier))
  if (zoom < 1.00001) zoom = 1
  if (zoom > 3.99999) zoom = 4
  if (zoom === priorZoom) return
  const center = viewCenter()
  const ratio = priorZoom / zoom
  setView(point.x + (center.x - point.x) * ratio, point.y + (center.y - point.y) * ratio)
}

let thumbnailBounds = null
function layoutThumbnail(width, height) {
  thumbnail.hidden = !game.thumbnail || complete() || width < 100 || height < 80
  thumbnail.dataset.corner = game.corner
  thumbnail.classList.remove('dim')
  thumbnailBounds = null
  if (thumbnail.hidden) return null
  const aspect = puzzle.width / puzzle.height
  thumbnail.style.width = Math.min(160, width * .23, height * .21 * aspect) + 'px'
  thumbnail.style.aspectRatio = aspect
  const { left, top, right, bottom } = thumbnail.getBoundingClientRect()
  thumbnailBounds = { left: left - 12, top: top - 12, right: right + 12, bottom: bottom + 12 }
  return {
    left: game.corner.endsWith('left') ? 0 : thumbnailBounds.left,
    right: game.corner.endsWith('right') ? width : thumbnailBounds.right,
    top: game.corner.startsWith('top') ? 0 : thumbnailBounds.top,
    bottom: game.corner.startsWith('bottom') ? height : thumbnailBounds.bottom,
  }
}

function refreshLayout(resetView = false) {
  stopWheel()
  const center = camera && !resetView ? viewCenter() : { x: puzzle.width / 2, y: puzzle.height / 2 }
  if (resetView) zoom = 1
  boardRect = board.getBoundingClientRect()
  const width = Math.max(1, boardRect.width)
  const height = Math.max(1, boardRect.height)
  renderer.resize(width, height)
  const corner = layoutThumbnail(width, height)
  if (complete()) {
    // When the trays are empty, fit the finished photo in the whole stage.
    const scale = .94 * Math.min(width / puzzle.width, height / puzzle.height)
    const w = width / scale, h = height / scale
    layout = { view: { x: (puzzle.width - w) / 2, y: (puzzle.height - h) / 2, width: w, height: h } }
  } else {
    layout = layoutTable(puzzle, width, height, game.order, initialTurns,
      document.fullscreenElement === document.documentElement, corner)
  }
  setView(center.x, center.y)
  renderLoose()
}

function transform(node, pose) {
  node.setAttribute('transform', 'translate(' + pose.x + ' ' + pose.y + ') rotate(' + pose.turns * 90 + ')')
}

function labelGroup(group) {
  const piece = puzzle.pieces[group.ids[0]]
  const label = group.ids.length > 1 ? group.ids.length + ' joined pieces' :
    (piece.edge ? 'Edge piece ' : 'Piece ') + (piece.id + 1)
  const orientation = group.turns ? ', rotated ' + group.turns * 90 + ' degrees' : ', upright'
  group.node.setAttribute('aria-label', label + orientation)
}

function addGroup(group) {
  const node = svg('g', {
    class: 'loose-piece', role: 'button', tabindex: game.paused ? '-1' : '0', 'aria-pressed': 'false',
  })
  group.node = node
  groups.add(group)
  for (const id of group.ids) {
    byId.set(id, group)
    node.append(svg('path', { d: puzzle.pieces[id].path, 'data-piece': id, class: 'hit-piece', 'aria-hidden': 'true' }))
  }
  labelGroup(group)
  transform(node, group)
  looseLayer.append(node)
}

function renderLoose() {
  groups.clear()
  byId.clear()
  looseLayer.replaceChildren()
  const members = new Map()
  for (const ids of game.groups) for (const id of ids) members.set(id, ids)
  const available = game.order.filter(id => !placed.has(id) && (!members.has(id) || members.get(id)[0] === id))
  available.sort((a, b) => (game.positions[a]?.depth || 0) - (game.positions[b]?.depth || 0))
  for (const id of available) {
    const ids = members.get(id) || [id]
    if (game.edges && !ids.some(member => puzzle.pieces[member].edge)) continue
    const point = game.positions[id] || layout.positions.get(id)
    const group = { ids, ...atPoint(puzzle.pieces[id], point, turnsFor(id)) }
    Object.assign(group, onTable(group, puzzle.pieces, layout.view))
    addGroup(group)
  }
  if (game.edges && !groups.size && !complete()) {
    announce('All edge pieces are placed. Turn off the edge filter to see the rest.')
  }
  repaint()
}

function renderAll(image = thumbnail) {
  makeInitialTurns()
  game.groups = validGroups(game.groups, puzzle.pieces, placed)
  $('board-target').setAttribute('width', puzzle.width)
  $('board-target').setAttribute('height', puzzle.height)
  thumbnail.src = activePhoto().source
  renderer.load(image, puzzle, repaint, () => toast('Could not load the puzzle photo.'))
  refreshLayout(true)
  renderBoardState()
}

function clearSelection({ restore = true, focus = false } = {}) {
  if (!selected) return
  const { group, origin } = selected
  selected = null
  rotation = null
  board.removeAttribute('data-carrying')
  group.node.setAttribute('aria-pressed', 'false')
  if (restore) {
    Object.assign(group, origin)
    labelGroup(group)
  }
  transform(group.node, group)
  if (focus) group.node.focus({ preventScroll: true })
  repaint()
}

function selectPiece(id, keyboard) {
  const group = byId.get(id)
  if (selected?.group !== group) {
    clearSelection()
    selected = { id, group, origin: { x: group.x, y: group.y, turns: group.turns } }
    group.node.setAttribute('aria-pressed', 'true')
    groups.delete(group)
    groups.add(group)
    looseLayer.append(group.node)
    repaint()
  } else selected.id = id
  board.focus({ preventScroll: true })
  announce(keyboard ? 'Piece selected. Use the arrow keys to move it and Enter to place it.' : 'Piece selected.')
  beginClock()
}

function boardPoint(clientX, clientY) {
  return {
    x: camera.x + (clientX - boardRect.left) * camera.width / boardRect.width,
    y: camera.y + (clientY - boardRect.top) * camera.height / boardRect.height,
  }
}

function playSnapEffect(piece) {
  if (reduceMotion()) return
  const spark = svg('g', { class: 'snap-spark', 'aria-hidden': 'true' })
  const radius = piece.snap * .92
  for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    spark.append(svg('line', {
      x1: piece.x + x * radius / 2, y1: piece.y + y * radius / 2,
      x2: piece.x + x * radius, y2: piece.y + y * radius,
    }))
  }
  $('effects-layer').append(spark)
  spark.animate([{ opacity: 0 }, { opacity: .88, offset: .23 }, { opacity: 0 }], {
    duration: 230, easing: 'ease-out',
  }).finished.then(() => spark.remove(), () => spark.remove())
}

function saveGroup(group) {
  const depth = ++game.depth
  for (const id of group.ids) {
    game.positions[id] = { ...positionOf(group, puzzle.pieces[id]), depth }
    game.turns[id] = group.turns
  }
  persist()
}

function finishMove(keyboard = false, rotating = false) {
  const { id, group } = selected
  const piece = puzzle.pieces[id]
  const fits = pose => !pose.turns && Math.hypot(pose.x, pose.y) <= piece.snap
  const result = fits(group) ? group : matchGroups(group, byId, puzzle.pieces)
  const joined = result.ids.length > group.ids.length
  if (!fits(result) && !joined) {
    Object.assign(group, onTable(group, puzzle.pieces, layout.view))
    if (rotating) {
      selected.origin = { x: group.x, y: group.y, turns: group.turns }
      showRotation(group)
    } else {
      clearSelection({ restore: false, focus: keyboard })
      const point = positionOf(group, piece)
      if (point.x >= 0 && point.x <= puzzle.width && point.y >= 0 && point.y <= puzzle.height) {
        board.classList.add('miss')
        clearTimeout(missTimeout)
        missTimeout = setTimeout(() => board.classList.remove('miss'), 300)
        announce(group.turns ? 'Rotate the piece until upright.' : 'Piece moved. It fits somewhere else.')
      }
    }
    saveGroup(group)
    return
  }

  clearSelection({ restore: false })
  const removed = new Set(result.ids.map(member => byId.get(member)))
  game.groups = game.groups.filter(ids => !removed.has(byId.get(ids[0])))
  for (const old of removed) {
    groups.delete(old)
    old.node.remove()
    for (const member of old.ids) byId.delete(member)
  }
  if (!fits(result)) {
    Object.assign(result, onTable(result, puzzle.pieces, layout.view))
    game.groups.push(result.ids)
    addGroup(result)
    saveGroup(result)
    const point = positionOf(result, piece)
    playSnapEffect({ ...point, snap: piece.snap })
    announce(result.ids.length + ' pieces joined. Move them together.')
    if (keyboard) result.node.focus({ preventScroll: true })
    return
  }

  const at = elapsedTime()
  for (const member of result.ids) {
    placed.add(member)
    game.placements.push({ id: member, at })
    delete game.positions[member]
    delete game.turns[member]
  }
  playSnapEffect(piece)
  if (complete()) {
    stopClock()
    game.elapsed = at
  }
  renderBoardState()
  persist()
  announce(placed.size + ' of ' + puzzle.pieces.length + ' pieces in place.')
  if (complete()) {
    refreshLayout(true)
    openResults()
  } else if (keyboard) {
    const next = looseLayer.firstElementChild || $('edge-toggle')
    next.focus({ preventScroll: true })
  }
}

function showRotation(group) {
  rotation = reduceMotion() ? null : { start: performance.now() }
  labelGroup(group)
  announce(group.turns ? 'Rotated clockwise to ' + group.turns * 90 + ' degrees.' : 'Piece upright.')
  repaint(false)
}

function rotatePiece(keyboard = false) {
  const { id, group, grip } = selected
  const piece = puzzle.pieces[id]
  const next = atPoint(piece, positionOf(group, piece), (group.turns + 1) % 4)
  if (grip) {
    // Preserve the pointer's offset from the grabbed member's center.
    // Snapping and saving wait for the drop, so Escape can undo the turn.
    grip.x += group.x - next.x
    grip.y += group.y - next.y
  }
  Object.assign(group, next)
  if (grip) showRotation(group)
  else finishMove(keyboard, true)
}

function keepInView(point) {
  if (zoom === 1) return
  const marginX = camera.width * .12
  const marginY = camera.height * .12
  if (point.x < camera.x + marginX || point.x > camera.x + camera.width - marginX ||
      point.y < camera.y + marginY || point.y > camera.y + camera.height - marginY) {
    setView(point.x, point.y)
  }
}

board.addEventListener('keydown', event => {
  const rotate = event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey
  if (game.paused || (gesture && !(rotate && gesture.mode === 'piece'))) return
  const loose = event.target.closest('.loose-piece')
  const enter = event.key === 'Enter' || event.key === ' '
  if (loose && (enter || rotate)) {
    event.preventDefault()
    const id = Number(loose.firstElementChild.dataset.piece)
    selectPiece(id, true)
    keepInView(positionOf(selected.group, puzzle.pieces[id]))
    if (rotate) rotatePiece(true)
    return
  }
  if (!selected) return
  if (event.key === 'Escape' || event.key === 'Tab') {
    clearSelection({ focus: event.key === 'Escape' })
    return
  }
  if (enter || rotate) {
    event.preventDefault()
    if (rotate) rotatePiece(true)
    else finishMove(true)
    return
  }
  const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
  if (!direction) return
  event.preventDefault()
  const { id, group } = selected
  const piece = puzzle.pieces[id]
  const step = piece.snap * (event.shiftKey ? 3.4 : .48)
  group.x += step * direction[0]
  group.y += step * direction[1]
  Object.assign(group, onTable(group, puzzle.pieces, layout.view))
  repaint(false)
  keepInView(positionOf(group, piece))
})

board.addEventListener('focusin', event => {
  const node = event.target.closest('.loose-piece')
  if (node && node.matches(':focus-visible')) {
    const id = Number(node.firstElementChild.dataset.piece)
    keepInView(positionOf(byId.get(id), puzzle.pieces[id]))
  }
})

function pinchDistance(a, b) {
  return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
}

function startPinch(event) {
  const { pointer, current } = gesture
  const second = { x: event.clientX, y: event.clientY }
  if (gesture.mode === 'piece') clearSelection()
  board.removeAttribute('data-dragging')
  gesture = {
    mode: 'pinch', pointer, secondPointer: event.pointerId, current, second,
    anchor: boardPoint((current.x + second.x) / 2, (current.y + second.y) / 2),
    scale: zoom / pinchDistance(current, second),
  }
  board.setPointerCapture(event.pointerId)
}

function movePinch(event) {
  const { pointer, secondPointer, current, second, scale, anchor } = gesture
  if (event.pointerId !== pointer && event.pointerId !== secondPointer) return
  const finger = event.pointerId === pointer ? current : second
  finger.x = event.clientX
  finger.y = event.clientY
  zoom = Math.max(1, Math.min(4, scale * pinchDistance(current, second)))
  const u = ((current.x + second.x) / 2 - boardRect.left) / boardRect.width
  const v = ((current.y + second.y) / 2 - boardRect.top) / boardRect.height
  setView(anchor.x + (.5 - u) * layout.view.width / zoom, anchor.y + (.5 - v) * layout.view.height / zoom)
}

function takePiece(id, grip) {
  selectPiece(id, false)
  selected.grip = grip
  rotation = null
  board.setAttribute('data-carrying', '')
}

function moveHeld(event) {
  const { group, grip } = selected
  const point = boardPoint(event.clientX, event.clientY)
  group.x = point.x - grip.x
  group.y = point.y - grip.y
  repaint(false)
}

board.addEventListener('contextmenu', event => {
  if (game.paused || gesture?.mode === 'pinch' || gesture?.mode === 'pan') return
  const node = event.target.closest('[data-piece]')
  if (!selected?.grip && !node) return
  event.preventDefault()
  if (!selected?.grip) selectPiece(Number(node.dataset.piece), false)
  rotatePiece()
})

board.addEventListener('pointerdown', event => {
  if (event.button !== 0 || game.paused) return
  stopWheel()
  if (gesture) {
    if (gesture.touch && event.pointerType === 'touch') startPinch(event)
    return
  }
  if (!event.isPrimary) return
  const node = event.target.closest('[data-piece]')
  const carrying = Boolean(selected?.grip)
  const id = carrying ? selected.id : node ? Number(node.dataset.piece) : null
  const point = boardPoint(event.clientX, event.clientY)
  const group = byId.get(id)
  gesture = {
    id, pointer: event.pointerId, x: event.clientX, y: event.clientY, center: viewCenter(),
    offset: group && { x: point.x - group.x, y: point.y - group.y },
    scale: camera.width / boardRect.width, mode: carrying ? 'piece' : null, touch: event.pointerType === 'touch',
    current: { x: event.clientX, y: event.clientY },
  }
  board.setPointerCapture(event.pointerId)
})

function updateGesture(event) {
  if (gesture?.mode === 'pinch') return movePinch(event)
  if (!gesture || gesture.pointer !== event.pointerId) return
  gesture.current.x = event.clientX
  gesture.current.y = event.clientY
  const dx = event.clientX - gesture.x
  const dy = event.clientY - gesture.y
  if (!gesture.mode && Math.hypot(dx, dy) > 4) {
    if (gesture.id !== null) {
      gesture.mode = 'piece'
      takePiece(gesture.id, gesture.offset)
    } else if (zoom > 1) gesture.mode = 'pan'
    if (gesture.mode) board.setAttribute('data-dragging', gesture.mode)
  }
  const { mode, center, scale } = gesture
  if (mode === 'piece') {
    moveHeld(event)
  } else if (mode === 'pan') {
    setView(center.x - dx * scale, center.y - dy * scale)
  }
}

board.addEventListener('pointermove', event => {
  if (thumbnailBounds) {
    const { left, top, right, bottom } = thumbnailBounds
    thumbnail.classList.toggle('dim', event.clientX >= left && event.clientX <= right &&
      event.clientY >= top && event.clientY <= bottom)
  }
  if (!gesture && selected?.grip && event.pointerType === 'mouse') moveHeld(event)
  else updateGesture(event)
})
board.addEventListener('pointerleave', () => thumbnail.classList.remove('dim'))

function cancelGesture() {
  if (!gesture) return
  const { mode, pointer, secondPointer } = gesture
  gesture = null
  board.removeAttribute('data-dragging')
  for (const id of [pointer, secondPointer]) {
    if (id !== undefined && board.hasPointerCapture(id)) board.releasePointerCapture(id)
  }
  if (mode === 'piece') clearSelection()
}

function ownsPointer(event) {
  return gesture && (event.pointerId === gesture.pointer || event.pointerId === gesture.secondPointer)
}

board.addEventListener('pointerup', event => {
  if (!ownsPointer(event)) return
  if (gesture.mode === 'pinch') return cancelGesture()
  updateGesture(event)
  const { id, mode, offset } = gesture
  gesture = null
  board.removeAttribute('data-dragging')
  if (mode === 'piece') finishMove()
  else if (!mode && id !== null) {
    if (event.pointerType === 'mouse') takePiece(id, offset)
    else if (game.orientation === 'shuffled' || turnsFor(id)) {
      selectPiece(id, false)
      rotatePiece()
    } else if (selected?.group === byId.get(id)) clearSelection()
    else selectPiece(id, false)
  } else if (!mode && selected && event.pointerType !== 'mouse') {
    const point = boardPoint(event.clientX, event.clientY)
    const { id, group } = selected
    Object.assign(group, atPoint(puzzle.pieces[id], point, group.turns))
    finishMove()
  }
})
for (const type of ['pointercancel', 'lostpointercapture']) {
  board.addEventListener(type, event => {
    if (ownsPointer(event)) cancelGesture()
  })
}
function cancelPointerMove() {
  cancelGesture()
  if (selected?.grip) clearSelection()
}
window.addEventListener('blur', cancelPointerMove)
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') cancelPointerMove()
})
board.addEventListener('wheel', event => {
  event.preventDefault()
  if (game.paused || (gesture && gesture.mode !== 'piece')) return
  const scale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 24 :
    event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? board.clientHeight : 1
  const delta = Math.max(-180, Math.min(180, event.deltaY * scale))
  if (!delta) return
  const point = boardPoint(event.clientX, event.clientY)
  const factor = Math.exp(-delta / 420)
  // Small trackpad deltas already arrive smoothly. Ease discrete wheel steps
  // and accumulate their target, keeping the pixel under the pointer fixed.
  if (selected?.grip || reduceMotion() || (Math.abs(delta) < 40 && !wheelFrame)) {
    zoomTable(factor, point)
    if (selected?.grip) moveHeld(event)
    return
  }
  wheelAnchor = point
  wheelTarget = Math.min(4, Math.max(1, (wheelFrame ? wheelTarget : zoom) * factor))
  if (wheelFrame || wheelTarget === zoom) return
  let previous = performance.now()
  function step(now) {
    const remaining = (wheelTarget - zoom) * Math.exp(-Math.max(1, now - previous) / 25)
    previous = now
    const next = Math.abs(remaining) < .003 ? wheelTarget : wheelTarget - remaining
    zoomTable(next / zoom, wheelAnchor)
    if (next !== wheelTarget) wheelFrame = requestAnimationFrame(step)
  }
  wheelFrame = requestAnimationFrame(step)
}, { passive: false })

$('zoom-in').addEventListener('click', () => zoomTable(1.36))
$('zoom-out').addEventListener('click', () => zoomTable(1 / 1.36))
$('zoom-fit').addEventListener('click', () => zoomTable(1 / zoom))

function syncFullscreen() {
  cancelGesture()
  clearSelection()
  const active = document.fullscreenElement === document.documentElement
  document.documentElement.classList.toggle('puzzle-fullscreen', active)
  const button = $('fullscreen-toggle')
  button.setAttribute('aria-pressed', String(active))
  button.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen')
  button.title = active ? 'Exit fullscreen' : 'Enter fullscreen'
  $('fullscreen-icon').setAttribute('href', active ? '#i-fullscreen-exit' : '#i-fullscreen')
  $('fullscreen-exit').hidden = !active
  refreshLayout(true)
}

$('fullscreen-toggle').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    toast('Fullscreen is unavailable in this browser.')
  }
})
$('fullscreen-exit').addEventListener('click', async () => {
  try {
    await document.exitFullscreen()
  } catch {
    announce('Could not exit fullscreen. Press Escape to leave fullscreen.')
  }
})
document.addEventListener('fullscreenchange', syncFullscreen)
if (!document.fullscreenEnabled) $('fullscreen-toggle').disabled = true

const guideOptions = $('guide-options')
function positionOptions() {
  const button = $('guide-toggle').getBoundingClientRect()
  guideOptions.style.left = Math.max(8, Math.min(button.left, innerWidth - guideOptions.offsetWidth - 8)) + 'px'
  guideOptions.style.bottom = innerHeight - button.top + 10 + 'px'
}
guideOptions.addEventListener('toggle', event => {
  if (event.newState === 'open') positionOptions()
})
guideOptions.addEventListener('change', event => {
  const { name, value } = event.target
  if (name === 'corner') game.corner = value
  else {
    game.guide = value === 'background'
    game.thumbnail = value === 'thumbnail'
  }
  if (game.thumbnail || thumbnailBounds) {
    cancelGesture()
    clearSelection()
    refreshLayout()
  }
  renderBoardState()
  positionOptions()
  persist()
})

$('frame-toggle').addEventListener('click', () => {
  game.frame = !game.frame
  renderBoardState()
  persist()
})

$('edge-toggle').addEventListener('click', () => {
  cancelGesture()
  clearSelection()
  game.edges = !game.edges
  renderLoose()
  renderBoardState()
  persist()
})

$('shuffle').addEventListener('click', () => {
  cancelGesture()
  clearSelection()
  game.order = shuffle(game.order)
  const joined = new Set(game.groups.flat())
  for (const id of game.order) {
    if (joined.has(id)) continue
    delete game.positions[id]
    delete game.turns[id]
  }
  game.rotationSeed = newSeed()
  makeInitialTurns()
  refreshLayout(true)
  if (!reduceMotion()) looseLayer.animate([{ opacity: .25 }, { opacity: 1 }], { duration: 190 })
  persist()
  announce('Loose pieces shuffled.')
})

function togglePause() {
  stopWheel()
  cancelGesture()
  if (complete()) return
  clearSelection()
  game.paused = !game.paused
  syncClock()
  renderBoardState()
  persist()
  const nextControl = game.paused ? $('resume') : $('timer-toggle')
  nextControl.focus({ preventScroll: true })
}

$('timer-toggle').addEventListener('click', togglePause)
$('resume').addEventListener('click', togglePause)

function showDialog(dialog) {
  if (!dialog.open) dialog.showModal()
  syncClock()
  persist()
}

function openSetup(photoId = game.photoId) {
  cancelGesture()
  clearSelection()
  shelfButton.value = starterPhotos[0].id
  bankButton.value = imageBank[0].id
  fillPhotoSelect(photoId)
  countSelect.value = levels.includes(game.count) ? game.count : 150
  patternSelect.value = game.pattern
  orientationSelect.value = game.orientation
  $('setup-form').elements.shape.value = game.shape
  $('replace-note').hidden = complete() || !game.started
  showDialog(setup)
  refreshSetupPhoto()
}

function fillPhotoSelect(photoId) {
  const bank = imageBank.some(photo => photo.id === photoId)
  const photos = bank ? imageBank : photoShelf()
  bankButton.setAttribute('aria-pressed', bank)
  shelfButton.setAttribute('aria-pressed', !bank)
  photoSelect.replaceChildren(...photos.map(photo => new Option(photo.name, photo.id)))
  photoSelect.value = photoId
  renderPhotoShelf(photos)
}

for (const button of [shelfButton, bankButton]) {
  button.addEventListener('click', () => {
    fillPhotoSelect(button.value)
    refreshSetupPhoto()
  })
}

async function loadSetupPreview(photo) {
  // Show the matching thumbnail until the full photo is ready. Only the
  // current request can enable Start or report a failure after a quick switch.
  const image = photoImage(photo, 'setup-img')
  image.hidden = true
  setupPreview.replaceChildren(image, icon('expand'))
  if (photo.thumbnail) setupPreview.prepend(photoThumbnail(photo))
  setupPreview.disabled = startButton.disabled = true
  startButton.textContent = 'Loading photo…'
  startButton.hidden = false
  $('photo-error').hidden = $('retry-photo').hidden = true
  try {
    await image.decode()
  } catch {
    if (!image.isConnected) return
    startButton.hidden = true
    $('photo-error').hidden = $('retry-photo').hidden = false
    return
  }
  if (!image.isConnected) return
  image.hidden = false
  setupPreview.disabled = startButton.disabled = false
  startButton.textContent = 'Start puzzle'
}

function refreshSetupPhoto() {
  const photo = findPhoto(photoSelect.value)
  const bank = imageBank.includes(photo)
  const collection = bank ? bankButton : shelfButton
  collection.value = photo.id
  loadSetupPreview(photo)
  $('photo-credit').hidden = !bank
  if (bank) {
    $('photo-source').href = photo.creditUrl
    $('photo-source').textContent = photo.author
  }
  for (const button of photoList.children) {
    if (button.dataset.photo === photo.id) button.setAttribute('aria-current', 'true')
    else button.removeAttribute('aria-current')
  }
  const selectedTile = photoList.querySelector('[aria-current="true"]')
  const gallery = photoList.getBoundingClientRect()
  const tile = selectedTile.getBoundingClientRect()
  if (tile.top < gallery.top) photoList.scrollTop -= gallery.top - tile.top
  if (tile.bottom > gallery.bottom) photoList.scrollTop += tile.bottom - gallery.bottom
  $('remove-photo').hidden = photo.id === game.photoId || !uploads.some(upload => upload.id === photo.id)
  updatePieceCounts()
}

function updatePieceCounts() {
  const approximate = ['squares', 'surprise'].includes($('setup-form').elements.shape.value)
  for (const option of countSelect.options) option.textContent = (approximate ? 'About ' : '') + option.value
}

for (const [key, shape] of Object.entries(shapes)) {
  const option = element('label', 'shape-choice')
  const radio = element('input', 'visually-hidden')
  radio.type = 'radio'
  radio.name = 'shape'
  radio.value = key
  const description = element('span')
  description.append(icon(key === 'classic' ? 'puzzle' : key), element('strong', '', shape.name), element('small', '', shape.detail))
  option.append(radio, description)
  $('shape-options').append(option)
}
countSelect.replaceChildren(...levels.map(count => new Option(count, count)))

$('shape-options').addEventListener('change', updatePieceCounts)
photoSelect.addEventListener('change', refreshSetupPhoto)
$('retry-photo').addEventListener('click', () => loadSetupPreview(findPhoto(photoSelect.value)))
$('new-game').addEventListener('click', () => openSetup())

$('setup-form').addEventListener('submit', event => {
  event.preventDefault()
  if (startButton.disabled) return
  stopClock()
  const photo = findPhoto(photoSelect.value)
  const settings = {
    shape: event.target.elements.shape.value,
    count: Number(countSelect.value),
    pattern: patternSelect.value,
    orientation: orientationSelect.value,
    cutVersion: currentCutVersion,
    seed: newSeed(),
  }
  puzzle = generatePuzzle(photo, settings)
  game = newGame(photo.id, settings, puzzle, game)
  placed = new Set()
  setup.close()
  renderAll($('setup-img'))
  persist()
  $('new-game').focus({ preventScroll: true })
  announce(photo.name + ' puzzle started with ' + puzzle.pieces.length + ' pieces.')
})

function openReference(photo) {
  cancelGesture()
  clearSelection()
  $('preview-title').textContent = photo.name
  $('preview-img').replaceWith(photoImage(photo, 'preview-img'))
  showDialog(preview)
}

$('preview-photo').addEventListener('click', () => openReference(activePhoto()))
setupPreview.addEventListener('click', () => openReference(findPhoto(photoSelect.value)))
for (const dialog of [setup, preview, results]) {
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', syncClock)
}
results.addEventListener('close', () => {
  if (!setup.open && complete()) $('show-results').focus({ preventScroll: true })
})

function openResults() {
  const total = game.placements.length
  const seconds = Math.max(.001, game.elapsed / 1000)
  const gaps = game.placements.map((placement, index) =>
    (placement.at - (index ? game.placements[index - 1].at : 0)) / 1000)
  const average = gaps.reduce((sum, gap) => sum + gap, 0) / total
  const variance = gaps.reduce((sum, gap) => sum + (gap - average) ** 2, 0) / total
  const squaredChanges = gaps.slice(1).reduce((sum, gap, index) => sum + (gap - gaps[index]) ** 2, 0)
  const rms = Math.sqrt(squaredChanges / Math.max(1, total - 1))
  const format = number => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(number)
  const metrics = [
    ['Duration', duration(game.elapsed)], ['Pieces / second', format(total / seconds)],
    ['Pieces / minute', format(total * 60 / seconds)], ['Avg. gap', format(average) + ' s'],
    ['Gap variance', format(variance) + ' s²'], ['RMS gap change', format(rms) + ' s'],
  ]
  $('results-subtitle').textContent = activePhoto().name + ' · ' + total + ' pieces'
  $('results-stats').replaceChildren(...metrics.map(([name, value]) => {
    const tile = element('div')
    tile.append(element('dt', '', name), element('dd', '', value))
    return tile
  }))
  const tallest = Math.max(...gaps, .001)
  const step = 440 / total
  const bars = gaps.map((gap, index) => {
    const height = Math.max(1, gap * 79 / tallest)
    const bar = svg('rect', {
      x: index * step, y: 82 - height, width: Math.max(1, step - 2),
      height, rx: 1, fill: 'currentColor',
    })
    const label = svg('title')
    label.textContent = 'Placement ' + (index + 1) + ', ' + format(gap) + ' seconds'
    bar.append(label)
    return bar
  })
  $('rhythm-chart').setAttribute('aria-label', 'Time between placements. Longest gap ' + format(tallest) + ' seconds.')
  $('rhythm-chart').replaceChildren(...bars)
  showDialog(results)
}

$('show-results').addEventListener('click', openResults)
$('next-game').addEventListener('click', () => {
  results.close()
  openSetup()
})

function loadImage(file) {
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  return image.decode().then(() => image).finally(() => URL.revokeObjectURL(url))
}

async function importPhoto(file) {
  if (!file || importing) return
  importing = true
  try {
    const image = await loadImage(file)
    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    context.fillStyle = '#f7f5ed'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const source = canvas.toDataURL('image/webp', .83)
    const duplicate = uploads.find(photo => photo.source === source)
    if (duplicate) {
      offerImportedPuzzle(duplicate.id)
      return
    }
    const photo = {
      id: 'photo-' + newSeed().toString(36) + '-' + Date.now().toString(36),
      name: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 90) || 'My photo',
      source, width: canvas.width, height: canvas.height,
    }
    const next = [...uploads, photo]
    if (JSON.stringify(next).length > maxPhotoStorage || !saveStorage(keys.photos, next)) {
      toast('This photo could not be saved. Remove a photo from the shelf to make room, or check browser storage settings.')
      return
    }
    uploads = next
    offerImportedPuzzle(photo.id)
  } catch {
    toast('This image couldn’t be opened. Try a JPEG, PNG or WebP photo.')
  } finally {
    importing = false
    fileInput.value = ''
  }
}

function offerImportedPuzzle(photoId) {
  if (preview.open) preview.close()
  if (setup.open) {
    fillPhotoSelect(photoId)
    refreshSetupPhoto()
  } else {
    if (results.open) results.close()
    openSetup(photoId)
  }
}

$('setup-import').addEventListener('click', () => fileInput.click())
fileInput.addEventListener('change', () => importPhoto(fileInput.files[0]))
$('remove-photo').addEventListener('click', () => {
  const photo = findPhoto(photoSelect.value)
  if (photo.id === game.photoId || !uploads.includes(photo)) return
  const next = uploads.filter(upload => upload !== photo)
  if (!saveStorage(keys.photos, next)) {
    toast('This photo could not be removed from browser storage.')
    return
  }
  uploads = next
  shelfButton.value = starterPhotos[0].id
  fillPhotoSelect(game.photoId)
  refreshSetupPhoto()
  photoSelect.focus()
  toast('Photo removed from the shelf.')
})

const containsFiles = event => event.dataTransfer?.types.includes('Files')
document.addEventListener('dragenter', event => {
  if (!containsFiles(event)) return
  event.preventDefault()
  dragDepth++
  $('drop-overlay').hidden = activeDialog()
})
document.addEventListener('dragover', event => {
  if (!containsFiles(event)) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'copy'
})
document.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth) $('drop-overlay').hidden = true
})
document.addEventListener('drop', event => {
  if (!containsFiles(event) && !event.dataTransfer?.files.length) return
  event.preventDefault()
  dragDepth = 0
  $('drop-overlay').hidden = true
  importPhoto(event.dataTransfer.files[0])
})

document.addEventListener('visibilitychange', () => {
  syncClock()
  if (document.hidden) persist()
})
window.addEventListener('pagehide', () => {
  stopClock()
  persist()
})
window.addEventListener('pageshow', syncClock)
setInterval(renderTime, 350)
setInterval(() => { if (startedAt !== null) persist() }, 4000)
const resizeObserver = new ResizeObserver(() => {
  const rect = board.getBoundingClientRect()
  if (rect.width === boardRect.width && rect.height === boardRect.height) return
  cancelGesture()
  if (guideOptions.matches(':popover-open')) positionOptions()
  clearSelection()
  refreshLayout()
})
resizeObserver.observe(stage)

renderAll()
syncClock()
persist()
