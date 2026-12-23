import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { luminariasApi } from '../../api/endpoints'
import { BotonWhatsapp } from '../../components/BotonWhatsapp'
import type { Ubicacion } from '../../components/CapaVecino'
import { MensajeError } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { MapaLuminarias } from '../../components/MapaLuminarias'
import type { LuminariaMapa } from '../../types/api'
import { yaReportada } from '../../utils/format'
import { COLOR_LUZ_VECINO } from '../../utils/mapa'
import { pedirUbicacion } from '../../utils/ubicacion'
import { useCarga } from '../../utils/useCarga'
import { useEsDesktop } from '../../utils/useEsDesktop'

interface Props {
  /** Qué hacer al reportar; por defecto abre el reclamo. Sin sesión, antes hay que ingresar. */
  onReportar?: (luminariaId: number) => void
}

const SIN_LUCES: LuminariaMapa[] = []

export default function MapaVecino({ onReportar }: Props = {}) {
  const navigate = useNavigate()
  const reportar = (id: number) => (onReportar ? onReportar(id) : navigate(`/vecino/reclamo/nuevo/${id}`))
  const esDesktop = useEsDesktop()
  const { datos, error, cargando, recargar } = useCarga(() => luminariasApi.mapa())
  const luces = datos ?? SIN_LUCES

  const [elegida, setElegida] = useState<LuminariaMapa | null>(null)
  const [enfocar, setEnfocar] = useState<[number, number] | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [avisoBusqueda, setAvisoBusqueda] = useState<string | null>(null)
  const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null)
  const [ubicando, setUbicando] = useState(false)
  const [avisoUbicacion, setAvisoUbicacion] = useState<string | null>(null)

  const zonaMapa = useRef<HTMLDivElement>(null)
  const tituloLuz = useRef<HTMLHeadingElement>(null)
  const [llevarFoco, setLlevarFoco] = useState(false)

  const elegir = (l: LuminariaMapa) => {
    setElegida(l)
    setEnfocar([l.latitud, l.longitud])
    setAvisoBusqueda(null)
    setAvisoUbicacion(null)
  }

  // Al buscar, el foco pasa a la luz encontrada: cierra el teclado del celular y la anuncia el lector de pantalla
  useEffect(() => {
    if (!llevarFoco) return
    tituloLuz.current?.focus({ preventScroll: true })
    setLlevarFoco(false)
  }, [llevarFoco])

  const cerrar = () => {
    setElegida(null)
    zonaMapa.current?.focus({ preventScroll: true })
  }

  const buscar = (e: FormEvent) => {
    e.preventDefault()
    const numero = busqueda.replace(/\D/g, '')
    if (cargando) return setAvisoBusqueda('Todavía estamos cargando el mapa. Probá en un momento.')
    if (!numero) return setAvisoBusqueda('Escribí el número de la luminaria.')
    const l = luces.find((x) => x.id === Number(numero))
    if (!l) return setAvisoBusqueda(`No encontramos la luminaria ${numero}. Buscala en el mapa.`)
    elegir(l)
    setLlevarFoco(true)
  }

  const ubicar = async () => {
    setUbicando(true)
    setAvisoUbicacion(null)
    const r = await pedirUbicacion(luces)
    setUbicando(false)
    setAvisoUbicacion(r.mensaje)
    if (!r.punto) return
    setElegida(null)
    setUbicacion({ punto: r.punto, precision: r.precision })
    setEnfocar(r.punto)
  }

  const buscador = (
    <form onSubmit={buscar} role="search">
      <div className="flex min-h-13 items-center gap-1 rounded-2xl bg-superficie pl-3.5 pr-0.5 shadow-elevada focus-within:outline-3 focus-within:outline-marca-500 md:border md:border-borde md:shadow-none">
        <Icono nombre="buscar" width={22} height={22} className="shrink-0 text-suave" />
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          aria-label="Buscar por número de luminaria"
          aria-describedby={avisoBusqueda ? 'aviso-busqueda' : undefined}
          placeholder="Número de luminaria"
          inputMode="numeric"
          enterKeyHint="search"
          autoComplete="off"
          className="h-12 min-w-0 flex-1 bg-transparent px-1.5 text-base outline-none placeholder:text-suave"
        />
        <button
          type="button"
          onClick={ubicar}
          disabled={cargando || !!error || ubicando}
          aria-label="Usar mi ubicación"
          title="Usar mi ubicación"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl border-l border-borde text-marca-700 hover:bg-fondo disabled:text-suave"
        >
          <Icono nombre="mira" width={24} height={24} className={ubicando ? 'animate-pulse' : ''} />
        </button>
      </div>
      {avisoBusqueda && (
        <p
          id="aviso-busqueda"
          role="alert"
          className="mt-2 rounded-xl border border-red-200 bg-superficie px-3.5 py-2.5 text-red-700 shadow-suave"
        >
          {avisoBusqueda}
        </p>
      )}
    </form>
  )

  const panelLuz = elegida && (
    <section
      aria-label="Luz elegida"
      className="subir-hoja relative z-10 -mt-5 shrink-0 rounded-t-3xl bg-superficie px-4 pb-4 pt-3.5 shadow-elevada md:mt-0 md:rounded-2xl md:border md:border-borde md:pt-4 md:shadow-suave"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 pt-2">
          <h2 ref={tituloLuz} tabIndex={-1} className="text-xl font-bold leading-tight outline-none">
            {elegida.zonaNombre ?? 'Luz elegida'}
          </h2>
          <p className="text-suave">Luminaria #{elegida.id}</p>
        </div>
        <button
          type="button"
          onClick={cerrar}
          aria-label="Cerrar"
          className="-mr-2 flex size-12 shrink-0 items-center justify-center rounded-xl hover:bg-fondo"
        >
          <Icono nombre="cerrar" width={22} height={22} />
        </button>
      </div>
      {yaReportada(elegida) ? (
        <>
          <p className="mt-2 flex items-center gap-2 font-semibold text-amber-800">
            <Icono nombre="reloj" width={22} height={22} />
            Ya la reportaron
          </p>
          <p className="mt-0.5 text-suave">No hace falta avisar de nuevo.</p>
          <button type="button" className="btn-secundario mt-4 w-full" onClick={() => reportar(elegida.id)}>
            Es otro problema
          </button>
        </>
      ) : (
        <>
          <p className="mt-2 flex items-center gap-2 font-semibold text-green-700">
            <Icono nombre="checkCirculo" width={22} height={22} />
            Sin avisos
          </p>
          <button type="button" className="btn-primario mt-4 w-full" onClick={() => reportar(elegida.id)}>
            Reportar esta luz
          </button>
        </>
      )}
    </section>
  )

  const pista = cargando
    ? 'Cargando el mapa…'
    : (avisoUbicacion ?? (ubicando ? 'Buscando tu ubicación…' : esDesktop || elegida ? null : 'Tocá la luz que no anda'))

  // isolate: los paneles de Leaflet usan z-index altos y taparían la luz elegida
  const mapa = (
    <div ref={zonaMapa} tabIndex={-1} className="relative isolate min-h-0 flex-1 outline-none">
      {error ? (
        <div className="p-4 max-md:pt-20">
          <MensajeError mensaje={error} onReintentar={recargar} />
        </div>
      ) : (
        <>
          <MapaLuminarias
            luminarias={luces}
            enfocar={enfocar}
            vecino={{
              elegida,
              ubicacion,
              onElegir: (l) => {
                setBusqueda('')
                elegir(l)
              },
            }}
          />
          <div
            className={`pointer-events-none absolute inset-x-3 z-[1001] flex flex-col gap-3 *:pointer-events-auto ${
              elegida ? 'max-md:bottom-14' : ''
            } bottom-8`}
          >
            <p
              role="status"
              className={
                pista
                  ? 'pointer-events-none! max-w-full self-center rounded-3xl bg-tinta px-4.5 py-2.5 text-center font-semibold text-superficie shadow-elevada'
                  : 'sr-only'
              }
            >
              {pista}
            </p>
            <div className="pointer-events-none! flex items-end justify-between gap-3 *:pointer-events-auto">
              {elegida && !esDesktop ? <span /> : <Colores />}
              <BotonWhatsapp enMapa />
            </div>
          </div>
        </>
      )}
    </div>
  )

  if (esDesktop) {
    return (
      <div className="vecino flex h-full">
        {mapa}
        <aside className="flex w-[360px] shrink-0 flex-col gap-5 overflow-y-auto border-l border-borde bg-superficie p-6">
          <div>
            <h1 className="text-2xl font-bold">Avisá de una luz</h1>
            <p className="mt-1 text-suave">Tocá en el mapa la luz que no anda.</p>
          </div>
          {buscador}
          {panelLuz}
        </aside>
      </div>
    )
  }

  return (
    <div className="vecino mapa-celular relative flex h-full flex-col">
      <h1 className="sr-only">Mapa de luces</h1>
      <div className="absolute inset-x-3 top-3 z-20">{buscador}</div>
      {mapa}
      {panelLuz}
    </div>
  )
}

/** Guía de colores plegada: se consulta una vez y no hace falta tenerla siempre a la vista. */
function Colores() {
  const [abierta, setAbierta] = useState(false)
  return (
    <div className="flex flex-col items-start gap-3">
      {abierta && (
        <ul
          id="guia-colores"
          className="space-y-2.5 rounded-2xl bg-superficie px-4 py-3.5 shadow-elevada"
        >
          <li className="flex items-center gap-3">
            <PuntoLuz color={COLOR_LUZ_VECINO.sinAvisos} />
            Sin avisos
          </li>
          <li className="flex items-center gap-3">
            <PuntoLuz color={COLOR_LUZ_VECINO.reportada} centro />
            Ya la reportaron
          </li>
        </ul>
      )}
      <button
        type="button"
        onClick={() => setAbierta((v) => !v)}
        aria-expanded={abierta}
        aria-controls={abierta ? 'guia-colores' : undefined}
        className="btn-secundario border-transparent shadow-elevada"
      >
        <Icono nombre={abierta ? 'cerrar' : 'ayuda'} width={22} height={22} />
        Colores
      </button>
    </div>
  )
}

function PuntoLuz({ color, centro }: { color: string; centro?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={24} height={24} aria-hidden="true">
      <circle cx="12" cy="12" r={centro ? 10 : 8} fill={color} />
      {centro && <circle cx="12" cy="12" r="3" fill="#1c1207" />}
    </svg>
  )
}
