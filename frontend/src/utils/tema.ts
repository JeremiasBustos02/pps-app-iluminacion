import { useCallback, useSyncExternalStore } from 'react'

const CLAVE = 'alumbrado.tema'
const EVENTO = 'alumbrado:tema'

export type Tema = 'claro' | 'oscuro'

function temaActual(): Tema {
  return document.documentElement.classList.contains('oscuro') ? 'oscuro' : 'claro'
}

function suscribir(aviso: () => void) {
  window.addEventListener(EVENTO, aviso)
  return () => window.removeEventListener(EVENTO, aviso)
}

export function aplicarTema(tema: Tema) {
  document.documentElement.classList.toggle('oscuro', tema === 'oscuro')
  try {
    localStorage.setItem(CLAVE, tema)
  } catch {
    // sin almacenamiento: el tema dura lo que la pestaña
  }
  window.dispatchEvent(new Event(EVENTO))
}

/** Tema actual (claro/oscuro) y función para alternarlo. La elección se recuerda entre visitas. */
export function useTema() {
  const tema = useSyncExternalStore(suscribir, temaActual, () => 'claro' as Tema)
  const alternar = useCallback(() => aplicarTema(temaActual() === 'oscuro' ? 'claro' : 'oscuro'), [])
  return { tema, alternar }
}
