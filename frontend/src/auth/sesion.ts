import { createContext, useContext } from 'react'
import type { Rol } from '../types/api'

export interface Usuario {
  id: number
  nombre: string
  dni: number
  rol: Rol
}

export interface SesionContexto {
  usuario: Usuario | null
  ingresar: (dni: number, password: string) => Promise<Usuario>
  salir: () => void
}

export const AuthContext = createContext<SesionContexto | null>(null)

export function useAuth(): SesionContexto {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}

export const INICIO_POR_ROL: Record<Rol, string> = {
  VECINO: '/vecino/mapa',
  TECNICO: '/tecnico/hoja-de-ruta',
  ADMINISTRADOR: '/admin/mapa',
}

export const ROL_TEXTO: Record<Rol, string> = {
  VECINO: 'Vecino',
  TECNICO: 'Técnico',
  ADMINISTRADOR: 'Administrador',
}
