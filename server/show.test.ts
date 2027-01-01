import { afterEach, expect, test, vi } from 'vitest'
import expected from '../src/show/2003-02-26.json' with { type: 'json' }
import { buildShow } from './buildShow.ts'
import worcester from './fixtures/2003-02-26.json' with { type: 'json' }
import { piecesFor } from './lengths.ts'
import { showResponse } from './showResponse.ts'
import type { InTrack, NetEntry } from './sources.ts'

const { setlist, catalog } = worcester
const tracks = worcester.tracks as InTrack[]

const entry = (song: string, position: number, more: Partial<NetEntry> = {}): NetEntry => ({
  ...setlist[0], songid: -position, song, slug: song.toLowerCase().replace(/\W+/g, '-'), position, trans_mark: ', ', ...more,
})
const track = (title: string, position: number, seconds: number, more: Partial<InTrack> = {}): InTrack => ({
  title, position, duration: seconds * 1000, audio_status: seconds ? 'complete' : 'missing', set_name: 'Set 1', songs: [{ title, slug: '', alias: null }], ...more,
})
/** Each piece as its songs and its length. */
const pieces = (entries: NetEntry[], tracks: InTrack[]) => piecesFor(entries, tracks).map(({ from, to, seconds }) => [entries.slice(from, to).map((e) => e.song).join(' > '), seconds])
const lengths = (entries: NetEntry[], tracks: InTrack[]) => pieces(entries, tracks).map(([, seconds]) => seconds)
const tagged = (...titles: string[]) => titles.map((title) => ({ title, slug: '', alias: null }))

test('Worcester from the real API responses matches the hand-checked file', () => {
  expect(buildShow(setlist, catalog, tracks)).toEqual(expected)
})

test('no Phish.in show means null lengths, not made-up ones', () => {
  const songs = buildShow(setlist, catalog, [])!.sets.flatMap((s) => s.songs)
  expect(songs).toHaveLength(19)
  expect(songs.every((s) => s.seconds === null)).toBe(true)
})

test('songs recorded as one track are one piece', () => {
  const names = ['Maze', 'Hold Your Head Up', 'Bike', 'Hold Your Head Up', 'Cavern']
  const entries = names.map((n, i) => entry(n, i + 1))
  const medley = (more: Partial<InTrack> = {}) => track('HYHU > Bike > HYHU', 2, 400, { songs: tagged('Hold Your Head Up', 'Bike'), ...more })
  const around = [track('Maze', 1, 600), track('Cavern', 3, 280)]
  const joined = 'Hold Your Head Up > Bike > Hold Your Head Up'
  expect(pieces(entries, [...around, medley()])).toEqual([['Maze', 600], [joined, 400], ['Cavern', 280]])
  // Not every song in the title is always tagged.
  expect(pieces(entries, [...around, medley({ songs: tagged('Bike') })])).toEqual([['Maze', 600], [joined, 400], ['Cavern', 280]])
  // A cut recording has no length, shared or not.
  expect(pieces(entries, [...around, medley({ audio_status: 'partial' })])).toEqual([['Maze', 600], [joined, null], ['Cavern', 280]])
  // Some tracks only say so in their tags.
  expect(pieces([entry('Stash', 1), entry('Jam', 2)], [track('Stash', 1, 900, { songs: tagged('Stash', 'Jam') })])).toEqual([['Stash > Jam', 900]])
})

test('songs with their own tracks are not joined', () => {
  const entries = ['Harry Hood', 'Jam', 'Fee'].map((n, i) => entry(n, i + 1))
  const hood = track('Harry Hood', 1, 800, { songs: tagged('Harry Hood', 'Jam') })
  expect(pieces(entries, [hood, track('Jam', 2, 200), track('Fee', 3, 300)])).toEqual([['Harry Hood', 800], ['Jam', 200], ['Fee', 300]])
  // Nor are songs on either side of a set break.
  expect(pieces([entry('Stash', 1), entry('Jam', 2, { set: '2' })], [track('Stash', 1, 900, { songs: tagged('Stash', 'Jam') })])).toEqual([['Stash', 900], ['Jam', null]])
})

test('a shared track makes one song that looks like its first and runs on like its last', () => {
  const alumni = entry('Alumni Blues', 1, { trans_mark: ' > ' })
  const entries = [alumni, entry('Letter to Jimmy Page', 2, { trans_mark: ' > ' }), { ...alumni, position: 3, trans_mark: ' -> ' }, entry('Fee', 4)]
  const songs = [{ songid: alumni.songid, song: 'Alumni Blues', artist: 'Phish', debut: '1985-03-16' }]
  const show = buildShow(entries, songs, [track('Alumni Blues > Letter to Jimmy Page > Alumni Blues', 1, 379), track('Fee', 2, 300)])!
  expect(show.sets[0].songs[0]).toEqual({ title: 'Alumni Blues > Letter to Jimmy Page > Alumni Blues', seconds: 379, debutYear: 1985, isCover: false, segueNext: 'true' })
  expect(show.sets[0].songs).toHaveLength(2)
})

test('cut recordings and missing audio have no length', () => {
  const entries = ['Tela', 'Possum', 'Fee'].map((n, i) => entry(n, i + 1))
  expect(lengths(entries, [track('Tela', 1, 8, { audio_status: 'partial' }), track('Possum', 2, 0), track('Fee', 3, 300)])).toEqual([null, null, 300])
})

test('repeats, intros, soundchecks and false starts do not shift lengths', () => {
  const entries = [entry('Harpua', 1), entry('Vibration of Life', 2), entry('Harpua', 3), entry('You Enjoy Myself', 4, { set: '2' })]
  expect(
    lengths(entries, [
      track('(Check) Harpua', 1, 11, { songs: tagged('Harpua') }),
      track('Intro', 2, 79),
      track('Harpua', 3, 247),
      track('Vibration of Life', 4, 262),
      track('Harpua', 5, 382),
      track('You Enjoy Myself (false start)', 6, 67, { set_name: 'Set 2', songs: tagged('You Enjoy Myself') }),
      track('You Enjoy Myself', 7, 1359, { set_name: 'Set 2' }),
    ]),
  ).toEqual([247, 262, 382, 1359])
})

test('a song split over two tracks but listed once has no single length', () => {
  expect(lengths([entry('Harpua', 1), entry('Fee', 2)], [track('Harpua', 1, 324), track('Fee', 2, 300), track('Harpua', 3, 256)])).toEqual([null, 300])
})

test('picks the concert over a TV spot or another band on the same date', () => {
  const tv = entry('Chalk Dust Torture', 1, { showid: 1, exclude: 1, venue: 'Ed Sullivan Theater' })
  const solo = entry('Sand', 1, { showid: 2, artistid: 2, venue: 'Solo' })
  expect(buildShow([tv, solo, ...setlist], catalog, tracks)).toEqual(expected)
  expect(buildShow([solo], catalog, tracks)).toBeNull()
})

test('shows abroad use the country, second encores are E2', () => {
  const show = buildShow([entry('Fee', 1, { city: 'Amsterdam', state: '', country: 'Netherlands', set: 'e2', trans_mark: ' > ' })], catalog, [])!
  expect(show.city).toBe('Amsterdam, Netherlands')
  expect(show.sets).toMatchObject([{ label: 'E2', songs: [{ segueNext: 'none', isCover: true, debutYear: 2003 }] }])
})

// The endpoint, with both APIs faked.
const fake = (answers: Record<string, () => Response>) =>
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Object.entries(answers).find(([part]) => url.includes(part))![1]()))
const net = (data: unknown) => () => Response.json({ error: false, error_message: '', data })
const good = { 'setlists/': net(setlist), 'songs.json': net(catalog), 'phish.in': () => Response.json({ tracks }) }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('endpoint: a good show is cached for a day', async () => {
  fake(good)
  const res = await showResponse('2003-02-26', 'key')
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual(expected)
  expect(res.headers.get('Netlify-CDN-Cache-Control')).toContain('s-maxage=86400')
})

test('endpoint: errors', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const get = async (date: string, answers: object = {}, key: string | undefined = 'key') => {
    fake({ ...good, ...answers })
    const res = await showResponse(date, key)
    const body = (await res.json()) as { error?: { code: string } }
    return [res.status, body.error?.code, res.headers.get('Cache-Control')]
  }
  expect(await get('2003-02-30')).toEqual([400, 'bad_date', 'no-store'])
  expect(await get('../songs')).toEqual([400, 'bad_date', 'no-store'])
  expect(await get('2003-02-27', { 'setlists/': net([]) })).toEqual([404, 'no_show', 'public, max-age=600'])
  expect(await get('2003-02-26', { 'setlists/': () => Response.json({ error: 1, error_message: 'Invalid API Key', data: [] }) })).toEqual([502, 'source_unavailable', 'no-store'])
  // Phish.in being down must not look like a show without lengths.
  expect(await get('2003-02-26', { 'phish.in': () => new Response('oops', { status: 503 }) })).toEqual([502, 'source_unavailable', 'no-store'])
  fake(good)
  expect((await showResponse('2003-02-26', undefined)).status).toBe(500)
})
