import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BotonTema } from '../components/BotonTema'
import { BotonWhatsapp } from '../components/BotonWhatsapp'
import { Modal } from '../components/Modal'
import { Marca } from '../components/Marca'
import MapaVecino from './vecino/MapaVecino'

/** Inicio sin sesión: mapa de luminarias abierto a todos; para reportar hay que ingresar o registrarse. */
export default function MapaPublico() {
  const [luminariaId, setLuminariaId] = useState<number | null>(null)
  // Tras ingresar o registrarse se vuelve al reclamo de la misma luminaria
  const estado = luminariaId != null ? { desde: `/vecino/reclamo/nuevo/${luminariaId}` } : undefined

  return (
    <div className="flex h-full flex-col">
      <header className="barra-marca-horizontal shrink-0 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 md:px-6 md:py-3">
          <Marca tamano={36} />
          <nav className="flex items-center gap-2" aria-label="Acceso">
            <BotonTema sobreColor />
            <Link
              to="/login?formulario"
              className="rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-[#1d44c7] shadow-suave"
            >
              Ingresar
            </Link>
            <Link
              to="/registro"
              className="rounded-xl bg-white/10 px-3.5 py-2 text-sm font-medium text-white ring-1 ring-white/25 hover:bg-white/20"
            >
              Registrarse
            </Link>
          </nav>
        </div>
      </header>

      <div className="min-h-0 flex-1">
        <MapaVecino publico onReportar={setLuminariaId} />
      </div>

      <BotonWhatsapp />

      <Modal titulo="Ingresá para reportar" abierto={luminariaId != null} onCerrar={() => setLuminariaId(null)}>
        <div className="space-y-4">
          <p className="text-sm">
            Para reportar un problema en la luminaria <strong>#{luminariaId}</strong> necesitás ingresar con tu cuenta o
            registrarte. Después vas a volver directo a este reclamo.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Link to="/login?formulario" state={estado} className="btn-primario">
              Ingresar
            </Link>
            <Link to="/registro" state={estado} className="btn-secundario">
              Registrarse
            </Link>
          </div>
        </div>
      </Modal>
    </div>
  )
}
