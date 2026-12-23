import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { luminariasApi } from '../../api/endpoints'
import { MensajeError } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { Leyenda, Punto } from '../../components/Leyenda'
import { MapaLuminarias } from '../../components/MapaLuminarias'
import { EncabezadoVecino } from '../../layouts/VecinoLayout'
import type { LuminariaMapa } from '../../types/api'
import { COLOR_TEXTO, colorVisible } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'
import { useEsDesktop } from '../../utils/useEsDesktop'
import { siHayWhatsapp } from '../../utils/whatsappConfig'

interface Props {
  /** Mapa sin sesión (inicio público): sin encabezado propio y con otra acción al reportar. */
  publico?: boolean
  onReportar?: (luminariaId: number) => void
}

export default function MapaVecino({ publico, onReportar }: Props = {}) {
  const navigate = useNavigate()
  const reportar = (id: number) => (onReportar ? onReportar(id) : navigate(`/vecino/reclamo/nuevo/${id}`))
  const esDesktop = useEsDesktop()
  const { datos, error, cargando, recargar } = useCarga(() => luminariasApi.mapa())
  const [seleccionada, setSeleccionada] = useState<LuminariaMapa | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [avisoBusqueda, setAvisoBusqueda] = useState<string | null>(null)

  const luminarias = useMemo(() => datos ?? [], [datos])

  const buscar = (e: FormEvent) => {
    e.preventDefault()
    const id = Number(busqueda.replace(/\D/g, ''))
    const l = luminarias.find((x) => x.id === id)
    if (l) {
      setSeleccionada(l)
      setAvisoBusqueda(null)
    } else {
      setAvisoBusqueda(`No se encontró la luminaria #${busqueda}`)
    }
  }

  const buscador = (
    <form onSubmit={buscar}>
      <label className="flex items-center gap-2 rounded-lg bg-fondo px-3 py-2 text-sm text-suave md:border md:border-borde md:bg-superficie md:py-2.5">
        <Icono nombre="buscar" width={16} height={16} />
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar luminaria por número…"
          inputMode="numeric"
          className="w-full bg-transparent text-tinta outline-none placeholder:text-suave"
        />
      </label>
      {avisoBusqueda && <p className="mt-1.5 text-xs text-red-600">{avisoBusqueda}</p>}
    </form>
  )

  const tarjetaSeleccion = seleccionada && (
    <div className="rounded-xl bg-superficie p-4 shadow-lg md:border md:border-borde md:shadow-none">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="rotulo">Luminaria #{seleccionada.id}</p>
          <p className="mt-0.5 text-sm font-semibold">{seleccionada.zonaNombre ?? 'Sin zona'}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-suave">
            <Punto color={colorVisible(seleccionada)} />
            {COLOR_TEXTO[colorVisible(seleccionada)]}
          </p>
        </div>
        <button onClick={() => setSeleccionada(null)} className="text-suave" aria-label="Cerrar">
          <Icono nombre="cerrar" width={16} height={16} />
        </button>
      </div>
      <button className="btn-primario mt-3 w-full" onClick={() => reportar(seleccionada.id)}>
        Reportar un problema
      </button>
    </div>
  )

  const mapa = (
    <div className="relative min-h-[320px] flex-1">
      {error ? (
        <div className="p-4">
          <MensajeError mensaje={error} onReintentar={recargar} />
        </div>
      ) : (
        <>
          <MapaLuminarias
            luminarias={luminarias}
            seleccionadaId={seleccionada?.id}
            onSeleccionar={setSeleccionada}
            enfocar={seleccionada ? [seleccionada.latitud, seleccionada.longitud] : null}
          />
          {cargando && (
            <div className="absolute inset-x-0 top-3 z-[400] mx-auto w-fit rounded-full bg-superficie px-3 py-1 text-xs text-suave shadow">
              Cargando luminarias…
            </div>
          )}
          {!esDesktop && !seleccionada && !cargando && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-[400] flex justify-center">
              <span className="rounded-full bg-marca-700 px-4 py-2 text-xs font-semibold text-white shadow-lg">
                Tocá una luminaria para reportar un problema
              </span>
            </div>
          )}
          {!esDesktop && seleccionada && <div className="absolute inset-x-3 bottom-3 z-[400]">{tarjetaSeleccion}</div>}
        </>
      )}
    </div>
  )

  if (esDesktop) {
    return (
      <div className="flex h-full">
        {mapa}
        <aside className="flex w-[360px] shrink-0 flex-col gap-5 overflow-y-auto border-l border-borde bg-superficie p-6">
          <div>
            <p className="rotulo">Mapa de luminarias</p>
            <h1 className="mt-1 text-xl font-semibold">Reportá una falla</h1>
            <p className="mt-1 text-sm text-suave">
              Hacé clic sobre una luminaria del mapa o buscala por su número para reportar un problema.
            </p>
          </div>
          {buscador}
          {tarjetaSeleccion ?? (
            <div className="rounded-xl border border-dashed border-borde px-4 py-6 text-center text-sm text-suave">
              <Icono nombre="pin" className="mx-auto mb-2 text-marca-500" width={22} height={22} />
              Ninguna luminaria seleccionada
            </div>
          )}
          <div className={`mt-auto border-t border-borde pt-4 ${siHayWhatsapp('pr-16')}`}>
            <p className="rotulo mb-3">Estado de luminarias</p>
            <Leyenda />
            <p className="mt-4 text-xs text-suave">
              {luminarias.length.toLocaleString('es-AR')} luminarias en el sistema
            </p>
          </div>
        </aside>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      {!publico && (
        <EncabezadoVecino
          rotulo="Municipio de Lobería"
          titulo="SIGAPM"
          accion={<Icono nombre="campana" className="text-white/80" />}
        />
      )}
      <div className="border-b border-borde px-4 py-3">{buscador}</div>
      {mapa}
      <div className={`border-t border-borde px-4 py-3 ${siHayWhatsapp('pr-20')}`}>
        <p className="rotulo mb-2">Estado de luminarias</p>
        <Leyenda />
      </div>
    </div>
  )
}
