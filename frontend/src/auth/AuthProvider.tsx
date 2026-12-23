import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { setToken, setUnauthorizedHandler } from '../api/client'
import { authApi } from '../api/endpoints'
import { AuthContext, type SesionContexto, type Usuario } from './sesion'

const USUARIO_KEY = 'alumbrado.usuario'

function leerUsuario(): Usuario | null {
  try {
    const raw = localStorage.getItem(USUARIO_KEY)
    return raw ? (JSON.parse(raw) as Usuario) : null
  } catch {
    return null
  }
}

function guardarUsuario(u: Usuario | null) {
  try {
    if (u) localStorage.setItem(USUARIO_KEY, JSON.stringify(u))
    else localStorage.removeItem(USUARIO_KEY)
  } catch {
    // sin almacenamiento persistente
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(leerUsuario)

  const [cierre, setCierre] = useState<SesionContexto['cierre']>(null)

  const cerrar = useCallback((motivo: 'manual' | 'vencida') => {
    setToken(null)
    guardarUsuario(null)
    setUsuario(null)
    setCierre(motivo)
  }, [])
  const salir = useCallback(() => cerrar('manual'), [cerrar])

  useEffect(() => {
    setUnauthorizedHandler(() => cerrar('vencida'))
    return () => setUnauthorizedHandler(null)
  }, [cerrar])

  const ingresar = useCallback(async (dni: number, password: string) => {
    const r = await authApi.login(dni, password)
    const u: Usuario = { id: r.id, nombre: r.nombre, dni: r.dni, rol: r.rol }
    setToken(r.token)
    guardarUsuario(u)
    setUsuario(u)
    setCierre(null)
    return u
  }, [])

  const valor = useMemo(() => ({ usuario, cierre, ingresar, salir }), [usuario, cierre, ingresar, salir])

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
