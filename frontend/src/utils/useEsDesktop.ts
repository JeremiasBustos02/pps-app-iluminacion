import { useSyncExternalStore } from 'react'

export function useMediaQuery(consulta: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(consulta)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(consulta).matches,
  )
}

export function useEsDesktop(): boolean {
  return useMediaQuery('(min-width: 768px)')
}
