import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Icono } from '../../components/Icono'
import { EncabezadoVecino, PaginaVecino, TarjetaVecino } from '../../layouts/VecinoLayout'
import type { Reclamo } from '../../types/api'
import { horasATexto } from '../../utils/format'

export default function Confirmacion() {
  const navigate = useNavigate()
  const estado = useLocation().state as { reclamo: Reclamo; zona: string | null } | null
  if (!estado?.reclamo) return <Navigate to="/vecino/mapa" replace />
  const { reclamo, zona } = estado

  return (
    <PaginaVecino ancho="max-w-lg">
      <EncabezadoVecino rotulo="Alumbrado Público · Lobería" titulo="Confirmación" />
      <TarjetaVecino>
      <div className="px-5 py-8 text-center md:px-8">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full border border-green-200 bg-green-50 text-green-600">
          <Icono nombre="checkCirculo" width={32} height={32} />
        </div>
        <h1 className="mt-5 text-lg font-semibold">¡Reclamo registrado!</h1>
        <p className="mt-2 text-sm text-suave">
          Su reclamo fue ingresado correctamente y será atendido por la cuadrilla correspondiente.
        </p>

        <div className="mt-6 rounded-xl border border-borde bg-fondo/50 p-4 text-left">
          <div className="flex items-center justify-between">
            <p className="rotulo">Nº de seguimiento</p>
            <span className="rounded-full bg-marca-700 px-2 py-0.5 text-[9px] font-semibold text-white">NUEVO</span>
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
