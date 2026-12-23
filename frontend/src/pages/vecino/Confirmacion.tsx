import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { fotosApi } from '../../api/endpoints'
import { PantallaReclamo } from '../../layouts/VecinoLayout'
import type { Reclamo } from '../../types/api'
import { copiar } from '../../utils/copiar'
import { horasATexto } from '../../utils/format'

export default function Confirmacion() {
  const navigate = useNavigate()
  const estado = useLocation().state as { reclamo: Reclamo; fotosPendientes?: Blob[] } | null
  const [reintentando, setReintentando] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus({ preventScroll: true }), [])

  if (!estado?.reclamo) return <Navigate to="/vecino/mapa" replace />
  const { reclamo } = estado
  const pendientes = estado.fotosPendientes ?? []

  const reintentar = async () => {
    setReintentando(true)
    const fotosPendientes = await fotosApi.subirVarias(reclamo.id, pendientes)
    // Se guarda en el historial para que recargar la pantalla no vuelva a subir las que ya llegaron
    navigate('.', { replace: true, state: { ...estado, fotosPendientes } })
    setReintentando(false)
  }

  return (
    <PantallaReclamo>
      <div className="flex flex-1 flex-col items-center justify-center px-5 py-6 text-center md:pt-12">
        <div className="tilde-listo flex size-24 items-center justify-center rounded-full bg-green-50 text-green-700">
          <svg
            viewBox="0 0 24 24"
            width={56}
            height={56}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </div>
        <h1 ref={titulo} tabIndex={-1} className="mt-5 text-2xl font-bold leading-tight outline-none">
          ¡Listo! <br />
          Recibimos tu aviso.
        </h1>
        <p className="mt-2.5 text-lg">
          Tiempo estimado: <strong>{horasATexto(reclamo.tiempoEstimado)}</strong>
        </p>

        <div className="mt-7 flex w-full max-w-sm items-center gap-2 rounded-2xl bg-fondo py-1.5 pl-4 pr-1.5 text-left">
          <div className="min-w-0 flex-1">
            <p className="text-suave">Número de seguimiento</p>
            <p className="font-mono text-[17px] font-semibold">{reclamo.numeroSeguimiento}</p>
          </div>
          <BotonCopiar texto={reclamo.numeroSeguimiento} />
        </div>

        {pendientes.length > 0 && (
          <div role="alert" className="mt-4 w-full max-w-sm rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-left text-amber-800">
            <p>
              El reclamo quedó registrado, pero{' '}
              {pendientes.length === 1 ? 'no se pudo subir 1 foto.' : `no se pudieron subir ${pendientes.length} fotos.`}
            </p>
            <button className="btn-secundario mt-2.5" onClick={reintentar} disabled={reintentando}>
              {reintentando ? 'Subiendo…' : 'Reintentar'}
            </button>
          </div>
        )}
      </div>

      <div className="mx-auto grid w-full gap-1 px-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] md:max-w-sm md:px-0 md:pb-10">
        <button
          className="btn-primario w-full"
          onClick={() => navigate('/vecino/reclamos', { state: { resaltar: reclamo.numeroSeguimiento } })}
        >
          Ver mi reclamo
        </button>
        <Link to="/vecino/mapa" className="btn-texto w-full">
          Volver al mapa
        </Link>
      </div>
    </PantallaReclamo>
  )
}

const TEXTO_COPIAR = { listo: 'Copiar', copiado: 'Copiado', error: 'No se pudo' }

function BotonCopiar({ texto }: { texto: string }) {
  const [estado, setEstado] = useState<keyof typeof TEXTO_COPIAR>('listo')
  useEffect(() => {
    if (estado === 'listo') return
    const reloj = setTimeout(() => setEstado('listo'), 2000)
    return () => clearTimeout(reloj)
  }, [estado])

  return (
    <>
      <button
        type="button"
        className="btn-texto shrink-0"
        aria-label={estado === 'listo' ? 'Copiar número de seguimiento' : undefined}
        onClick={async () => setEstado((await copiar(texto)) ? 'copiado' : 'error')}
      >
        {TEXTO_COPIAR[estado]}
      </button>
      <span role="status" className="sr-only">{estado === 'listo' ? '' : TEXTO_COPIAR[estado]}</span>
    </>
  )
}
