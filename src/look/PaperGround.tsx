import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { HOVER } from './constants'
import { makePaperTexture } from './textures'

/** Ring meshes opt in to this layer to cast the projected paper shadows. */
export const CASTER_LAYER = 1

export interface ShadowLayer {
  /** Where the shadow of a ring's centerline lands, relative to the ring, in world units. */
  offset: [number, number]
  /**
   * How much the offset grows per world unit away from the sheet's center, as if from a nearby light:
   * rings higher up throw the shadow further up, rings to the right further right. 0 = same everywhere.
   */
  spread: number
  /** Gaussian blur sigma in world units. */
  blur: number
  /** 0..1: how much this shadow darkens the paper. */
  strength: number
}

export interface PaperLook {
  /** Paper color at the poster center, sRGB 0..1. */
  color: [number, number, number]
  /** Shadow color multiplier at full strength (cool gray), sRGB 0..1. */
  shadowTint: [number, number, number]
  grain: number
  /** Darkening toward the poster edges. */
  vignette: number
  /** World units per paper texture tile. */
  tile: number
}

export interface PaperGroundProps {
  /** World-space rectangle the paper covers: [minX, minY, width, height]. */
  bounds: [number, number, number, number]
  /** Maps world (0,0) to a position on the poster, as uv (0..1, y down), and world units to uv. */
  poster: { centerUv: [number, number]; uvPerUnit: [number, number] }
  shadows: ShadowLayer[]
  paper: PaperLook
  /**
   * Height of the rings above the paper, as the lights see it. The lower it is, the more a ring's
   * tilt shows in its shadows: one shadow narrows while the opposite one widens.
   */
  lift: number
  /** Shadow render-target texels per world unit. Higher for export. */
  texelsPerUnit?: number
}

const shearVert = /* glsl */ `
  uniform vec2 uOffset;  // shadow offset for a point on the ring centerline
  uniform float uSpread; // offset growth per unit from the sheet center
  uniform float uHover;  // centerline height in the scene
  uniform float uLift;   // how high the light 'sees' the rings floating above the paper
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    wp.xy += (uOffset + wp.xy * uSpread) * (1.0 + (wp.z - uHover) / uLift);
    wp.z = 0.0;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`
const shearFrag = /* glsl */ `void main() { gl_FragColor = vec4(1.0); }`

const quadVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`
const blurFrag = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec2 uStep;     // one texel in the blur direction
  uniform float uSigma;   // in texels
  varying vec2 vUv;
  void main() {
    float sum = 0.0;
    float wsum = 0.0;
    // 33 taps spread over +/- 3 sigma.
    float spread = max(uSigma * 3.0 / 16.0, 0.5);
    for (int i = -16; i <= 16; i++) {
      float x = float(i) * spread;
      float w = exp(-0.5 * x * x / max(uSigma * uSigma, 0.0001));
      sum += texture2D(uTex, vUv + uStep * x).r * w;
      wsum += w;
    }
    gl_FragColor = vec4(vec3(sum / wsum), 1.0);
  }
`

const groundVert = /* glsl */ `
  varying vec2 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xy;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`
const groundFrag = /* glsl */ `
  uniform sampler2D uPaper;
  uniform sampler2D uShadow0;
  uniform sampler2D uShadow1;
  uniform float uStrength0;
  uniform float uStrength1;
  uniform vec4 uBounds;
  uniform vec3 uColor;
  uniform vec3 uTint;
  uniform float uGrain;
  uniform float uVignette;
  uniform float uTile;
  uniform vec2 uPosterCenter;
  uniform vec2 uUvPerUnit;
  uniform float uDebug;
  varying vec2 vWorld;
  void main() {
    vec2 suv = (vWorld - uBounds.xy) / uBounds.zw;
    float s0 = texture2D(uShadow0, suv).r * uStrength0;
    float s1 = texture2D(uShadow1, suv).r * uStrength1;
    vec3 grain = texture2D(uPaper, vWorld / uTile).rgb * 2.0;
    vec3 col = uColor * mix(vec3(1.0), grain, uGrain);
    // Lit a little brighter in the middle of the sheet, like the poster.
    vec2 puv = uPosterCenter + vec2(vWorld.x, -vWorld.y) * uUvPerUnit;
    vec2 d = (puv - vec2(0.45, 0.45)) / 0.5;
    col *= 1.0 - uVignette * dot(d, d);
    col *= mix(vec3(1.0), uTint, s0);
    col *= mix(vec3(1.0), uTint, s1);
    gl_FragColor = vec4(col, 1.0);
    if (uDebug > 0.5) gl_FragColor = vec4(texture2D(uShadow0, suv).r, texture2D(uShadow1, suv).r, 0.0, 1.0);
  }
`

/**
 * Paper plus long soft shadows. Instead of a shadow map, each shadow layer projects the
 * rings onto the paper along its light direction (a shear), then blurs the silhouette.
 * That gives exact control over offset, softness and tone, costs the same in preview and
 * export, and matches the flat, even shadows on the poster.
 */
export function PaperGround({ bounds, poster, shadows, paper, lift, texelsPerUnit: wantedTexels = 160 }: PaperGroundProps) {
  const { gl, scene, invalidate } = useThree()
  const [minX, minY, w, h] = bounds
  // Cap both sides together, so a full sheet keeps square texels and the blur keeps its width.
  const texelsPerUnit = Math.min(wantedTexels, 4096 / Math.max(w, h))
  const texW = Math.round(w * texelsPerUnit)
  const texH = Math.round(h * texelsPerUnit)

  const res = useMemo(() => {
    const mk = () =>
      new THREE.WebGLRenderTarget(texW, texH, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter })
    const cam = new THREE.OrthographicCamera(minX, minX + w, minY + h, minY, -100, 100)
    cam.position.set(0, 0, 50)
    cam.layers.set(CASTER_LAYER)
    cam.updateProjectionMatrix()
    const shear = new THREE.ShaderMaterial({ vertexShader: shearVert, fragmentShader: shearFrag, uniforms: { uOffset: { value: new THREE.Vector2() }, uSpread: { value: 0 }, uHover: { value: HOVER }, uLift: { value: 4 } }, side: THREE.DoubleSide })
    const blur = new THREE.ShaderMaterial({
      vertexShader: quadVert,
      fragmentShader: blurFrag,
      uniforms: { uTex: { value: null }, uStep: { value: new THREE.Vector2() }, uSigma: { value: 1 } },
      depthTest: false,
      depthWrite: false,
    })
    const quadScene = new THREE.Scene()
    quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur))
    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const layers = [0, 1].map(() => ({ a: mk(), b: mk() }))
    return { cam, shear, blur, quadScene, quadCam, layers }
  }, [minX, minY, w, h, texW, texH])

  const paperTex = useMemo(() => makePaperTexture(), [])

  const groundMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: groundVert,
        fragmentShader: groundFrag,
        uniforms: {
          uPaper: { value: paperTex },
          uShadow0: { value: null },
          uShadow1: { value: null },
          uStrength0: { value: 0 },
          uStrength1: { value: 0 },
          uBounds: { value: new THREE.Vector4() },
          uColor: { value: new THREE.Vector3() },
          uTint: { value: new THREE.Vector3() },
          uGrain: { value: 0 },
          uVignette: { value: 0 },
          uTile: { value: 7 },
          uPosterCenter: { value: new THREE.Vector2() },
          uUvPerUnit: { value: new THREE.Vector2() },
          uDebug: { value: new URLSearchParams(window.location.search).has('debugShadow') ? 1 : 0 },
        },
        toneMapped: false,
      }),
    [paperTex],
  )

  useEffect(
    () => () => {
      res.layers.forEach((l) => (l.a.dispose(), l.b.dispose()))
      res.shear.dispose()
      res.blur.dispose()
    },
    [res],
  )

  // The canvas only draws on demand, and these props reach the screen through useFrame.
  useEffect(() => invalidate(), [invalidate, bounds, poster, shadows, paper, lift, texelsPerUnit])

  useFrame(() => {
    const prevTarget = gl.getRenderTarget()
    const prevOverride = scene.overrideMaterial
    const prevBg = scene.background
    const prevClear = gl.getClearColor(new THREE.Color())
    const prevAlpha = gl.getClearAlpha()
    const prevAutoClear = gl.autoClear
    gl.autoClear = true
    gl.setClearColor(0x000000, 1)
    scene.background = null

    shadows.slice(0, 2).forEach((layer, i) => {
      const { a, b } = res.layers[i]
      res.shear.uniforms.uOffset.value.set(layer.offset[0], layer.offset[1])
      res.shear.uniforms.uSpread.value = layer.spread
      res.shear.uniforms.uLift.value = lift
      scene.overrideMaterial = res.shear
      gl.setRenderTarget(a)
      gl.render(scene, res.cam)
      scene.overrideMaterial = prevOverride

      const sigma = layer.blur * texelsPerUnit
      res.blur.uniforms.uSigma.value = sigma
      res.blur.uniforms.uTex.value = a.texture
      res.blur.uniforms.uStep.value.set(1 / texW, 0)
      gl.setRenderTarget(b)
      gl.render(res.quadScene, res.quadCam)
      res.blur.uniforms.uTex.value = b.texture
      res.blur.uniforms.uStep.value.set(0, 1 / texH)
      gl.setRenderTarget(a)
      gl.render(res.quadScene, res.quadCam)
    })

    gl.setRenderTarget(prevTarget)
    gl.setClearColor(prevClear, prevAlpha)
    gl.autoClear = prevAutoClear
    scene.background = prevBg

    const u = groundMat.uniforms
    u.uShadow0.value = res.layers[0].a.texture
    u.uShadow1.value = res.layers[1].a.texture
    u.uStrength0.value = shadows[0]?.strength ?? 0
    u.uStrength1.value = shadows[1]?.strength ?? 0
    u.uBounds.value.set(minX, minY, w, h)
    u.uColor.value.set(...paper.color)
    u.uTint.value.set(...paper.shadowTint)
    u.uGrain.value = paper.grain
    u.uVignette.value = paper.vignette
    u.uTile.value = paper.tile
    u.uPosterCenter.value.set(...poster.centerUv)
    u.uUvPerUnit.value.set(...poster.uvPerUnit)
  })

  return (
    <mesh position={[minX + w / 2, minY + h / 2, 0]} material={groundMat}>
      <planeGeometry args={[w, h]} />
    </mesh>
  )
}
