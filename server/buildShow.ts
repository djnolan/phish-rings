import type { Segue, SetList, Show } from '../src/show/types.ts'
import { piecesFor } from './lengths.ts'
import type { CatalogSong, InTrack, NetEntry } from './sources.ts'

const PHISH_ID = 1

/** Some dates also have a TV or radio appearance, or a second gig. Take the one that counts as a show, then the longest. */
function mainShow(entries: NetEntry[]): NetEntry[] {
  const shows = Map.groupBy(
    entries.filter((e) => e.artistid === PHISH_ID),
    (e) => e.showid,
  )
  const [main = []] = [...shows.values()].sort((a, b) => a[0].exclude - b[0].exclude || b.length - a.length)
  return main.toSorted((a, b) => a.position - b.position)
}

const segue = (mark: string): Segue => ({ '->': 'true', '>': 'soft' } as const)[mark.trim()] ?? 'none'

/** Joins a date's Phish.net setlist with the song catalog and Phish.in's tracks. Null when there's no Phish setlist. */
export function buildShow(setlist: NetEntry[], catalog: CatalogSong[], tracks: InTrack[]): Show | null {
  const entries = mainShow(setlist)
  if (entries.length === 0) return null

  const byId = new Map(catalog.map((s) => [s.songid, s]))
  const byTitle = new Map(catalog.map((s) => [s.song.toLowerCase(), s]))
  const { showdate, venue, city, state, country } = entries[0]

  const sets: SetList[] = []
  for (const { from, to, seconds } of piecesFor(entries, tracks)) {
    // Songs recorded as one track become one song, named for all of them. It looks like the first.
    const songs = entries.slice(from, to)
    const [first] = songs
    const label = first.set.toUpperCase()
    let set = sets.find((s) => s.label === label)
    if (!set) sets.push((set = { label, songs: [] }))
    // A handful of one-off covers aren't in the catalog. This show is the only time they were played.
    const known = byId.get(first.songid) ?? byTitle.get(first.song.trim().toLowerCase())
    set.songs.push({
      title: songs.map((s) => s.song.trim()).join(' > '),
      seconds,
      debutYear: Number((known?.debut ?? showdate).slice(0, 4)),
      isCover: known?.artist !== 'Phish',
      segueNext: segue(songs.at(-1)!.trans_mark),
    })
  }
  // Nothing follows the last song of a set, whatever its mark says.
  for (const set of sets) set.songs.at(-1)!.segueNext = 'none'

  return { date: showdate, venue, city: [city, state || country].filter(Boolean).join(', '), sets }
}
