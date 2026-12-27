import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { TUBE_RADIUS } from './constants'
import { CASTER_LAYER } from './PaperGround'
import { hashString, rng } from './random'
import { buildRingGeometry, type LookParams, type RingSpec } from './ringGeometry'

export interface ClayLook {
  roughness: number
  sheen: number
  sheenRoughness: number
  normalScale: number
  /** Clay normal map tiles per tube circumference. */
  creaseScale: number
  envIntensity: number
}

export function Ring({
  spec,
  look,
  clay,
  color,
  normalMap,
}: {
  spec: RingSpec
  look: LookParams
  clay: ClayLook
  color: string
  normalMap: THREE.Texture
}) {
  const ref = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => buildRingGeometry(spec, look), [spec, look])
  useLayoutEffect(() => () => geometry.dispose(), [geometry])

  // Repeat the crease map so creases are the same size on every ring regardless of its length.
  const map = useMemo(() => {
    const t = normalMap.clone()
    const len = (geometry.parameters.path as THREE.Curve<THREE.Vector3>).getLength()
    const circ = 2 * Math.PI * TUBE_RADIUS
    t.repeat.set(Math.max(1, Math.round((len / circ) * clay.creaseScale)), Math.max(1, Math.round(clay.creaseScale)))
    // Each song shows a different patch of the clay.
    const rand = rng(hashString(spec.seed))
    t.offset.set(rand(), rand())
    t.needsUpdate = true
    return t
  }, [normalMap, geometry, clay.creaseScale, spec.seed])

  useLayoutEffect(() => {
    ref.current?.layers.enable(CASTER_LAYER)
  }, [])

  return (
    <mesh ref={ref} geometry={geometry} castShadow receiveShadow>
      <meshPhysicalMaterial
        color={color}
        roughness={clay.roughness}
        sheen={clay.sheen}
        sheenRoughness={clay.sheenRoughness}
        sheenColor={'#ffffff'}
        normalMap={map}
        normalScale={[clay.normalScale, clay.normalScale]}
        envMapIntensity={clay.envIntensity}
      />
    </mesh>
  )
}
