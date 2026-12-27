import { caches } from '@netlify/cache'
import { buildShow } from './buildShow.ts'
import { fetchCatalog, fetchSetlist, fetchTracks, SourceError, type CatalogSong } from './sources.ts'

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Phish.net asks apps to keep answers at least 5 minutes and to refresh them at least daily. */
const cacheFor = (seconds: number) => ({
  // Netlify's CDN answers repeat visits without running the function. Every deploy starts it fresh.
  'Netlify-CDN-Cache-Control': `public, durable, s-maxage=${seconds}`,
  'Cache-Control': `public, max-age=${Math.min(seconds, HOUR)}`,
  // Ignore query strings, so ?anything can't get around the cache.
  'Netlify-Vary': 'query=none',
})

const json = (status: number, body: unknown, headers: Record<string, string> = { 'Cache-Control': 'no-store' }) => Response.json(body, { status, headers })
const problem = (status: number, code: string, message: string, headers?: Record<string, string>) => json(status, { error: { code, message } }, headers)

const CATALOG_KEY = 'https://api.phish.net/v5/songs.json'

/** The song catalog, about 1,000 songs, kept for a day in Netlify's cache. */
async function getCatalog(apiKey: string): Promise<CatalogSong[]> {
  const cache = await caches.open('phishnet')
  const hit = await cache.match(CATALOG_KEY)
  if (hit) return hit.json()
  const songs = await fetchCatalog(apiKey)
  try {
    await cache.put(CATALOG_KEY, Response.json(songs, { headers: { 'Netlify-CDN-Cache-Control': `s-maxage=${DAY}` } }))
  } catch (error) {
    console.warn('Could not cache the song catalog', error)
  }
  return songs
}

function isRealDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(`${date}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date)
}

/** Answers /api/show/:date with a normalized show, or `{ error: { code, message } }`. */
export async function showResponse(date: string, apiKey: string | undefined): Promise<Response> {
  if (!isRealDate(date)) return problem(400, 'bad_date', 'Use a date like 2003-02-26.')
  if (!apiKey) {
    console.error('PHISHNET_API_KEY is not set')
    return problem(500, 'not_configured', 'The Phish.net key is missing on the server.')
  }
  try {
    const [setlist, catalog, tracks] = await Promise.all([fetchSetlist(date, apiKey), getCatalog(apiKey), fetchTracks(date)])
    const show = buildShow(setlist, catalog, tracks)
    if (!show) return problem(404, 'no_show', `Phish.net has no Phish setlist for ${date}.`, cacheFor(10 * MINUTE))
    // Setlists get corrected and recordings appear in the days after a show, so check new ones more often.
    const ageInDays = (Date.now() - Date.parse(date)) / (DAY * 1000)
    return json(200, show, cacheFor(ageInDays < 14 ? 10 * MINUTE : DAY))
  } catch (error) {
    if (!(error instanceof SourceError)) throw error
    console.error(error)
    return problem(502, 'source_unavailable', `${error.message}. Try again in a minute.`)
  }
}
