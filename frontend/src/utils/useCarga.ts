import { useCallback, useEffect, useState } from 'react'
import { mensajeDeError } from '../api/client'

export function useCarga<T>(cargar: () => Promise<T>, deps: unknown[] = []) {
  const [datos, setDatos] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [version, setVersion] = useState(0)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fn = useCallback(cargar, deps)

  useEffect(() => {
    let activo = true
    setCargando(true)
    setError(null)
    fn()
      .then((d) => activo && setDatos(d))
      .catch((e) => activo && setError(mensajeDeError(e)))
      .finally(() => activo && setCargando(false))
    return () => {
      activo = false
    }
  }, [fn, version])

  const recargar = useCallback(() => setVersion((v) => v + 1), [])

  return { datos, setDatos, error, cargando, recargar }
}
