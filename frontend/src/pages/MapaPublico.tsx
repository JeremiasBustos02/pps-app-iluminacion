import { useCallback, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { EstadoAcceso } from '../auth/sesion'
import { BotonTema } from '../components/BotonTema'
import { Modal } from '../components/Modal'
import { Marca } from '../components/Marca'
import MapaVecino from './vecino/MapaVecino'

/** Inicio sin sesión: mapa de luminarias abierto a todos; para reportar hay que ingresar o registrarse. */
export default function MapaPublico() {
  const navigate = useNavigate()
  const [luminariaId, setLuminariaId] = useState<number | null>(null)
  // La luz elegida se guarda en el historial: se recupera al volver con "Atrás" o al cerrar el ingreso
  const luz = (useLocation().state as EstadoAcceso | null)?.luz ?? null
  const recordarLuz = useCallback(
    (id: number | null) => navigate('/', { replace: true, state: { luz: id } }),
    [navigate],
  )
  // Tras ingresar o registrarse se vuelve al reclamo de la misma luminaria
  const estado: EstadoAcceso = { desde: `/vecino/reclamo/nuevo/${luminariaId}`, luz: luminariaId }

  return (
    <div className="vecino flex h-full flex-col">
      <header className="shrink-0 border-b border-borde bg-superficie">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 py-2 pl-4 pr-2 md:px-6">
          <Marca vecino oscura tamano={34} />
          {/* En el celular queda una sola acción: la cuenta se crea desde Ingresar */}
          <nav className="flex items-center gap-2" aria-label="Acceso">
            <BotonTema className="size-12 justify-center max-md:hidden" />
            <Link
              to="/login?formulario"
              state={{ luz }}
              className="inline-flex min-h-12 items-center rounded-xl px-2 font-semibold text-marca-700 hover:underline md:px-4"
            >
              Ingresar
            </Link>
            <Link to="/registro" state={{ luz }} className="btn-secundario max-md:hidden">
              Registrarse
            </Link>
          </nav>
        </div>
      </header>

      <div className="min-h-0 flex-1">
        <MapaVecino onReportar={setLuminariaId} onElegida={recordarLuz} />
      </div>

      <Modal titulo="Ingresá para reportar" abierto={luminariaId != null} onCerrar={() => setLuminariaId(null)}>
        <p>Después seguís con esta misma luz.</p>
        <div className="mt-4 grid gap-2">
          <Link to="/login?formulario" state={estado} className="btn-primario">
            Ingresar
          </Link>
          <Link to="/registro" state={estado} className="btn-secundario">
            Registrarse
          </Link>
        </div>
      </Modal>
    </div>
  )
}
