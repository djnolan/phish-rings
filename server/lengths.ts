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

/** Several songs filed as one track, e.g. "HYHU > Bike > HYHU". There's no telling how long each one is. */
const isMedley = (track: InTrack) => track.title.includes(' > ')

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

/**
 * Pairs setlist entries with tracks, keeping both in play order (longest common subsequence),
 * so a song played twice gets the right track each time. Tracks in the same set win ties.
 */
function align(entries: NetEntry[], tracks: InTrack[]): (InTrack | undefined)[] {
  const score = (i: number, j: number) => sameSong(entries[i], tracks[j]) * (setKey(entries[i].set) === setKey(tracks[j].set_name) ? 1.01 : 1)
  const best = Array.from({ length: entries.length + 1 }, () => Array.from({ length: tracks.length + 1 }, () => 0))
  for (let i = entries.length - 1; i >= 0; i--)
    for (let j = tracks.length - 1; j >= 0; j--) {
      const s = score(i, j)
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], s && s + best[i + 1][j + 1])
    }
  const paired = entries.map((): InTrack | undefined => undefined)
  for (let i = 0, j = 0; i < entries.length && j < tracks.length; ) {
    const s = score(i, j)
    if (s && best[i][j] === s + best[i + 1][j + 1]) paired[i++] = tracks[j++]
    else if (best[i][j] === best[i + 1][j]) i++
    else j++
  }
  return paired
}

/** Each entry's length in seconds, or null when Phish.in has no whole, separate recording of it. Never estimated. */
export function lengthsFor(entries: NetEntry[], allTracks: InTrack[]): (number | null)[] {
  const tracks = allTracks.filter(isSetTrack).sort((a, b) => a.position - b.position)
  const paired = align(entries, tracks)
  return entries.map((entry, i) => {
    const track = paired[i]
    if (!track || track.audio_status !== 'complete' || track.duration <= 0 || isMedley(track)) return null
    // A track can also hold a neighboring song without saying so in its title.
    const holdsNeighbor = [i - 1, i + 1].some(
      (n) => entries[n] && !paired[n] && normalize(entries[n].song) !== normalize(entry.song) && sameSong(entries[n], track) >= 0.9,
    )
    // Or the song came back later in the set, as a second track that the setlist doesn't list.
    const inParts = tracks.some((t) => t !== track && !paired.includes(t) && t.set_name === track.set_name && normalize(t.title) === normalize(entry.song))
    return holdsNeighbor || inParts ? null : Math.round(track.duration / 1000)
  })
}
