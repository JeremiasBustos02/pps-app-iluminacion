import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, mensajeDeError } from '../../api/client'
import { fotosApi, luminariasApi, reclamosApi, tiposReclamoApi } from '../../api/endpoints'
import { useAuth } from '../../auth/sesion'
import { Cargando, MensajeError } from '../../components/Estados'
import { Icono, type NombreIcono } from '../../components/Icono'
import { PantallaReclamo } from '../../layouts/VecinoLayout'
import type { Reclamo, TipoReclamo } from '../../types/api'
import { TELEFONOS_EMERGENCIA } from '../../utils/emergencias'
import { comprimirFoto } from '../../utils/imagen'
import { useCercaDe } from '../../utils/useCalles'
import { useCarga } from '../../utils/useCarga'
import { FotosNuevoReclamo, MAX_FOTOS, type FotoElegida } from './FotosNuevoReclamo'
import { avisoDe, presentacionDe } from './tiposProblema'

/**
 * Lo cargado cuando la sesión venció justo al enviar: se recupera al volver de ingresar. Solo vive en memoria, y
 * solo para la misma persona y la misma luz.
 */
let sinEnviar: { usuarioId?: number; luminariaId: number; observacion: string; fotos: FotoElegida[] } | null = null

/**
 * Alta de un reclamo en dos pasos: elegir el problema y completar los datos. El paso vive en la URL
 * (?tipo=N) para que "Atrás" vuelva al primero sin salir de la pantalla. El componente no se desmonta
 * al cambiar de paso, así que la observación y las fotos se conservan.
 */
export default function NuevoReclamo() {
  const { luminariaId } = useParams()
  const id = Number(luminariaId)
  const navigate = useNavigate()
  const usuarioId = useAuth().usuario?.id
  const [recuperado] = useState(() =>
    sinEnviar?.usuarioId === usuarioId && sinEnviar?.luminariaId === id ? sinEnviar : null,
  )
  useEffect(() => {
    sinEnviar = null
  }, [])
  const estadoRuta = useLocation().state as { desdePaso1?: boolean } | null
  const [params, setParams] = useSearchParams()

  const { datos, error, cargando, recargar } = useCarga(
    () => Promise.all([luminariasApi.obtener(id), tiposReclamoApi.listar()]),
    [id],
  )
  // Carga aparte: si falla, el vecino igual puede reclamar
  const { datos: activos } = useCarga(() => luminariasApi.reclamosActivos(id), [id])
  const [ultimoId, setUltimoId] = useState<number | null>(null)
  const [observacion, setObservacion] = useState(recuperado?.observacion ?? '')
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState<Reclamo | null>(null)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const [fotos, setFotos] = useState<FotoElegida[]>(recuperado?.fotos ?? [])
  const [preparando, setPreparando] = useState(false)
  const [errorFotos, setErrorFotos] = useState<string | null>(null)
  // Fotos que no se pudieron subir con el reclamo ya creado: se reintentan en la confirmación
  const [fotosPendientes, setFotosPendientes] = useState<Blob[]>([])

  const [luminaria, tipos] = datos ?? [null, []]
  const tipoId = enviado?.tipoReclamoId ?? Number(params.get('tipo'))
  const elegido = tipos.find((t) => t.id === tipoId)
  // Mientras carga no se sabe si el tipo existe: se confía en la URL para no mostrar un paso y después el otro
  const paso = (datos ? elegido : params.has('tipo')) ? 2 : 1
  const cerca = useCercaDe(luminaria)
  // Hay una entrada del paso 1 justo detrás en el historial
  const apilado = !!estadoRuta?.desdePaso1 && params.has('tipo')

  const arriba = useRef<HTMLDivElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    arriba.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
    titulo.current?.focus({ preventScroll: true })
  }, [paso])

  // Ya enviado: primero se descarta la entrada del paso 2 y recién después se va a la confirmación,
  // para que "Atrás" no devuelva al formulario.
  useEffect(() => {
    if (!enviado) return
    if (apilado) navigate(-1)
    else navigate('/vecino/reclamo/confirmacion', { replace: true, state: { reclamo: enviado, fotosPendientes } })
  }, [enviado, apilado, fotosPendientes, navigate])

  const elegir = (tipo: TipoReclamo) => {
    if (enviando) return // se puede llegar acá con el "Atrás" del navegador
    setUltimoId(tipo.id)
    setParams({ tipo: String(tipo.id) }, { state: { desdePaso1: true } })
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
      if (e instanceof ApiError && e.status === 401) sinEnviar = { usuarioId, luminariaId: id, observacion, fotos }
      setErrorEnvio(mensajeDeError(e))
      setEnviando(false)
      return
    }
    // El reclamo ya existe: si una foto falla no se vuelve a ofrecer el envío
    setFotosPendientes(await fotosApi.subirVarias(reclamo.id, fotos.map((f) => f.blob)))
    setEnviado(reclamo)
  }

  const aviso = elegido ? avisoDe(elegido) : null

  return (
    <PantallaReclamo ref={arriba}>
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-1 bg-superficie pl-1 pr-4 md:rounded-t-2xl md:pl-3 md:pr-6">
        <button
          type="button"
          onClick={() => (paso === 2 ? cambiar() : navigate(-1))}
          disabled={enviando}
          aria-label="Volver"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl hover:bg-fondo disabled:opacity-40"
        >
          <Icono nombre="flechaIzq" width={24} height={24} />
        </button>
        <p className="flex-1 font-semibold text-suave">Paso {paso} de 2</p>
        <div className="flex gap-1.5" aria-hidden="true">
          <span className="h-1.5 w-9 rounded-full bg-marca-600 dark:bg-marca-300" />
          <span className={`h-1.5 w-9 rounded-full ${paso === 2 ? 'bg-marca-600 dark:bg-marca-300' : 'bg-borde'}`} />
        </div>
      </header>

      <div key={paso} className="entrar-paso flex flex-1 flex-col">
        <h1
          ref={titulo}
          tabIndex={-1}
          id="titulo-paso"
          className="px-4 pt-1 text-2xl font-bold leading-tight outline-none md:px-6"
        >
          {paso === 1 ? '¿Qué pasa con la luz?' : 'Contanos más'}
        </h1>

        {cargando && <Cargando />}
        {error && (
          <div className="p-4 md:px-6">
            <MensajeError mensaje={error} onReintentar={recargar} />
          </div>
        )}

        {luminaria && (
          <>
            {/* Queda a la vista al desplazar: así no se pierde de qué luz se trata */}
            <p className="sticky top-14 z-10 flex items-center gap-1.5 bg-superficie px-4 py-1.5 text-suave md:px-6">
              <Icono nombre="pin" width={20} height={20} className="shrink-0" />
              {cerca ?? luminaria.zonaNombre ?? `Luminaria #${luminaria.id}`}
            </p>

            {elegido ? (
              <>
                <div className="space-y-5 px-4 pb-5 pt-2 md:px-6">
                  <div className="space-y-3.5">
                    <div className="flex items-center gap-3 rounded-2xl bg-marca-50 py-1.5 pl-2 pr-1">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-marca-600 text-white">
                        <Icono nombre={presentacionDe(elegido.nombre).icono} width={24} height={24} />
                      </span>
                      <p className="min-w-0 flex-1 font-bold leading-tight">{presentacionDe(elegido.nombre).nombre}</p>
                      <button type="button" className="btn-texto" onClick={cambiar} disabled={enviando}>
                        Cambiar
                      </button>
                    </div>
                    {aviso && <AvisoTipo variante={aviso} />}
                    {!!activos?.length && (
                      <AvisoAmbar icono="reloj" titulo="Ya hay un aviso por esta luz">
                        Seguí solo si es otro problema.
                      </AvisoAmbar>
                    )}
                  </div>

                  <div>
                    <label className="mb-2 block text-lg font-bold" htmlFor="obs">
                      ¿Qué viste? <span className="text-base font-normal text-suave">(opcional)</span>
                    </label>
                    <textarea
                      id="obs"
                      className="campo resize-y"
                      rows={3}
                      maxLength={500}
                      placeholder={presentacionDe(elegido.nombre).ejemplo}
                      value={observacion}
                      onChange={(e) => setObservacion(e.target.value)}
                    />
                  </div>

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
                </div>

                <div
                  data-testid="barra-envio"
                  className="sticky bottom-0 z-10 mt-auto border-t border-borde bg-superficie px-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] pt-3 md:rounded-b-2xl md:px-6"
                >
                  {errorEnvio && (
                    <div role="alert" className="mb-3">
                      <MensajeError mensaje={errorEnvio} />
                    </div>
                  )}
                  <button type="button" className="btn-primario w-full" disabled={enviando || preparando} onClick={enviar}>
                    {enviando ? 'Enviando…' : 'Enviar'}
                  </button>
                </div>
              </>
            ) : (
              <div
                role="group"
                aria-labelledby="titulo-paso"
                className="grid gap-2 px-4 pb-5 pt-2 md:grid-cols-2 md:px-6 md:pb-6"
              >
                {tipos.map((t) => (
                  <OpcionProblema key={t.id} tipo={t} marcada={t.id === ultimoId} onElegir={() => elegir(t)} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </PantallaReclamo>
  )
}

function OpcionProblema({ tipo, marcada, onElegir }: { tipo: TipoReclamo; marcada: boolean; onElegir: () => void }) {
  const { nombre, icono } = presentacionDe(tipo.nombre)
  return (
    <button
      type="button"
      onClick={onElegir}
      aria-current={marcada ? 'true' : undefined}
      className={`flex min-h-15 w-full items-center gap-3.5 rounded-2xl border-[1.5px] py-1.5 pl-2 pr-3 text-left font-semibold transition active:scale-[0.985] ${
        marcada ? 'border-marca-600 bg-marca-50' : 'border-borde hover:border-slate-400 hover:bg-fondo'
      }`}
    >
      <span
        className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
          marcada ? 'bg-marca-600 text-white' : 'bg-marca-50 text-marca-700'
        }`}
      >
        <Icono nombre={icono} width={24} height={24} />
      </span>
      <span className="min-w-0 flex-1">{nombre}</span>
      <Icono nombre="flechaDer" width={20} height={20} className="shrink-0 text-suave" />
    </button>
  )
}

function AvisoAmbar({ icono, titulo, children }: { icono: NombreIcono; titulo: string; children: string }) {
  return (
    <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-amber-800">
      <p className="flex items-center gap-2 font-bold">
        <Icono nombre={icono} width={24} height={24} className="shrink-0" />
        {titulo}
      </p>
      <p className="mt-1">{children}</p>
    </div>
  )
}

function AvisoTipo({ variante }: { variante: 'peligro' | 'red' }) {
  if (variante === 'red') {
    return (
      <AvisoAmbar icono="enchufe" titulo="Puede ser un corte de EDEA">
        Tu aviso se registra igual.
      </AvisoAmbar>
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
            className="inline-flex min-h-12 items-center rounded-lg bg-red-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            {t.nombre} {t.numero}
          </a>
        ))}
      </div>
    </div>
  )
}
