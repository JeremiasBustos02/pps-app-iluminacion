import { useSyncExternalStore } from 'react'

const CONSULTA = '(min-width: 768px)'

function suscribir(cb: () => void) {
  const mq = window.matchMedia(CONSULTA)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

export function useEsDesktop(): boolean {
  return useSyncExternalStore(suscribir, () => window.matchMedia(CONSULTA).matches)
}
