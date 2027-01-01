// Measurements taken from the reference poster (phish_worcester_1.png, 3900 x 5700 px).
// World units: x right, y up, z up off the paper (toward the camera).

/** Poster pixels per world unit. Chosen so the Moma Dance ring has a centerline radius of ~2. */
export const PX_PER_UNIT = 139

/** Tube radius. Every ring on the poster has the same tube: ~76 px thick. */
export const TUBE_RADIUS = 38 / PX_PER_UNIT

/**
 * Ring size: centerline diameter = SIZE_K * sqrt(seconds).
 * Measured on the poster: YEM (24:06) 728 px, Stash (19:24) 672 px, Moma (14:26) 554 px.
 * Ratios follow sqrt(length) (area tracks minutes), not length. k ~ 19.2 px / sqrt(s).
 */
export const SIZE_K = 19.2 / PX_PER_UNIT

/** Height of ring centers above the paper. High enough that tilted rings never touch it. Shadows are placed by `shadowLift` in tuning.ts. */
export const HOVER = 1.5

/** Highest a tilted ring's centerline may rise above (or dip below) its center without the tube touching the paper. */
export const MAX_RISE = HOVER - TUBE_RADIUS

/** Convert a poster pixel coordinate to world space, relative to a crop center. */
export function posterToWorld(px: number, py: number, cx: number, cy: number): [number, number] {
  return [(px - cx) / PX_PER_UNIT, -(py - cy) / PX_PER_UNIT]
}

/**
 * Songs shorter than this get this length's ring. Any smaller, and the hole of a ring in the middle
 * of a segue chain has no room for both neighbors' tubes.
 */
export const MIN_RING_SECONDS = 150

export function diameterForSeconds(seconds: number): number {
  return SIZE_K * Math.sqrt(Math.max(MIN_RING_SECONDS, seconds))
}
