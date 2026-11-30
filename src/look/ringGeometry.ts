import * as THREE from 'three'
import { HOVER, TUBE_RADIUS } from './constants'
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
}

export interface LookParams {
  /** Radial wobble amount, as a fraction of the radius. */
  wobble: number
  /** Height of the over/under wave at a link, in world units. */
  linkWave: number
  /** Angular half-width of the link wave, in radians. */
  linkSpread: number
  /** Diamond corner radius as a fraction of the half side. */
  diamondCorner: number
  /** Diamonds on the poster stand a little taller than wide (height / width). */
  diamondAspect: number
  /** Diamond tip-to-tip diagonal relative to a circle's diameter for the same length. */
  diamondScale: number
  /** Random tube thickness variation, as a fraction of tube radius. */
  tubeLumps: number
}

export const DEFAULT_LOOK: LookParams = {
  wobble: 0.015,
  linkWave: 0.55,
  linkSpread: 0.75,
  diamondCorner: 0.22,
  diamondAspect: 1.15,
  diamondScale: 1.08,
  tubeLumps: 0.035,
}

const SAMPLES = 240

/** Points around a rounded square standing on its point, evenly spaced by arc length, starting at the right tip, counter-clockwise. */
function roundedDiamond(halfDiag: number, cornerFrac: number, n: number): THREE.Vector2[] {
  // Rounded square with half side s and corner radius c, rotated 45 degrees.
  // Tip distance from center = s*sqrt2 - c*(sqrt2 - 1).
  const k = Math.SQRT2 - cornerFrac * (Math.SQRT2 - 1)
  const s = halfDiag / k
  const c = cornerFrac * s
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
      : roundedDiamond(r * look.diamondScale, look.diamondCorner, SAMPLES).map((p) => {
          const k = Math.sqrt(look.diamondAspect) // stretch, keeping area
          return new THREE.Vector2(p.x / k, p.y * k)
        })

  // Low-frequency radial wobble, seeded per song: a slight egg, a slight lean, never a perfect shape.
  const harmonics = [2, 3, 4].map((n) => ({
    n,
    amp: (look.wobble * (0.5 + rand())) / (n - 1),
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
 * Build the clay tube. Linked rings get a localized over/under wave around each link:
 * z = +wave * sin(theta - linkAngle) * window. Both partners use the same rule, which
 * puts one ring over at one crossing and under at the other.
 */
export function buildRingGeometry(spec: RingSpec, look: LookParams): THREE.TubeGeometry {
  const rand = rng(hashString(spec.seed) ^ 0x9e3779b9)
  const outline = ringOutline(spec, look)
  const zPhase = rand() * Math.PI * 2
  const pts = outline.map((p) => {
    const a = Math.atan2(p.y, p.x)
    let z = HOVER + 0.025 * Math.sin(2 * a + zPhase)
    for (const link of spec.links ?? []) {
      const d = angleDiff(a, link.angle)
      const w = Math.exp(-((d / look.linkSpread) ** 2))
      z += look.linkWave * Math.sin(d) * w
    }
    return new THREE.Vector3(p.x + spec.center[0], p.y + spec.center[1], z)
  })
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal')
  const tubular = 360
  const radial = 28
  const geo = new THREE.TubeGeometry(curve, tubular, TUBE_RADIUS, radial, true)

  // Lumpy tube: vary thickness slowly along the ring, like a hand-rolled coil.
  const lumps = [3, 5, 8].map((n) => ({ n, amp: look.tubeLumps * (0.4 + rand() * 0.8), ph: rand() * Math.PI * 2 }))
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
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(f).add(center)
      pos.setXYZ(idx, v.x, v.y, v.z)
    }
  }
  // Keep TubeGeometry's own normals: the lumps are gentle, and recomputing would crease the seam.
  return geo
}

/** Extent of a ring's centerline along y, after wobble (local, relative to center). */
export function outlineYExtent(spec: RingSpec, look: LookParams): { minY: number; maxY: number } {
  const o = ringOutline({ ...spec, center: [0, 0] }, look)
  let minY = Infinity
  let maxY = -Infinity
  for (const p of o) {
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  return { minY, maxY }
}
