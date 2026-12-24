import { useMemo } from 'react'
import { PX_PER_UNIT } from '../look/constants'
import { PaperGround } from '../look/PaperGround'
import { Ring } from '../look/Ring'
import { StudioCanvas, type Quality } from '../look/Studio'
import { makeClayNormalMap } from '../look/textures'
import type { Tuning } from '../look/tuning'
import { colorForYear, type YearRange } from './colors'
import type { ShowLayout } from './layout'

export function ShowCanvas({ layout, years, tuning, quality }: { layout: ShowLayout; years: YearRange; tuning: Tuning; quality: Quality }) {
  const normalMap = useMemo(() => makeClayNormalMap(), [])
  const width = layout.sheet[0] / PX_PER_UNIT
  const height = layout.sheet[1] / PX_PER_UNIT
  const ground = useMemo(
    () => ({
      bounds: [-width / 2, -height / 2, width, height] as [number, number, number, number],
      poster: { centerUv: [0.5, 0.5] as [number, number], uvPerUnit: [1 / width, 1 / height] as [number, number] },
    }),
    [width, height],
  )
  return (
    <StudioCanvas width={width} height={height} light={tuning.light} quality={quality}>
      {layout.rings.map(({ song, set, spec }, i) => (
        <Ring key={`${set}-${i}`} spec={spec} look={tuning.shape} clay={tuning.clay} color={colorForYear(song.debutYear, years)} normalMap={normalMap} />
      ))}
      <PaperGround {...ground} shadows={tuning.shadows} paper={tuning.paper} lift={tuning.shadowLift} texelsPerUnit={140} />
    </StudioCanvas>
  )
}
