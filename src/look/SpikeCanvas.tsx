import { useMemo } from 'react'
import { PX_PER_UNIT } from './constants'
import { PaperGround } from './PaperGround'
import { Ring } from './Ring'
import { POSTER_SIZE, type SpikeScene } from './scenes'
import { StudioCanvas, type Quality } from './Studio'
import { makeClayNormalMap } from './textures'
import type { Tuning } from './tuning'

export function SpikeCanvas({ scene, tuning, colors, quality }: { scene: SpikeScene; tuning: Tuning; colors: Record<string, string>; quality: Quality }) {
  const normalMap = useMemo(() => makeClayNormalMap(), [])
  const rings = useMemo(() => scene.rings(tuning.shape, tuning.linkOverlap), [scene, tuning.shape, tuning.linkOverlap])
  const worldW = scene.crop.size / PX_PER_UNIT
  const margin = 1
  const bounds: [number, number, number, number] = [-worldW / 2 - margin, -worldW / 2 - margin, worldW + 2 * margin, worldW + 2 * margin]
  const poster = {
    centerUv: [scene.crop.cx / POSTER_SIZE[0], scene.crop.cy / POSTER_SIZE[1]] as [number, number],
    uvPerUnit: [PX_PER_UNIT / POSTER_SIZE[0], PX_PER_UNIT / POSTER_SIZE[1]] as [number, number],
  }
  return (
    <StudioCanvas width={worldW} height={worldW} light={tuning.light} quality={quality}>
      {rings.map((r) => (
        <Ring key={r.spec.seed} spec={r.spec} look={tuning.shape} clay={tuning.clay} color={colors[r.colorKey]} normalMap={normalMap} />
      ))}
      <PaperGround
        bounds={bounds}
        poster={poster}
        shadows={tuning.shadows}
        paper={tuning.paper}
        lift={tuning.shadowLift}
        texelsPerUnit={quality === 'export' ? 320 : 140}
      />
    </StudioCanvas>
  )
}
