import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { Rol } from '../types/api'
import { INICIO_POR_ROL, useAuth, type EstadoAcceso } from './sesion'

export function RequireRole({ rol }: { rol: Rol }) {
  const { usuario, cierre } = useAuth()
  const { pathname, search } = useLocation()

  if (!usuario) {
    // Quien cerró su sesión a propósito no está yendo a ningún lado
    if (cierre === 'manual') return <Navigate to="/login" replace />
    const luz = pathname.match(/^\/vecino\/reclamo\/nuevo\/(\d+)/)?.[1]
    const estado: EstadoAcceso = {
      desde: pathname + search,
      luz: luz ? Number(luz) : undefined,
      vencida: cierre === 'vencida',
    }
    return <Navigate to="/login?formulario" replace state={estado} />
  }
  if (usuario.rol !== rol) return <Navigate to={INICIO_POR_ROL[usuario.rol]} replace />
  return <Outlet />
}
