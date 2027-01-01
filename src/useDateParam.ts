import { useCallback, useSyncExternalStore } from 'react'

/** The Worcester show the poster is based on. */
export const DEFAULT_DATE = '2003-02-26'

const read = () => new URLSearchParams(window.location.search).get('date') || DEFAULT_DATE

const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

/** The show date, kept in ?date= so a show can be linked to and the back button works. */
export function useDateParam(): [date: string, setDate: (date: string) => void] {
  const date = useSyncExternalStore(subscribe, read)
  const setDate = useCallback((next: string) => {
    if (next === read()) return
    const url = new URL(window.location.href)
    url.searchParams.set('date', next)
    window.history.pushState(null, '', url)
    listeners.forEach((listener) => listener())
  }, [])
  return [date, setDate]
}
