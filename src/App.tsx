import { useState } from 'react'
import { TUNING } from './look/tuning'
import worcester from './show/2003-02-26.json'
import { Poster } from './show/Poster'
import type { Show } from './show/types'

const params = new URLSearchParams(window.location.search)
const SHOW = worcester as Show
/** ?lengths=missing drops one song's length, to see the message a show with missing lengths gets. */
const show: Show =
  params.get('lengths') === 'missing'
    ? { ...SHOW, sets: SHOW.sets.map((set, i) => (i ? set : { ...set, songs: set.songs.map((s, j) => (j ? s : { ...s, seconds: null })) })) }
    : SHOW

export default function App() {
  const [original, setOriginal] = useState(false)

  // ?shot=1 renders only the poster, for screenshots.
  if (params.has('shot')) return <Poster show={show} tuning={TUNING} quality="preview" />

  return (
    <div className="show-page">
      <header>
        <h1>Phish Rings</h1>
        <div className="controls">
          <label>
            <input type="checkbox" checked={original} onChange={(e) => setOriginal(e.target.checked)} />
            Show the original poster
          </label>
        </div>
      </header>
      <main className={original ? 'compare' : ''}>
        <Poster show={show} tuning={TUNING} quality="export" />
        {original && <img src={`${import.meta.env.BASE_URL}reference/poster.jpg`} alt="The original 2/26/2003 Worcester poster" />}
      </main>
    </div>
  )
}
