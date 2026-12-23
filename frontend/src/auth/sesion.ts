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
  /** Cómo terminó la última sesión de esta pestaña: decide qué se explica en el ingreso. */
  cierre: 'manual' | 'vencida' | null
  ingresar: (dni: number, password: string) => Promise<Usuario>
  salir: () => void
}

/** Lo que viaja entre el mapa público, el ingreso y el registro para no perder lo que se estaba haciendo. */
export interface EstadoAcceso {
  /** Pantalla a la que se vuelve después de ingresar. */
  desde?: string
  /** Luz elegida en el mapa público (null: ninguna). Si está, cerrar el ingreso vuelve al mapa. */
  luz?: number | null
  vencida?: boolean
  registrado?: boolean
  restablecida?: boolean
}

/** Solo el destino, sin los avisos que ya se mostraron. */
export function conservarDestino(estado: EstadoAcceso | null): EstadoAcceso | undefined {
  if (!estado || (!estado.desde && estado.luz === undefined)) return undefined
  return { desde: estado.desde, luz: estado.luz }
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
