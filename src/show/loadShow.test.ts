import { afterEach, expect, test, vi } from 'vitest'
import worcester from './2003-02-26.json'
import { loadShow } from './loadShow'

const answer = (res: () => Response | Promise<Response>) => {
  const fetched = vi.fn(async (_url: string, _init?: RequestInit) => res())
  vi.stubGlobal('fetch', fetched)
  return fetched
}
const error = (status: number, code: string) => () => Response.json({ error: { code, message: '' } }, { status })

afterEach(() => vi.unstubAllGlobals())

test('returns the show for a date', async () => {
  const fetched = answer(() => Response.json(worcester))
  expect(await loadShow('2003-02-26')).toEqual(worcester)
  expect(fetched.mock.calls[0][0]).toBe('/api/show/2003-02-26')
})

test('a date from the URL cannot reach another path', async () => {
  const fetched = answer(error(400, 'bad_date'))
  await expect(loadShow('../x?y')).rejects.toMatchObject({ problem: 'bad_date' })
  expect(fetched.mock.calls[0][0]).toBe('/api/show/..%2Fx%3Fy')
})

test('tells a date without a show from an outage', async () => {
  answer(error(404, 'no_show'))
  await expect(loadShow('2003-02-27')).rejects.toMatchObject({ problem: 'no_show' })
  answer(error(502, 'source_unavailable'))
  await expect(loadShow('2003-02-26')).rejects.toMatchObject({ problem: 'unavailable' })
  answer(() => new Response('<h1>Not found</h1>', { status: 404 }))
  await expect(loadShow('2003-02-26')).rejects.toMatchObject({ problem: 'unavailable' })
  answer(() => Promise.reject(new TypeError('Failed to fetch')))
  await expect(loadShow('2003-02-26')).rejects.toMatchObject({ problem: 'unavailable' })
})

test('an abandoned request is an abort, not an outage', async () => {
  const abort = new AbortController()
  answer(() => {
    abort.abort()
    return Promise.reject(abort.signal.reason)
  })
  await expect(loadShow('2003-02-26', abort.signal)).rejects.toMatchObject({ name: 'AbortError' })
})
