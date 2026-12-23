import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { mensajeDeError } from '../../api/client'
import { fotosApi, luminariasApi, reclamosApi, tiposReclamoApi, zonasApi } from '../../api/endpoints'
import { BadgeEstado } from '../../components/Badges'
import { Cargando, MensajeError } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { EncabezadoVecino } from '../../layouts/VecinoLayout'
import type { Reclamo, ReclamoActivo, TipoReclamo } from '../../types/api'
import { TELEFONOS_EMERGENCIA } from '../../utils/emergencias'
import { fecha, horasATexto } from '../../utils/format'
import { comprimirFoto } from '../../utils/imagen'
import { useCarga } from '../../utils/useCarga'
import { useMediaQuery } from '../../utils/useEsDesktop'
import { siHayWhatsapp } from '../../utils/whatsappConfig'
import { FotosNuevoReclamo, MAX_FOTOS, type FotoElegida } from './FotosNuevoReclamo'
import { avisoDe, horasMinimas, presentacionDe } from './tiposProblema'

/** Tamaño a partir del cual los dos pasos entran juntos sin scroll. */
const PANTALLA_AMPLIA = '(min-width: 1024px) and (min-height: 900px)'

/**
 * Alta de un reclamo en dos pasos: elegir el problema y completar los datos. El paso vive en la URL
 * (?tipo=N) para que "Atrás" vuelva al primero sin salir de la pantalla. El componente no se desmonta
 * al cambiar de paso, así que la observación y las fotos se conservan.
 */
export default function NuevoReclamo() {
  const { luminariaId } = useParams()
  const id = Number(luminariaId)
  const navigate = useNavigate()
  const estadoRuta = useLocation().state as { desdePaso1?: boolean } | null
  const [params, setParams] = useSearchParams()
  const todoJunto = useMediaQuery(PANTALLA_AMPLIA)

  const { datos, error, cargando, recargar } = useCarga(
    () => Promise.all([luminariasApi.obtener(id), tiposReclamoApi.listar()]),
    [id],
  )
  // Cargas aparte: si fallan, el vecino igual puede reclamar
  const { datos: activos } = useCarga(() => luminariasApi.reclamosActivos(id), [id])
  const { datos: zonas } = useCarga(() => zonasApi.listar(), [])
  const [ultimoId, setUltimoId] = useState<number | null>(null)
  const [observacion, setObservacion] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState<Reclamo | null>(null)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const [fotos, setFotos] = useState<FotoElegida[]>([])
  const [preparando, setPreparando] = useState(false)
  const [errorFotos, setErrorFotos] = useState<string | null>(null)
  // Fotos que no se pudieron subir con el reclamo ya creado: se reintentan en la confirmación
  const [fotosPendientes, setFotosPendientes] = useState<Blob[]>([])

  const [luminaria, tipos] = datos ?? [null, []]
  const tipoId = enviado?.tipoReclamoId ?? Number(params.get('tipo'))
  const elegido = tipos.find((t) => t.id === tipoId)
  const paso2 = !todoJunto && !!elegido
  const zonaRural = zonas?.find((z) => z.id === luminaria?.zonaId)?.areaUrbana === false
  const zonaNombre = luminaria?.zonaNombre ?? null
  // Hay una entrada del paso 1 justo detrás en el historial
  const apilado = !!estadoRuta?.desdePaso1 && params.has('tipo')

  const arriba = useRef<HTMLDivElement>(null)
  const tituloPaso2 = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (!paso2) return
    arriba.current?.scrollIntoView({ block: 'start' })
    tituloPaso2.current?.focus({ preventScroll: true })
  }, [paso2])

  // Ya enviado: primero se descarta la entrada del paso 2 y recién después se va a la confirmación,
  // para que "Atrás" no devuelva al formulario.
  useEffect(() => {
    if (!enviado) return
    if (apilado) navigate(-1)
    else
      navigate('/vecino/reclamo/confirmacion', {
        replace: true,
        state: { reclamo: enviado, zona: zonaNombre, fotosPendientes },
      })
  }, [enviado, apilado, zonaNombre, fotosPendientes, navigate])

  const elegir = (tipo: TipoReclamo) => {
    if (enviando) return
    setUltimoId(tipo.id)
    setParams(
      { tipo: String(tipo.id) },
      todoJunto ? { replace: true, state: estadoRuta } : { state: { desdePaso1: true } },
    )
  }

  const cambiar = () => {
    if (apilado) navigate(-1)
    else setParams({}, { replace: true })
  }

  const agregarFotos = async (archivos: File[]) => {
    const libres = MAX_FOTOS - fotos.length
    let problema = archivos.length > libres ? `Podés adjuntar hasta ${MAX_FOTOS} fotos.` : null
    setErrorFotos(null)
    setPreparando(true)
    for (const archivo of archivos.slice(0, libres)) {
      try {
        const blob = await comprimirFoto(archivo)
        setFotos((previas) => [...previas, { clave: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, blob }])
      } catch {
        problema = 'No se pudo leer una de las fotos. Probá con otra en JPG o PNG.'
      }
    }
    setErrorFotos(problema)
    setPreparando(false)
  }

  const enviar = async () => {
    if (!elegido) return
    setEnviando(true)
    setErrorEnvio(null)
    let reclamo: Reclamo
    try {
      reclamo = await reclamosApi.crear({
        luminariaId: id,
        tipoReclamoId: elegido.id,
        observacion: observacion.trim() || undefined,
      })
    } catch (e) {
      setErrorEnvio(mensajeDeError(e))
      setEnviando(false)
      return
    }
    // El reclamo ya existe: si una foto falla no se vuelve a ofrecer el envío
    setFotosPendientes(await fotosApi.subirVarias(reclamo.id, fotos.map((f) => f.blob)))
    setEnviado(reclamo)
  }

  const aviso = elegido ? avisoDe(elegido) : null

  const tarjetas = (
    <>
      <p className="text-sm font-semibold" id="titulo-problema">¿Cuál es el problema?</p>
      <p className="mt-0.5 text-xs text-suave">Elegí el tipo de inconveniente que observaste</p>
      <div
        className={`mt-3 grid ${todoJunto ? 'gap-1.5' : 'gap-2 md:grid-cols-2'}`}
        role="group"
        aria-labelledby="titulo-problema"
      >
        {tipos.map((t) => (
          <OpcionProblema
            key={t.id}
            tipo={t}
            compacta={todoJunto}
            marcada={todoJunto ? t.id === elegido?.id : t.id === ultimoId}
            seleccionable={todoJunto}
            onElegir={() => elegir(t)}
          />
        ))}
      </div>
    </>
  )

  // En el paso 2 van después de la observación; con todo junto, debajo de los problemas, donde sobra alto
  const fotosDelReclamo = (
    <FotosNuevoReclamo
      fotos={fotos}
      preparando={preparando}
      error={errorFotos}
      deshabilitado={enviando}
      peligro={aviso === 'peligro'}
      onAgregar={agregarFotos}
      onQuitar={(clave) => {
        setFotos((previas) => previas.filter((f) => f.clave !== clave))
        setErrorFotos(null)
      }}
    />
  )

  const detalle = (
    <div className={todoJunto ? 'space-y-3' : 'space-y-4'}>
      {aviso && <AvisoTipo variante={aviso} />}
      {activos && activos.length > 0 && <AvisoReclamoActivo reclamos={activos} acotado={todoJunto} />}

      <div>
        <label className="etiqueta" htmlFor="obs">
          Observación <span className="font-normal text-suave">(opcional)</span>
        </label>
        <p className="mb-1.5 text-xs text-suave" id="obs-ayuda">
          Contanos, por ejemplo: {presentacionDe(elegido).ejemplo}
        </p>
        <textarea
          id="obs"
          aria-describedby="obs-ayuda"
          className="campo min-h-20 resize-y"
          maxLength={500}
          placeholder="Ej.: frente al número 450, desde el lunes…"
          value={observacion}
          onChange={(e) => setObservacion(e.target.value)}
        />
      </div>

      {!todoJunto && fotosDelReclamo}

      {elegido && (
        <p className="flex items-start gap-2 text-sm">
          <Icono nombre="reloj" className="mt-0.5 shrink-0 text-suave" width={16} height={16} />
          <span>
            Tiempo estimado: <strong>desde {horasATexto(horasMinimas(elegido, zonaRural))}</strong>
            <span className="block text-xs text-suave">El plazo exacto se calcula al enviar.</span>
          </span>
        </p>
      )}
    </div>
  )

  const envio = (
    <>
      {errorEnvio && (
        <div className="mb-3">
          <MensajeError mensaje={errorEnvio} />
        </div>
      )}
      <button
        className="btn-primario w-full py-3 md:ml-auto md:flex md:w-auto md:px-8"
        disabled={!elegido || enviando || preparando}
        onClick={enviar}
      >
        {enviando ? 'Enviando…' : 'Enviar reclamo'}
      </button>
      <p className="mt-2 text-center text-[11px] text-suave md:text-right">
        Al enviar aceptás los términos de uso del sistema municipal.
      </p>
    </>
  )

  return (
    <div
      ref={arriba}
      className={`flex min-h-full flex-col md:mx-auto md:block md:min-h-0 md:px-6 ${
        todoJunto ? 'max-w-5xl md:py-3' : 'md:max-w-2xl md:py-8'
      }`}
    >
      <EncabezadoVecino
        rotulo="Nuevo reclamo"
        titulo={`Luminaria #${id}`}
        onVolver={() => (paso2 ? cambiar() : navigate(-1))}
      />
      {/* Sin overflow-hidden: rompería la barra de envío fija */}
      <div className="flex flex-1 flex-col md:block md:rounded-2xl md:border md:border-borde md:bg-superficie md:shadow-suave">
        {cargando && <Cargando />}
        {error && (
          <div className="p-4">
            <MensajeError mensaje={error} onReintentar={recargar} />
          </div>
        )}

        {luminaria && (
          <>
            <div className="flex items-start gap-3 border-b border-borde bg-fondo/60 px-4 py-3 md:rounded-t-2xl">
              <Icono nombre="pin" className="mt-0.5 text-marca-700" width={16} height={16} />
              <div>
                <p className="text-sm font-semibold">Luminaria #{luminaria.id}</p>
                <p className="text-xs text-suave">
                  {[luminaria.zonaNombre, luminaria.tipo, luminaria.potencia].filter(Boolean).join(' · ') ||
                    'Sin datos de zona'}
                </p>
              </div>
            </div>

            {todoJunto ? (
              <div className="grid grid-cols-2 items-start gap-6 p-4">
                <div className="space-y-3">
                  {tarjetas}
                  {fotosDelReclamo}
                </div>
                <div>
                  {detalle}
                  <div className={`mt-3 ${siHayWhatsapp('max-xl:pr-16')}`}>{envio}</div>
                </div>
              </div>
            ) : elegido ? (
              <div className="flex flex-1 flex-col px-4 pt-4 md:px-6 md:pt-6">
                <div className="mb-4 flex items-center gap-3 rounded-xl border-2 border-marca-600 bg-marca-50 p-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-marca-600 text-white">
                    <Icono nombre={presentacionDe(elegido).icono} width={22} height={22} />
                  </span>
                  <p ref={tituloPaso2} tabIndex={-1} className="min-w-0 flex-1 text-[15px] font-semibold outline-none">
                    {elegido.nombre}
                  </p>
                  <button type="button" className="btn-chico" onClick={cambiar} disabled={enviando}>
                    Cambiar
                  </button>
                </div>
                <div className="mb-4">{detalle}</div>
                <div
                  className={`sticky bottom-0 -mx-4 mt-auto border-t border-borde bg-superficie px-4 py-3 md:-mx-6 md:rounded-b-2xl md:px-6 ${siHayWhatsapp('pr-20')}`}
                >
                  {envio}
                </div>
              </div>
            ) : (
              <div className={`p-4 md:p-6 ${siHayWhatsapp('pb-24')}`}>{tarjetas}</div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function OpcionProblema({
  tipo,
  compacta,
  marcada,
  seleccionable,
  onElegir,
}: {
  tipo: TipoReclamo
  compacta: boolean
  marcada: boolean
  /** Con los dos pasos a la vista la tarjeta queda seleccionada; si no, solo lleva al paso 2. */
  seleccionable: boolean
  onElegir: () => void
}) {
  const nombre = `tipo-${tipo.id}-nombre`
  const descripcion = `tipo-${tipo.id}-descripcion`

  return (
    <button
      type="button"
      onClick={onElegir}
      aria-labelledby={nombre}
      aria-describedby={tipo.descripcion ? descripcion : undefined}
      aria-pressed={seleccionable ? marcada : undefined}
      aria-current={!seleccionable && marcada ? 'true' : undefined}
      className={`flex w-full cursor-pointer items-center gap-3.5 rounded-xl border-2 text-left transition ${
        compacta ? 'p-1.5' : 'p-3.5'
      } ${marcada ? 'border-marca-600 bg-marca-50' : 'border-borde hover:bg-fondo'}`}
    >
      <span
        className={`flex shrink-0 items-center justify-center rounded-xl ${compacta ? 'size-10' : 'size-12'} ${
          marcada ? 'bg-marca-600 text-white' : 'bg-fondo text-marca-700'
        }`}
      >
        <Icono nombre={presentacionDe(tipo).icono} width={24} height={24} />
      </span>
      <span className="min-w-0">
        <span id={nombre} className="block text-[15px] font-semibold">{tipo.nombre}</span>
        {tipo.descripcion && (
          <span id={descripcion} className="mt-0.5 block text-xs text-suave">{tipo.descripcion}</span>
        )}
      </span>
    </button>
  )
}

function AvisoTipo({ variante }: { variante: 'peligro' | 'red' }) {
  if (variante === 'red') {
    return (
      <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-800">
        Si afecta a toda la zona puede ser un problema de la red eléctrica. Tu reclamo se registra igual.
      </div>
    )
  }
  return (
    <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-700">
      <p className="flex items-center gap-2 font-semibold">
        <Icono nombre="alerta" />
        No te acerques
      </p>
      <p className="mt-1">Mantené distancia y avisá a quienes estén cerca. Si hay peligro, llamá ya:</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {TELEFONOS_EMERGENCIA.map((t) => (
          <a
            key={t.numero}
            href={`tel:${t.numero}`}
            className="rounded-lg bg-red-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            {t.nombre} {t.numero}
          </a>
        ))}
      </div>
    </div>
  )
}

function AvisoReclamoActivo({ reclamos, acotado }: { reclamos: ReclamoActivo[]; acotado: boolean }) {
  return (
    <section aria-label="Reclamo activo" className="rounded-xl border border-amber-300 bg-amber-50 p-3.5">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
        <Icono nombre="reloj" />
        {reclamos.length === 1
          ? 'Esta luminaria ya tiene un reclamo activo'
          : `Esta luminaria ya tiene ${reclamos.length} reclamos activos`}
      </p>
      {/* Con los dos pasos juntos la lista no puede empujar el botón fuera de la pantalla */}
      <ul
        className={`mt-2 space-y-2 ${acotado ? 'max-h-20 overflow-y-auto' : ''}`}
        tabIndex={acotado ? 0 : undefined}
      >
        {reclamos.map((r) => (
          <li key={r.numeroSeguimiento} className="rounded-lg border border-borde bg-superficie p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold">{r.numeroSeguimiento}</span>
              <BadgeEstado estado={r.estado} />
            </div>
            <p className="mt-1 text-xs text-suave">{r.tipoReclamoNombre} · {fecha(r.fecha)}</p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-amber-800">
        Si es el mismo problema, no hace falta cargarlo de nuevo. Si es otro, podés enviarlo.
      </p>
    </section>
  )
}
