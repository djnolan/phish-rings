import { useCallback, useEffect, useState } from 'react'
import { LoadError, loadShow, type LoadProblem } from './loadShow'
import type { Show } from './types'

export type ShowState = { status: 'loading' } | { status: 'ready'; show: Show } | { status: 'failed'; problem: LoadProblem }

const LOADING: ShowState = { status: 'loading' }

/** Loads the show for a date, dropping the previous request when the date changes. */
export function useShow(date: string): [state: ShowState, retry: () => void] {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ date: string; attempt: number; state: ShowState }>()

  useEffect(() => {
    const abort = new AbortController()
    const finish = (state: ShowState) => {
      if (!abort.signal.aborted) setResult({ date, attempt, state })
    }
    loadShow(date, abort.signal).then(
      (show) => finish({ status: 'ready', show }),
      (error) => finish({ status: 'failed', problem: error instanceof LoadError ? error.problem : 'unavailable' }),
    )
    return () => abort.abort()
  }, [date, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  // An answer for another date or an earlier try doesn't count.
  const current = result?.date === date && result.attempt === attempt
  return [current ? result.state : LOADING, retry]
}
