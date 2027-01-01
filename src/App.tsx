import { useState } from 'react'
import { TUNING } from './look/tuning'
import type { LoadProblem } from './show/loadShow'
import { Message } from './show/Message'
import { Poster } from './show/Poster'
import { useShow } from './show/useShow'
import { DEFAULT_DATE, useDateParam } from './useDateParam'

// ?shot=1 renders only the poster, for screenshots.
const shot = new URLSearchParams(window.location.search).has('shot')

// The date entry and messages are plain stand-ins until the design phase.
export default function App() {
  const [date, setDate] = useDateParam()
  const [state, retry] = useShow(date)
  const [original, setOriginal] = useState(false)

  if (shot) return state.status === 'ready' && <Poster show={state.show} tuning={TUNING} quality="preview" />

  // The original poster only exists for the Worcester show.
  const hasOriginal = date === DEFAULT_DATE
  const compare = hasOriginal && original
  return (
    <div className="show-page">
      <header>
        <h1>Phish Rings</h1>
        {/* Remounted when the date changes from outside, such as the back button. */}
        <form
          key={date}
          className="controls"
          onSubmit={(e) => {
            e.preventDefault()
            setDate(String(new FormData(e.currentTarget).get('date')))
          }}
        >
          <label>
            Show date
            <input type="date" name="date" defaultValue={date} required />
          </label>
          <button type="submit">Draw it</button>
        </form>
        {hasOriginal && (
          <div className="controls">
            <label>
              <input type="checkbox" checked={original} onChange={(e) => setOriginal(e.target.checked)} />
              Show the original poster
            </label>
          </div>
        )}
      </header>
      <main className={compare ? 'compare' : ''}>
        {state.status === 'loading' && <Message title="Loading the show…" />}
        {state.status === 'failed' && <Failed problem={state.problem} onRetry={retry} />}
        {state.status === 'ready' && <Poster key={state.show.date} show={state.show} tuning={TUNING} quality="export" />}
        {compare && <img src={`${import.meta.env.BASE_URL}reference/poster.jpg`} alt="The original 2/26/2003 Worcester poster" />}
      </main>
    </div>
  )
}

function Failed({ problem, onRetry }: { problem: LoadProblem; onRetry: () => void }) {
  if (problem === 'bad_date') return <Message title="That isn't a date">Pick a show date above.</Message>
  if (problem === 'no_show') return <Message title="No setlist for this date">Phish.net has no Phish setlist for this date. Try another one.</Message>
  return (
    <Message title="The show couldn't be loaded" action={<button onClick={onRetry}>Try again</button>}>
      The setlist or the song lengths didn't come through.
    </Message>
  )
}
