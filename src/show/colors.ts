import type { Show } from './types'

/** Oldest to newest, evenly spaced. Sampled from the debut-year bar on the poster. */
export const WORCESTER_RAMP = ['#5697c1', '#5086bb', '#4b73b8', '#4e5fab', '#5f4da0', '#613393', '#572870', '#4b1c53', '#3b123c', '#2a1127', '#220e1e']

/** 'fixed': 1983 to today, the same for every show. 'show': stretched to the show's oldest and newest debuts. */
export type ScaleMode = 'fixed' | 'show'
export type YearRange = [first: number, last: number]

export const FIRST_YEAR = 1983

export function yearRange(show: Show, mode: ScaleMode, thisYear = new Date().getFullYear()): YearRange {
  if (mode === 'fixed') return [FIRST_YEAR, thisYear]
  const years = show.sets.flatMap((set) => set.songs.map((song) => song.debutYear))
  return [Math.min(...years), Math.max(...years)]
}

export function colorForYear(year: number, [first, last]: YearRange, ramp = WORCESTER_RAMP): string {
  const t = last === first ? 0 : Math.min(1, Math.max(0, (year - first) / (last - first)))
  const at = t * (ramp.length - 1)
  const i = Math.min(ramp.length - 2, Math.floor(at))
  const channel = (hex: string, c: number) => parseInt(hex.slice(1 + c * 2, 3 + c * 2), 16)
  return (
    '#' +
    [0, 1, 2]
      .map((c) => {
        const a = channel(ramp[i], c)
        const b = channel(ramp[i + 1], c)
        return Math.round(a + (b - a) * (at - i))
          .toString(16)
          .padStart(2, '0')
      })
      .join('')
  )
}
