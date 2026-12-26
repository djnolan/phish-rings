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

export function layoutShow(show: TimedShow, look: LookParams, linkOverlap: number): ShowLayout {
  const mainSets = show.sets.filter((s) => !isEncore(s.label))
  const encores = show.sets.filter((s) => isEncore(s.label))
  // The right column holds the first encore with the title and legend under it, even when there's no encore.
  const textColumn = Math.max(COLUMN_X.length - 1, mainSets.length)
  const tube = TUBE_RADIUS * PX_PER_UNIT

  const columns = [
    ...mainSets.map((set, i) => ({ set, column: i })),
    ...encores.map((set, i) => ({ set, column: textColumn + i })),
  ].map(({ set, column }) => {
    let edge = TOP // where the next ring's outer edge goes
    let halfWidth = 0
    const specs = specsForSet(set.songs)
    const rings = specs.map((spec, i) => {
      const e = outlineExtent(spec, look)
      const y = edge + tube + e.maxY * PX_PER_UNIT
      const bottom = y - e.minY * PX_PER_UNIT + tube
      const segue = set.songs[i].segueNext
      const linked = segue === 'true' && i < specs.length - 1
      edge = bottom + (linked ? -(linkOverlapFor(spec, specs[i + 1], look, linkOverlap) * PX_PER_UNIT + 2 * tube) : segue === 'soft' ? SOFT_GAP : GAP)
      halfWidth = Math.max(halfWidth, tube + PX_PER_UNIT * Math.max(-e.minX, e.maxX))
      return { song: set.songs[i], spec, y, bottom }
    })
    return { set, column, rings, halfWidth, bottom: Math.max(TOP, ...rings.map((r) => r.bottom)) }
  })

  // Poster columns, pushed right only when two neighbors have rings too big to sit side by side.
  const lastColumn = Math.max(textColumn, ...columns.map((c) => c.column))
  const halfWidths = Array.from({ length: lastColumn + 1 }, (_, i) => columns.find((c) => c.column === i)?.halfWidth ?? 0)
  const xs: number[] = []
  for (let i = 0; i <= lastColumn; i++) {
    const usual = i < COLUMN_X.length ? COLUMN_X[i] : xs[i - 1] + COLUMN_PITCH
    xs.push(i === 0 ? usual : Math.max(usual, xs[i - 1] + halfWidths[i - 1] + halfWidths[i] + COLUMN_GAP))
  }

  const textTop = Math.max(TEXT.top, ...columns.filter((c) => c.column === textColumn && c.rings.length > 0).map((c) => c.bottom + TEXT.gap))
  const contentBottom = Math.max(textTop + TEXT.height, ...columns.map((c) => c.bottom))
  const scale = Math.max(1, (contentBottom + BOTTOM_MARGIN) / SHEET[1], (xs[lastColumn] + RIGHT_MARGIN) / SHEET[0])
  const sheet: [number, number] = [SHEET[0] * scale, SHEET[1] * scale]

  return {
    sheet,
    text: { x: xs[textColumn] - TEXT.left, y: textTop },
    rings: columns.flatMap(({ set, column, rings }) =>
      rings.map(({ song, spec, y }) => ({
        song,
        set: set.label,
        spec: { ...spec, center: [(xs[column] - sheet[0] / 2) / PX_PER_UNIT, (sheet[1] / 2 - y) / PX_PER_UNIT] as [number, number] },
      })),
    ),
  }
}
