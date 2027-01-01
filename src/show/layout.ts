import { diameterForSeconds, PX_PER_UNIT, TUBE_RADIUS } from '../look/constants'
import { linkOverlapFor, outlineExtent, type LookParams, type RingSpec } from '../look/ringGeometry'
import type { TimedShow, TimedSong } from './types'

// Layout works in poster px (x right, y down from the sheet's top left), measured from the
// reference poster. Ring specs come out in world units with the sheet centered on the origin.

const SHEET: [number, number] = [3900, 5700]
/** Column centers on the poster: set 1, set 2, encore. */
const COLUMN_X = [962, 1950, 2853]
const COLUMN_PITCH = 950
const TOP = 350
const BOTTOM_MARGIN = 250
const RIGHT_MARGIN = 1047
/** Least space between the rings of neighboring columns. */
const COLUMN_GAP = 120
/** Space between rings after a full stop, and after a soft segue (nearly touching). */
const GAP = 90
const SOFT_GAP = 6
/** A set taller than this (a costume set, usually) is split into two columns, close together. */
const MAX_COLUMN = 1.4 * SHEET[1]
/** Space between the two halves of a split set, and how much lower the second half starts. */
const SPLIT_GAP = 50
const SPLIT_DROP = 220
/** Title and legend: top on the poster, offset left from the column center, and size. */
const TEXT = { top: 1560, left: 278, height: 1600, gap: 250 }

export interface PlacedRing {
  song: TimedSong
  set: string
  spec: RingSpec
}

export interface ShowLayout {
  /** Sheet size in poster px. Always 2:3-ish like the poster, and larger when a show needs more room. */
  sheet: [number, number]
  rings: PlacedRing[]
  /** Top left of the title and legend, in poster px. */
  text: { x: number; y: number }
}

const isEncore = (label: string) => label.toUpperCase().startsWith('E')

/** Shape, size and links for one set's rings, before they have a place on the sheet. */
function specsForSet(songs: TimedSong[]): RingSpec[] {
  const specs = songs.map(
    (song): RingSpec => ({
      seed: song.title,
      shape: song.isCover ? 'diamond' : 'circle',
      diameter: diameterForSeconds(song.seconds),
      center: [0, 0],
    }),
  )
  for (let start = 0; start < songs.length; start++) {
    let end = start
    while (end < songs.length - 1 && songs[end].segueNext === 'true') end++
    if (end === start) continue
    // In a chain every other ring is tipped and threads through flatter partners.
    // As on the poster, the tipped ones are the smaller half.
    const total = (parity: number) => specs.slice(start, end + 1).reduce((sum, s, i) => sum + (i % 2 === parity ? s.diameter : 0), 0) / Math.ceil((end - start + 1 - parity) / 2)
    const tipped = total(0) < total(1) ? 0 : 1
    for (let i = start; i <= end; i++) {
      const spec = specs[i]
      spec.links = []
      if (i > start) spec.links.push({ angle: Math.PI / 2 })
      if (i < end) spec.links.push({ angle: -Math.PI / 2 })
      spec.linkSide = (i - start) % 2 === 0 ? 1 : -1
      spec.linkTiltScale = (i - start) % 2 === tipped ? 1 : 0.15
    }
    start = end
  }
  return specs
}

interface Stack {
  rings: { song: TimedSong; spec: RingSpec; y: number }[]
  halfWidth: number
  bottom: number
}

/** Places rings under each other, starting at `top`. */
function stack(songs: TimedSong[], specs: RingSpec[], top: number, look: LookParams, linkOverlap: number): Stack {
  const tube = TUBE_RADIUS * PX_PER_UNIT
  let edge = top // where the next ring's outer edge goes
  let halfWidth = 0
  let lowest = top
  const rings = specs.map((spec, i) => {
    const e = outlineExtent(spec, look)
    const y = edge + tube + e.maxY * PX_PER_UNIT
    const bottom = y - e.minY * PX_PER_UNIT + tube
    const segue = songs[i].segueNext
    const linked = segue === 'true' && i < specs.length - 1
    edge = bottom + (linked ? -(linkOverlapFor(spec, specs[i + 1], look, linkOverlap) * PX_PER_UNIT + 2 * tube) : segue === 'soft' ? SOFT_GAP : GAP)
    halfWidth = Math.max(halfWidth, tube + PX_PER_UNIT * Math.max(-e.minX, e.maxX))
    lowest = Math.max(lowest, bottom)
    return { song: songs[i], spec, y }
  })
  return { rings, halfWidth, bottom: lowest }
}

/** Where to split a set: the most even place that doesn't break a segue, or failing that, only a soft one. 0 when it's all one chain. */
function splitPoint(songs: TimedSong[], { rings, bottom }: Stack): number {
  const middle = (TOP + bottom) / 2
  for (const segue of ['none', 'soft']) {
    const places = songs.flatMap((_, i) => (i > 0 && songs[i - 1].segueNext === segue ? [i] : []))
    const off = (i: number) => Math.abs((rings[i - 1].y + rings[i].y) / 2 - middle)
    if (places.length > 0) return places.reduce((best, i) => (off(i) < off(best) ? i : best))
  }
  return 0
}

/** One set around x = 0: a single column, or two when it's very long. Read the left one first. */
function layoutSet(songs: TimedSong[], look: LookParams, linkOverlap: number) {
  const specs = specsForSet(songs)
  const whole = stack(songs, specs, TOP, look, linkOverlap)
  const at = whole.bottom > MAX_COLUMN ? splitPoint(songs, whole) : 0
  if (at === 0) return { ...whole, rings: whole.rings.map((r) => ({ ...r, x: 0 })) }
  const left = stack(songs.slice(0, at), specs.slice(0, at), TOP, look, linkOverlap)
  const right = stack(songs.slice(at), specs.slice(at), TOP + SPLIT_DROP, look, linkOverlap)
  const halfWidth = left.halfWidth + right.halfWidth + SPLIT_GAP / 2
  return {
    rings: [
      ...left.rings.map((r) => ({ ...r, x: left.halfWidth - halfWidth })),
      ...right.rings.map((r) => ({ ...r, x: halfWidth - right.halfWidth })),
    ],
    halfWidth,
    bottom: Math.max(left.bottom, right.bottom),
  }
}

export function layoutShow(show: TimedShow, look: LookParams, linkOverlap: number): ShowLayout {
  const mainSets = show.sets.filter((s) => !isEncore(s.label))
  const encores = show.sets.filter((s) => isEncore(s.label))
  // The right column holds the first encore with the title and legend under it, even when there's no encore.
  const textColumn = Math.max(COLUMN_X.length - 1, mainSets.length)

  const columns = [
    ...mainSets.map((set, i) => ({ set, column: i })),
    ...encores.map((set, i) => ({ set, column: textColumn + i })),
  ].map(({ set, column }) => ({ set, column, ...layoutSet(set.songs, look, linkOverlap) }))

  // Poster columns, pushed right only when two neighbors have rings too big to sit side by side.
  const lastColumn = Math.max(textColumn, ...columns.map((c) => c.column))
  const halfWidths = Array.from({ length: lastColumn + 1 }, (_, i) => columns.find((c) => c.column === i)?.halfWidth ?? 0)
  // The title reaches left of its column's center, encore or not.
  halfWidths[textColumn] = Math.max(halfWidths[textColumn], TEXT.left)
  const xs: number[] = []
  for (let i = 0; i <= lastColumn; i++) {
    const usual = i < COLUMN_X.length ? COLUMN_X[i] : xs[i - 1] + COLUMN_PITCH
    xs.push(i === 0 ? Math.max(usual, halfWidths[0] + COLUMN_GAP) : Math.max(usual, xs[i - 1] + halfWidths[i - 1] + halfWidths[i] + COLUMN_GAP))
  }

  const textTop = Math.max(TEXT.top, ...columns.filter((c) => c.column === textColumn && c.rings.length > 0).map((c) => c.bottom + TEXT.gap))
  const contentBottom = Math.max(textTop + TEXT.height, ...columns.map((c) => c.bottom))
  const scale = Math.max(1, (contentBottom + BOTTOM_MARGIN) / SHEET[1], (xs[lastColumn] + RIGHT_MARGIN) / SHEET[0])
  const sheet: [number, number] = [SHEET[0] * scale, SHEET[1] * scale]

  return {
    sheet,
    text: { x: xs[textColumn] - TEXT.left, y: textTop },
    rings: columns.flatMap(({ set, column, rings }) =>
      rings.map(({ song, spec, x, y }) => ({
        song,
        set: set.label,
        spec: { ...spec, center: [(xs[column] + x - sheet[0] / 2) / PX_PER_UNIT, (sheet[1] / 2 - y) / PX_PER_UNIT] as [number, number] },
      })),
    ),
  }
}
