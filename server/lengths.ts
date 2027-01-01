import type { InTrack, NetEntry } from './sources.ts'

const normalize = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/&/g, 'and')
    .replace(/\bthrough\b/g, 'thru')
    .replace(/[^a-z0-9]/g, '')

/** 'e' and 'Encore' are both 'e', '2' and 'Set 2' both '2'. */
const setKey = (set: string) => set.toLowerCase().replace(/^set /, '').replace(/^encore ?/, 'e').replace(/^e1$/, 'e')

const isSetTrack = (track: InTrack) => !/^(soundcheck|pre-show)$/i.test(track.set_name) && !track.title.startsWith('(Check)')

/** Phish.in shortens these in titles of shared tracks, and doesn't always tag the song. */
const SHORT_TITLES: Record<string, string> = { HYHU: 'Hold Your Head Up', TMWSIY: 'The Man Who Stepped Into Yesterday' }

/** The songs named in a title like "HYHU > Bike > HYHU". Just the title when it names one. */
const titleParts = (track: InTrack) => track.title.split(' > ').map((title) => SHORT_TITLES[title] ?? title)

/** Several songs filed as one track. Some only say so in their tags, such as "Stash" tagged with Stash and Jam. */
const isShared = (track: InTrack) => titleParts(track).length > 1 || new Set(track.songs.map((s) => s.title)).size > 1

/**
 * 1 when the track is titled as the song, a bit less when it's only tagged with it, as in "You Enjoy Myself (false start)".
 * Less again when one side says "Sweet Emotion" and the other "Sweet Emotion Jam". 0 for different songs.
 */
function sameSong(entry: NetEntry, track: InTrack): number {
  const net = [entry.song, entry.slug].map(normalize)
  if (net.includes(normalize(track.title))) return 1
  const phishIn = [track.title, ...track.songs.flatMap((s) => [s.title, s.slug, s.alias ?? ''])].map(normalize).filter(Boolean)
  if (phishIn.some((name) => net.includes(name))) return 0.9
  return phishIn.some((name) => net.some((n) => n + 'jam' === name || name + 'jam' === n)) ? 0.5 : 0
}

/** One or more setlist entries in a row that Phish.in has as one recording. */
export interface Piece {
  /** Positions in the setlist: `from` up to, not including, `to`. */
  from: number
  to: number
  /** Null when Phish.in has no whole recording of it. Never estimated. */
  seconds: number | null
}

/** How surely a track holds a song, by its title, a part of its title, or its tags. See sameSong. */
const holds = (track: InTrack, entry: NetEntry) => Math.max(...titleParts(track).map((title) => sameSong(entry, { ...track, title })))

/** How well a track holds entries `from` to `to` (exclusive) in a row, 0 when it doesn't. More songs score higher. */
function fit(entries: NetEntry[], from: number, to: number, track: InTrack): number {
  const run = entries.slice(from, to)
  if (run.some((e) => e.set !== run[0].set)) return 0
  const scores = run.map((entry) => holds(track, entry))
  if (scores.includes(0)) return 0
  return scores.reduce((a, b) => a + b) * (setKey(run[0].set) === setKey(track.set_name) ? 1.01 : 1)
}

/**
 * Pairs setlist entries with tracks, keeping both in play order (a longest common subsequence),
 * so a song played twice gets the right track each time. A shared track takes several entries in a row.
 * Tracks in the same set win ties.
 */
function align(entries: NetEntry[], tracks: InTrack[]): { from: number; to: number; track: InTrack }[] {
  const best = Array.from({ length: entries.length + 1 }, () => Array.from({ length: tracks.length + 1 }, () => 0))
  const taken = Array.from({ length: entries.length }, () => Array.from({ length: tracks.length }, () => 0))
  for (let i = entries.length - 1; i >= 0; i--)
    for (let j = tracks.length - 1; j >= 0; j--) {
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1])
      for (let to = i + 1; to <= entries.length && (to === i + 1 || isShared(tracks[j])); to++) {
        const s = fit(entries, i, to, tracks[j])
        if (s === 0) break
        if (s + best[to][j + 1] >= best[i][j]) {
          best[i][j] = s + best[to][j + 1]
          taken[i][j] = to
        }
      }
    }
  const pairs = []
  for (let i = 0, j = 0; i < entries.length && j < tracks.length; ) {
    if (taken[i][j]) {
      pairs.push({ from: i, to: taken[i][j], track: tracks[j] })
      i = taken[i][j++]
    } else if (best[i][j] === best[i + 1][j]) i++
    else j++
  }
  return pairs
}

/** Splits a setlist into pieces, one per recording. Songs that share a track make one piece with the track's length. */
export function piecesFor(entries: NetEntry[], allTracks: InTrack[]): Piece[] {
  const tracks = allTracks.filter(isSetTrack).sort((a, b) => a.position - b.position)
  const pairs = align(entries, tracks)
  const pairAt = (i: number) => pairs.find((p) => p.from <= i && i < p.to)
  const used = new Set(pairs.map((p) => p.track))
  const pieces: Piece[] = []
  for (let from = 0; from < entries.length; from = pieces.at(-1)!.to) {
    const pair = pairAt(from)
    pieces.push(pair ? { from, to: pair.to, seconds: secondsFor(pair) } : { from, to: from + 1, seconds: null })
  }
  return pieces

  function secondsFor({ from, to, track }: { from: number; to: number; track: InTrack }): number | null {
    if (track.audio_status !== 'complete' || track.duration <= 0) return null
    const run = entries.slice(from, to).map((e) => normalize(e.song))
    // The track also names a song that the setlist has elsewhere in the set, so it couldn't be joined to these.
    const holdsMore = entries.some((e, n) => e.set === entries[from].set && !pairAt(n) && !run.includes(normalize(e.song)) && holds(track, e) >= 0.9)
    // Or a song came back later in the set, as a second track that the setlist doesn't list.
    const inParts = tracks.some((t) => !used.has(t) && t.set_name === track.set_name && run.includes(normalize(t.title)))
    return holdsMore || inParts ? null : Math.round(track.duration / 1000)
  }
}
