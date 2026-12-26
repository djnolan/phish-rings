import type { ClayLook } from './Ring'
import type { PaperLook, ShadowLayer } from './PaperGround'
import { DEFAULT_LOOK, type LookParams } from './ringGeometry'

/** Everything the look spike tunes, with the values that matched the poster crop. */
export interface Tuning {
  shape: LookParams
  /** Least a linked ring's tip reaches inside its partner, in world units. Links that would cut into each other open up further. */
  linkOverlap: number
  clay: ClayLook
  light: {
    keyIntensity: number
    /** Direction toward the key light (unnormalized). */
    keyDir: [number, number, number]
    rimIntensity: number
    rimDir: [number, number, number]
    ambient: number
    exposure: number
  }
  /** [near, far] shadows. The poster has a short darker one and a long pale one. */
  shadows: [ShadowLayer, ShadowLayer]
  /** Apparent ring height above the paper for the shadow projection. */
  shadowLift: number
  paper: PaperLook
}

/** Ring base colors for the spike, keyed by song. Phase 2 replaces these with the debut-year ramp. */
export const COLORS: Record<string, string> = {
  moma: '#4a1258',
  caspian: '#5a2588',
  frankenstein: '#4a68aa',
}

export const TUNING: Tuning = {
  shape: DEFAULT_LOOK,
  linkOverlap: 0.5,
  clay: {
    roughness: 0.5,
    sheen: 0.3,
    sheenRoughness: 0.5,
    normalScale: 0.45,
    creaseScale: 1.5,
    envIntensity: 0.6,
  },
  light: {
    keyIntensity: 2.6,
    keyDir: [-0.6, 0.8, 1.4],
    rimIntensity: 0.5,
    rimDir: [-1.4, -0.3, 0.6],
    ambient: 0.15,
    exposure: 1,
  },
  shadows: [
    { offset: [-0.62, -0.6], spread: 0, blur: 0.025, strength: 0.85 },
    { offset: [1.55, 0.8], spread: 0.015, blur: 0.05, strength: 0.38 },
  ],
  shadowLift: 1.8,
  paper: {
    color: [0.915, 0.945, 0.965],
    shadowTint: [0.87, 0.885, 0.91],
    grain: 0.35,
    vignette: 0.05,
    tile: 7,
  },
}
