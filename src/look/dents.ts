import { rng } from './random'

/** Smooth noise in 0..1 on a `nu` x `nv` grid that wraps in both directions. */
function wrappedNoise(nu: number, nv: number, rand: () => number) {
  const grid = Array.from({ length: nu * nv }, rand)
  const at = (i: number, j: number) => grid[(j % nv) * nu + (i % nu)]
  const smooth = (t: number) => t * t * (3 - 2 * t)
  return (u: number, v: number) => {
    const x = u * nu
    const y = v * nv
    const i = Math.floor(x)
    const j = Math.floor(y)
    const tx = smooth(x - i)
    const ty = smooth(y - j)
    const near = at(i, j) * (1 - tx) + at(i + 1, j) * tx
    const far = at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx
    return near * (1 - ty) + far * ty
  }
}

/**
 * Clay displacement for one ring: broad squeezes plus finger-sized dents, about -1..1, at
 * u along the ring and v around the tube (both 0..1, wrapping). Dents are the same size on
 * every ring, and each seed gets its own piece of clay. To use a scanned clay instead,
 * replace this with a lookup into its displacement map.
 */
export function makeDents(seed: number, ringLength: number): (u: number, v: number) => number {
  const rand = rng(seed)
  const cells = (size: number) => Math.max(3, Math.round(ringLength / size))
  const squeeze = wrappedNoise(cells(1.6), 3, rand)
  const finger = wrappedNoise(cells(0.6), 4, rand)
  return (u, v) => 2 * (0.65 * squeeze(u, v) + 0.35 * finger(u, v)) - 1
}
