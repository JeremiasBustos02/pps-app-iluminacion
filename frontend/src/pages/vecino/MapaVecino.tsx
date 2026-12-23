import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { luminariasApi } from '../../api/endpoints'
import { BotonWhatsapp } from '../../components/BotonWhatsapp'
import type { Ubicacion } from '../../components/CapaVecino'
import { MensajeError } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { MapaLuminarias } from '../../components/MapaLuminarias'
import type { LuminariaMapa } from '../../types/api'
import { ALTURA_CERCA_METROS, buscarLugar, metrosEntre, type Lugar } from '../../utils/calles'
import { yaReportada } from '../../utils/format'
import { COLOR_LUZ_VECINO } from '../../utils/mapa'
import { pedirUbicacion } from '../../utils/ubicacion'
import { cargarCalles, recordarDireccion, useCercaDe } from '../../utils/useCalles'
import { useCarga } from '../../utils/useCarga'
import { useEsDesktop } from '../../utils/useEsDesktop'

interface Props {
  /** Qué hacer al reportar; por defecto abre el reclamo. Sin sesión, antes hay que ingresar. */
  onReportar?: (luminariaId: number) => void
  /** Avisa qué luz quedó elegida (null: ninguna), una vez cargado el mapa. */
  onElegida?: (luminariaId: number | null) => void
}

const SIN_LUCES: LuminariaMapa[] = []
const SIN_OPCIONES: Lugar[] = []
/** Más que esto no entra en el celular sin tapar todo el mapa. */
const MAX_OPCIONES = 5

export default function MapaVecino({ onReportar, onElegida }: Props = {}) {
  const navigate = useNavigate()
  const reportar = (id: number) => (onReportar ? onReportar(id) : navigate(`/vecino/reclamo/nuevo/${id}`))
  const esDesktop = useEsDesktop()
  const { datos, error, cargando, recargar } = useCarga(() => luminariasApi.mapa())
  const luces = datos ?? SIN_LUCES

  const [elegida, setElegida] = useState<LuminariaMapa | null>(null)
  const [enfocar, setEnfocar] = useState<[number, number] | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [avisoBusqueda, setAvisoBusqueda] = useState<string | null>(null)
  const [opciones, setOpciones] = useState(SIN_OPCIONES)
  const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null)
  const [ubicando, setUbicando] = useState(false)
  /** Qué lugar muestra el mapa y cómo seguir, después de ubicarse o de buscar una calle. */
  const [avisoLugar, setAvisoLugar] = useState<string | null>(null)
  const cerca = useCercaDe(elegida)

  const zonaMapa = useRef<HTMLDivElement>(null)
  const tituloLuz = useRef<HTMLHeadingElement>(null)
  const campo = useRef<HTMLInputElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const [llevarFoco, setLlevarFoco] = useState(false)

  // Al volver del ingreso, la luz que ya estaba elegida
  const estadoRuta = useLocation().state as { luz?: number | null } | null
  const [luzInicial] = useState(estadoRuta?.luz)
  useEffect(() => {
    const l = datos?.find((x) => x.id === luzInicial)
    if (!l) return
    setElegida(l)
    setEnfocar([l.latitud, l.longitud])
  }, [datos, luzInicial])

  const elegidaId = elegida?.id ?? null
  useEffect(() => {
    if (datos) onElegida?.(elegidaId)
  }, [datos, elegidaId, onElegida])

  const limpiarBusqueda = () => {
    setAvisoBusqueda(null)
    setOpciones(SIN_OPCIONES)
  }

  const elegir = (l: LuminariaMapa) => {
    setElegida(l)
    setEnfocar([l.latitud, l.longitud])
    limpiarBusqueda()
    setAvisoLugar(null)
  }

  // Al buscar, el foco pasa a la luz encontrada: cierra el teclado del celular y la anuncia el lector de pantalla
  useEffect(() => {
    if (!llevarFoco) return
    tituloLuz.current?.focus({ preventScroll: true })
    setLlevarFoco(false)
  }, [llevarFoco])

  useEffect(() => {
    if (opciones.length) lista.current?.querySelector('button')?.focus()
  }, [opciones])

  const cerrar = () => {
    setElegida(null)
    zonaMapa.current?.focus({ preventScroll: true })
  }

  const irA = (lugar: Lugar) => {
    const luz = lugar.tipo === 'altura' ? luzCercana(luces, lugar.punto) : null
    if (luz) {
      recordarDireccion(luz.id, lugar.nombre)
      elegir(luz)
      return setLlevarFoco(true)
    }
    limpiarBusqueda()
    setElegida(null)
    setEnfocar([...lugar.punto])
    setAvisoLugar(comoSeguir(lugar))
    zonaMapa.current?.focus({ preventScroll: true })
  }

  const buscar = async (e: FormEvent) => {
    e.preventDefault()
    limpiarBusqueda()
    if (cargando) return setAvisoBusqueda('Todavía estamos cargando el mapa. Probá en un momento.')
    if (error) return setAvisoBusqueda('No pudimos cargar el mapa. Probá de nuevo.')
    if (!busqueda.trim()) return setAvisoBusqueda('Escribí una calle y altura, una esquina o el número de luminaria.')
    const calles = await cargarCalles().catch(() => null)
    const r = buscarLugar(calles ?? [], busqueda, luces)
    if (r.tipo === 'luminaria') {
      const l = luces.find((x) => x.id === r.id)
      if (!l) return setAvisoBusqueda(`No encontramos la luminaria ${r.id}. Buscala en el mapa.`)
      elegir(l)
      return setLlevarFoco(true)
    }
    if (!calles) return setAvisoBusqueda('No pudimos cargar las calles. Probá de nuevo o movete por el mapa.')
    if (r.tipo === 'nada') return setAvisoBusqueda('No encontramos esa calle. Probá con otra o movete por el mapa.')
    if (r.tipo === 'no-se-cruzan') return setAvisoBusqueda('Esas calles no se cruzan. Probá con otra esquina.')
    if (r.lugares.length === 1) irA(r.lugares[0])
    else setOpciones(r.lugares)
  }

  /** Flechas para recorrer las opciones y Escape para volver a escribir; con Tab también se llega. */
  const moverse = (e: KeyboardEvent) => {
    if (!opciones.length) return
    if (e.key === 'Escape') {
      setOpciones(SIN_OPCIONES)
      campo.current?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const botones = [...lista.current!.querySelectorAll('button')]
      const destino = botones.indexOf(e.target as HTMLButtonElement) + (e.key === 'ArrowDown' ? 1 : -1)
      if (destino < 0) campo.current?.focus()
      else botones[Math.min(destino, botones.length - 1)].focus()
    }
  }

  const ubicar = async () => {
    setUbicando(true)
    limpiarBusqueda()
    setAvisoLugar(null)
    const r = await pedirUbicacion(luces)
    setUbicando(false)
    setAvisoLugar(r.mensaje)
    if (!r.punto) return
    setElegida(null)
    setUbicacion({ punto: r.punto, precision: r.precision })
    setEnfocar(r.punto)
  }

  const buscador = (
    <form onSubmit={buscar} onKeyDown={moverse} role="search">
      <label htmlFor="buscar-lugar" className="etiqueta max-md:sr-only">
        Buscar calle y altura, esquina o número de luminaria
      </label>
      <div className="flex min-h-13 items-center rounded-2xl bg-superficie px-0.5 shadow-elevada focus-within:outline-3 focus-within:outline-marca-500 md:border md:border-borde md:shadow-none">
        <button
          type="submit"
          aria-label="Buscar"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl text-suave hover:bg-fondo"
        >
          <Icono nombre="buscar" width={22} height={22} />
        </button>
        <input
          id="buscar-lugar"
          ref={campo}
          value={busqueda}
          onChange={(e) => {
            setBusqueda(e.target.value)
            limpiarBusqueda()
          }}
          aria-describedby={avisoBusqueda ? 'aviso-busqueda' : undefined}
          placeholder="Calle y altura"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="h-12 min-w-0 flex-1 bg-transparent pr-1.5 text-base outline-none placeholder:text-suave"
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
      {opciones.length > 0 && (
        <div
          role="group"
          aria-labelledby="titulo-opciones"
          className="mt-2 max-h-[60dvh] overflow-y-auto rounded-2xl border border-borde bg-superficie p-1.5 shadow-elevada md:shadow-none"
        >
          <p id="titulo-opciones" className="px-3 py-2 text-suave">
            {opciones.length > MAX_OPCIONES ? 'Hay muchas. Escribí el nombre completo o elegí una:' : '¿Cuál es?'}
          </p>
          <ul ref={lista}>
            {opciones.slice(0, MAX_OPCIONES).map((lugar) => (
              <li key={lugar.nombre}>
                <button
                  type="button"
                  onClick={() => irA(lugar)}
                  className="flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-semibold hover:bg-fondo focus-visible:-outline-offset-2"
                >
                  <Icono nombre="pin" width={20} height={20} className="shrink-0 text-marca-700" />
                  {lugar.nombre}
                </button>
              </li>
            ))}
          </ul>
        </div>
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
            {cerca ?? elegida.zonaNombre ?? 'Luz elegida'}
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
    : (avisoLugar ?? (ubicando ? 'Buscando tu ubicación…' : esDesktop || elegida ? null : 'Tocá la luz que no anda'))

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

/** La luz más cercana a una dirección, si hay alguna ahí nomás. */
function luzCercana(luces: LuminariaMapa[], punto: [number, number]): LuminariaMapa | null {
  let mejor: LuminariaMapa | null = null
  let minima = ALTURA_CERCA_METROS
  for (const l of luces) {
    const metros = metrosEntre(punto, [l.latitud, l.longitud])
    if (metros <= minima) [mejor, minima] = [l, metros]
  }
  return mejor
}

function comoSeguir({ nombre, detalle }: Lugar): string {
  switch (detalle) {
    case 'falta-altura':
      return `${nombre}. Agregá la altura o tocá la luz en el mapa.`
    case 'altura-desconocida':
      return `${nombre}. No encontramos esa altura: tocá la luz en el mapa.`
    case 'calle-sin-alturas':
      return `${nombre}. Acá no tenemos las alturas: tocá la luz en el mapa.`
    default:
      return `${nombre}. Tocá la luz que no anda.`
  }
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
