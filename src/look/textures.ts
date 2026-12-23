import * as THREE from 'three'
import { rng } from './random'

/** Tileable value noise on an integer lattice of `cells` per side. */
function makeTileNoise(cells: number, rand: () => number) {
  const g = new Float32Array(cells * cells).map(() => rand())
  const at = (x: number, y: number) => g[(((y % cells) + cells) % cells) * cells + (((x % cells) + cells) % cells)]
  const smooth = (t: number) => t * t * (3 - 2 * t)
  return (u: number, v: number) => {
    const x = u * cells
    const y = v * cells
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const tx = smooth(x - x0)
    const ty = smooth(y - y0)
    const a = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx
    const b = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx
    return a * (1 - ty) + b * ty
  }
}

/**
 * Clay surface normal map: soft low-frequency lumps plus fine creases and fingerprints,
 * tileable in both directions. Mapped along the tube (u) and around it (v).
 */
export function makeClayNormalMap(size = 512, seed = 7): THREE.DataTexture {
  const rand = rng(seed)
  const h = new Float32Array(size * size)
  const octaves = [
    { n: makeTileNoise(6, rand), w: 0.6 },
    { n: makeTileNoise(14, rand), w: 0.35 },
    { n: makeTileNoise(40, rand), w: 0.18 },
    { n: makeTileNoise(96, rand), w: 0.08 },
  ]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      let s = 0
      for (const o of octaves) s += o.n(u, v) * o.w
      h[y * size + x] = s
    }
  }
  // Creases: short, slightly curved grooves, mostly running across the coil like modeling-clay drag marks.
  const creases = 420
  for (let c = 0; c < creases; c++) {
    let px = rand() * size
    let py = rand() * size
    let ang = (rand() - 0.5) * 1.2 + (rand() < 0.65 ? Math.PI / 2 : 0)
    const len = 6 + rand() * 30
    const depth = 0.025 + rand() * 0.045
    const width = 1.2 + rand() * 1.8
    for (let s = 0; s < len; s++) {
      ang += (rand() - 0.5) * 0.15
      px += Math.cos(ang)
      py += Math.sin(ang)
      const fade = Math.sin((s / len) * Math.PI)
      const r = Math.ceil(width * 2)
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const d2 = (dx * dx + dy * dy) / (width * width)
          if (d2 > 4) continue
          const xx = (((Math.round(px) + dx) % size) + size) % size
          const yy = (((Math.round(py) + dy) % size) + size) % size
          h[yy * size + xx] -= depth * fade * Math.exp(-d2)
        }
      }
    }
  }
  const data = new Uint8Array(size * size * 4)
  const strength = 6
  const H = (x: number, y: number) => h[(((y % size) + size) % size) * size + (((x % size) + size) % size)]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength
      const n = new THREE.Vector3(-dx, -dy, 1).normalize()
      const i = (y * size + x) * 4
      data[i] = (n.x * 0.5 + 0.5) * 255
      data[i + 1] = (n.y * 0.5 + 0.5) * 255
      data[i + 2] = (n.z * 0.5 + 0.5) * 255
      data[i + 3] = 255
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.colorSpace = THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}

/** Cool off-white paper with fine grain, faint fibers and the poster's small violet flecks. Tileable. */
export function makePaperTexture(size = 1024, seed = 11): THREE.CanvasTexture {
  const rand = rng(seed)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)
  const mid = makeTileNoise(24, rand)
  const low = makeTileNoise(5, rand)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      // Grain is stored as a neutral gray around 128; the ground shader turns it into +/- brightness.
      const g = (rand() - 0.5) * 22 + (mid(u, v) - 0.5) * 5 + (low(u, v) - 0.5) * 3
      const i = (y * size + x) * 4
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 128 + g
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const wrapDraw = (draw: (ox: number, oy: number) => void) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) draw(ox, oy)
  }
  // Fibers: faint short hairlines.
  for (let f = 0; f < 500; f++) {
    const x = rand() * size
    const y = rand() * size
    const a = rand() * Math.PI
    const l = 3 + rand() * 12
    const dark = rand() < 0.5
    ctx.strokeStyle = dark ? 'rgba(90,90,110,0.10)' : 'rgba(255,255,255,0.25)'
    ctx.lineWidth = 0.7
    wrapDraw((ox, oy) => {
      ctx.beginPath()
      ctx.moveTo(x + ox, y + oy)
      ctx.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5 + (rand() - 0.5) * 3, y + oy + Math.sin(a) * l * 0.5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l)
      ctx.stroke()
    })
  }
  // Violet flecks, as seen up close on the print.
  for (let f = 0; f < 1600; f++) {
    const x = rand() * size
    const y = rand() * size
    const r = 0.5 + rand() * rand() * 2.2
    const alpha = 0.2 + rand() * 0.4
    ctx.fillStyle = `rgba(${100 + rand() * 40},${80 + rand() * 30},${170 + rand() * 50},${alpha})`
    wrapDraw((ox, oy) => {
      ctx.beginPath()
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2)
      ctx.fill()
    })
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.NoColorSpace // read as raw data in the ground shader
  tex.anisotropy = 4
  return tex
}
