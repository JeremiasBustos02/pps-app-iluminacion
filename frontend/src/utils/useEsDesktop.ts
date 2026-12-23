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

/** La persona pidió menos movimiento en su sistema. */
export function useMenosMovimiento(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)')
}

export function useEsDesktop(): boolean {
  return useMediaQuery('(min-width: 768px)')
}
