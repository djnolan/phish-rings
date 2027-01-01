import type { Show } from './types'

/** Why a show couldn't be loaded. The first two are the date's fault, the last is ours or the sources'. */
export type LoadProblem = 'bad_date' | 'no_show' | 'unavailable'

export class LoadError extends Error {
  problem: LoadProblem
  constructor(problem: LoadProblem, options?: ErrorOptions) {
    super(problem, options)
    this.problem = problem
  }
}

/** Fetches a show from /api/show/:date. Throws a LoadError, or the abort reason when `signal` fires. */
export async function loadShow(date: string, signal?: AbortSignal): Promise<Show> {
  let body: unknown
  let ok = false
  try {
    const res = await fetch(`/api/show/${encodeURIComponent(date)}`, { signal })
    ok = res.ok
    body = await res.json()
  } catch (cause) {
    signal?.throwIfAborted()
    // Offline, or something other than the API answered.
    throw new LoadError('unavailable', { cause })
  }
  if (ok) return body as Show
  const code = (body as { error?: { code?: string } } | null)?.error?.code
  throw new LoadError(code === 'bad_date' || code === 'no_show' ? code : 'unavailable')
}
