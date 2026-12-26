import * as THREE from 'three'
import { HOVER, MAX_RISE, TUBE_RADIUS } from './constants'
import { makeDents } from './dents'
import { hashString, rng } from './random'

export type RingShape = 'circle' | 'diamond'

/** A place where this ring threads through a neighbor. `angle` points from this ring's center toward the neighbor. */
export interface LinkSpec {
  angle: number
}

export interface RingSpec {
  /** Seed for the hand-made wobble. Use the song title so a song always looks the same. */
  seed: string
  shape: RingShape
  /** Centerline diameter (circle) or tip-to-tip centerline diagonal (diamond), in world units. */
  diameter: number
  center: [number, number]
  links?: LinkSpec[]
  /** Which way this ring tilts at its links: +1 or -1. Alternate down a chain. */
  linkSide?: 1 | -1
  /**
   * How much of the link tilt this ring takes, 0..1 (default 1). On the poster the ring that
   * passes through (usually the smaller one) is tipped, and the one it hangs from stays nearly flat.
   */
  linkTiltScale?: number
}

export interface LookParams {
  /** Radial wobble amount, as a fraction of the radius. */
  wobble: number
  /**
   * Largest seeded 3D tilt for a ring with no links, in radians. On the poster, rings are tipped
   * out of the paper plane by varying amounts, which is why some circles read as ovals and some
   * diamonds as taller or skewed.
   */
  tilt: number
  /**
   * 3D tilt for linked rings, in radians, around the link direction. Partners tilt opposite
   * ways, so each ring passes over its partner at one crossing and under at the other.
   */
  linkTilt: number
  /** Seeded wobble of the link tilt axis away from the link direction, in radians. */
  linkAxisJitter: number
  /** Extra local over/under wave at a link, in world units, mostly on the ring that stays flat. */
  linkWave: number
  /** Angular half-width of the link wave, in radians. */
  linkSpread: number
  /** Diamond corner radius as a fraction of the half side. */
  diamondCorner: number
  /** Smallest corner radius of a linked diamond, in world units, so its neighbor's tube fits inside the corner. */
  linkCorner: number
  /** Diamond tip-to-tip diagonal relative to a circle's diameter for the same length. */
  diamondScale: number
  /** Random tube thickness variation, as a fraction of tube radius. */
  tubeLumps: number
  /** How far the clay's dents push the surface in and out, as a fraction of tube radius. 0 = off. */
  dents: number
}

export const DEFAULT_LOOK: LookParams = {
  wobble: 0.025,
  tilt: 0.68,
  linkTilt: 0.7,
  linkAxisJitter: 0.25,
  linkWave: 1,
  linkSpread: 0.75,
  diamondCorner: 0.22,
  linkCorner: 0.3,
  diamondScale: 1.15,
  tubeLumps: 0.035,
  dents: 0.09,
}

const SAMPLES = 240

/** Points around a rounded square standing on its point, evenly spaced by arc length, starting at the right tip, counter-clockwise. */
function roundedDiamond(halfDiag: number, cornerFrac: number, minCorner: number, n: number): THREE.Vector2[] {
  // Rounded square with half side s and corner radius c, rotated 45 degrees.
  // Tip distance from center = s*sqrt2 - c*(sqrt2 - 1).
  let s = halfDiag / (Math.SQRT2 - cornerFrac * (Math.SQRT2 - 1))
  let c = cornerFrac * s
  if (c < minCorner) {
    c = Math.min(minCorner, halfDiag * 0.6) // still a diamond, however small
    s = (halfDiag + c * (Math.SQRT2 - 1)) / Math.SQRT2
  }
  const inner = s - c
  // Build the path in the axis-aligned frame, then rotate by 45 degrees.
  const straight = 2 * inner
  const arc = (Math.PI / 2) * c
  const perim = 4 * (straight + arc)
  const pts: THREE.Vector2[] = []
  const corners: [number, number][] = [
    [inner, inner],
    [-inner, inner],
    [-inner, -inner],
    [inner, -inner],
  ]
  for (let i = 0; i < n; i++) {
    // Start at the middle of the top-right corner arc (which becomes the right tip after rotation by -45).
    let d = ((i / n) * perim + arc / 2) % perim
    let p = new THREE.Vector2()
    for (let q = 0; q < 4; q++) {
      const a0 = (q * Math.PI) / 2
      if (d <= arc) {
        const a = a0 + d / c
        p.set(corners[q][0] + c * Math.cos(a), corners[q][1] + c * Math.sin(a))
        break
      }
      d -= arc
      if (d <= straight) {
        const t = d / straight
        const [x0, y0] = corners[q]
        const [x1, y1] = corners[(q + 1) % 4]
        // edge after corner q goes in the direction of a0 + 90deg, offset by c along a0 + 90deg normal
        const nx = Math.cos(a0 + Math.PI / 2)
        const ny = Math.sin(a0 + Math.PI / 2)
        p.set(x0 + (x1 - x0) * t + nx * c, y0 + (y1 - y0) * t + ny * c)
        break
      }
      d -= straight
    }
    p = p.rotateAround(new THREE.Vector2(0, 0), -Math.PI / 4)
    pts.push(p)
  }
  return pts
}

function angleDiff(a: number, b: number): number {
  let d = a - b
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  return d
}

/** The ring's centerline in local 2D (no wobble applied yet to z), before translation to its center. */
export function ringOutline(spec: RingSpec, look: LookParams): THREE.Vector2[] {
  const rand = rng(hashString(spec.seed))
  const r = spec.diameter / 2
  const base =
    spec.shape === 'circle'
      ? Array.from({ length: SAMPLES }, (_, i) => {
          const a = (i / SAMPLES) * Math.PI * 2
          return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)
        })
      : roundedDiamond(r * look.diamondScale, look.diamondCorner, spec.links?.length ? look.linkCorner : 0, SAMPLES)

  // Low-frequency radial wobble, seeded per song: a slight egg, a slight lean, never a perfect shape.
  const harmonics = [2, 3, 4].map((n) => ({
    n,
    // Diamonds keep straighter sides than circles on the poster.
    amp: ((spec.shape === 'diamond' ? 0.35 : 1) * look.wobble * (0.5 + rand())) / (n - 1),
    phase: rand() * Math.PI * 2,
  }))
  const lean = (rand() - 0.5) * (spec.shape === 'diamond' ? 0.16 : 0) // diamonds sit a few degrees off true
  return base.map((p) => {
    const a = Math.atan2(p.y, p.x)
    let f = 1
    for (const h of harmonics) f += h.amp * Math.sin(h.n * a + h.phase)
    return p.clone().multiplyScalar(f).rotateAround(new THREE.Vector2(), lean)
  })
}

/**
 * The ring's centerline in 3D, relative to its center (z relative to HOVER). Built flat, plus a
 * small local over/under wave at each link, then tipped out of the paper plane:
 * - a ring with links tilts by `linkTilt` around its link direction (jittered per song), with
 *   `linkSide` picking the direction so partners lean opposite ways and thread through each other;
 * - a ring with no links gets a seeded tilt around a roughly upright axis, for variation.
 */
export function ringCenterline(spec: RingSpec, look: LookParams): THREE.Vector3[] {
  const rand = rng(hashString(spec.seed) ^ 0x9e3779b9)
  const outline = ringOutline(spec, look)
  const zPhase = rand() * Math.PI * 2
  const links = spec.links ?? []
  const side = spec.linkSide ?? 1
  // Link axis, folded into the upper half plane (a chain ring links up and down: both lie on one axis).
  const fold = (a: number) => (Math.sin(a) < 0 || (Math.sin(a) === 0 && Math.cos(a) < 0) ? a + Math.PI : a)
  const linkAxis = links.length
    ? Math.atan2(
        links.reduce((s, l) => s + Math.sin(fold(l.angle)), 0),
        links.reduce((s, l) => s + Math.cos(fold(l.angle)), 0),
      )
    : 0
  // Side of the axis that rises when side = +1 (the right side for a vertical axis).
  const perp = new THREE.Vector2(Math.sin(linkAxis), -Math.cos(linkAxis))
  const r = spec.diameter / 2
  // The wave mostly belongs to the ring that stays flat; a fully tipped ring keeps straight sides.
  const wave = look.linkWave * (1 - 0.85 * (spec.linkTiltScale ?? 1))
  const flat = outline.map((p) => {
    const a = Math.atan2(p.y, p.x)
    let z = 0.025 * Math.sin(2 * a + zPhase)
    for (const link of links) {
      // Extra local lift at each crossing, in the same direction as the tilt.
      const w = Math.exp(-((angleDiff(a, link.angle) / look.linkSpread) ** 2))
      z += side * wave * (p.dot(perp) / r) * w
    }
    return new THREE.Vector3(p.x, p.y, z)
  })

  let axisAngle: number
  let tilt: number
  if (links.length > 0) {
    axisAngle = linkAxis + (rand() - 0.5) * 2 * look.linkAxisJitter
    tilt = side * look.linkTilt * (spec.linkTiltScale ?? 1) * (0.85 + 0.3 * rand())
  } else {
    // Poster circles tilt about 13 to 39 degrees, mostly around an upright-ish axis, to either side.
    axisAngle = Math.PI / 2 + (rand() - 0.5) * 2
    tilt = (rand() < 0.5 ? -1 : 1) * look.tilt * (0.35 + 0.65 * rand())
  }
  // A very long song's ring would dip into the paper at full tilt, so big rings tip less.
  const maxTilt = Math.asin(Math.min(1, MAX_RISE / (r * (spec.shape === 'diamond' ? look.diamondScale : 1))))
  tilt = THREE.MathUtils.clamp(tilt, -maxTilt, maxTilt)
  // Rotating by +tilt around an in-plane axis lifts the side to the axis' right (clockwise from it).
  // With a vertical axis and side = +1: left side (x < 0) goes down, right side goes up.
  const axis = new THREE.Vector3(Math.cos(axisAngle), Math.sin(axisAngle), 0)
  const q = new THREE.Quaternion().setFromAxisAngle(axis, -tilt)
  return flat.map((p) => p.applyQuaternion(q))
}

/** Gap to leave between the tubes of two linked rings, in world units. */
const LINK_GAP = 0.02

/** Closest approach of two rings' tube surfaces, with `lower` shifted up by `dy`. Negative means they cut into each other. */
function tubeGap(upper: THREE.Vector3[], lower: THREE.Vector3[], dy: number): number {
  let min = Infinity
  for (const p of upper) {
    for (const q of lower) min = Math.min(min, (p.x - q.x) ** 2 + (p.y - q.y - dy) ** 2 + (p.z - q.z) ** 2)
  }
  return Math.sqrt(min) - 2 * TUBE_RADIUS
}

/**
 * How far the lower ring's top reaches above the upper ring's bottom (centerlines, world units):
 * the least, from `min` up, that lets the two tubes pass without cutting into each other.
 * A ring linked at both ends must also keep its two neighbors apart inside it, which caps the overlap.
 */
export function linkOverlapFor(upper: RingSpec, lower: RingSpec, look: LookParams, min: number): number {
  const a = ringCenterline(upper, look)
  const b = ringCenterline(lower, look)
  const ea = outlineExtent(upper, look)
  const eb = outlineExtent(lower, look)
  const room = (spec: RingSpec, e: Extent) => ((spec.links?.length ?? 0) > 1 ? (e.maxY - e.minY - 2 * TUBE_RADIUS) / 2 : Infinity)
  const max = Math.max(min, Math.min(1.1, room(upper, ea), room(lower, eb)))
  for (let overlap = min; overlap < max; overlap += 0.02) {
    if (tubeGap(a, b, ea.minY + overlap - eb.maxY) >= LINK_GAP) return overlap
  }
  return max
}

/** The tube's first and last rows (and columns) are the same points: share their normals so no crease shows. */
function weldSeams(normal: THREE.BufferAttribute, tubular: number, radial: number) {
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const weld = (i: number, j: number) => {
    a.fromBufferAttribute(normal, i).add(b.fromBufferAttribute(normal, j)).normalize()
    normal.setXYZ(i, a.x, a.y, a.z)
    normal.setXYZ(j, a.x, a.y, a.z)
  }
  const row = radial + 1
  for (let i = 0; i <= tubular; i++) weld(i * row, i * row + radial)
  for (let j = 0; j <= radial; j++) weld(j, tubular * row + j)
}

/** Build the clay tube around the tilted centerline. */
export function buildRingGeometry(spec: RingSpec, look: LookParams): THREE.TubeGeometry {
  const rand = rng(hashString(spec.seed) ^ 0x51ed270b)
  const pts = ringCenterline(spec, look).map((p) => new THREE.Vector3(p.x + spec.center[0], p.y + spec.center[1], p.z + HOVER))
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal')
  const tubular = 360
  const radial = 28
  const geo = new THREE.TubeGeometry(curve, tubular, TUBE_RADIUS, radial, true)

  // Lumpy tube: vary thickness slowly along the ring, like a hand-rolled coil.
  const lumpScale = spec.shape === 'diamond' ? 0.3 : 1 // lumps on straight sides read as wavy edges
  const lumps = [3, 5, 8].map((n) => ({ n, amp: lumpScale * look.tubeLumps * (0.4 + rand() * 0.8), ph: rand() * Math.PI * 2 }))
  const dent = makeDents(hashString(spec.seed) ^ 0x2c1b3c6d, curve.getLength())
  const pos = geo.attributes.position as THREE.BufferAttribute
  const center = new THREE.Vector3()
  const v = new THREE.Vector3()
  for (let i = 0; i <= tubular; i++) {
    const u = i / tubular
    curve.getPointAt(u % 1, center)
    let f = 1
    for (const l of lumps) f += l.amp * Math.sin(l.n * u * Math.PI * 2 + l.ph)
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j
      const d = look.dents * dent(u % 1, (j / radial) % 1)
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(f + d).add(center)
      pos.setXYZ(idx, v.x, v.y, v.z)
    }
  }
  geo.computeVertexNormals()
  weldSeams(geo.attributes.normal as THREE.BufferAttribute, tubular, radial)
  return geo
}

export interface Extent {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

/** Extent of a ring's centerline as seen from above, after wobble and tilt (relative to its center). */
export function outlineExtent(spec: RingSpec, look: LookParams): Extent {
  const e: Extent = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  for (const p of ringCenterline(spec, look)) {
    e.minX = Math.min(e.minX, p.x)
    e.maxX = Math.max(e.maxX, p.x)
    e.minY = Math.min(e.minY, p.y)
    e.maxY = Math.max(e.maxY, p.y)
  }
  return e
}
