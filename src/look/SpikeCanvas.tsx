import { Environment, Lightformer } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { PX_PER_UNIT } from './constants'
import { PaperGround } from './PaperGround'
import { Ring } from './Ring'
import { POSTER_SIZE, type SpikeScene } from './scenes'
import { makeClayNormalMap } from './textures'
import type { Tuning } from './tuning'

export type Quality = 'preview' | 'export'

/** Straight-down orthographic framing that matches the poster crop pixel for pixel. */
function CropFraming({ worldWidth }: { worldWidth: number }) {
  const { camera, size } = useThree()
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera
    cam.position.set(0, 0, 30)
    cam.up.set(0, 1, 0)
    cam.lookAt(0, 0, 0)
    cam.zoom = size.width / worldWidth
    cam.near = 0.1
    cam.far = 100
    cam.updateProjectionMatrix()
  }, [camera, size, worldWidth])
  return null
}

function Exposure({ value }: { value: number }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.toneMappingExposure = value
  }, [gl, value])
  return null
}

function SceneContents({ scene, tuning, colors, quality }: { scene: SpikeScene; tuning: Tuning; colors: Record<string, string>; quality: Quality }) {
  const normalMap = useMemo(() => makeClayNormalMap(), [])
  const rings = useMemo(() => scene.rings(tuning.shape, tuning.linkOverlap), [scene, tuning.shape, tuning.linkOverlap])
  const worldW = scene.crop.size / PX_PER_UNIT
  const margin = 1
  const bounds: [number, number, number, number] = [-worldW / 2 - margin, -worldW / 2 - margin, worldW + 2 * margin, worldW + 2 * margin]
  const poster = {
    centerUv: [scene.crop.cx / POSTER_SIZE[0], scene.crop.cy / POSTER_SIZE[1]] as [number, number],
    uvPerUnit: [PX_PER_UNIT / POSTER_SIZE[0], PX_PER_UNIT / POSTER_SIZE[1]] as [number, number],
  }
  const { light } = tuning
  const keyPos = new THREE.Vector3(...light.keyDir).normalize().multiplyScalar(20)
  const rimPos = new THREE.Vector3(...light.rimDir).normalize().multiplyScalar(20)
  const half = worldW / 2 + margin

  return (
    <>
      <CropFraming worldWidth={worldW} />
      <Exposure value={light.exposure} />
      <ambientLight intensity={light.ambient} />
      <directionalLight
        position={keyPos}
        intensity={light.keyIntensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={6}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-near={1}
        shadow-camera-far={40}
      />
      <directionalLight position={rimPos} intensity={light.rimIntensity} />
      {/* Soft studio: a big overhead softbox, slightly to the upper left, for the clay sheen. */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[-3, 4, 8]} scale={[10, 10, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.6} position={[6, -2, 3]} scale={[8, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.9} color="#e8eef4" position={[0, 0, -6]} scale={[30, 30, 1]} target={[0, 0, 0]} />
      </Environment>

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
    </>
  )
}

export function SpikeCanvas(props: { scene: SpikeScene; tuning: Tuning; colors: Record<string, string>; quality: Quality }) {
  return (
    <Canvas
      orthographic
      shadows="soft"
      dpr={props.quality === 'export' ? 2 : [1, 2]}
      gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.NeutralToneMapping }}
      camera={{ position: [0, 0, 30], zoom: 100 }}
    >
      <SceneContents {...props} />
    </Canvas>
  )
}
