import { Environment, Lightformer } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, type ReactNode } from 'react'
import * as THREE from 'three'
import type { Tuning } from './tuning'

export type Quality = 'preview' | 'export'

/** Straight-down orthographic framing that fits the given world width. */
function Framing({ worldWidth }: { worldWidth: number }) {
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

/** Lights and camera for a flat sheet centered on the origin, seen from straight above. */
function Lights({ width, height, light }: { width: number; height: number; light: Tuning['light'] }) {
  // Far enough to reach every corner of the sheet, whatever direction the light comes from.
  const half = Math.hypot(width, height) / 2 + 1
  const lightDistance = Math.max(20, half + 5)
  const shadowMap = half > 10 ? 4096 : 2048
  const keyPos = new THREE.Vector3(...light.keyDir).normalize().multiplyScalar(lightDistance)
  const rimPos = new THREE.Vector3(...light.rimDir).normalize().multiplyScalar(lightDistance)
  return (
    <>
      <Framing worldWidth={width} />
      <Exposure value={light.exposure} />
      <ambientLight intensity={light.ambient} />
      <directionalLight
        position={keyPos}
        intensity={light.keyIntensity}
        castShadow
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={6}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-near={1}
        shadow-camera-far={2 * lightDistance}
      />
      <directionalLight position={rimPos} intensity={light.rimIntensity} />
      {/* Soft studio: a big overhead softbox, slightly to the upper left, for the clay sheen. */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[-3, 4, 8]} scale={[10, 10, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.6} position={[6, -2, 3]} scale={[8, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.9} color="#e8eef4" position={[0, 0, -6]} scale={[30, 30, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  )
}

export function StudioCanvas({
  width,
  height,
  light,
  quality,
  children,
}: {
  /** Visible area in world units. */
  width: number
  height: number
  light: Tuning['light']
  quality: Quality
  children: ReactNode
}) {
  return (
    <Canvas
      orthographic
      frameloop="demand"
      shadows="soft"
      dpr={quality === 'export' ? 2 : [1, 2]}
      gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.NeutralToneMapping }}
      camera={{ position: [0, 0, 30], zoom: 100 }}
    >
      <Lights width={width} height={height} light={light} />
      {children}
    </Canvas>
  )
}
