import { useMemo, type CSSProperties } from 'react'
import type { Quality } from '../look/Studio'
import type { Tuning } from '../look/tuning'
import { colorForYear, yearRange, type ScaleMode, type YearRange } from './colors'
import { layoutShow } from './layout'
import { ShowCanvas } from './ShowCanvas'
import { hasAllLengths, type Show, type TimedShow } from './types'

/** A show as a poster, or a message when any song's length is missing. Lengths are never estimated. */
export function Poster({ show, ...rest }: { show: Show; scale: ScaleMode; tuning: Tuning; quality: Quality }) {
  if (!hasAllLengths(show)) {
    return (
      <div className="no-lengths" role="status">
        <h2>Song lengths aren't available for this show</h2>
        <p>Each ring is sized by how long the song was played, so this show can't be drawn without them.</p>
      </div>
    )
  }
  return <TimedPoster show={show} {...rest} />
}

function TimedPoster({ show, scale, tuning, quality }: { show: TimedShow; scale: ScaleMode; tuning: Tuning; quality: Quality }) {
  const layout = useMemo(() => layoutShow(show, tuning.shape, tuning.linkOverlap), [show, tuning.shape, tuning.linkOverlap])
  const years = useMemo(() => yearRange(show, scale), [show, scale])
  const [w, h] = layout.sheet
  const [year, month, day] = show.date.split('-')
  const [city, state] = show.city.split(', ')
  return (
    <div className="poster" style={{ aspectRatio: `${w} / ${h}` }}>
      <div className="poster-rings" role="img" aria-label={describe(show)}>
        <ShowCanvas layout={layout} years={years} tuning={tuning} quality={quality} />
      </div>
      {/* --u is one poster px, so type scales with the sheet. */}
      <div className="poster-text" style={{ '--u': `calc(100cqw / ${w})`, left: `${(layout.text.x / w) * 100}%`, top: `${(layout.text.y / h) * 100}%` } as CSSProperties}>
        <h2>
          <strong>PHISH</strong>
          <span>{`${Number(month)}.${Number(day)}.${year}`}</span>
          <span>{city}</span>
          <span>{state}</span>
        </h2>
        <Legend years={years} />
      </div>
    </div>
  )
}

function Legend({ years }: { years: YearRange }) {
  const [first, last] = years
  const all = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  const step = all.length > 25 ? 10 : 5
  return (
    <div className="legend">
      <p>
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="11" />
          <circle cx="12" cy="16" r="7" />
          <circle cx="12" cy="19" r="4" />
        </svg>
        Size = song length
      </p>
      <p>
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="8" />
        </svg>
        Original song
        <svg viewBox="0 0 24 24" className="second">
          <path d="M12 3 21 12 12 21 3 12Z" />
        </svg>
        Cover song
      </p>
      <p>
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="7" r="6" />
          <circle cx="12" cy="16" r="6" />
        </svg>
        Segue into next song
      </p>
      <p className="debut">Song debut year</p>
      <div className="ramp">
        {all.map((y) => (
          <i key={y} style={{ background: colorForYear(y, years) }}>
            {y % step === 0 && <b>{y}</b>}
          </i>
        ))}
      </div>
    </div>
  )
}

function describe(show: TimedShow): string {
  const sets = show.sets.map((s) => `${s.label.startsWith('E') ? 'Encore' : `Set ${s.label}`}: ${s.songs.map((song) => song.title).join(', ')}`)
  return `Setlist drawn as rings. ${sets.join('. ')}.`
}
