import { folder, useControls } from 'leva'
import { COLORS, TUNING, type Tuning } from './tuning'

const toHex = (c: [number, number, number]) =>
  '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
const fromHex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]

/** Live tuning panel (leva). Starts from the committed TUNING values. */
export function useTuning(): { tuning: Tuning; colors: Record<string, string> } {
  const t = TUNING
  const v = useControls({
    Shape: folder(
      {
        wobble: { value: t.shape.wobble, min: 0, max: 0.12, step: 0.005 },
        tubeLumps: { value: t.shape.tubeLumps, min: 0, max: 0.12, step: 0.005 },
        dents: { value: t.shape.dents, min: 0, max: 0.5, step: 0.01 },
        diamondCorner: { value: t.shape.diamondCorner, min: 0.1, max: 0.9, step: 0.01 },
        linkCorner: { value: t.shape.linkCorner, min: 0, max: 0.8, step: 0.01 },
        diamondScale: { value: t.shape.diamondScale, min: 0.7, max: 1.4, step: 0.01 },
        tilt: { value: t.shape.tilt, min: 0, max: 1, step: 0.01 },
        linkTilt: { value: t.shape.linkTilt, min: 0, max: 1.2, step: 0.01 },
        linkAxisJitter: { value: t.shape.linkAxisJitter, min: 0, max: 1, step: 0.01 },
        linkWave: { value: t.shape.linkWave, min: 0, max: 1.2, step: 0.01 },
        linkSpread: { value: t.shape.linkSpread, min: 0.2, max: 1.6, step: 0.01 },
        linkOverlap: { value: t.linkOverlap, min: 0, max: 1, step: 0.01 },
      },
      { collapsed: true },
    ),
    Clay: folder(
      {
        roughness: { value: t.clay.roughness, min: 0, max: 1, step: 0.01 },
        sheen: { value: t.clay.sheen, min: 0, max: 1, step: 0.01 },
        sheenRoughness: { value: t.clay.sheenRoughness, min: 0, max: 1, step: 0.01 },
        normalScale: { value: t.clay.normalScale, min: 0, max: 1.5, step: 0.01 },
        creaseScale: { value: t.clay.creaseScale, min: 0.25, max: 4, step: 0.25 },
        envIntensity: { value: t.clay.envIntensity, min: 0, max: 3, step: 0.05 },
      },
      { collapsed: true },
    ),
    Light: folder(
      {
        keyIntensity: { value: t.light.keyIntensity, min: 0, max: 5, step: 0.05 },
        keyDir: { value: t.light.keyDir, step: 0.05 },
        rimIntensity: { value: t.light.rimIntensity, min: 0, max: 5, step: 0.05 },
        rimDir: { value: t.light.rimDir, step: 0.05 },
        ambient: { value: t.light.ambient, min: 0, max: 2, step: 0.01 },
        exposure: { value: t.light.exposure, min: 0.3, max: 2, step: 0.01 },
      },
      { collapsed: true },
    ),
    Shadows: folder(
      {
        nearOffset: { value: t.shadows[0].offset, step: 0.01 },
        nearSpread: { value: t.shadows[0].spread, min: 0, max: 0.05, step: 0.001 },
        nearBlur: { value: t.shadows[0].blur, min: 0, max: 0.6, step: 0.005 },
        nearStrength: { value: t.shadows[0].strength, min: 0, max: 1, step: 0.01 },
        farOffset: { value: t.shadows[1].offset, step: 0.01 },
        farSpread: { value: t.shadows[1].spread, min: 0, max: 0.05, step: 0.001 },
        farBlur: { value: t.shadows[1].blur, min: 0, max: 0.6, step: 0.005 },
        farStrength: { value: t.shadows[1].strength, min: 0, max: 1, step: 0.01 },
        shadowLift: { value: t.shadowLift, min: 0.5, max: 12, step: 0.1 },
      },
      { collapsed: true },
    ),
    Paper: folder(
      {
        paperColor: toHex(t.paper.color),
        shadowTint: toHex(t.paper.shadowTint),
        grain: { value: t.paper.grain, min: 0, max: 1, step: 0.01 },
        vignette: { value: t.paper.vignette, min: 0, max: 0.2, step: 0.005 },
        tile: { value: t.paper.tile, min: 1, max: 20, step: 0.5 },
      },
      { collapsed: true },
    ),
  })

  const colors = useControls(
    'Colors',
    { ...COLORS },
    { collapsed: true },
  ) as Record<string, string>

  const tuning: Tuning = {
    shape: {
      wobble: v.wobble,
      tubeLumps: v.tubeLumps,
      dents: v.dents,
      diamondCorner: v.diamondCorner,
      linkCorner: v.linkCorner,
      diamondScale: v.diamondScale,
      tilt: v.tilt,
      linkTilt: v.linkTilt,
      linkAxisJitter: v.linkAxisJitter,
      linkWave: v.linkWave,
      linkSpread: v.linkSpread,
    },
    linkOverlap: v.linkOverlap,
    clay: {
      roughness: v.roughness,
      sheen: v.sheen,
      sheenRoughness: v.sheenRoughness,
      normalScale: v.normalScale,
      creaseScale: v.creaseScale,
      envIntensity: v.envIntensity,
    },
    light: {
      keyIntensity: v.keyIntensity,
      keyDir: v.keyDir as [number, number, number],
      rimIntensity: v.rimIntensity,
      rimDir: v.rimDir as [number, number, number],
      ambient: v.ambient,
      exposure: v.exposure,
    },
    shadows: [
      { offset: v.nearOffset as [number, number], spread: v.nearSpread, blur: v.nearBlur, strength: v.nearStrength },
      { offset: v.farOffset as [number, number], spread: v.farSpread, blur: v.farBlur, strength: v.farStrength },
    ],
    shadowLift: v.shadowLift,
    paper: {
      color: fromHex(v.paperColor),
      shadowTint: fromHex(v.shadowTint),
      grain: v.grain,
      vignette: v.vignette,
      tile: v.tile,
    },
  }
  return { tuning, colors }
}
