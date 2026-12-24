import { Leva } from 'leva'
import { useState } from 'react'
import { SpikeCanvas } from './look/SpikeCanvas'
import type { Quality } from './look/Studio'
import { SCENES } from './look/scenes'
import { useTuning } from './look/useTuning'

const params = new URLSearchParams(window.location.search)
/** ?shot=1 renders only the canvas at a fixed size, for screenshot comparisons. */
const SHOT = params.has('shot')

export default function SpikePage() {
  const [sceneId, setSceneId] = useState(params.get('scene') === 'pair' ? 'pair' : 'ring')
  const [quality, setQuality] = useState<Quality>(params.get('quality') === 'preview' ? 'preview' : 'export')
  const [overlay, setOverlay] = useState(0)
  const { tuning, colors } = useTuning()
  const scene = SCENES.find((s) => s.id === sceneId)!

  if (SHOT) {
    const px = Number(params.get('size') ?? 900)
    return (
      <>
        <Leva hidden />
        <div className="shot" style={{ width: px, height: px }}>
          <SpikeCanvas scene={scene} tuning={tuning} colors={colors} quality={quality} />
        </div>
      </>
    )
  }

  return (
    <div className="spike">
      <Leva collapsed titleBar={{ title: 'Tune the look' }} />
      <header>
        <h1>Phish Rings · look spike</h1>
        <p>{scene.title}</p>
        <div className="controls">
          {SCENES.map((s) => (
            <button key={s.id} className={s.id === sceneId ? 'on' : ''} onClick={() => setSceneId(s.id)}>
              {s.id === 'ring' ? 'One ring' : 'Linked pair'}
            </button>
          ))}
          <span className="sep" />
          {(['preview', 'export'] as const).map((q) => (
            <button key={q} className={q === quality ? 'on' : ''} onClick={() => setQuality(q)}>
              {q === 'preview' ? 'Preview' : 'Export quality'}
            </button>
          ))}
          <label>
            Poster overlay
            <input type="range" min={0} max={1} step={0.01} value={overlay} onChange={(e) => setOverlay(Number(e.target.value))} />
          </label>
        </div>
      </header>
      <main>
        <figure>
          <div className="panel">
            <img src={scene.reference} alt="Crop of the 2/26/2003 poster" />
          </div>
          <figcaption>Poster crop</figcaption>
        </figure>
        <figure>
          <div className="panel">
            <SpikeCanvas scene={scene} tuning={tuning} colors={colors} quality={quality} />
            <img className="overlay" src={scene.reference} alt="" style={{ opacity: overlay }} />
          </div>
          <figcaption>Live render</figcaption>
        </figure>
      </main>
    </div>
  )
}
