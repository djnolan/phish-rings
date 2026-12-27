/** The parts of each API's responses that we use. */

/** One song in a Phish.net setlist (setlists/showdate/{date}.json). */
export interface NetEntry {
  showid: number
  showdate: string
  artistid: number
  /** 1 for TV spots, radio sessions and other appearances left out of show counts. */
  exclude: number
  /** '1', '2', ... for sets; 'e', 'e2', ... for encores. */
  set: string
  position: number
  songid: number
  song: string
  slug: string
  /** ', ' or ' > ' or ' -> ', empty at the end of a set. */
  trans_mark: string
  venue: string
  city: string
  state: string
  country: string
}

/** One song in Phish.net's catalog (songs.json). */
export interface CatalogSong {
  songid: number
  song: string
  /** The original artist. */
  artist: string
  /** First Phish performance, YYYY-MM-DD. */
  debut: string
}

/** One track of a Phish.in show (/api/v2/shows/{date}). */
export interface InTrack {
  title: string
  position: number
  /** Milliseconds, 0 without audio. */
  duration: number
  /** 'partial' when the recording cuts off part of the song. */
  audio_status: 'complete' | 'partial' | 'missing'
  set_name: string
  songs: { title: string; slug: string; alias: string | null }[]
}

/** An API was unreachable or answered with something unusable. */
export class SourceError extends Error {}

const TIMEOUT_MS = 8000

async function getJson(name: string, url: string, headers: Record<string, string> = {}): Promise<{ status: number; body: unknown }> {
  let status = 0
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) })
    status = res.status
    return { status, body: await res.json() }
  } catch (cause) {
    throw new SourceError(`${name} did not answer properly${status ? ` (HTTP ${status})` : ''}`, { cause })
  }
}

async function phishNet<T>(path: string, apiKey: string): Promise<T[]> {
  const { status, body } = await getJson('Phish.net', `https://api.phish.net/v5/${path}`, { 'X-API-KEY': apiKey })
  const { error, error_message, data } = body as { error?: unknown; error_message?: string; data?: unknown }
  if (status !== 200 || error || !Array.isArray(data)) throw new SourceError(`Phish.net refused the request: ${error_message || `HTTP ${status}`}`)
  return data as T[]
}

export const fetchSetlist = (date: string, apiKey: string) => phishNet<NetEntry>(`setlists/showdate/${date}.json`, apiKey)

export async function fetchCatalog(apiKey: string): Promise<CatalogSong[]> {
  const songs = await phishNet<CatalogSong>('songs.json', apiKey)
  if (songs.length === 0) throw new SourceError('Phish.net sent an empty song list')
  return songs.map(({ songid, song, artist, debut }) => ({ songid, song, artist, debut }))
}

/** A show Phish.in doesn't have comes back as no tracks. Any other failure throws, so an outage never passes for missing lengths. */
export async function fetchTracks(date: string): Promise<InTrack[]> {
  const { status, body } = await getJson('Phish.in', `https://phish.in/api/v2/shows/${date}`)
  if (status === 404) return []
  const { tracks } = body as { tracks?: InTrack[] }
  if (status !== 200 || !Array.isArray(tracks)) throw new SourceError(`Phish.in refused the request (HTTP ${status})`)
  return tracks
}
