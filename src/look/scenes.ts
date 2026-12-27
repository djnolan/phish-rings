import { diameterForSeconds, posterToWorld } from './constants'
import { linkOverlapFor, outlineExtent, type LookParams, type RingSpec } from './ringGeometry'

export const POSTER_SIZE: [number, number] = [3900, 5700]

export interface SpikeRing {
  spec: RingSpec
  /** Key into the color table in tuning.ts. */
  colorKey: string
  label: string
}

export interface SpikeScene {
  id: 'ring' | 'pair'
  title: string
  reference: string
  /** Crop center and size on the poster, in poster px. */
  crop: { cx: number; cy: number; size: number }
  rings: (look: LookParams, overlap: number) => SpikeRing[]
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export const SCENES: SpikeScene[] = [
  {
    id: 'ring',
    title: 'One ring: The Moma Dance (14:26, original, debut 1998)',
    reference: `${import.meta.env.BASE_URL}reference/ring.jpg`,
    crop: { cx: 961, cy: 3785, size: 900 },
    rings: () => [
      {
        label: `The Moma Dance ${fmt(866)}`,
        colorKey: 'moma',
        spec: { seed: 'The Moma Dance', shape: 'circle', diameter: diameterForSeconds(866), center: [0, 0] },
      },
    ],
  },
  {
    id: 'pair',
    title: 'Linked pair: Prince Caspian -> Frankenstein (true segue)',
    reference: `${import.meta.env.BASE_URL}reference/pair.jpg`,
    crop: { cx: 1950, cy: 4350, size: 900 },
    rings: (look, overlap) => {
      const [ax, ay] = posterToWorld(1942, 4211, 1950, 4350)
      const a: RingSpec = {
        seed: 'Prince Caspian',
        shape: 'circle',
        diameter: diameterForSeconds(428),
        center: [ax, ay],
        links: [{ angle: -Math.PI / 2 }],
        linkSide: 1,
        linkTiltScale: 0.15,
      }
      const b0: RingSpec = {
        seed: 'Frankenstein',
        shape: 'diamond',
        diameter: diameterForSeconds(310),
        center: [0, 0],
        links: [{ angle: Math.PI / 2 }],
        linkSide: -1,
      }
      // Hang the diamond with its top tip inside the circle's bottom, far enough to clear it.
      const aExt = outlineExtent(a, look)
      const bExt = outlineExtent(b0, look)
      const b: RingSpec = { ...b0, center: [ax, ay + aExt.minY + linkOverlapFor(a, b0, look, overlap) - bExt.maxY] }
      return [
        { label: `Prince Caspian ${fmt(428)}`, colorKey: 'caspian', spec: a },
        { label: `Frankenstein ${fmt(310)}`, colorKey: 'frankenstein', spec: b },
      ]
    },
  },
]
