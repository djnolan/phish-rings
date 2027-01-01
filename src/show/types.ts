/** How a song runs into the next one, from Phish.net's marks: ',' none, '>' soft, '->' true. */
export type Segue = 'none' | 'soft' | 'true'

export interface Song {
  /** Songs recorded as one track are one song here, titled like "Alumni Blues > Letter to Jimmy Page > Alumni Blues". */
  title: string
  /** Track length from Phish.in, or null when it has none. Never estimated. */
  seconds: number | null
  debutYear: number
  /** The original artist isn't Phish. Songs from band members' side projects count as covers. */
  isCover: boolean
  segueNext: Segue
}

export interface SetList {
  /** '1', '2', ... for sets; 'E', 'E2', ... for encores. */
  label: string
  songs: Song[]
}

/** The normalized show object: everything the renderer needs. */
export interface Show {
  /** YYYY-MM-DD */
  date: string
  venue: string
  city: string
  sets: SetList[]
}

export type TimedSong = Song & { seconds: number }
export type TimedShow = Omit<Show, 'sets'> & { sets: { label: string; songs: TimedSong[] }[] }

/** True when every song has a real length. Rings are only drawn for shows that pass this. */
export function hasAllLengths(show: Show): show is TimedShow {
  return show.sets.every((set) => set.songs.every((song) => song.seconds !== null && song.seconds > 0))
}
