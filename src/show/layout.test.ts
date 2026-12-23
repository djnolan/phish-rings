import { expect, test } from 'vitest'
import { PX_PER_UNIT, TUBE_RADIUS } from '../look/constants'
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
    // Linked tubes press into each other a little at the crossing (as in the approved spike pair), so only check the rest.
    if (a.song.segueNext !== 'true') expect(clearance(a.spec, b.spec), name).toBeGreaterThan(0)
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

test('ring area tracks song length with no minimum size', () => {
  const rings = lay(show).rings
  const d = (t: string) => rings.find((r) => r.song.title === t)!.spec.diameter
  expect((d('You Enjoy Myself') / d('Low Rider')) ** 2).toBeCloseTo(1435 / 125)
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

test('color scales', () => {
  expect(yearRange(show, 'fixed', 2026)).toEqual([1983, 2026])
  expect(yearRange(show, 'show')).toEqual([1984, 2003])
  expect(colorForYear(1984, [1984, 2003])).toBe('#5697c1')
  expect(colorForYear(2003, [1984, 2003])).toBe('#220e1e')
})
