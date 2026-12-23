import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { fotosApi } from '../../api/endpoints'
import { Icono } from '../../components/Icono'
import { NOMBRE_VECINO } from '../../components/Marca'
import { EncabezadoVecino, PaginaVecino, TarjetaVecino } from '../../layouts/VecinoLayout'
import type { Reclamo } from '../../types/api'
import { horasATexto } from '../../utils/format'

export default function Confirmacion() {
  const navigate = useNavigate()
  const estado = useLocation().state as { reclamo: Reclamo; zona: string | null; fotosPendientes?: Blob[] } | null
  const [reintentando, setReintentando] = useState(false)
  if (!estado?.reclamo) return <Navigate to="/vecino/mapa" replace />
  const { reclamo, zona } = estado
  const pendientes = estado.fotosPendientes ?? []

  const reintentar = async () => {
    setReintentando(true)
    const fotosPendientes = await fotosApi.subirVarias(reclamo.id, pendientes)
    // Se guarda en el historial para que recargar la pantalla no vuelva a subir las que ya llegaron
    navigate('.', { replace: true, state: { ...estado, fotosPendientes } })
    setReintentando(false)
  }

  return (
    <PaginaVecino ancho="max-w-lg">
      <EncabezadoVecino rotulo={NOMBRE_VECINO} titulo="Confirmación" />
      <TarjetaVecino>
      <div className="px-5 py-8 text-center md:px-8">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full border border-green-200 bg-green-50 text-green-600">
          <Icono nombre="checkCirculo" width={32} height={32} />
        </div>
        <h2 className="mt-5 text-xl font-bold">¡Reclamo registrado!</h2>
        <p className="mt-2 text-sm text-suave">
          Tu reclamo se registró correctamente y lo atenderá la cuadrilla de la zona.
        </p>

        <div className="mt-6 rounded-xl border border-borde bg-fondo/50 p-4 text-left">
          <div className="flex items-center justify-between">
            <p className="rotulo">Nº de seguimiento</p>
            <span className="rounded-full bg-marca-700 px-2 py-0.5 text-[11px] font-semibold text-white">NUEVO</span>
          </div>
          <p className="mt-2 font-mono text-lg font-semibold text-marca-700">#{reclamo.numeroSeguimiento}</p>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-suave">Tipo de problema</dt>
              <dd className="text-right font-medium">{reclamo.tipoReclamoNombre}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-suave">Ubicación</dt>
              <dd className="text-right font-medium">
                Luminaria #{reclamo.luminariaId}
                {zona ? ` · ${zona}` : ''}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-suave">Tiempo estimado</dt>
              <dd className="text-right font-medium text-marca-700">{horasATexto(reclamo.tiempoEstimado)}</dd>
            </div>
          </dl>
        </div>

        {pendientes.length > 0 && (
          <div role="alert" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-left text-sm text-amber-800">
            <p>
              El reclamo quedó registrado, pero{' '}
              {pendientes.length === 1 ? 'no se pudo subir 1 foto.' : `no se pudieron subir ${pendientes.length} fotos.`}
            </p>
            <button className="btn-chico mt-2" onClick={reintentar} disabled={reintentando}>
              {reintentando ? 'Subiendo…' : 'Reintentar'}
            </button>
          </div>
        )}

        <button
          className="btn-primario mt-6 w-full py-3"
          onClick={() => navigate('/vecino/reclamos', { state: { resaltar: reclamo.numeroSeguimiento } })}
        >
          Consultar estado del reclamo
        </button>
        <button className="btn-secundario mt-3 w-full py-3" onClick={() => navigate('/vecino/mapa')}>
          Volver al mapa
        </button>
      </div>
      </TarjetaVecino>
    </PaginaVecino>
  )
}
