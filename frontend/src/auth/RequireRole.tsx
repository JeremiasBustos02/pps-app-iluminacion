import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { Rol } from '../types/api'
import { INICIO_POR_ROL, useAuth } from './sesion'

export function RequireRole({ rol }: { rol: Rol }) {
  const { usuario } = useAuth()
  const location = useLocation()

  if (!usuario) return <Navigate to="/login" replace state={{ desde: location.pathname }} />
  if (usuario.rol !== rol) return <Navigate to={INICIO_POR_ROL[usuario.rol]} replace />
  return <Outlet />
}
