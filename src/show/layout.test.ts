import { expect, test } from 'vitest'
import { diameterForSeconds, MIN_RING_SECONDS, PX_PER_UNIT, TUBE_RADIUS } from '../look/constants'
import { ringCenterline, type RingSpec } from '../look/ringGeometry'
import { TUNING } from '../look/tuning'
import worcester from './2003-02-26.json'
import { colorForYear, yearRange } from './colors'
import { layoutShow } from './layout'
import { hasAllLengths, type Segue, type Show, type TimedShow, type TimedSong } from './types'

const show = worcester as TimedShow
const lay = (s: TimedShow) => layoutShow(s, TUNING.shape, TUNING.linkOverlap)

const points = (spec: RingSpec) => ringCenterline(spec, TUNING.shape).map((p) => [p.x + spec.center[0], p.y + spec.center[1], p.z])

/** Closest approach of two rings' tube surfaces. Negative means the clay overlaps. */
function clearance(a: RingSpec, b: RingSpec): number {
  let min = Infinity
  for (const p of points(a)) for (const q of points(b)) min = Math.min(min, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))
  return min - 2 * TUBE_RADIUS
}

/** Linking number from the signed crossings seen from above. 0 = the rings come apart. */
function linking(a: RingSpec, b: RingSpec): number {
  const A = points(a)
  const B = points(b)
  let sum = 0
  A.forEach((p, i) => {
    const p2 = A[(i + 1) % A.length]
    B.forEach((q, j) => {
      const q2 = B[(j + 1) % B.length]
      const [rx, ry, sx, sy] = [p2[0] - p[0], p2[1] - p[1], q2[0] - q[0], q2[1] - q[1]]
      const den = rx * sy - ry * sx
      if (den === 0) return
      const t = ((q[0] - p[0]) * sy - (q[1] - p[1]) * sx) / den
      const u = ((q[0] - p[0]) * ry - (q[1] - p[1]) * rx) / den
      if (t < 0 || t >= 1 || u < 0 || u >= 1) return
      const over = p[2] + t * (p2[2] - p[2]) > q[2] + u * (q2[2] - q[2])
      sum += Math.sign(den) * (over ? 1 : -1)
    })
  })
  return Math.abs(sum / 2)
}

function checkNeighbors(s: TimedShow) {
  const rings = lay(s).rings
  for (let i = 1; i < rings.length; i++) {
    const [a, b] = [rings[i - 1], rings[i]]
    if (a.set !== b.set) continue
    const name = `${a.song.title} / ${b.song.title}`
    expect(linking(a.spec, b.spec), name).toBe(a.song.segueNext === 'true' ? 1 : 0)
    // Tolerance: a tiny linked ring has barely enough room inside for both neighbors' tubes.
    expect(clearance(a.spec, b.spec), name).toBeGreaterThan(a.song.segueNext === 'true' ? -0.1 : 0)
  }
}

const song = (title: string, seconds: number, segueNext: Segue = 'none', isCover = false): TimedSong => ({ title, seconds, debutYear: 1995, isCover, segueNext })
const made = (...sets: [string, TimedSong[]][]): TimedShow => ({ date: '1997-01-01', venue: '', city: 'X, NY', sets: sets.map(([label, songs]) => ({ label, songs })) })

test('Worcester: 19 songs with real lengths on a poster-size sheet', () => {
  expect(hasAllLengths(worcester as Show)).toBe(true)
  const { sheet, rings } = lay(show)
  expect(rings).toHaveLength(19)
  expect(sheet).toEqual([3900, 5700])
})

test('Worcester: true segues thread through each other, everything else stays apart', () => checkNeighbors(show))

test('ring area tracks song length, down to a minimum size', () => {
  const rings = lay(show).rings
  const d = (t: string) => rings.find((r) => r.song.title === t)!.spec.diameter
  expect((d('You Enjoy Myself') / d('Blue Skies')) ** 2).toBeCloseTo(1435 / 180)
  expect(d('Low Rider')).toBe(diameterForSeconds(MIN_RING_SECONDS)) // 2:05
})

test('very short songs link without pressing their neighbors into each other', () => {
  const { rings } = lay(made(['1', [song('Simple', 563, 'true'), song('Catapult', 70, 'true'), song('Simple', 108, 'true'), song('The Lizards', 709)]]))
  rings.forEach((a, i) => rings.slice(i + 1).forEach((b) => expect(clearance(a.spec, b.spec), `${a.song.title} / ${b.song.title}`).toBeGreaterThan(-0.05)))
})

test('a costume set becomes two close, offset columns without breaking a segue', () => {
  const album = Array.from({ length: 29 }, (_, i) => song(`Album ${i}`, 120 + ((i * 97) % 300), i > 11 && i < 16 ? 'true' : 'none', true))
  const s = made(['1', [song('a', 500), song('b', 300)]], ['2', album], ['3', [song('c', 900)]], ['E', [song('d', 300)]])
  checkNeighbors(s)
  const { sheet, rings } = lay(s)
  expect(sheet[1]).toBeLessThan(5700 * 1.5)
  const set2 = rings.filter((r) => r.set === '2')
  const xs = [...new Set(set2.map((r) => r.spec.center[0]))]
  expect(xs).toHaveLength(2)
  const right = set2.findIndex((r) => r.spec.center[0] === xs[1])
  expect(xs[1]).toBeGreaterThan(xs[0])
  expect(set2.slice(right).every((r) => r.spec.center[0] === xs[1])).toBe(true) // left column first, then right
  expect(set2[right - 1].song.segueNext).toBe('none')
  const xsOf = (part: typeof set2) => part.flatMap((r) => points(r.spec).map((p) => p[0]))
  expect(Math.min(...xsOf(set2.slice(right))) - Math.max(...xsOf(set2.slice(0, right)))).toBeGreaterThan(2 * TUBE_RADIUS)
  // Set 3 stays clear of the wider set 2.
  const edge = Math.max(...set2.map((r) => r.spec.center[0] + r.spec.diameter / 2))
  const c = rings.find((r) => r.song.title === 'c')!
  expect(c.spec.center[0] - c.spec.diameter / 2).toBeGreaterThan(edge)
})

test('a missing length anywhere fails the whole show', () => {
  const s = structuredClone(worcester) as Show
  s.sets[1].songs[2].seconds = null
  expect(hasAllLengths(s)).toBe(false)
})

test('long chains, extra sets and huge jams fit on a larger sheet', () => {
  const chain = Array.from({ length: 7 }, (_, i) => song(`Chain ${i}`, 300 + i * 260, i < 6 ? 'true' : 'none', i % 3 === 1))
  const s = made(['1', chain], ['2', [song('Jam', 3500), song('b', 300)]], ['3', [song('Jam 2', 2400)]], ['E', [song('c', 300)]], ['E2', [song('d', 200)]])
  checkNeighbors(s)
  const { sheet, rings } = lay(s)
  expect(sheet[0] / sheet[1]).toBeCloseTo(3900 / 5700)
  const edge = (r: (typeof rings)[number], side: 1 | -1) => (r.spec.center[0] + (side * r.spec.diameter) / 2) * PX_PER_UNIT
  for (const r of rings) {
    expect(edge(r, -1)).toBeGreaterThan(-sheet[0] / 2)
    expect(edge(r, 1)).toBeLessThan(sheet[0] / 2)
    for (const other of rings) if (other.spec.center[0] > r.spec.center[0]) expect(edge(other, -1)).toBeGreaterThan(edge(r, 1))
  }
})

test('the title stays clear of a wide split set when there is no encore', () => {
  const s = made(['1', [song('a', 500)]], ['2', Array.from({ length: 35 }, (_, i) => song(`Night ${i}`, 300 + ((i * 97) % 900)))])
  const { sheet, rings, text } = lay(s)
  const right = Math.max(...rings.flatMap((r) => points(r.spec).map((p) => p[0]))) + TUBE_RADIUS
  expect(text.x - sheet[0] / 2).toBeGreaterThan(right * PX_PER_UNIT)
})

test('color scale spans the show', () => {
  expect(yearRange(show)).toEqual([1984, 2003])
  expect(colorForYear(1984, [1984, 2003])).toBe('#5697c1')
  expect(colorForYear(2003, [1984, 2003])).toBe('#220e1e')
})
